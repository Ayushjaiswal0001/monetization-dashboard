# Monetization Dashboard - Vercel Deployment Guide

## Quick Deployment

The dashboard is ready for Vercel deployment with 24x7 automation for 4 social media channels.

### Prerequisites
- Vercel CLI installed: `npm install -g vercel`
- Logged in with: `vercel login` (account: ayushbhai9336@gmail.com)

### One-Line Deployment
```bash
cd D:/monetization-dashboard && vercel --prod
```

## Environment Variables

Add these to Vercel Dashboard → Project → Settings → Environment Variables:

| Variable | Value | Notes |
|----------|-------|-------|
| NEXT_PUBLIC_API_URL | https://monetization-dashboard-rho.vercel.app | Your deployed URL |
| AGENT_REACH_API_KEY | [set in deployment secrets] | API authentication |
| YOUTUBE_API_KEY | [set in deployment secrets] | YouTube Data API v3 |
| YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS | UC4OCY0qDwQqFnSCZw12sKxA | Channel identifier |
| YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER | UCr8jSmLa_o2BwNh8HuyZHAQ | Channel identifier |
| YOUTUBE_CHANNEL_ID_NEXUSNODE | UCx9O8VivWkiEylDjs5_Zzag | Channel identifier |
| INSTAGRAM_ACCESS_TOKEN | (from .env) | Instagram Graph API |
| WEBHOOK_SECRET | [set in deployment secrets] | Webhook signing |
| DATABASE_URL | (from .env) | PostgreSQL connection |
| REDIS_URL | https://outgoing-anteater-198675.upstash.io | Redis for caching |
| ANALYTICS_WEBHOOK_URL | https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics | Analytics endpoint |
| CRON_SECRET | [set in deployment secrets] | Protects scheduled endpoints |

## 24x7 Cron Schedule

**Hybrid Cron Setup (Vercel Hobby Plan):**

Hobby cron jobs can run only once per day. The high-frequency schedules run through GitHub Actions.

Vercel Cron Jobs:
| Schedule | Endpoint | Description |
|----------|----------|-------------|
| `0 6 * * 0` | `/api/cron/weekly` | Weekly planning Sundays 6 AM |

GitHub Actions Scheduled Workflows (see the three `.github/workflows/cron-*.yml` files):
| Schedule | Endpoint | Description |
|----------|----------|-------------|
| `*/30 * * * *` | `/api/cron/schedule` | Content scheduling every 30 min |
| `0 * * * *` | `/api/cron/analytics` | Analytics collection hourly |
| `0 */2 * * *` | `/api/cron/viral` | Viral discovery every 2 hours |

Add the same `CRON_SECRET` to Vercel Production environment variables and GitHub repository Actions secrets. The workflows send it as an Authorization bearer token; do not put it in endpoint URLs.

## Channels Automated

1. **NatkhatToons-n5** (YouTube Kids) - 4 agents
2. **clipnest7876** (Instagram) - 6 agents
3. **Academic Biohacker** (YouTube Education) - 2 agents
4. **Nexus Node** (YouTube Tech) - 5 agents

## API Endpoints

After deployment, verify:

```bash
# Health check
curl https://monetization-dashboard-rho.vercel.app/api/health

# Swarm status
curl https://monetization-dashboard-rho.vercel.app/api/swarm

# Agent list
curl https://monetization-dashboard-rho.vercel.app/api/agent-reach/agents
```

## Deployment Verification

1. **Build locally first**: `npm run build`
2. **Deploy to Vercel**: `vercel --prod`
3. **Verify health**: `curl https://monetization-dashboard-rho.vercel.app/api/health`
4. **Check cron jobs**: Vercel Dashboard → Functions → Cron Jobs
5. **Monitor logs**: Vercel Dashboard → Your Project → Logs

## Troubleshooting

### Common Issues

1. **Build fails**: Ensure all imports use relative paths
2. **Cron not running**: Verify environment variables are set
3. **API returns 500**: Check that API keys are valid

### Reset Cron Schedule
If cron jobs need to be re-established:
```bash
vercel env add crons
vercel inspect
```

## Next Steps After Deployment

1. Monitor the dashboard for successful content scheduling
2. Verify YouTube channel uploads through the dashboard
3. Check Instagram posts are being scheduled
4. Review analytics updates hourly
5. Weekly planning results on Sunday mornings

## Support Files

- `vercel.json` - Vercel configuration with cron schedules
- `next.config.js` - Next.js build configuration
- `pages/api/cron/*.js` - Cron endpoint handlers
- `pages/api/health.js` - Health check endpoint
- `pages/api/swarm.ts` - Main dashboard API
- `pages/api/agent-reach/agents.ts` - Agent management

---
Deployed with Claude Code | 24x7 Automated Social Media Distribution
