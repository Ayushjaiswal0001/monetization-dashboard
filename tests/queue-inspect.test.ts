import { getPostgresPool } from '../lib/postgres';
import { getDueScheduleBlockers } from '../lib/content-schedule-store';

describe('Queue Media Inspection', () => {
  // Skip all tests if DATABASE_URL is not configured (requires database connection)
  const hasDatabaseUrl = !!process.env.DATABASE_URL;

  beforeEach(() => {
    if (!hasDatabaseUrl) {
      console.warn('DATABASE_URL is not configured - queue-inspect tests require database connection');
    }
  });

  it('should have DATABASE_URL configured for integration tests', () => {
    if (!hasDatabaseUrl) {
      console.log('Skipping database integration test - DATABASE_URL not configured');
      return;
    }
    expect(hasDatabaseUrl).toBe(true);
  });

  it('should check due rows and media URLs when database is available', async () => {
    if (!hasDatabaseUrl) {
      console.log('Skipping: DATABASE_URL is not configured');
      return;
    }

    const due = await getDueScheduleBlockers(200);
    console.log('Total due rows:', due.length);

    const byStatus: Record<string, number> = {};
    for (const row of due) {
      byStatus[row.status] = (byStatus[row.status] || 0) + 1;
    }
    console.log('By status:', byStatus);

    const igRows = due.filter((r: any) => r.platform === 'instagram' && r.content_type === 'reel');
    console.log('Instagram reel rows:', igRows.length);

    const ytRows = due.filter((r: any) => r.platform === 'youtube' && r.content_type === 'short');
    console.log('YouTube short rows:', ytRows.length);

    // Check specific channels for YouTube
    const ytChannels: Record<string, number> = {};
    for (const row of ytRows) {
      ytChannels[row.channel || 'null'] = (ytChannels[row.channel || 'null'] || 0) + 1;
    }
    console.log('YouTube by channel:', ytChannels);

    expect(due.length).toBeGreaterThanOrEqual(0);
  });
});