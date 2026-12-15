# Post-In Schedules for Monetization Dashboard

## 📊 Channel Configuration

### 1. NatkhatToons-n5 (YouTube - Kids Animation)
- **Channel ID**: UC4OCY0qDwQqFnSCZw12sKxA
- **Followers**: 8
- **Agents**: 11 agents
- **Platform**: YouTube (Kids Content)

**Agent List:**
| Agent ID | Type | Status |
|----------|------|--------|
| yt-plan | planner | online |
| yt-script | script | online |
| yt-viral | viral | online |
| yt-shorts | shorts | online |
| yt-audit | audit | online |
| yt-package | package | online |

---

### 2. Academic Biohacker (YouTube - Science Content)
- **Channel ID**: UCr8jSmLa_o2BwNh8HuyZHAQ
- **Followers**: 8
- **Agents**: 2 agents

**Agent List:**
| Agent ID | Type | Status |
|----------|------|--------|
| ab-plan | planner | online |
| ab-script | script | online |

---

### 3. Nexus Node 12 (YouTube - Tech Tutorials)
- **Channel ID**: UCx9O8VivWkiEylDjs5_Zzag
- **Followers**: 5
- **Agents**: 4 agents

**Agent List:**
| Agent ID | Type | Status |
|----------|------|--------|
| nx-plan | planner | online |
| nx-script | script | online |
| nx-viral | viral | online |
| nx-shorts | shorts | online |

---

### 4. ClipNest 7876 (Instagram - Business)
- **Channel ID**: 17841434645075237
- **Followers**: 3
- **Agents**: 7 agents

**Agent List:**
| Agent ID | Type | Status |
|----------|------|--------|
| ig-plan | planner | online |
| ig-caption | caption | online |
| ig-reel | reel | online |
| ig-audit | audit | online |
| ig-postiz | postiz | online |
| ig-buzz | buzz | online |

---

## ⏰ Cron Schedule (Run Locally or via GitHub Actions)

### Every 30 Minutes - Content Scheduling
```bash
# URL: /api/cron/schedule
# Payload: { "interval": "30m" }
node scripts/auto-schedule.js
```

### Hourly - Analytics Fetch
```bash
# URL: /api/cron/analytics
# Payload: { "interval": "1h" }
node scripts/fetch-analytics.js
```

### Every 2 Hours - Viral Discovery
```bash
# URL: /api/cron/viral
# Payload: { "interval": "2h" }
node scripts/viral-discovery.js
```

### Sundays 6 AM - Weekly Planning
```bash
# URL: /api/cron/weekly
# Payload: { "day": "Sunday", "time": "06:00" }
node scripts/weekly-planning.js
```

---

## 🚀 Deployment Commands

### Option 1: Vercel (Recommended)
```bash
vercel --prod --yes
```

### Option 2: Railway
```bash
railway up
```

### Option 3: Via GitHub Actions
Push any change to `main` branch - deployment triggers automatically.

---

## 🌐 Live URLs

- **Dashboard**: https://monetization-dashboard-rho.vercel.app
- **API**: https://monetization-dashboard-rho.vercel.app/api/swarm
- **Webhook**: https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics
- **Health Check**: https://monetization-dashboard-rho.vercel.app/api/health

---

## 🔑 Environment Variables (Set in Vercel Dashboard)

```
NEXT_PUBLIC_API_URL=https://monetization-dashboard-rho.vercel.app/
YOUTUBE_API_KEY=[set in deployment secrets]
YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS=UC4OCY0qDwQqFnSCZw12sKxA
YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER=UCr8jSmLa_o2BwNh8HuyZHAQ
YOUTUBE_CHANNEL_ID_NEXUSNODE=UCx9O8VivWkiEylDjs5_Zzag
INSTAGRAM_ACCESS_TOKEN=[from .env]
INSTAGRAM_BUSINESS_ACCOUNT_ID=17841434645075237
AGENT_REACH_API_KEY=[set in deployment secrets]
WEBHOOK_SECRET=[set in deployment secrets]
CRON_SECRET=[set in Vercel secrets]
```

---

## 📱 Dashboard Features (Interactive Control)

The interactive dashboard at `/agents` provides:

1. **Channel Grouping** - View agents by 4 channels
2. **Bulk Selection** - Select multiple agents with checkboxes
3. **Quick Actions** - Run, Pause, Metrics, Chat, Settings per agent
4. **Real-time Updates** - WebSocket connection via Socket.IO
5. **Status Indicators** - Running, Idle, Paused, Stopped states
6. **Platform Filters** - YouTube, Instagram, Cross-platform views

**Access**: https://monetization-dashboard-rho.vercel.app/agents
