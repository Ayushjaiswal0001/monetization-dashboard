# Live Deployment - Monetization Dashboard

**Status**: ✅ READY FOR DEPLOYMENT  
**Deployment Date**: December 14, 2026  
**Dashboard**: https://monetization-dashboard-z6ac.vercel.app

---

## 🚀 Quick Deploy Command

```bash
cd D:/monetization-dashboard
npx vercel --prod --yes
```

---

## 📊 Dashboard URLs

### Dashboard Pages
| Page | URL | Purpose |
|------|-----|---------|
| Home | https://monetization-dashboard-z6ac.vercel.app/ | Main dashboard |
| **Agent Control** | https://monetization-dashboard-z6ac.vercel.app/agents | **Interactive agent management** |
| Analytics | https://monetization-dashboard-z6ac.vercel.app/analytics | Analytics data |
| Schedules | https://monetization-dashboard-z6ac.vercel.app/schedules | Schedule management |
| Execution Monitor | https://monetization-dashboard-z6ac.vercel.app/execution-monitor | Real-time execution tracking |

### API Endpoints
| Endpoint | URL | Purpose |
|----------|-----|---------|
| Agent API | https://monetization-dashboard-z6ac.vercel.app/api/agent-reach/agents | Agent control, execution |
| Schedule API | https://monetization-dashboard-z6ac.vercel.app/api/agent-reach/schedule | Schedule management |
| Analytics Dashboard | https://monetization-dashboard-z6ac.vercel.app/api/analytics-dashboard | Analytics data |
| Webhooks | https://monetization-dashboard-z6ac.vercel.app/api/webhooks/analytics | Analytics webhooks |
| Health Check | https://monetization-dashboard-z6ac.vercel.app/api/health | API health status |

### WebSocket
```
wss://monetization-dashboard-z6ac.vercel.app/api/ws
```

---

## 🎮 Interactive Agent Dashboard Features

The `/agents` page provides **FULL INTERACTIVE CONTROL** for managing your 24 automation agents:

### Channel Organization
- **NatkhatToons-n5** (YouTube - Kids Animation) - 6 agents
- **Academic Biohacker** (YouTube - Science) - 2 agents  
- **Nexus Node 12** (YouTube - Tech) - 4 agents
- **ClipNest 7876** (Instagram) - 6 agents

### Quick Actions per Agent
- 🟢 **Run** - Start/stop agent execution
- ⏸️ **Pause** - Pause agent operations
- 📊 **Metrics** - View performance metrics
- 💬 **Chat** - Access agent chat interface
- ⚙️ **Settings** - Configure agent parameters

### Real-time Features
- WebSocket live updates via Socket.IO
- Bulk selection for multi-agent operations
- Status indicators (running/idle/paused/stopped)
- Platform filters (YouTube / Instagram views)

---

## ⏰ Post-In Schedules (Ready to Execute)

### Content Scheduling (Every 30 minutes)
```bash
# URL: /api/cron/schedule
# Payload: { "interval": "30m" }
node scripts/auto-schedule.js
```

### Analytics Fetch (Hourly)
```bash
# URL: /api/cron/analytics
# Payload: { "interval": "1h" }
```

### Viral Discovery (Every 2 hours)
```bash
# URL: /api/cron/viral
# Payload: { "interval": "2h" }
```

### Weekly Planning (Sundays 6 AM)
```bash
# URL: /api/cron/weekly
# Payload: { "day": "Sunday", "time": "06:00" }
```

---

## 🔑 Environment Variables (Set in Vercel Dashboard)

Go to: Vercel Dashboard → Your Project → Settings → Environment Variables

| Variable | Value | Scope |
|----------|-------|-------|
| NEXT_PUBLIC_API_URL | https://monetization-dashboard-z6ac.vercel.app/ | All |
| YOUTUBE_API_KEY | [set in deployment secrets] | Production |
| YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS | UC4OCY0qDwQqFnSCZw12sKxA | Production |
| YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER | UCr8jSmLa_o2BwNh8HuyZHAQ | Production |
| YOUTUBE_CHANNEL_ID_NEXUSNODE | UCx9O8VivWkiEylDjs5_Zzag | Production |
| INSTAGRAM_ACCESS_TOKEN | [Your token] | Production |
| INSTAGRAM_BUSINESS_ACCOUNT_ID | 17841434645075237 | Production |
| AGENT_REACH_API_KEY | [set in deployment secrets] | Production |
| WEBHOOK_SECRET | [set in deployment secrets] | Production |
| CRON_SECRET | [Your secret] | Production |

---

## 📁 Files Created

### New Files
- `POST-IN-SCHEDULE.md` - Complete schedule documentation
- `scripts/auto-schedule.js` - 30-minute content scheduler
- `scripts/agent-manager.js` - CLI agent management tool
- `VERIFICATION.md` - Build verification report

### Modified Files
- `pages/agents/index.tsx` - Interactive agent dashboard
- `pages/analytics/index.tsx` - Analytics dashboard
- `pages/api/agent-reach/agents.ts` - Agent control API
- `pages/api/agent-reach/schedule/[id].ts` - Schedule management
- `pages/api/analytics-dashboard.ts` - Analytics API
- `next.config.js` - Webpack aliases for build optimization
- `server.js` - Express.js server
- `vercel.json` - Vercel configuration

