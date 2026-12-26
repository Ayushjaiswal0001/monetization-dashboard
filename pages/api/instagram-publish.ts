import { timingSafeEqual } from 'crypto';
import { NextApiRequest, NextApiResponse } from 'next';
import { getActiveInstagramAccessToken } from '../../lib/instagram-token';

interface GraphError {
  code?: number | string;
  message?: string;
  error_subcode?: number | string;
  error_user_msg?: string;
  fbtrace_id?: string;
}

interface GraphResponse {
  id?: string;
  status_code?: string;
  error?: GraphError;
}

interface GraphResult {
  ok: boolean;
  status: number;
  payload: GraphResponse;
  rawText: string;
}

/** Builds a single-line, logsafe description of a Meta Graph API response. */
function formatGraphError(result: GraphResult): string {
  const error = result.payload.error;
  const raw = result.rawText.trim().slice(0, 500);
  if (error) {
    const code = error.code ?? 'unknown';
    const subcode = error.error_subcode ?? 'none';
    const message = error.error_user_msg || error.message || raw || 'no message';
    const trace = error.fbtrace_id ?? 'none';
    return `HTTP ${result.status} code=${code} subcode=${subcode} msg=${String(message).slice(0, 300)} trace=${trace}`;
  }
  return raw ? `HTTP ${result.status} raw=${raw}` : `HTTP ${result.status}`;
}

function isAuthorized(req: NextApiRequest): boolean {
  const expected = process.env.INSTAGRAM_PUBLISH_API_KEY;
  const supplied = req.headers.authorization;
  if (!expected || typeof supplied !== 'string' || !supplied.startsWith('Bearer ')) return false;
  const actualBytes = Buffer.from(supplied.slice(7));
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function apiUrl(host: string, version: string, path: string): URL {
  return new URL(`/${version}/${path}`, `https://${host}`);
}

async function graphRequest(
  url: URL,
  accessToken: string,
  method: 'GET' | 'POST',
  body?: Record<string, string>
): Promise<GraphResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: 'no-store',
      signal: controller.signal
    });
    const rawText = await response.text().catch(() => '');
    let payload: GraphResponse = {};
    if (rawText) {
      try {
        payload = JSON.parse(rawText) as GraphResponse;
      } catch {
        payload = {};
      }
    }
    return { ok: response.ok && !payload.error, status: response.status, payload, rawText };
  } finally {
    clearTimeout(timeout);
  }
}

function validVideoUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      Boolean(url.hostname.includes('.')) &&
      !url.username && !url.password &&
      !url.hostname.endsWith('.local') &&
      !url.hostname.endsWith('.localhost') &&
      !url.hostname.endsWith('.internal');
  } catch {
    return false;
  }
}

function validContainerId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

export default async function instagramPublishHandler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const publishKey = process.env.INSTAGRAM_PUBLISH_API_KEY;
  if (!publishKey) return res.status(503).json({ error: 'Instagram publishing is not configured' });
  if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

  const accessToken = await getActiveInstagramAccessToken();
  const accountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  if (!accessToken || !accountId) {
    return res.status(503).json({ error: 'Instagram account credentials are not configured' });
  }

  const host = process.env.INSTAGRAM_GRAPH_API_HOST || 'graph.facebook.com';
  const version = process.env.INSTAGRAM_GRAPH_API_VERSION || 'v27.0';
  if (!['graph.facebook.com', 'graph.instagram.com'].includes(host) || !/^v\d+\.\d+$/.test(version)) {
    return res.status(500).json({ error: 'Invalid Instagram Graph API configuration' });
  }

  const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? req.body as Record<string, unknown>
    : {};
  const isResume = body.creationId !== undefined;
  if (isResume) {
    if (!validContainerId(body.creationId) || body.videoUrl !== undefined) {
      return res.status(400).json({ error: 'Provide only a valid creationId to resume a container' });
    }
  } else if (
    !validVideoUrl(body.videoUrl) ||
    typeof body.caption !== 'string' ||
    body.caption.length > 2200 ||
    (body.shareToFeed !== undefined && typeof body.shareToFeed !== 'boolean')
  ) {
    return res.status(400).json({
      error: 'Provide an HTTPS videoUrl, a caption up to 2200 characters, and optional boolean shareToFeed'
    });
  }

  try {
    let creationId: string;
    if (isResume) {
      creationId = body.creationId as string;
    } else {
      const create = await graphRequest(
        apiUrl(host, version, `${encodeURIComponent(accountId)}/media`),
        accessToken,
        'POST',
        {
          media_type: 'REELS',
          video_url: body.videoUrl as string,
          caption: body.caption as string,
          share_to_feed: body.shareToFeed === false ? 'false' : 'true'
        }
      );
      if (!create.ok || !create.payload.id) {
        console.warn('Instagram media container creation failed:', formatGraphError(create));
        return res.status(502).json({ error: 'Instagram could not create the media container' });
      }
      creationId = create.payload.id;
    }

    const statusUrl = apiUrl(host, version, encodeURIComponent(creationId));
    statusUrl.searchParams.set('fields', 'status_code');
    const status = await graphRequest(statusUrl, accessToken, 'GET');
    if (!status.ok || !status.payload.status_code) {
      console.warn('Instagram media container status check failed:', formatGraphError(status));
      return res.status(502).json({ error: 'Instagram could not verify media readiness' });
    }
    const statusCode = status.payload.status_code;

    if (statusCode === 'PUBLISHED') {
      return res.status(200).json({ success: true, alreadyPublished: true, creationId });
    }
    if (statusCode === 'IN_PROGRESS') {
      res.setHeader('Retry-After', '60');
      return res.status(202).json({
        success: false,
        status: 'processing',
        creationId,
        retryAfterSeconds: 60,
        retryWithCreationId: true
      });
    }
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      return res.status(422).json({ error: 'Instagram rejected or expired the media container', status: statusCode });
    }
    if (statusCode !== 'FINISHED') {
      return res.status(502).json({ error: 'Instagram returned an unknown media container status' });
    }

    const publish = await graphRequest(
      apiUrl(host, version, `${encodeURIComponent(accountId)}/media_publish`),
      accessToken,
      'POST',
      { creation_id: creationId }
    );
    if (!publish.ok || !publish.payload.id) {
      console.warn('Instagram media publish failed:', formatGraphError(publish));
      return res.status(502).json({ error: 'Instagram could not publish the media container', creationId });
    }

    return res.status(200).json({ success: true, mediaId: publish.payload.id });
  } catch {
    return res.status(502).json({ error: 'Instagram publishing is temporarily unavailable' });
  }
}
