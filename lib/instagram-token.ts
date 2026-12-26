import { getPostgresPool } from './postgres';

/**
 * Instagram long-lived token refresh.
 *
 * Meta long-lived tokens expire after ~60 days. The refresh endpoint returns a
 * new token that replaces the current one, so the refreshed value is persisted
 * in Postgres (environment variables are immutable at runtime on Vercel).
 * `getActiveInstagramAccessToken()` prefers the stored token and falls back to
 * INSTAGRAM_ACCESS_TOKEN, so deploy-time env remains a working bootstrap.
 */

export interface StoredInstagramToken {
  access_token: string;
  expires_at: Date | null;
  refreshed_at: Date;
}

export interface InstagramRefreshResult {
  ok: boolean;
  reason?: string;
  rotated?: boolean;
  expiresInSeconds?: number;
  message?: string;
}

let schemaPromise: Promise<void> | undefined;

async function ensureTokenSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = getPostgresPool().query(`
      CREATE TABLE IF NOT EXISTS integration_tokens (
        provider TEXT PRIMARY KEY,
        access_token TEXT NOT NULL,
        expires_at TIMESTAMPTZ,
        refreshed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `).then(() => undefined).catch(error => {
      schemaPromise = undefined;
      throw error;
    });
  }
  await schemaPromise;
}

function defaultGraphHost(): string {
  return process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
}

function defaultGraphVersion(): string {
  return process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
}

/**
 * True when the configured token is a Business Integration System User Access
 * Token (Unified Login, usually starts with "EAA") or the operator explicitly
 * set INSTAGRAM_TOKEN_TYPE=system_user. System-user tokens do not use the
 * fb_exchange_token / ig_refresh_token flows; they are rotated in the Meta
 * dashboard or through the BISU token-management API.
 */
export function isSystemUserTokenMode(token?: string | null): boolean {
  const explicitType = (process.env.INSTAGRAM_TOKEN_TYPE || '').trim().toLowerCase();
  if (['system_user', 'system-user', 'suat'].includes(explicitType)) return true;
  const candidate = token ?? process.env.INSTAGRAM_ACCESS_TOKEN;
  return typeof candidate === 'string' && candidate.startsWith('EAA');
}

