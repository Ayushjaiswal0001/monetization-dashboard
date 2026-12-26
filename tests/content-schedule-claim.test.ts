/**
 * Verifies the claim queries reclaim stale 'processing' rows with the correct
 * lease windows and do not burn Instagram attempts while polling a container.
 */
jest.mock('../lib/postgres', () => {
  const query = jest.fn();
  return { getPostgresPool: () => ({ query }) };
});

import { getPostgresPool } from '../lib/postgres';
import { claimDueInstagramReels, claimDueYouTubeShorts } from '../lib/content-schedule-store';

const query = (getPostgresPool() as any).query as jest.Mock;

function capturedClaims(): string[] {
  return query.mock.calls.map(call => String(call[0])).filter(sql => sql.includes('UPDATE content_schedules'));
}

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
});

describe('claimDueInstagramReels', () => {
  it('reclaims stale processing rows after a 2 minute lease', async () => {
    await claimDueInstagramReels(5);
    const claims = capturedClaims();
    expect(claims).toHaveLength(1);
    const sql = claims[0];
    expect(sql).toContain("status = 'processing'");
    expect(sql).toContain("status IN ('pending', 'scheduled') AND scheduled_at <= NOW()");
    expect(sql).toContain("status = 'processing' AND claimed_at IS NOT NULL AND claimed_at < NOW() - INTERVAL '2 minutes'");
  });

  it('does not increment publish_attempts when a container already exists', async () => {
    await claimDueInstagramReels(5);
    const sql = capturedClaims()[0];
    expect(sql).toContain('publish_attempts = publish_attempts + CASE WHEN meta_container_id IS NULL THEN 1 ELSE 0 END');
  });
});

describe('claimDueYouTubeShorts', () => {
  it('reclaims stale processing rows after a 15 minute lease', async () => {
    await claimDueYouTubeShorts(1);
    const claims = capturedClaims();
    expect(claims).toHaveLength(1);
    const sql = claims[0];
    expect(sql).toContain("status = 'processing'");
    expect(sql).toContain("status IN ('pending', 'scheduled') AND scheduled_at <= NOW()");
    expect(sql).toContain("status = 'processing' AND claimed_at IS NOT NULL AND claimed_at < NOW() - INTERVAL '15 minutes'");
    expect(query.mock.calls[query.mock.calls.length - 1][1]).toEqual([1]);
  });
});
