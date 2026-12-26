/**
 * Verifies the publisher retry state machine and Meta error reporting.
 * Store, token and R2 helpers are mocked; global fetch is stubbed.
 */
jest.mock('../lib/content-schedule-store', () => ({
  claimDueInstagramReels: jest.fn(),
  claimDueYouTubeShorts: jest.fn(),
  getDueScheduleBlockers: jest.fn(),
  updateContentSchedule: jest.fn(),
  ensureContentScheduleSchema: jest.fn()
}));

jest.mock('../lib/instagram-token', () => ({
  getActiveInstagramAccessToken: jest.fn()
}));

jest.mock('../lib/r2-storage', () => ({
  deleteFromR2: jest.fn(),
  getR2Config: jest.fn(() => ({ bucketName: '', publicBaseUrl: '', accountId: '', accessKeyId: '', secretAccessKey: '' })),
  isPlaceholderConfig: jest.fn(() => true),
  resolvePublicR2MediaUrl: jest.fn((url: string | null) => url)
}));

import handler from '../pages/api/cron/publish';
import {
  claimDueInstagramReels,
  claimDueYouTubeShorts,
  getDueScheduleBlockers,
  updateContentSchedule
} from '../lib/content-schedule-store';
import { getActiveInstagramAccessToken } from '../lib/instagram-token';

function mockRes() {
  const res: any = { statusCode: 200, body: undefined, headers: {} };
  res.setHeader = (name: string, value: any) => { res.headers[name] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
}

function makeRow(overrides: Record<string, any> = {}) {
  return {
    id: 'sched_ig_1',
    day: 'Friday',
    time: '12:00',
    platform: 'instagram',
    content_type: 'reel',
    title: 'Reel',
    status: 'processing',
    agent: null,
    channel: 'clipnest7876',
    viral_score: null,
    hook: null,
    scheduled_at: new Date('2026-12-26T12:00:00Z'),
    media_url: 'https://media.example.com/reels/clip.mp4',
    caption: 'Caption',
    meta_container_id: null,
    publish_attempts: 1,
    claimed_at: new Date(),
    last_error: null,
    published_media_id: null,
    published_at: null,
    created_at: new Date('2026-12-26T10:00:00Z'),
    ...overrides
  };
}

const originalFetch = global.fetch;
const ENV_KEYS = [
  'CRON_SECRET',
  'INSTAGRAM_BUSINESS_ACCOUNT_ID',
  'INSTAGRAM_GRAPH_API_HOST',
  'INSTAGRAM_GRAPH_API_VERSION'
];
const originalEnv: Record<string, string | undefined> = {};

beforeAll(() => {
  for (const key of ENV_KEYS) originalEnv[key] = process.env[key];
});

afterAll(() => {
  global.fetch = originalFetch;
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.CRON_SECRET = 'cron-secret';
  process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID = '17841434645075237';
  (getActiveInstagramAccessToken as jest.Mock).mockResolvedValue('ig-token');
  (getDueScheduleBlockers as jest.Mock).mockResolvedValue([]);
  (claimDueYouTubeShorts as jest.Mock).mockResolvedValue([]);
  (claimDueInstagramReels as jest.Mock).mockResolvedValue([]);
  (updateContentSchedule as jest.Mock).mockResolvedValue(null);
});

function mockFetchRoutes(graphResponse: {
  status: number;
  body: string;
}) {
  const calls: string[] = [];
  (global as any).fetch = jest.fn(async (input: any) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith('https://media.example.com/')) {
      return {
        ok: true,
        status: 206,
        headers: {
          get: (name: string) => {
            if (name === 'content-range') return 'bytes 0-0/200000';
            if (name === 'content-type') return 'video/mp4';
            return null;
          }
        }
      };
    }
    if (url.startsWith('https://graph.facebook.com/')) {
      return {
        ok: graphResponse.status >= 200 && graphResponse.status < 300,
        status: graphResponse.status,
        text: async () => graphResponse.body
      };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  });
  return calls;
}

async function runPublish() {
  const res = mockRes();
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer cron-secret' },
    query: {}
  } as any, res);
  return res;
}

