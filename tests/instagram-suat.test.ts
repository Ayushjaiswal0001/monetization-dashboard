/**
 * Verifies system-user (Unified Login SUAT) token handling:
 * - INSTAGRAM_TOKEN_TYPE=system_user or an EAA... env token wins over a stored row.
 * - runInstagramTokenRefresh does not call Meta's fb_exchange_token endpoint.
 */
jest.mock('../lib/postgres', () => {
  const query = jest.fn();
  return { getPostgresPool: () => ({ query }) };
});

import { getPostgresPool } from '../lib/postgres';
import {
  getActiveInstagramAccessToken,
  runInstagramTokenRefresh
} from '../lib/instagram-token';

const query = (getPostgresPool() as any).query as jest.Mock;
const originalFetch = global.fetch;
const ENV_KEYS = ['INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_TOKEN_TYPE'];

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
  for (const key of ENV_KEYS) delete process.env[key];
  jest.clearAllMocks();
});

afterEach(() => {
  global.fetch = originalFetch;
  for (const key of ENV_KEYS) delete process.env[key];
});

describe('getActiveInstagramAccessToken with SUAT', () => {
  it('uses a rotated EAA... environment token instead of a stale stored row', async () => {
    process.env.INSTAGRAM_ACCESS_TOKEN = 'EAAnewRotatedToken';
    query.mockResolvedValue({
      rows: [{
        access_token: 'stale-stored-token',
        expires_at: new Date(Date.now() + 86400000),
        refreshed_at: new Date()
      }]
    });
    await expect(getActiveInstagramAccessToken()).resolves.toBe('EAAnewRotatedToken');
  });

  it('honours INSTAGRAM_TOKEN_TYPE=system_user even when the env token has no EAA prefix', async () => {
    process.env.INSTAGRAM_TOKEN_TYPE = 'system_user';
    process.env.INSTAGRAM_ACCESS_TOKEN = 'rotated-system-user-token';
    query.mockResolvedValue({
      rows: [{
        access_token: 'stale-stored-token',
        expires_at: new Date(Date.now() + 86400000),
        refreshed_at: new Date()
      }]
    });
    await expect(getActiveInstagramAccessToken()).resolves.toBe('rotated-system-user-token');
  });

  it('falls back to the stored token when no env token is set', async () => {
    query.mockResolvedValue({
      rows: [{
        access_token: 'stored-token',
        expires_at: null,
        refreshed_at: new Date()
      }]
    });
    await expect(getActiveInstagramAccessToken()).resolves.toBe('stored-token');
  });
});

describe('runInstagramTokenRefresh with SUAT', () => {
  it('skips Meta refresh for a system-user token', async () => {
    process.env.INSTAGRAM_ACCESS_TOKEN = 'EAAsystemUserToken';
    const fetchMock = jest.fn();
    (global as any).fetch = fetchMock;

    const result = await runInstagramTokenRefresh();

    expect(result).toMatchObject({ ok: true, rotated: false, reason: 'system_user_token' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('skips Meta refresh when INSTAGRAM_TOKEN_TYPE=system_user', async () => {
    process.env.INSTAGRAM_TOKEN_TYPE = 'system_user';
    process.env.INSTAGRAM_ACCESS_TOKEN = 'some-other-format';
    const fetchMock = jest.fn();
    (global as any).fetch = fetchMock;

    const result = await runInstagramTokenRefresh({ force: true });

    expect(result).toMatchObject({ ok: true, rotated: false, reason: 'system_user_token' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
