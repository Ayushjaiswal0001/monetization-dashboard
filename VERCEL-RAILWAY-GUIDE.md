# Vercel to Railway Migration Guide

## Why Railway Over Vercel?

1. **Reliable Cron Scheduling**: Vercel's cron has had reliability issues; Railway provides consistent scheduling
2. **No Build Conflicts**: Railway doesn't have the `functions` + `builds` property conflict
3. **Better Environment Management**: Railway's variable system is simpler
4. **Free PostgreSQL**: Railway includes free PostgreSQL (optional)
5. **Same GitHub Integration**: Works identically with your existing setup

## Option A: Deploy to Railway (Recommended)

### Step 1: Install Railway CLI

```bash
npm install -g railway
```

### Step 2: Login to Railway

```bash
railway login
# Use: ayushbhai9336@gmail.com
```

### Step 3: Deploy the Dashboard

```bash
cd D:/monetization-dashboard
railway init
railway up
```

### Step 4: Set Environment Variables

Run the deployment script:
```bash
npm run deploy:railway
```

Or manually set each variable in Railway Dashboard:
1. Go to https://railway.app
2. Select your project
3. Go to "Variables" tab
4. Add each variable from your `.env` file

**Required Variables:**
- `NEXT_PUBLIC_API_URL` = `https://your-project.up.railway.app`
- `AGENT_REACH_API_KEY` = `[set in deployment secrets]`
- `YOUTUBE_API_KEY` = `[set in deployment secrets]`
- `YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS` = `UC4OCY0qDwQqFnSCZw12sKxA`
- `YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER` = `UCr8jSmLa_o2BwNh8HuyZHAQ`
- `YOUTUBE_CHANNEL_ID_NEXUSNODE` = `UCx9O8VivWkiEylDjs5_Zzag`
- `INSTAGRAM_ACCESS_TOKEN` = (your token)
- `INSTAGRAM_BUSINESS_ACCOUNT_ID` = `17841434645075237`
- `WEBHOOK_SECRET` = `83a12450c08a75c11e0ceb9eade862b07c7e7da1cd81a72c0fc7278091e1c612`
- `DATABASE_URL` = (from Upstash or Neon)
- `REDIS_URL` = `https://outgoing-anteater-198675.upstash.io`
- `ANALYTICS_WEBHOOK_URL` = `https://your-project.up.railway.app/api/webhooks/analytics`

### Step 5: Verify Deployment

1. Dashboard URL: `https://your-project.up.railway.app`
2. API: `https://your-project.up.railway.app/api/swarm`
3. Check "Deployments" tab for logs

## Option B: Render.com Deployment

### Step 1: Create Render Account
1. Go to https://render.com
2. Sign up with: ayushbhai9336@gmail.com

### Step 2: Create Web Service
1. Click "New" → "Web Service"
2. Connect your GitHub repository
3. Build Command: `npm run build`
4. Start Command: `npm start`
5. Set `PORT` environment variable to `3002`
6. Add all environment variables
7. Click "Create Web Service"

### Step 3: Add Cron Jobs (Render Cron)
1. Go to your service → "Cron Jobs"
2. Add these jobs:

| Name | URL | Schedule |
|------|-----|----------|
| Schedule | `https://your-service.onrender.com/api/cron/schedule` | `*/30 * * * *` |
| Analytics | `https://your-service.onrender.com/api/cron/analytics` | `0 * * * *` |
| Viral | `https://your-service.onrender.com/api/cron/viral` | `0 */2 * * *` |
| Weekly | `https://your-service.onrender.com/api/cron/weekly` | `0 6 * * 0` |

## Option C: Self-Hosted (DigitalOcean)

### Step 1: Create Droplet
1. Go to https://cloud.digitalocean.com
2. Create Droplet → $5/month plan
3. Choose Ubuntu 22.04

### Step 2: SSH and Setup
```bash
ssh root@your-droplet-ip

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
apt-get install -y nodejs nginx pm2 git

# Clone repository
git clone your-repo-url
cd monetization-dashboard

# Install dependencies
npm install

# Build
npm run build

# Set .env file
nano .env  # Paste your environment variables

# Start with PM2
pm2 start ecosystem.config.js --env production
pm2 startup
pm2 save
```

### Step 3: Configure Nginx
```bash
nano /etc/nginx/sites-available/monetization-dashboard
```

Add:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable:
```bash
ln -s /etc/nginx/sites-available/monetization-dashboard /etc/nginx/sites-enabled/
nginx -t
systemctl restart nginx
```

### Step 4: Setup Cron
```bash
crontab -e
```

Add:
```
*/30 * * * * curl -X POST https://your-domain.com/api/cron/schedule
0 * * * * curl -X POST https://your-domain.com/api/cron/analytics
0 */2 * * * curl -X POST https://your-domain.com/api/cron/viral
0 6 * * 0 curl -X POST https://your-domain.com/api/cron/weekly
```

## Environment Variables Quick Reference

### YouTube API
```
YOUTUBE_API_KEY=[set in deployment secrets]
```

### Instagram API
```
INSTAGRAM_ACCESS_TOKEN=[set in deployment secrets]
INSTAGRAM_BUSINESS_ACCOUNT_ID=17841434645075237
INSTAGRAM_CLIENT_ID=1032499159221710
INSTAGRAM_CLIENT_SECRET=2181e944de7e764621751b3439b77fbb
```

### Security & Analytics
```
AGENT_REACH_API_KEY=[set in deployment secrets]
WEBHOOK_SECRET=[set in deployment secrets]
DATABASE_URL=[set in deployment secrets]
REDIS_URL=https://outgoing-anteater-198675.upstash.io
```

## Automated Deployment Scripts

The project includes deployment scripts:
- `npm run deploy:railway` - Deploys to Railway with env vars
- `scripts/deploy-railway.js` - Full deployment automation

## After Deployment

1. **Verify Endpoints:**
   - Dashboard: `https://your-domain.com`
   - API: `https://your-domain.com/api/swarm`
   - Health: `https://your-domain.com/api/health`

2. **Check Logs:**
   - Railway: Deploy → Logs tab
   - Render: Service → Logs
   - DigitalOcean: `pm2 logs`

3. **Monitor Cron Jobs:**
   - Ensure all 4 cron jobs are running
   - Check Railway/Render scheduler status

4. **Test Webhooks:**
   - Visit: `https://your-domain.com/api/webhooks/analytics`
   - Should return 200 OK

## Support

For issues:
- Railway: https://help.railway.app
- Render: https://dashboard.render.com/docs
- DigitalOcean: https://docs.digitalocean.com
