import { NextApiRequest, NextApiResponse } from 'next';
import scheduleHandler from '../pages/api/agent-reach/schedule';

function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as any,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    getHeader(name: string) { return this.headers[name]; },
    status(code: number) { this.statusCode = code; return this; },
    json(body: any) { this.body = body; return this; }
  };
  return res;
}

function createMockRequest(method: string, body: any, query: any, headers: any = {}) {
  return { method, body, query, headers } as unknown as NextApiRequest;
}

jest.mock('../lib/content-schedule-store', () => ({
  ensureContentScheduleSchema: jest.fn().mockResolvedValue(undefined),
  listContentSchedules: jest.fn(),
  createContentSchedule: jest.fn(),
  updateContentSchedule: jest.fn(),
  deleteContentSchedule: jest.fn()
}));

import {
  listContentSchedules,
  updateContentSchedule
} from '../lib/content-schedule-store';

function makeRow(overrides: Record<string, any> = {}) {
  return {
    id: 'sched_1',
    day: 'Friday',
    time: '12:00',
    platform: 'instagram',
    content_type: 'reel',
    title: 'Reel',
    status: 'failed',
    agent: null,
    channel: 'clipnest7876',
    viral_score: null,
    hook: null,
    scheduled_at: new Date('2026-12-26T12:00:00Z'),
    media_url: 'https://media.example.com/video.mp4',
    caption: 'Caption',
    meta_container_id: null,
    publish_attempts: 2,
    claimed_at: null,
    last_error: 'HTTP 500',
    published_media_id: null,
    published_at: null,
    created_at: new Date('2026-12-26T10:00:00Z'),
    ...overrides
  };
}

describe('Schedule operator actions', () => {
  const API_KEY = 'test-api-key';
  const auth = { authorization: `Bearer ${API_KEY}` };

  beforeEach(() => {
    process.env.AGENT_REACH_API_KEY = API_KEY;
    jest.clearAllMocks();
    (updateContentSchedule as jest.Mock).mockImplementation((id: string, update: any) =>
      Promise.resolve(makeRow({ id, ...update }))
    );
  });

  afterEach(() => {
    delete process.env.AGENT_REACH_API_KEY;
  });

  it('action=retry resets a failed row to scheduled and clears the lease and error', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({ status: 'failed', last_error: 'HTTP 500' })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'retry' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(updateContentSchedule).toHaveBeenCalledWith(
      'sched_1',
      expect.objectContaining({ status: 'scheduled', claimed_at: null, last_error: null, publish_attempts: 0 }),
      ['failed', 'processing']
    );
    const update = (updateContentSchedule as jest.Mock).mock.calls[0][1];
    expect(update).not.toHaveProperty('meta_container_id');
  });

  it('action=retry rejects a freshly claimed processing row with 409', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({
      status: 'processing',
      claimed_at: new Date(Date.now() - 60 * 1000)
    })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'retry' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(409);
    expect(updateContentSchedule).not.toHaveBeenCalled();
  });

  it('action=retry accepts a stale processing row and keeps an in-flight container', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({
      status: 'processing',
      claimed_at: new Date(Date.now() - 20 * 60 * 1000),
      meta_container_id: 'container_123',
      last_error: null
    })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'retry' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(200);
    const update = (updateContentSchedule as jest.Mock).mock.calls[0][1];
    expect(update).toMatchObject({ status: 'scheduled', claimed_at: null, last_error: null });
    expect(update).not.toHaveProperty('meta_container_id');
  });

  it('action=retry clears meta_container_id when Meta reported ERROR or EXPIRED', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({
      status: 'failed',
      meta_container_id: 'container_bad',
      last_error: 'Meta container status: ERROR'
    })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'retry' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(updateContentSchedule).toHaveBeenCalledWith(
      'sched_1',
      expect.objectContaining({ status: 'scheduled', claimed_at: null, meta_container_id: null }),
      ['failed', 'processing']
    );
  });

  it('action=publish_now sets scheduled_at to now and status to scheduled', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({ status: 'pending', scheduled_at: null, meta_container_id: 'old' })]);
    const before = Date.now();
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'publish_now' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);
    const after = Date.now();

    expect(res.statusCode).toBe(200);
    expect(updateContentSchedule).toHaveBeenCalledTimes(1);
    const [id, update, expected] = (updateContentSchedule as jest.Mock).mock.calls[0];
    expect(id).toBe('sched_1');
    expect(update.status).toBe('scheduled');
    expect(update.claimed_at).toBeNull();
    expect(update.last_error).toBeNull();
    expect(update.meta_container_id).toBeNull();
    expect(update.publish_attempts).toBe(0);
    expect(update.scheduled_at.getTime()).toBeGreaterThanOrEqual(before);
    expect(update.scheduled_at.getTime()).toBeLessThanOrEqual(after);
    expect(expected).toEqual(['pending', 'scheduled', 'failed']);
  });

  it('action=publish_now rejects a row that is already processing', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({ status: 'processing', claimed_at: new Date() })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'publish_now' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(409);
    expect(updateContentSchedule).not.toHaveBeenCalled();
  });

  it('action=publish_now requires media and caption', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([makeRow({ status: 'pending', caption: null })]);
    const req = createMockRequest('PUT', {}, { id: 'sched_1', action: 'publish_now' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(400);
    expect(updateContentSchedule).not.toHaveBeenCalled();
  });

  it('returns 404 when the schedule does not exist', async () => {
    (listContentSchedules as jest.Mock).mockResolvedValue([]);
    const req = createMockRequest('PUT', {}, { id: 'missing', action: 'retry' }, auth);
    const res = createMockResponse();
    await scheduleHandler(req, res);

    expect(res.statusCode).toBe(404);
  });
});
