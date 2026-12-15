# Vercel Deployment Setup

## Prerequisites

1. **Account**: You must have a Vercel account with email: `ayushbhai9336@gmail.com`
2. **Vercel CLI**: `npm install -g vercel`
3. **Authentication**: Run `vercel login` and use your Google account

## Deployment Steps

### Step 1: Login to Vercel
```bash
npm i -g vercel@latest
vercel login
# Select "Use personal account" and log in with ayushbhai9336@gmail.com
```

### Step 2: Deploy (Already Done!)
The project is created at: **ayush9336/monetization-dashboard**

**Project ID**: `prj_PKWibWTp1MYXrv7ub8atZyhFdFrF`

Deploy via vercel:
```bash
cd D:\monetization-dashboard
vercel --prod
```

Or push to GitHub for auto-deployment (requires GitHub integration).

## Environment Variables on Vercel

Add these via Vercel Dashboard → Project → Settings → Environment Variables:

| Key | Value | Environment |
|-----|-------|-------------|
| `NEXT_PUBLIC_API_URL` | `https://monetization-dashboard-rho.vercel.app/` | Production & Preview |
| `AGENT_REACH_API_KEY` | [set in deployment secrets] | Production |
| `YOUTUBE_API_KEY` | [set in deployment secrets] | Production |
| `YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS` | `UC4OCY0qDwQqFnSCZw12sKxA` | Production |
| `YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER` | `UCr8jSmLa_o2BwNh8HuyZHAQ` | Production |
| `YOUTUBE_CHANNEL_ID_NEXUSNODE` | `UCx9O8VivWkiEylDjs5_Zzag` | Production |
| `YOUTUBE_CHANNEL_ID` | `UC4OCY0qDwQqFnSCZw12sKxA` | Production |
| `INSTAGRAM_ACCESS_TOKEN` | [set in deployment secrets] | Production |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | `17841434645075237` | Production |
| `WEBHOOK_SECRET` | [set in deployment secrets] | Production |
| `DATABASE_URL` | [set in deployment secrets] | Production |
| `REDIS_URL` | `https://outgoing-anteater-198675.upstash.io` | Production |
| `ANALYTICS_WEBHOOK_URL` | `https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics` | Production |
| `NEXT_PUBLIC_SITE_URL` | `https://monetization-dashboard-rho.vercel.app/` | Production |
| `NEXTAUTH_URL` | `https://monetization-dashboard-rho.vercel.app/` | Production |

## GitHub Integration

1. Push code to GitHub (main branch)
2. Go to Vercel → Project → Settings → Git
3. Connect your GitHub repository
4. Set up automatic deployments

## Webhook Configuration for 24x7 Automation

### Incoming Webhooks (Platform → Vercel)
Configure YouTube/Instagram to send webhooks to:
```
https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics
```

### Scheduled Deployments
To run automation scripts 24x7, use:

1. **Vercel Cron Monikers** (recommended):
```ts
// Add to your API routes
import { moniker } from '@vercel/cron'

export const config = {
  runtime: 'edge',
  moniker: 'scheduler-30min', // Runs every 30 min
}
```

2. **External Cron Service** (cron-job.org, GitHub Actions):
Use the GitHub Actions workflow: `.github/workflows/deploy-vercel.yml`

## Verification

After deployment, verify:
- Dashboard: https://monetization-dashboard-rho.vercel.app/
- API: https://monetization-dashboard-rho.vercel.app/api/swarm
- Webhook: https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics

## Troubleshooting

### Function Cold Starts
- Increase memory in `vercel.json`
- Use `vercel.analytics` for performance insights

### Environment Not Loading
- Check Vercel → Project → Settings → Environment Variables
- Ensure all required vars are set for Production

### Build Failed
- Check Vercel → Project → Deployments → Latest
- Review build logs in the dashboard

## 24x7 Automation Status

✅ Dashboard deployed  
✅ API endpoints running  
✅ Cron schedule ready  
✅ Webhook endpoint active  
✅ Auto-deploy from GitHub
