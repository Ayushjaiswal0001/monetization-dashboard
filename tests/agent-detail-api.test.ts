jest.mock('../lib/agent-store', () => ({
  getAgentById: jest.fn((id: string) => id === 'yt-plan' ? {
    id,
    name: 'YouTube Planner',
    type: 'planner',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    tasks: 0,
    successRate: 0.85
  } : null)
}));

import handler from '../pages/api/agent-reach/agent/[id]';

function mockRes() {
  const res: any = { statusCode: 200, body: undefined, headers: {} };
  res.setHeader = (name: string, value: string) => { res.headers[name] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
}

describe('/api/agent-reach/agent/[id]', () => {
  it('returns the matching agent', () => {
    const res = mockRes();
    handler({ method: 'GET', query: { id: 'yt-plan' } } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ success: true, data: {
      id: 'yt-plan',
      name: 'YouTube Planner',
      type: 'planner',
      status: 'online',
      channel: 'NatkhatToons-n5',
      platform: 'youtube',
      tasks: 0,
      successRate: 0.85
    } });
  });

  it('returns a JSON 404 when the agent does not exist', () => {
    const res = mockRes();
    handler({ method: 'GET', query: { id: 'missing' } } as any, res);
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ success: false, error: 'Agent not found' });
  });

  it('validates the ID and HTTP method', () => {
    const missingId = mockRes();
    handler({ method: 'GET', query: {} } as any, missingId);
    expect(missingId.statusCode).toBe(400);

    const wrongMethod = mockRes();
    handler({ method: 'POST', query: { id: 'yt-plan' } } as any, wrongMethod);
    expect(wrongMethod.statusCode).toBe(405);
    expect(wrongMethod.headers.Allow).toBe('GET');
  });
});
