# Vercel 24x7 Deployment Instructions

## Current Status: ⚠️ NOT DEPLOYED

### Project Details
- **Project ID**: `prj_PKWibWTp1MYXrv7ub8atZyhFdFrF`
- **Team**: `team_RKzRKerJ5MQepWL0AAiBzbU9`
- **Owner**: ayushbhai9336@gmail.com

## Quick Deploy Command

```bash
cd D:\monetization-dashboard
node scripts/deploy-vercel.js
```

Or manually:

```bash
# Install Vercel CLI
npm install -g vercel@latest

# Login
vercel login
# Use: ayushbhai9336@gmail.com

# Deploy
cd D:\monetization-dashboard
vercel --prod
```

## Environment Variables (Add in Vercel Dashboard)

| Key | Value |
|-----|-------|
| `NEXT_PUBLIC_API_URL` | `https://monetization-dashboard-rho.vercel.app` |
| `AGENT_REACH_API_KEY` | [set in deployment secrets] |
| `YOUTUBE_API_KEY` | [set in deployment secrets] |
| `YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS` | `UC4OCY0qDwQqFnSCZw12sKxA` |
| `YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER` | `UCr8jSmLa_o2BwNh8HuyZHAQ` |
| `YOUTUBE_CHANNEL_ID_NEXUSNODE` | `UCx9O8VivWkiEylDjs5_Zzag` |
| `INSTAGRAM_ACCESS_TOKEN` | [set in deployment secrets] |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | `17841434645075237` |
| `WEBHOOK_SECRET` | [set in deployment secrets] |
| `DATABASE_URL` | [set in deployment secrets] |
| `REDIS_URL` | `https://outgoing-anteater-198675.upstash.io` |
| `ANALYTICS_WEBHOOK_URL` | `https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics` |
| `SLACK_WEBHOOK_URL` | (optional) |
| `DISCORD_WEBHOOK_URL` | (optional) |

## Verification After Deployment

```bash
# Check if deployed
curl -s https://monetization-dashboard-rho.vercel.app/api/swarm

# Check agents
curl -s https://monetization-dashboard-rho.vercel.app/api/agent-reach/agents

# Test webhook
curl -s -X POST https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics \
  -H "Content-Type: application/json" \
  -d '{"event":"test","platform":"youtube","channel":"test","data":{},"timestamp":"now"}'
```

## Post-Deployment URLs

- **Dashboard**: `https://monetization-dashboard-rho.vercel.app`
- **Swarm API**: `https://monetization-dashboard-rho.vercel.app/api/swarm`
- **Agents API**: `https://monetization-dashboard-rho.vercel.app/api/agent-reach/agents`
- **Schedule API**: `https://monetization-dashboard-rho.vercel.app/api/agent-reach/schedule`
- **Analytics API**: `https://monetization-dashboard-rho.vercel.app/api/agent-reach/analytics`
- **Webhook**: `https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics`

## 24x7 Automation Cron Schedule

| Schedule | Task | Script |
|----------|------|--------|
| `*/30 * * * *` | Auto-scheduling | `scripts/auto-schedule.js` |
| `0 * * * *` | Analytics fetch | `scripts/fetch-analytics.js` |
| `0 */2 * * *` | Viral discovery | `scripts/viral-discovery.js` |
| `0 6 * * 0` | Weekly planning | `scripts/weekly-planning.js` |

## Files Created/Updated

- `vercel.json` - Vercel configuration
- `next.config.js` - Next.js Vercel settings
- `scripts/deploy-vercel.js` - Deploy script
- `LIVE-STATUS.md` - Status tracking
- `VERCEL-DEPLOY-INSTRUCTIONS.md` - This file
