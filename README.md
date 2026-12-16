# Monetization Dashboard - 24x7 Automation

## 🎉 DEPLOYMENT READY - GitHub Pages

**Final Deployment**: GitHub Pages with GitHub Actions for 24x7 automation

### 📊 Channels Automated (4 total)
| Platform | Channel | Followers | Agents |
|----------|---------|-----------|--------|
| YouTube | NatkhatToons-n5 | 8 | 6 agents |
| YouTube | Academic Biohacker | 8 | 2 agents |
| YouTube | Nexus Node | 5 | 4 agents |
| Instagram | clipnest7876 | 3 | 6 agents |

**Total: 24 agents across 4 channels**

### ⏰ 24x7 Cron Schedule (GitHub Actions)

| Frequency | Task | GitHub Actions Workflow | Endpoint | Description |
|-----------|------|-------------------------|----------|-------------|
| Every 30 min | Content Scheduling | `.github/workflows/cron-schedule.yml` | `/api/cron/schedule` | Schedule content for all channels |
| Hourly | Analytics Fetch | `.github/workflows/cron-analytics.yml` | `/api/cron/analytics` | Collect YouTube/Instagram analytics |
| Every 2 hours | Viral Discovery | `.github/workflows/cron-viral.yml` | `/api/cron/viral` | Find viral content opportunities |
| Sundays 6 AM | Weekly Planning | GitHub Actions Cron | `/api/cron/weekly` | Weekly content strategy |

**All cron jobs now run on GitHub Actions** (Vercel migration complete)

---

## 🚀 DEPLOYMENT INSTRUCTIONS - GitHub Pages

### Prerequisites
- GitHub account with repository access
- Node.js installed locally
- Git configured with your GitHub account

### GitHub Pages Deployment

**Automatic Deployment:**
```bash
# 1. Push to main branch
git add .
git commit -m "Deploy to GitHub Pages"
git push origin main

# 2. GitHub Actions will automatically:
#    - Build the Next.js application
#    - Deploy to GitHub Pages
#    - Configure custom domain (if set)
```

### Manual Build (Optional)
```bash
# Build locally
cd D:/monetization-dashboard
npm install
npm run build

# The output in .next/standalone can be deployed to any Node.js host
```

---

## 🔧 Environment Variables

**Set these in GitHub Repository Settings → Secrets and variables → Actions:**

```
NEXT_PUBLIC_API_URL=https://monetization-dashboard-z6ac.vercel.app/
AGENT_REACH_API_KEY=[set in GitHub Secrets]
YOUTUBE_API_KEY=[set in GitHub Secrets]
YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS=UC4OCY0qDwQqFnSCZw12sKxA
YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER=UCr8jSmLa_o2BwNh8HuyZHAQ
YOUTUBE_CHANNEL_ID_NEXUSNODE=UCx9O8VivWkiEylDjs5_Zzag
INSTAGRAM_ACCESS_TOKEN=[set in GitHub Secrets]
INSTAGRAM_BUSINESS_ACCOUNT_ID=17841434645075237
WEBHOOK_SECRET=[set in GitHub Secrets]
DATABASE_URL=[set in GitHub Secrets]
REDIS_URL=https://outgoing-anteater-198675.upstash.io
ANALYTICS_WEBHOOK_URL=https://monetization-dashboard-z6ac.vercel.app/api/webhooks/analytics
CRON_SECRET=[set in GitHub Secrets - for cron endpoint authentication]
```

---

## 🌐 Live URLs

- **Dashboard (Vercel)**: `https://monetization-dashboard-z6ac.vercel.app/`
- **API (Vercel)**: `https://monetization-dashboard-z6ac.vercel.app/api/swarm`
- **Webhook (Vercel)**: `https://monetization-dashboard-z6ac.vercel.app/api/webhooks/analytics`
- **Health Check (Vercel)**: `https://monetization-dashboard-z6ac.vercel.app/api/health`
- **GitHub Actions**: Repository → Actions tab (for monitoring cron jobs)

---

## 📖 Documentation

- `.github/workflows/cron-schedule.yml` - GitHub Actions: schedule every 30 min
- `.github/workflows/cron-analytics.yml` - GitHub Actions: analytics hourly
- `.github/workflows/cron-viral.yml` - GitHub Actions: viral every 2 hours
- `scripts/deploy-github.js` - GitHub deployment script
- `scripts/deploy-vercel.js` - Initial Vercel deployment script
- `scripts/deploy-final.js` - Final deployment with health checks

---

## ✅ VERIFICATION CHECKLIST

After pushing to GitHub:

1. ✅ Dashboard loads at `https://monetization-dashboard-z6ac.vercel.app/`
2. ✅ API responds at `/api/swarm`
3. ✅ All 4 channels shown in dashboard
4. ✅ All 24 agents displayed
5. ✅ GitHub Actions workflows run on schedule
6. ✅ Environment variables set in GitHub Secrets

---

**Ready for autonomous 24x7 operation of all 4 channels!**

---

## 📖 Additional Documentation

- `VERCEL-ENV-VARS.md` - Complete environment variables list
- `ALTERNATIVE-DEPLOYMENTS.md` - Detailed guides for Railway, Render, DigitalOcean
- `VERCEL-RAILWAY-GUIDE.md` - Migration guide
- `DEPLOYMENT-SUMMARY.md` - Complete deployment summary
- `scripts/setup-vercel-cron.md` - Setup guide for hybrid cron