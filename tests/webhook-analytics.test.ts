import crypto from 'crypto';

function mockRes() {
  const res: any = { statusCode: 200, body: undefined, headers: {} };
  res.setHeader = (name: string, value: any) => { res.headers[name] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
}

function loadHandler(secret: string | undefined) {
  // The handler reads WEBHOOK_SECRET at module load time, so isolate each case.
  if (secret === undefined) delete process.env.WEBHOOK_SECRET;
  else process.env.WEBHOOK_SECRET = secret;
  let handler: any;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    handler = require('../pages/api/webhooks/analytics').default;
  });
  return handler;
}

function sign(body: Record<string, unknown>, secret: string) {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

function signSigned(body: Record<string, unknown>, secret: string) {
  // The handler HMACs the full req.body (including signature), so sign the
  // payload first to derive the value it will expect.
  return sign(body, secret);
}

describe('analytics webhook HMAC verification', () => {
  const baseBody = {
    event: 'test',
    platform: 'youtube' as const,
    channel: 'test-channel',
    data: {},
    timestamp: '2026-12-16T00:00:00.000Z'
  };

  it('returns 405 for non-POST methods', async () => {
    const handler = loadHandler('webhook-secret');
    const res = mockRes();
    await handler({ method: 'GET', body: baseBody, headers: {} }, res);
    expect(res.statusCode).toBe(405);
  });

  it('returns 503 when WEBHOOK_SECRET is not configured', async () => {
    const handler = loadHandler(undefined);
    const res = mockRes();
    await handler({ method: 'POST', body: baseBody, headers: {} }, res);
    expect(res.statusCode).toBe(503);
  });

  it('rejects unsigned payloads with 401', async () => {
    const handler = loadHandler('webhook-secret');
    const res = mockRes();
    await handler({ method: 'POST', body: baseBody, headers: {} }, res);
    expect(res.statusCode).toBe(401);
    expect(res.body).toMatchObject({ error: 'Invalid signature' });
  });

  it('rejects a forged signature with 401', async () => {
    const handler = loadHandler('webhook-secret');
    const res = mockRes();
    await handler({ method: 'POST', body: { ...baseBody, signature: 'deadbeef' }, headers: {} }, res);
    expect(res.statusCode).toBe(401);
  });

  it('accepts a valid HMAC signature', async () => {
    const handler = loadHandler('webhook-secret');
    const res = mockRes();
    const signed = { ...baseBody, signature: sign(baseBody, 'webhook-secret') };
    await handler({ method: 'POST', body: signed, headers: {} }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ success: true });
  });
});
