jest.mock('../lib/postgres', () => {
  const query = jest.fn();
  return { getPostgresPool: () => ({ query }) };
});

import { getPostgresPool } from '../lib/postgres';
import {
  getActiveInstagramAccessToken,
  refreshInstagramLongLivedToken,
  shouldRefreshInstagramToken
} from '../lib/instagram-token';

const query = (getPostgresPool() as any).query as jest.Mock;

describe('shouldRefreshInstagramToken', () => {
  const now = new Date('2026-12-16T00:00:00Z');

  it('refreshes when no token is stored', () => {
    expect(shouldRefreshInstagramToken(null, { now })).toBe(true);
  });

  it('skips when the token was refreshed within the last day', () => {
    expect(shouldRefreshInstagramToken({
      access_token: 't',
      expires_at: new Date('2027-02-01T00:00:00Z'),
      refreshed_at: new Date('2026-12-15T12:00:00Z')
    }, { now })).toBe(false);
  });

  it('refreshes when expiry is within 10 days', () => {
    expect(shouldRefreshInstagramToken({
      access_token: 't',
      expires_at: new Date('2026-12-20T00:00:00Z'),
      refreshed_at: new Date('2026-12-01T00:00:00Z')
    }, { now })).toBe(true);
  });

  it('refreshes when the stored token has no expiry', () => {
    expect(shouldRefreshInstagramToken({
      access_token: 't',
      expires_at: null,
      refreshed_at: new Date('2026-12-01T00:00:00Z')
    }, { now })).toBe(true);
  });
});

describe('refreshInstagramLongLivedToken', () => {
  const originalFetch = global.fetch;
  afterEach(() => { global.fetch = originalFetch; jest.clearAllMocks(); });

  it('uses the facebook exchange endpoint with client credentials', async () => {
    let calledUrl = '';
    (global as any).fetch = jest.fn(async (url: any) => {
      calledUrl = String(url);
      return { ok: true, status: 200, json: async () => ({ access_token: 'new-token', expires_in: 5184000 }) };
    });
    const result = await refreshInstagramLongLivedToken('old-token', {
      host: 'graph.facebook.com',
      version: 'v27.0',
      clientId: 'cid',
      clientSecret: 'csecret'
    });
    expect(result).toMatchObject({ ok: true, accessToken: 'new-token', expiresInSeconds: 5184000 });
    expect(calledUrl).toContain('graph.facebook.com/v27.0/oauth/access_token');
    expect(calledUrl).toContain('grant_type=fb_exchange_token');
  });

  it('uses ig_refresh_token for graph.instagram.com', async () => {
    let calledUrl = '';
    (global as any).fetch = jest.fn(async (url: any) => {
      calledUrl = String(url);
      return { ok: true, status: 200, json: async () => ({ access_token: 'new-ig-token' }) };
    });
    const result = await refreshInstagramLongLivedToken('old-token', { host: 'graph.instagram.com' });
    expect(result).toMatchObject({ ok: true, accessToken: 'new-ig-token' });
    expect(calledUrl).toContain('graph.instagram.com/refresh_access_token');
    expect(calledUrl).toContain('grant_type=ig_refresh_token');
  });

  it('reports failure when Meta rejects the refresh', async () => {
    (global as any).fetch = jest.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: 'Invalid token' } })
    }));
    const result = await refreshInstagramLongLivedToken('old-token', {
      host: 'graph.facebook.com',
      clientId: 'cid',
      clientSecret: 'csecret'
    });
    expect(result).toMatchObject({ ok: false, reason: 'meta_refresh_failed_http_400' });
  });

  it('reports failure when credentials are missing', async () => {
    const result = await refreshInstagramLongLivedToken('old-token', { host: 'graph.facebook.com', clientId: '', clientSecret: '' });
    expect(result).toMatchObject({ ok: false, reason: 'missing_client_credentials' });
  });
});

describe('getActiveInstagramAccessToken', () => {
  const originalEnv = process.env.INSTAGRAM_ACCESS_TOKEN;
  afterEach(() => {
    if (originalEnv === undefined) delete process.env.INSTAGRAM_ACCESS_TOKEN;
    else process.env.INSTAGRAM_ACCESS_TOKEN = originalEnv;
    jest.clearAllMocks();
  });

  it('prefers a non-expired stored token over the environment token', async () => {
    process.env.INSTAGRAM_ACCESS_TOKEN = 'env-token';
    query.mockResolvedValue({ rows: [{ access_token: 'stored-token', expires_at: new Date(Date.now() + 86400000), refreshed_at: new Date() }] });
    await expect(getActiveInstagramAccessToken()).resolves.toBe('stored-token');
  });

  it('falls back to the environment token when the stored token is expired or unavailable', async () => {
    process.env.INSTAGRAM_ACCESS_TOKEN = 'env-token';
    query.mockResolvedValue({ rows: [{ access_token: 'stored-token', expires_at: new Date(Date.now() - 86400000), refreshed_at: new Date() }] });
    await expect(getActiveInstagramAccessToken()).resolves.toBe('env-token');
    query.mockRejectedValue(new Error('db down'));
    await expect(getActiveInstagramAccessToken()).resolves.toBe('env-token');
  });
});