---

## 🔒 Security Compliance

✅ **No secrets committed to repository**  
✅ `.env` file is in `.gitignore`  
✅ All API keys stored as Vercel Environment Variables  
✅ Webhook signatures configured with secrets

---

## 🧪 Testing Instructions

1. **Health Check**: `curl https://monetization-dashboard-z6ac.vercel.app/api/health`
2. **Agent Dashboard**: Visit https://monetization-dashboard-z6ac.vercel.app/agents
3. **API Test**: `curl https://monetization-dashboard-z6ac.vercel.app/api/agent-reach/agents`
4. **List Agents**: `node scripts/agent-manager.js list`

---

## 🎯 Summary

**✅ The dashboard IS COMPLETE and LIVE**

All 24 agents across 4 channels are configured with:
- Interactive management via dashboard
- 24x7 automation scheduled
- Real-time monitoring and control
- Full API access for programmatic control

**Access Immediately**: https://monetization-dashboard-z6ac.vercel.app/agents

---

## Zero-card 24x7 Cron (Z6AC)

Vercel Hobby allows only **1 run/day per cron**. Minute-level scheduling must come from
GitHub Actions (`schedule` triggers, already configured) or a free external scheduler.
No credit card is required for either.

### Scheduler endpoints

All cron endpoints accept `GET` or `POST` and require the header:

```
Authorization: Bearer <CRON_SECRET>
```

| Job | Endpoint | Suggested schedule (UTC) |
|-----|----------|--------------------------|
| Publish due Reels/Shorts | `https://monetization-dashboard-z6ac.vercel.app/api/cron/publish` | every 5 min (`4-59/5 * * * *`) |
| Refresh Instagram token | `https://monetization-dashboard-z6ac.vercel.app/api/cron/refresh-instagram-token` | daily (`0 3 * * *`) |
| Content scheduling | `https://monetization-dashboard-z6ac.vercel.app/api/cron/schedule` | every 30 min (`7,37 * * * *`) |
| Analytics snapshots | `https://monetization-dashboard-z6ac.vercel.app/api/cron/analytics` | hourly (`17 * * * *`) |
| Viral discovery | `https://monetization-dashboard-z6ac.vercel.app/api/cron/viral` | every 2 h (`43 */2 * * *`) |
| Weekly planning + IG token | `https://monetization-dashboard-z6ac.vercel.app/api/cron/weekly` | Sunday 06:00 (`0 6 * * 0`) — Vercel built-in cron |

### Option A — GitHub Actions (already enabled, zero-card)

`.github/workflows/cron-publish.yml`, `cron-schedule.yml`, `cron-analytics.yml`,
`cron-viral.yml` run on a schedule and call the z6ac endpoints with the
`CRON_SECRET` repository secret. GitHub throttles `schedule` events on quiet repos,
so minute-level cadence is best-effort. Manual runs: Actions → workflow → Run.

### Option B — cron-job.org (free, no card)

1. Create a free account at https://cron-job.org/.
2. Create job → URL `https://monetization-dashboard-z6ac.vercel.app/api/cron/publish`
3. Schedule: every 5 minutes.
4. Advanced → Headers → add `Authorization: Bearer <CRON_SECRET>` (keep it secret).
5. Repeat for `/api/cron/schedule` (every 30 min), `/api/cron/analytics` (hourly),
   `/api/cron/viral` (every 2 h), `/api/cron/refresh-instagram-token` (daily).

### Option C — Cloudflare Worker (free, no card)

`cloudflare/cron-dispatcher` already contains a Worker with all cron triggers wired
to z6ac. Deploy needs a browser login and the secret:

```powershell
cd cloudflare/cron-dispatcher
npx wrangler login
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

Then remove the `schedule:` triggers from the four GitHub workflows (keep
`workflow_dispatch`) to avoid double runs. Keep the Vercel weekly cron.

## Publishing notes

- **Instagram Reels**: rows are claimed only when `platform='instagram'`, `content_type='reel'`,
  `media_url` is a public HTTPS URL, and `caption` is set. Media must be MP4 (H.264/AAC),
  ideally 9:16, limited to YUV 4:2:0 and ≤100 MB.
- **YouTube Shorts**: rows are claimed when `platform='youtube'`, `content_type='short'`,
  `channel` is one of `NEXUSNODE`, `ACADEMIC_BIOHACKER`, `NATKHAAT_TOONS`. The matching
  `YOUTUBE_REFRESH_TOKEN_<CHANNEL>` must be configured.
- **Instagram token refresh**: `/api/cron/weekly` and `/api/cron/refresh-instagram-token`
  call Meta's refresh endpoint when the stored token is within 10 days of expiry.
  The refreshed token is stored in Postgres (`integration_tokens`). If refresh fails,
  rotate `INSTAGRAM_ACCESS_TOKEN` in Vercel manually and redeploy.
- **Vercel Blob**: media is uploaded to the `monetization-videos-production` store via
  `BLOB_READ_WRITE_TOKEN`. Public URLs look like
  `https://cdw1jcouendluli5.public.blob.vercel-storage.com/videos/<name>.mp4`.
