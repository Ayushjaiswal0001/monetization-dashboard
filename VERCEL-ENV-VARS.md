# Environment Variables Configuration

## Required Environment Variables

### API Authentication (Required)
| Variable | Description | Default Value | Notes |
|----------|-------------|---------------|-------|
| `CRON_SECRET` | [set in deployment secrets] | - | **Must be set in GitHub Secrets or Vercel Environment Variables** |
| `AGENT_REACH_API_KEY` | [set in deployment secrets] | `[set in deployment secrets]` | Fallback provided for development |

### API Configuration (Required)
| Variable | Description | Default Value | Notes |
|----------|-------------|---------------|-------|
| `NEXT_PUBLIC_API_URL` | Base URL for all API calls | `https://monetization-dashboard-rho.vercel.app/` | Update if deploying to different URL |

### YouTube API Configuration (Optional - for real API calls)
| Variable | Description | Notes |
|----------|-------------|-------|
| `YOUTUBE_API_KEY` | [set in deployment secrets] | Set in GitHub Secrets |
| `YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS` | Channel ID for NatkhatToons-n5 | `UC4OCY0qDwQqFnSCZw12sKxA` |
| `YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER` | Channel ID for Academic Biohacker | `UCr8jSmLa_o2BwNh8HuyZHAQ` |
| `YOUTUBE_CHANNEL_ID_NEXUSNODE` | Channel ID for Nexus Node | `UCx9O8VivWkiEylDjs5_Zzag` |

### Instagram API Configuration (Optional - for real API calls)
| Variable | Description | Notes |
|----------|-------------|-------|
| `INSTAGRAM_ACCESS_TOKEN` | [set in deployment secrets] | Set in GitHub Secrets |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | Instagram business account ID | `17841434645075237` |

### Database & Cache (Optional)
| Variable | Description | Default Value | Notes |
|----------|-------------|---------------|-------|
| `REDIS_URL` | Redis cache connection URL | `https://outgoing-anteater-198675.upstash.io` | For session storage and caching |
| `DATABASE_URL` | [set in deployment secrets] | - | Set in GitHub Secrets if using database |

### Webhooks
| Variable | Description | Default Value | Notes |
|----------|-------------|---------------|-------|
| `WEBHOOK_SECRET` | [set in deployment secrets] | - | Set in GitHub Secrets |
| `ANALYTICS_WEBHOOK_URL` | Analytics webhook endpoint | `https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics` | |

## Setting Up Environment Variables

### Option 1: Vercel Dashboard
1. Go to your project on Vercel
2. Navigate to **Settings** → **Environment Variables**
3. Add the required variables:
   - `CRON_SECRET` = (generate a secure random string)
   - `AGENT_REACH_API_KEY` = `[set in deployment secrets]`
   - `NEXT_PUBLIC_API_URL` = `https://monetization-dashboard-rho.vercel.app/`

### Option 2: GitHub Actions Secrets
1. Go to your repository on GitHub
2. Navigate to **Settings** → **Secrets and variables** → **Actions** → **New repository secret**
3. Add secrets:
   - `CRON_SECRET` = (generate a secure random string)
   - `AGENT_REACH_API_KEY` = `[set in deployment secrets]`

### Option 3: Local Development
Create a `.env.local` file in the project root:
```bash
# Required
CRON_SECRET=[set in deployment secrets]
AGENT_REACH_API_KEY=[set in deployment secrets]
NEXT_PUBLIC_API_URL=http://localhost:3001

# Optional - for real API calls
YOUTUBE_API_KEY=[set in deployment secrets]
REDIS_URL=your-redis-url
```

**⚠️ SECURITY WARNING**: Never commit `.env` or `.env.local` files to version control. They are already in `.gitignore`.

## Cron Endpoint Authentication

All `/api/cron/*` endpoints require the `CRON_SECRET` to be passed as a Bearer token in the Authorization header:

```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/cron/schedule \
  -H "Authorization: Bearer YOUR_CRON_SECRET" \
  -H "Content-Type: application/json"
```

## Agent Control Authentication

All `/api/agent-reach/*` endpoints require the `AGENT_REACH_API_KEY` to be passed as a Bearer token:

```bash
curl -X POST https://monetization-dashboard-rho.vercel.app/api/agent-reach/agents/yt-plan \
  -H "Authorization: Bearer YOUR_AGENT_REACH_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action": "execute"}'
```

## Dashboard Agent Management

The dashboard at `/agents` provides a web interface for managing all 24 agents:

1. **View Agents**: Navigate to `/agents` to see all agents grouped by channel
2. **Execute Agent**: Click "Run" on any agent to execute it immediately
3. **Pause/Resume**: Use toggle buttons to pause or resume agents
4. **View Details**: Click "View Details" to see full agent controls and history
5. **Bulk Actions**: Select multiple agents for bulk operations

## Channels & Agents Summary

| Channel | Platform | Agent Count | Agent IDs |
|---------|----------|-------------|-----------|
| NatkhatToons-n5 | YouTube | 10 | yt-plan, yt-script, yt-viral, yt-shorts, yt-audit, yt-package, yt-retention, yt-chapters, yt-seo, yt-comment, yt-edit |
| Academic Biohacker | YouTube | 2 | biohacker-plan, biohacker-script |
| Nexus Node 12 | YouTube | 4 | nexus-plan, nexus-script, nexus-viral, nexus-shorts |
| clipnest7876 | Instagram | 6 | ig-audit, ig-reel, ig-caption, ig-story, ig-carousel, ig-viral, ig-plan |

**Total: 24 agents**

## GitHub Actions Workflow Variables

The following workflow files use these secrets:
- `.github/workflows/cron-schedule.yml` - Uses `CRON_SECRET`
- `.github/workflows/cron-analytics.yml` - Uses `CRON_SECRET`
- `.github/workflows/cron-viral.yml` - Uses `CRON_SECRET`

All workflows also use `NEXT_PUBLIC_API_URL` to determine the deployment URL.
