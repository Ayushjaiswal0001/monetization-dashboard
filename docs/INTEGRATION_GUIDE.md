# Integration Guide for Swarm Monitoring Dashboard

## Overview

This document describes how to integrate all installed skills with the Ruflo swarm coordination system for parallel execution across YouTube (@NatkhatToons-n5) and Instagram (@clipnest7876) channels.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    SWARM MONITORING DASHBOARD                    │
│                              (Port 3002)                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌──────────┐│
│  │  Next.js    │  │   Express   │  │  WebSocket  │  │  API     ││
│  │  Dashboard  │  │   Server    │  │   Server    │  │ Routes   ││
│  │  (React)    │  │   (Port     │  │   (WS)      │  │          ││
│  │             │  │   3001)     │  │             │  │          ││
│  └─────────────┘  └─────────────┘  └─────────────┘  └──────────┘│
│           │                │                │              │    │
│           └────────────────┴────────────────┴──────────────┘    │
│                            │                                      │
│                    ┌───────▼───────┐                              │
│                    │  /api/swarm │                              │
│                    │  (Swarm API)│                              │
│                    └─────────────┘                              │
│                           │                                     │
│  ┌────────────────────────┼────────────────────────┐           │
│  │                        │                        │           │
│  │                ┌───────▼───────┐        ┌─────▼───────┐   │
│  │                │  /api/agent-  │        │  /api/agent-│   │
│  │                │  reach/schedule│       │  reach/     │   │
│  │                │               │        │  analytics  │   │
│  │                └───────┬───────┘        └─────┬───────┘   │
│  │                        │                        │           │
│  │              ┌─────────▼─────────┐  ┌──────────▼─────────┐ │
│  │              │  Agent-Reach Core │  │  Analytics Collector│ │
│  │              │  (Python/JS)      │  │  (Webhook Handler) │ │
│  │              └─────────┬─────────┘  └──────────┬─────────┘ │
│  │                        │                       │          │
│  └────────────────────────┼───────────────────────┘          │
│                           │                                    │
└───────────────────────────┼──────────────────────────────────┘
                            │
                   ┌────────▼────────┐
                   │   External      │
                   │   Channels      │
                   │                 │
                   │  YouTube API    │
                   │  Instagram API  │
                   │  Bilibili API   │
                   │  TikTok API     │
                   └─────────────────┘
```

## Agent Pool Configuration

### YouTube Agents (11 skills)
| Agent ID | Skill | Purpose | Status |
|----------|-------|---------|--------|
| yt-plan | yt-plan | Content planning and scheduling | online |
| yt-script | yt-script | Script writing with viral hooks | working |
| yt-viral | yt-viral | Viral content identification | online |
| yt-shorts | yt-shorts | Shorts content generation | working |
| yt-audit | yt-audit | Channel performance audit | online |
| yt-package | yt-package | Title/thumbnail optimization | working |
| yt-retention | yt-retention | Audience retention analysis | online |
| yt-chapters | yt-chapters | Auto-generate video chapters | working |
| yt-seo | yt-seo | SEO optimization and keyword research | online |
| yt-comment | yt-comment | Smart comment responses | working |
| yt-edit | yt-edit | Video editing assistant | online |

### Instagram Agents (11 skills)
| Agent ID | Skill | Purpose | Status |
|----------|-------|---------|--------|
| ig-audit | ig-audit | Instagram performance audit | running |
| ig-viral | ig-viral | Viral reel discovery | online |
| ig-reel | ig-reel | Reel script generation | working |
| ig-caption | ig-caption | Caption creation | working |
| ig-story | ig-story | Story sequence planning | online |
| ig-carousel | ig-carousel | Carousel post creation | working |
| ig-plan | ig-plan | Weekly content planning | online |
| ig-reply | ig-reply | Comment engagement management | working |
| ig-profile | ig-profile | Profile optimization | online |
| ig-comment | ig-comment | Generate authentic comments | working |
| ig-dm | ig-dm | Direct message campaigns | online |

### Cross-Platform Agents (2 skills)
| Agent ID | Skill | Purpose | Status |
|----------|-------|---------|--------|
| faceless-shorts | faceless-shorts | Narrated faceless video generation | running |
| dify-workflow | dify-workflow | Multi-agent workflow orchestration | online |

## API Endpoints

### Swarm API (`/api/swarm`)
- `GET` - Get current swarm state with all agents and channels
- `POST` - Agent control (spawn, start, stop, assign-task)
- `PUT` - Workflow execution and channel updates

### Agent-Reach Scheduling (`/api/agent-reach/schedule`)
- `GET` - List scheduled jobs
- `POST` - Create new scheduled job
- `DELETE` - Remove scheduled job

### Analytics (`/api/agent-reach/analytics`)
- `GET` - Get metrics (summary, retention, predictions, report)
- `POST` - Process webhook events
- `PUT` - Register webhook, set threshold, flush events

## Environment Variables

All credentials are sourced from `.env` file (never hardcoded):

```bash
# YouTube
YOUTUBE_API_KEY=your_youtube_api_key
YOUTUBE_CHANNEL_ID=your_channel_id

# Instagram
INSTAGRAM_ACCESS_TOKEN=your_access_token
INSTAGRAM_BUSINESS_ACCOUNT_ID=your_account_id

# Cross-platform
AGENT_REACH_API_KEY=your_agent_reach_api_key
WEBHOOK_SECRET=your_webhook_secret
SWARM_ENDPOINT=http://localhost:3002/api/swarm
```

## Ruflo Integration Points

### From Registry CID
Location: `v3/@claude-flow/cli/src/plugins/store/discovery.ts`

The Ruflo swarm coordination system integrates via:
1. **Hooks Integration**: Pre/post task coordination
2. **Memory Coordination**: Shared state across agents
3. **Load Balancing**: Dynamic task distribution
4. **Fault Tolerance**: Automatic retry and reassignment

## Execution Flow

1. **Content Planning**: yt-plan creates weekly content calendar
2. **Script Writing**: yt-script generates viral scripts with hooks
3. **SEO Optimization**: yt-seo optimizes titles, tags, descriptions
4. **Scheduling**: Agent-Reach schedules content across platforms
5. **Execution**: Content distributed via distribution engines
6. **Analytics**: Webhook events collected and analyzed
7. **Reporting**: Dashboard displays real-time metrics

## Security Considerations

✓ Never hardcode API keys
✓ Source credentials from `.env` at runtime
✓ Never commit `.env` files
✓ Use environment-specific configurations
✓ Validate webhook signatures
✓ Implement rate limiting per platform

## Running the Dashboard

### Option 1: Dashboard only (port 3002)
```bash
cd D:/monetization-dashboard
npm run dev
```

### Option 2: Full stack (Express server + Next.js)
```bash
npm run dashboard
```

### Option 3: Express server only (port 3001)
```bash
npm run server
```

## Troubleshooting

### Port 3000 in use
Change the port in `package.json`:
```json
"dev": "next dev -p 3002"
```

### Environment variables not loading
Ensure `.env` file exists and is not committed to git:
```bash
cp .env.example .env
# Edit .env with your credentials
```

### WebSocket connection issues
Check that server.js is running on port 3001:
```bash
curl http://localhost:3001/api/agents
```

## Next Steps

1. Obtain API keys for YouTube and Instagram
2. Configure webhook endpoints for real-time analytics
3. Set up automated content generation pipelines
4. Integrate Dify for advanced workflow orchestration
5. Enable cross-platform content repurposing