describe('/api/cron/publish retryOrFail', () => {
  it('returns a retryable failure to scheduled with claimed_at = null and a detailed last_error', async () => {
    (claimDueInstagramReels as jest.Mock).mockResolvedValue([makeRow({ meta_container_id: null })]);
    mockFetchRoutes({
      status: 400,
      body: JSON.stringify({
        error: {
          code: 100,
          error_subcode: 33,
          message: 'Invalid parameter',
          fbtrace_id: 'ABC123'
        }
      })
    });

    const res = await runPublish();

    expect(res.statusCode).toBe(200);
    expect(res.body.retrying).toBe(1);
    expect(res.body.failed).toBe(0);
    expect(updateContentSchedule).toHaveBeenCalledWith(
      'sched_ig_1',
      expect.objectContaining({
        status: 'scheduled',
        claimed_at: null,
        last_error: expect.stringMatching(/HTTP 400 code=100 subcode=33 msg=Invalid parameter trace=ABC123/)
      })
    );
    const update = (updateContentSchedule as jest.Mock).mock.calls[0][1];
    expect(update.status).not.toBe('processing');
  });

  it('uses error_user_msg when present and falls back to raw text when error.message is missing', async () => {
    (claimDueInstagramReels as jest.Mock).mockResolvedValue([makeRow({ meta_container_id: null })]);
    mockFetchRoutes({
      status: 400,
      body: JSON.stringify({
        error: { code: 190, error_subcode: 463, error_user_msg: 'Session has expired', fbtrace_id: 'TRACE9' }
      })
    });
    await runPublish();
    let lastError = (updateContentSchedule as jest.Mock).mock.calls[0][1].last_error as string;
    expect(lastError).toContain('HTTP 400 code=190 subcode=463 msg=Session has expired trace=TRACE9');

    jest.clearAllMocks();
    (getActiveInstagramAccessToken as jest.Mock).mockResolvedValue('ig-token');
    (getDueScheduleBlockers as jest.Mock).mockResolvedValue([]);
    (claimDueYouTubeShorts as jest.Mock).mockResolvedValue([]);
    (updateContentSchedule as jest.Mock).mockResolvedValue(null);
    (claimDueInstagramReels as jest.Mock).mockResolvedValue([makeRow({ meta_container_id: null })]);
    mockFetchRoutes({ status: 400, body: JSON.stringify({ error: { code: 100 } }) });
    await runPublish();
    lastError = (updateContentSchedule as jest.Mock).mock.calls[0][1].last_error as string;
    expect(lastError).toContain('{"error":{"code":100}}');
  });

  it('captures up to 500 characters of non-JSON raw response text', async () => {
    (claimDueInstagramReels as jest.Mock).mockResolvedValue([makeRow({ meta_container_id: null })]);
    mockFetchRoutes({ status: 502, body: 'x'.repeat(800) });
    await runPublish();
    const lastError = (updateContentSchedule as jest.Mock).mock.calls[0][1].last_error as string;
    expect(lastError).toContain('HTTP 502 raw=');
    // The whole last_error is capped at 500 characters, so the raw excerpt is
    // truncated by the prefix rather than by the 500-char raw capture itself.
    expect(lastError.length).toBe(500);
    expect(lastError).toMatch(/^Meta media container failed \(HTTP 502 raw=x+$/);
  });

  it('marks the row failed once publish_attempts reaches MAX_ATTEMPTS', async () => {
    (claimDueInstagramReels as jest.Mock).mockResolvedValue([makeRow({ meta_container_id: null, publish_attempts: 12 })]);
    mockFetchRoutes({
      status: 500,
      body: JSON.stringify({ error: { code: 1, message: 'Unknown error', fbtrace_id: 'T1' } })
    });

    const res = await runPublish();

    expect(res.body.failed).toBe(1);
    expect(res.body.retrying).toBe(0);
    expect(updateContentSchedule).toHaveBeenCalledWith(
      'sched_ig_1',
      expect.objectContaining({ status: 'failed', claimed_at: null })
    );
  });
});