export async function getStoredInstagramToken(): Promise<StoredInstagramToken | null> {
  try {
    await ensureTokenSchema();
    const result = await getPostgresPool().query<StoredInstagramToken>(
      `SELECT access_token, expires_at, refreshed_at FROM integration_tokens WHERE provider = 'instagram'`
    );
    return result.rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function saveInstagramToken(
  accessToken: string,
  expiresInSeconds: number | null
): Promise<void> {
  await ensureTokenSchema();
  const expiresAt = expiresInSeconds && expiresInSeconds > 0
    ? new Date(Date.now() + expiresInSeconds * 1000)
    : null;
  await getPostgresPool().query(
    `INSERT INTO integration_tokens (provider, access_token, expires_at, refreshed_at)
     VALUES ('instagram', $1, $2, NOW())
     ON CONFLICT (provider) DO UPDATE SET
       access_token = EXCLUDED.access_token,
       expires_at = EXCLUDED.expires_at,
       refreshed_at = NOW(),
       updated_at = NOW()`,
    [accessToken, expiresAt]
  );
}

/**
 * Returns the token to use for Instagram API calls.
 *
 * In system-user (SUAT) mode the environment token is the source of truth,
 * because a rotated value in Vercel must win over any stale database row.
 * Otherwise a stored, non-expired refreshed token is preferred, with the
 * environment token as the bootstrap/fallback.
 */
export async function getActiveInstagramAccessToken(): Promise<string | undefined> {
  const envToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  if (isSystemUserTokenMode(envToken)) {
    if (envToken) return envToken;
    const stored = await getStoredInstagramToken();
    return stored?.access_token || undefined;
  }
  const stored = await getStoredInstagramToken();
  if (stored?.access_token) {
    const expired = stored.expires_at ? stored.expires_at.getTime() <= Date.now() : false;
    if (!expired) return stored.access_token;
  }
  return envToken;
}

/** True when the stored token is missing, within `withinDays` of expiry, or stale. */
export function shouldRefreshInstagramToken(
  token: StoredInstagramToken | null,
  options: { now?: Date; withinDays?: number; minRefreshIntervalDays?: number } = {}
): boolean {
  const now = options.now ?? new Date();
  const withinDays = options.withinDays ?? 10;
  const minIntervalDays = options.minRefreshIntervalDays ?? 1;

  if (!token) return true;
  const sinceRefreshMs = now.getTime() - token.refreshed_at.getTime();
  if (sinceRefreshMs < minIntervalDays * 24 * 60 * 60 * 1000) return false;
  if (!token.expires_at) return true;
  return token.expires_at.getTime() - now.getTime() <= withinDays * 24 * 60 * 60 * 1000;
}

interface RefreshResponse {
  access_token?: string;
  expires_in?: number;
  error?: { message?: string; code?: number };
}

/**
 * Calls Meta's token refresh endpoint for the current long-lived token.
 * Uses the facebook exchange endpoint (fb_exchange_token) when the configured
 * graph host is graph.facebook.com, and ig_refresh_token otherwise.
 */
export async function refreshInstagramLongLivedToken(
  currentToken: string,
  options: { host?: string; version?: string; clientId?: string; clientSecret?: string } = {}
): Promise<{ ok: boolean; accessToken?: string; expiresInSeconds?: number; reason?: string }> {
  const host = options.host || defaultGraphHost();
  const version = options.version || defaultGraphVersion();
  const clientId = options.clientId ?? process.env.INSTAGRAM_CLIENT_ID;
  const clientSecret = options.clientSecret ?? process.env.INSTAGRAM_CLIENT_SECRET;

  if (!currentToken) return { ok: false, reason: 'missing_current_token' };

  let url: URL;
  if (host === 'graph.facebook.com') {
    if (!clientId || !clientSecret) return { ok: false, reason: 'missing_client_credentials' };
    url = new URL(`https://${host}/${version}/oauth/access_token`);
    url.searchParams.set('grant_type', 'fb_exchange_token');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('client_secret', clientSecret);
    url.searchParams.set('fb_exchange_token', currentToken);
  } else {
    url = new URL(`https://${host}/refresh_access_token`);
    url.searchParams.set('grant_type', 'ig_refresh_token');
    url.searchParams.set('access_token', currentToken);
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: 'no-store' });
    const payload = await response.json().catch(() => ({})) as RefreshResponse;
    if (!response.ok || !payload.access_token) {
      return { ok: false, reason: `meta_refresh_failed_http_${response.status}` };
    }
    return {
      ok: true,
      accessToken: payload.access_token,
      expiresInSeconds: typeof payload.expires_in === 'number' ? payload.expires_in : undefined
    };
  } catch {
    return { ok: false, reason: 'meta_refresh_unreachable' };
  }
}

/**
 * Runs the scheduled refresh. Safe to call from any cron endpoint: it skips
 * work when the stored token was refreshed recently and not near expiry.
 */
export async function runInstagramTokenRefresh(options: { force?: boolean } = {}): Promise<InstagramRefreshResult> {
  const stored = await getStoredInstagramToken();
  const envToken = process.env.INSTAGRAM_ACCESS_TOKEN;
  const currentToken = stored?.access_token || envToken;
  if (!currentToken) {
    return { ok: false, reason: 'no_token_configured', message: 'Set INSTAGRAM_ACCESS_TOKEN in Vercel first.' };
  }
  if (isSystemUserTokenMode(currentToken) || isSystemUserTokenMode(envToken)) {
    return {
      ok: true,
      rotated: false,
      reason: 'system_user_token',
      message: 'System-user (Unified Login) token in use; no OAuth refresh is required. Rotate it in the Meta dashboard if it expires.'
    };
  }
  if (!options.force && !shouldRefreshInstagramToken(stored)) {
    return {
      ok: true,
      rotated: false,
      message: 'Token is healthy; refresh not due yet.',
      expiresInSeconds: stored?.expires_at
        ? Math.max(0, Math.round((stored.expires_at.getTime() - Date.now()) / 1000))
        : undefined
    };
  }

  const result = await refreshInstagramLongLivedToken(currentToken);
  if (!result.ok || !result.accessToken) {
    return {
      ok: false,
      reason: result.reason,
      message: 'Meta token refresh failed. Rotate INSTAGRAM_ACCESS_TOKEN manually in Vercel and redeploy.'
    };
  }

  try {
    await saveInstagramToken(result.accessToken, result.expiresInSeconds ?? null);
    return { ok: true, rotated: true, expiresInSeconds: result.expiresInSeconds };
  } catch {
    return {
      ok: false,
      reason: 'token_persistence_failed',
      rotated: false,
      message: 'Meta returned a new token but it could not be stored; persist it to Vercel manually.'
    };
  }
}
