import { NextApiRequest, NextApiResponse } from 'next';
import scheduleHandler from '../pages/api/agent-reach/schedule';

// Simple mock response object
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as any,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    getHeader(name: string) { return this.headers[name]; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: any) { this.body = body; return this; },
    end(body?: any) { if (body !== undefined) this.body = body; return this; },
  };
  return res;
}

// Simple mock request object
function createMockRequest(method: string, body?: any, query?: any, headers?: any) {
  return {
    method,
    body,
    query: query || {},
    headers: headers || {},
  } as unknown as NextApiRequest;
}

// Mock the content-schedule-store
jest.mock('../lib/content-schedule-store', () => ({
  ensureContentScheduleSchema: jest.fn().mockResolvedValue(undefined),
  listContentSchedules: jest.fn().mockResolvedValue([]),
  createContentSchedule: jest.fn().mockImplementation(({ id, ...rest }: any) =>
    Promise.resolve({ id, ...rest, created_at: new Date() })
  ),
  updateContentSchedule: jest.fn().mockImplementation((id: string, update: any) =>
    Promise.resolve({ id, ...update, created_at: new Date() })
  ),
  deleteContentSchedule: jest.fn().mockImplementation((id: string) =>
    Promise.resolve({ id, created_at: new Date() })
  ),
  ContentScheduleRow: {},
  SchedulePlatform: {},
  ScheduleContentType: {},
  ScheduleStatus: {},
}));

describe('Schedule API', () => {
  const API_KEY = 'test-api-key';

  beforeEach(() => {
    process.env.AGENT_REACH_API_KEY = API_KEY;
    jest.clearAllMocks();
  });

  afterEach(() => {
    delete process.env.AGENT_REACH_API_KEY;
  });

  describe('GET', () => {
    it('returns schedules without auth', async () => {
      const req = createMockRequest('GET', undefined, {}, { authorization: undefined });
      const res = createMockResponse();
      await scheduleHandler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('returns schedules with auth', async () => {
      const req = createMockRequest('GET');
      req.headers.authorization = `Bearer ${API_KEY}`;
      const res = createMockResponse();
      await scheduleHandler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('POST', () => {
    it('requires auth', async () => {
      const req = createMockRequest('POST', {
        platform: 'instagram',
        type: 'reel',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        mediaUrl: 'https://example.com/video.mp4',
        caption: 'Test caption',
      }, {}, { authorization: 'Bearer wrong-key' });

      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(401);
    });

    it('creates a schedule with valid data', async () => {
      const req = createMockRequest('POST', {
        platform: 'instagram',
        type: 'reel',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        mediaUrl: 'https://example.com/video.mp4',
        caption: 'Test caption',
        channel: 'clipnest7876',
      });
      req.headers.authorization = `Bearer ${API_KEY}`;

      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('scheduled');
    });

    it('rejects invalid platform', async () => {
      const req = createMockRequest('POST', {
        platform: 'invalid',
        type: 'reel',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        mediaUrl: 'https://example.com/video.mp4',
        caption: 'Test caption',
      });
      req.headers.authorization = `Bearer ${API_KEY}`;

      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(400);
    });

    it('rejects missing mediaUrl for scheduled posts', async () => {
      const req = createMockRequest('POST', {
        platform: 'instagram',
        type: 'reel',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        caption: 'Test caption',
      });
      req.headers.authorization = `Bearer ${API_KEY}`;

      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PUT', () => {
    it('requires schedule ID', async () => {
      const req = createMockRequest('PUT', {}, {}, { authorization: `Bearer ${API_KEY}` });
      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(400);
    });
  });

  describe('DELETE', () => {
    it('requires schedule ID', async () => {
      const req = createMockRequest('DELETE', {}, {}, { authorization: `Bearer ${API_KEY}` });
      const res = createMockResponse();
      await scheduleHandler(req, res);
      expect(res.statusCode).toBe(400);
    });
  });
});