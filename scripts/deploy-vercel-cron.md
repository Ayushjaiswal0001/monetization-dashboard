# Vercel Cron Configuration - Adjusted for Hobby Plan

## Problem Identified

The original Vercel cron configuration exceeded the **Hobby plan job-count limit** of 100 jobs per month:

| Job | Schedule | Jobs/Month | Cumulative |
|-----|----------|------------|------------|
| schedule | */30 * * * * | 525 | 525 |
| analytics | 0 * * * * | 720 | 1,245 |
| viral | 0 */2 * * * | 360 | 1,605 |
| weekly | 0 6 * * 0 | 4 | 1,609 |

**Total: 1,609 jobs/month** (16x the 100 job limit)

## Solution: Hybrid Cron Strategy

We've moved high-frequency jobs to GitHub Actions scheduled workflows:

1. **Kept in Vercel Cron (1 job):** Weekly planning (`0 6 * * 0`) - 4 jobs/month
2. **Moved to GitHub Actions (3 jobs):**
   - `/api/cron/schedule` - Every 30 minutes
   - `/api/cron/analytics` - Hourly
   - `/api/cron/viral` - Every 2 hours

## GitHub Actions Setup

### 1. Add Secrets to GitHub Repository

Go to: GitHub → Repository → Settings → Secrets and variables → Actions → New repository secret

Add these secrets:
- `SCHEDULE_ENDPOINT` - Your Vercel schedule endpoint URL with API key
- `ANALYTICS_ENDPOINT` - Your Vercel analytics endpoint URL with API key
- `VIRAL_ENDPOINT` - Your Vercel viral endpoint URL with API key

### 2. Endpoint URLs Format

Each endpoint needs the API key appended:
```
https://monetization-dashboard-rho.vercel.app/api/cron/schedule?api_key=YOUR_API_KEY
```

Or use the AUTH_HEADER pattern from the cron handlers.

### 3. GitHub Actions Limits

- **Free tier:** 20,000 minutes/month (sufficient for these lightweight cron jobs)
- **Cron limit:** No job-count limit, only usage time limits

## VPS Scheduler Alternative (Self-Hosting)

For self-hosted deployment, use standard cron:

```bash
# Edit crontab: crontab -e
# Add these lines:

# Content scheduling every 30 minutes
*/30 * * * * curl -X POST https://your-domain.com/api/cron/schedule

# Analytics collection hourly
0 * * * * curl -X POST https://your-domain.com/api/cron/analytics

# Viral discovery every 2 hours  
0 */2 * * * curl -X POST https://your-domain.com/api/cron/viral

# Weekly planning Sundays at 6 AM
0 6 * * 0 curl -X POST https://your-domain.com/api/cron/weekly
```

## Verification

After deployment:
1. Check Vercel → Project → Functions → Cron Jobs (should show 1 job)
2. Check GitHub → Actions → cron-jobs.yml (should show scheduled runs)
3. Verify all endpoints are responding:
   ```bash
   curl https://monetization-dashboard-rho.vercel.app/api/cron/schedule
   curl https://monetization-dashboard-rho.vercel.app/api/cron/analytics
   curl https://monetization-dashboard-rho.vercel.app/api/cron/viral
   curl https://monetization-dashboard-rho.vercel.app/api/cron/weekly
   ```

## Migration Complete

- [x] Vercel cron reduced to 1 job (weekly planning)
- [x] GitHub Actions workflow created with 3 scheduled jobs
- [ ] GitHub secrets configured
- [ ] Deploy to Vercel to activate changes
