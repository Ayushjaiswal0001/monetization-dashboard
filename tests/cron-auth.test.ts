import { authorizeCronRequest, checkCronAuth } from '../utils/cron-auth';

function mockRes() {
  const res: any = { statusCode: 200, body: undefined, headers: {} };
  res.setHeader = (name: string, value: any) => { res.headers[name] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
}

describe('cron auth guards', () => {
  const originalSecret = process.env.CRON_SECRET;
  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  it('rejects unsupported methods with 405', () => {
    process.env.CRON_SECRET = 'test-secret';
    const res = mockRes();
    expect(authorizeCronRequest({ method: 'PUT', headers: {} } as any, res)).toBe(false);
    expect(res.statusCode).toBe(405);
    expect(checkCronAuth({ method: 'DELETE', headers: {} } as any)).toMatchObject({ allowed: false, status: 405 });
  });

  it('returns 500 when CRON_SECRET is not configured', () => {
    delete process.env.CRON_SECRET;
    const res = mockRes();
    expect(authorizeCronRequest({ method: 'POST', headers: {} } as any, res)).toBe(false);
    expect(res.statusCode).toBe(500);
    expect(checkCronAuth({ method: 'POST', headers: {} } as any)).toMatchObject({ allowed: false, status: 500 });
  });

  it('rejects missing or wrong Authorization header with 401', () => {
    process.env.CRON_SECRET = 'test-secret';
    const res = mockRes();
    expect(authorizeCronRequest({ method: 'POST', headers: {} } as any, res)).toBe(false);
    expect(res.statusCode).toBe(401);

    const res2 = mockRes();
    expect(authorizeCronRequest({ method: 'POST', headers: { authorization: 'Bearer wrong' } } as any, res2)).toBe(false);
    expect(res2.statusCode).toBe(401);
  });

  it('accepts the correct Bearer token for GET and POST', () => {
    process.env.CRON_SECRET = 'test-secret';
    const res = mockRes();
    expect(authorizeCronRequest({ method: 'POST', headers: { authorization: 'Bearer test-secret' } } as any, res)).toBe(true);
    expect(checkCronAuth({ method: 'GET', headers: { authorization: 'Bearer test-secret' } } as any)).toEqual({ allowed: true });
  });
});
