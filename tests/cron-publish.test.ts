/**
 * Tests the /api/cron/publish guard rails and cross-platform tolerance.
 * Store and Instagram token helpers are mocked so no database is required.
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

const ENV_KEYS = [
  'CRON_SECRET',
  'INSTAGRAM_ACCESS_TOKEN',
  'INSTAGRAM_BUSINESS_ACCOUNT_ID',
  'INSTAGRAM_GRAPH_API_HOST',
  'INSTAGRAM_GRAPH_API_VERSION',
  'YOUTUBE_CLIENT_ID',
  'YOUTUBE_CLIENT_SECRET',
  'YOUTUBE_REFRESH_TOKEN_NEXUSNODE',
  'YOUTUBE_REFRESH_TOKEN_ACADEMIC_BIOHACKER',
  'YOUTUBE_REFRESH_TOKEN_NATKHAAT_TOONS'
];

const originalEnv: Record<string, string | undefined> = {};
beforeAll(() => { for (const key of ENV_KEYS) originalEnv[key] = process.env[key]; });
afterAll(() => {
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.CRON_SECRET = 'cron-secret';
  (getDueScheduleBlockers as jest.Mock).mockResolvedValue([]);
  (claimDueInstagramReels as jest.Mock).mockResolvedValue([]);
  (claimDueYouTubeShorts as jest.Mock).mockResolvedValue([]);
  (updateContentSchedule as jest.Mock).mockResolvedValue(null);
  (getActiveInstagramAccessToken as jest.Mock).mockResolvedValue(undefined);
});

describe('/api/cron/publish auth and method guards', () => {
  it('returns 405 for unsupported methods', async () => {
    const res = mockRes();
    await handler({ method: 'DELETE', headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(405);
  });

  it('returns 503 when CRON_SECRET is not configured', async () => {
    delete process.env.CRON_SECRET;
    const res = mockRes();
    await handler({ method: 'POST', headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(503);
  });

  it('returns 401 without a valid Authorization header', async () => {
    const res = mockRes();
    await handler({ method: 'POST', headers: {}, query: {} } as any, res);
    expect(res.statusCode).toBe(401);
    expect(res.body).toMatchObject({ error: 'Unauthorized' });

    const res2 = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer wrong' }, query: {} } as any, res2);
    expect(res2.statusCode).toBe(401);
  });

  it('returns 503 only when neither Instagram nor YouTube is configured', async () => {
    const res = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer cron-secret' }, query: {} } as any, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toMatchObject({ instagramConfigured: false, youtubeConfigured: false });
  });
});

describe('/api/cron/publish platform tolerance', () => {
  it('does not 503 the YouTube queue when only YouTube is configured', async () => {
    process.env.YOUTUBE_CLIENT_ID = 'client-id';
    process.env.YOUTUBE_CLIENT_SECRET = 'client-secret';
    process.env.YOUTUBE_REFRESH_TOKEN_NEXUSNODE = 'refresh-token';
    (claimDueYouTubeShorts as jest.Mock).mockResolvedValue([]);
    const res = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer cron-secret' }, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, instagramConfigured: false, youtubeConfigured: true });
    expect(claimDueYouTubeShorts).toHaveBeenCalled();
    expect(claimDueInstagramReels).not.toHaveBeenCalled();
  });

  it('does not 503 the Instagram queue when only Instagram is configured', async () => {
    process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID = '17841434645075237';
    (getActiveInstagramAccessToken as jest.Mock).mockResolvedValue('ig-token');
    const res = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer cron-secret' }, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true, instagramConfigured: true, youtubeConfigured: false });
    expect(claimDueInstagramReels).toHaveBeenCalled();
    expect(claimDueYouTubeShorts).not.toHaveBeenCalled();
  });

  it('reports blockers for rows that cannot be published', async () => {
    process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID = '17841434645075237';
    (getActiveInstagramAccessToken as jest.Mock).mockResolvedValue('ig-token');
    (getDueScheduleBlockers as jest.Mock).mockResolvedValue([
      {
        platform: 'youtube',
        content_type: 'short',
        status: 'scheduled',
        channel: 'UNKNOWN_CHANNEL',
        scheduled_at: new Date(),
        media_url: 'https://example.com/a.mp4',
        caption: 'hello'
      },
      {
        platform: 'instagram',
        content_type: 'reel',
        status: 'scheduled',
        channel: 'clipnest7876',
        scheduled_at: new Date(),
        media_url: 'http://insecure.example.com/a.mp4',
        caption: 'hello'
      }
    ]);
    const res = mockRes();
    await handler({ method: 'POST', headers: { authorization: 'Bearer cron-secret' }, query: {} } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.blockers).toMatchObject({ unknown_channel: 1, invalid_media_url: 1 });
  });
});
