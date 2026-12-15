# Daily Post-In Schedule Templates

**Generated**: December 14, 2026  
**Purpose**: Ready-to-execute schedules for 24x7 automation

---

## 📅 Hourly Schedule Template

```json
{
  "schedule_id": "hourly-content-{timestamp}",
  "interval": "1h",
  "timezone": "UTC",
  "channels": [
    {
      "channel_id": "natkhat-toons",
      "channel_name": "NatkhatToons-n5",
      "next_run": "2026-12-14T{time}:00:00Z",
      "agents_to_execute": ["yt-plan", "yt-script", "yt-viral"],
      "priority": "high"
    },
    {
      "channel_id": "academic-biohacker",
      "channel_name": "Academic Biohacker",
      "next_run": "2026-12-14T{time}:00:00Z",
      "agents_to_execute": ["ab-plan", "ab-script"],
      "priority": "medium"
    },
    {
      "channel_id": "nexusnode",
      "channel_name": "Nexus Node 12",
      "next_run": "2026-12-14T{time}:00:00Z",
      "agents_to_execute": ["nx-plan", "nx-script"],
      "priority": "low"
    },
    {
      "channel_id": "clipnest",
      "channel_name": "ClipNest 7876",
      "next_run": "2026-12-14T{time}:00:00Z",
      "agents_to_execute": ["ig-plan", "ig-caption"],
      "priority": "high"
    }
  ],
  "total_agents": 7,
  "estimated_duration": "30m"
}
```

---

## 📆 30-Minute Schedule Template

```json
{
  "schedule_id": "30min-content-{timestamp}",
  "interval": "30m",
  "timezone": "UTC",
  "channels": [
    {
      "channel_id": "natkhat-toons",
      "channel_name": "NatkhatToons-n5",
      "agents_to_execute": ["yt-viral", "yt-shorts"],
      "content_batch_size": 3
    },
    {
      "channel_id": "clipnest",
      "channel_name": "ClipNest 7876",
      "agents_to_execute": ["ig-reel", "ig-postiz"],
      "content_batch_size": 2
    }
  ],
  "total_agents": 4,
  "estimated_duration": "15m"
}
```

---

## 🌙 Nightly Bulk Schedule Template

```json
{
  "schedule_id": "nightly-bulk-{date}",
  "interval": "24h",
  "start_time": "20:00:00",
  "timezone": "UTC",
  "channels": [
    {
      "channel_id": "natkhat-toons",
      "channel_name": "NatkhatToons-n5",
      "mode": "bulk_schedule",
      "days_ahead": 7,
      "content_types": ["planner", "script", "package", "audit"],
      "agents_to_execute": ["yt-plan", "yt-script", "yt-package", "yt-audit"]
    },
    {
      "channel_id": "academic-biohacker",
      "channel_name": "Academic Biohacker",
      "mode": "bulk_schedule",
      "days_ahead": 7,
      "content_types": ["planner", "script"],
      "agents_to_execute": ["ab-plan", "ab-script"]
    },
    {
      "channel_id": "nexusnode",
      "channel_name": "Nexus Node 12",
      "mode": "bulk_schedule",
      "days_ahead": 7,
      "content_types": ["planner", "script", "viral", "shorts"],
      "agents_to_execute": ["nx-plan", "nx-script", "nx-viral", "nx-shorts"]
    },
    {
      "channel_id": "clipnest",
      "channel_name": "ClipNest 7876",
      "mode": "bulk_schedule",
      "days_ahead": 7,
      "content_types": ["planner", "caption", "reel", "audit", "postiz", "buzz"],
      "agents_to_execute": ["ig-plan", "ig-caption", "ig-reel", "ig-audit", "ig-postiz", "ig-buzz"]
    }
  ],
  "total_agents": 17,
  "content_items_per_channel": 7,
  "estimated_duration": "2h"
}
```

---

## 🎯 Ready-to-Curl Commands

