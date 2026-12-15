# Launch Instructions for Monetization Dashboard

## ⚠️ IMPORTANT: NOT YET DEPLOYED TO VERCEL

The local development environment is ready, but Vercel deployment needs to be completed.

### What's Ready Locally

1. **Dashboard Server** - Next.js dev server on port 3002
2. **Swarm API** - `/api/swarm` - Monitoring all 4 channels
3. **Agent-Reach API** - Content distribution system
4. **Webhook Endpoint** - `/api/webhooks/analytics` for real-time notifications

### Channels Configured

| Platform | Channel | ID | Notes |
|----------|---------|-----|-------|
| YouTube | NatkhatToons-n5 | UC4OCY0qDwQqFnSCZw12sKxA | Kids animation |
| YouTube | Academic Biohacker | UCr8jSmLa_o2BwNh8HuyZHAQ | Science content |
| YouTube | Nexus Node | UCx9O8VivWkiEylDjs5_Zzag | Tech tutorials |
| Instagram | clipnest7876 | 17841434645075237 | Business account |

### Automation Schedule

| Task | Interval | Script |
|------|----------|--------|
| Content Scheduling | Every 30 min | `scripts/auto-schedule.js` |
| Analytics Fetch | Hourly | `scripts/fetch-analytics.js` |
| Viral Discovery | Every 2 hours | `scripts/viral-discovery.js` |
| Weekly Planning | Sundays 6 AM | `scripts/weekly-planning.js` |

### To Start Everything Locally

Open **Windows PowerShell** (not as Administrator) and run:

```powershell
cd D:\monetization-dashboard
.\run-automation.bat
```

### Local Access

After starting, visit: http://localhost:3002

The dashboard will show:
- Real-time swarm metrics
- Channel performance
- Agent status
- Scheduled content

### To Deploy to Vercel for 24x7 Operation

```bash
# Install Vercel CLI
npm install -g vercel@latest

# Login with ayushbhai9336@gmail.com
vercel login

# Deploy to production
cd D:\monetization-dashboard
vercel --prod
```

### Environment Variables Required (Add in Vercel Dashboard)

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

### Post-Deployment URLs

- **Dashboard**: `https://monetization-dashboard-rho.vercel.app`
- **API**: `https://monetization-dashboard-rho.vercel.app/api/swarm`
- **Webhook**: `https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics`

### Files Created

- `start-automation.sh` - Bash startup script (Linux/Mac)
- `run-automation.bat` - Windows batch file
- `README-automation.md` - Automation documentation
- `LAUNCH-INFO.md` - This file
- `LIVE-STATUS.md` - Live status tracking
- `vercel.json` - Vercel configuration

### Build Verification

```bash
cd D:\monetization-dashboard
npm run build
```

Build output: **✓ Compiled successfully**

All API routes are valid TypeScript and pass compilation.