### 1. Execute Hourly Schedule
```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/schedule \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_AGENT_REACH_API_KEY" \
  -d '{
    "schedule_id": "hourly-'$(date +%s)'",
    "action": "execute",
    "channels": ["natkhat-toons", "academic-biohacker", "nexusnode", "clipnest"],
    "mode": "standard"
  }'
```

### 2. Execute 30-Minute Schedule
```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/schedule \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_AGENT_REACH_API_KEY" \
  -d '{
    "schedule_id": "30min-'$(date +%s)'",
    "action": "execute",
    "channels": ["natkhat-toons", "clipnest"],
    "mode": "quick"
  }'
```

### 3. Execute Viral Discovery
```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/viral \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -d '{
    "task": "discover_viral_content",
    "platforms": ["youtube", "instagram"],
    "channels": ["natkhat-toons", "academic-biohacker", "nexusnode", "clipnest"],
    "limit": 10
  }'
```

### 4. Execute Analytics Fetch
```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/analytics \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -d '{
    "action": "fetch_all_channels",
    "channels": ["natkhat-toons", "academic-biohacker", "nexusnode", "clipnest"],
    "period": "24h"
  }'
```

### 5. Execute Weekly Planning
```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/weekly \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -d '{
    "task": "weekly_planning",
    "week_start": "'$(date -I)-0'"',
    "mode": "complete"
  }'
```

---

## ⌨️ CLI Commands (via agent-manager.js)

### List All Agents
```bash
node scripts/agent-manager.js list
```

### Check Agent Status
```bash
node scripts/agent-manager.js status
```

### Start Specific Channel
```bash
node scripts/agent-manager.js start natkhat-toons
```

### Stop Specific Channel
```bash
node scripts/agent-manager.js stop clipnest
```

### Restart Channel
```bash
node scripts/agent-manager.js restart academic-biohacker
```

---

## 🔄 GitHub Actions Cron Configuration

Add to `.github/workflows/cron-schedule.yml`:

```yaml
name: Cron Schedule

on:
  schedule:
    # Every 30 minutes
    - cron: '*/30 * * * *'
  workflow_dispatch:

jobs:
  schedule:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: node scripts/auto-schedule.js
        env:
          AGENT_REACH_API_KEY: ${{ secrets.AGENT_REACH_API_KEY }}
          CRON_SECRET: ${{ secrets.CRON_SECRET }}
```

### Hourly Analytics Cron
```yaml
# In .github/workflows/cron-analytics.yml
on:
  schedule:
    # Every hour
    - cron: '0 * * * *'
```

### 2-Hour Viral Cron
```yaml
# In .github/workflows/cron-viral.yml
on:
  schedule:
    # Every 2 hours
    - cron: '0 */2 * * *'
```

### Weekly Planning (Sunday 6 AM UTC)
```yaml
# Add to weekly workflow
on:
  schedule:
    # Sundays at 6 AM UTC
    - cron: '0 6 * * 0'
```

---

## 📊 Execution Tracking

All executions are logged and available via:

1. **Dashboard**: /execution-monitor
2. **API**: `/api/swarm` returns execution history
3. **Logs**: Check `/logs/agent-execution/` on server

### View Recent Executions
```bash
curl https://monetization-dashboard-rho.vercel.app/api/agent-reach/agents/executions \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"limit": 10}'
```

---

## 🚨 Emergency Stop/Start

### Stop All Agents
```bash
for channel in natkhat-toons academic-biohacker nexusnode clipnest; do
  node scripts/agent-manager.js stop $channel
done
```

### Start All Agents
```bash
for channel in natkhat-toons academic-biohacker nexusnode clipnest; do
  node scripts/agent-manager.js start $channel
done
```

---

## 📞 Support

- **Dashboard**: https://monetization-dashboard-rho.vercel.app/agents
- **Health Check**: https://monetization-dashboard-rho.vercel.app/api/health
- **Agent Manager**: `node scripts/agent-manager.js help`