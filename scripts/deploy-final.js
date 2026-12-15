#!/usr/bin/env node

/**
 * FINAL DEPLOYMENT SCRIPT
 * Run this after logging into Vercel
 *
 * Prerequisite: Run 'vercel login' first
 * Account: ayushbhai9336@gmail.com
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PROJECT_DIR = __dirname.replace('/scripts', '');
const DEPLOYED_URL = 'https://monetization-dashboard-rho.vercel.app/';

// Colors
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const NC = '\x1b[0m';

console.log('\n========================================');
console.log(`${GREEN}  MONETIZATION DASHBOARD - FINAL DEPLOY${NC}`);
console.log('========================================\n');

// Step 1: Verify prerequisites
console.log(`${YELLOW}[1/5] Verifying prerequisites...${NC}`);

try {
  const vercelVersion = execSync('vercel --version', { encoding: 'utf8' }).trim();
  console.log(`   ✓ Vercel CLI: ${vercelVersion}`);
} catch (e) {
  console.log(`   ${RED}✗ Vercel CLI not found${NC}`);
  console.log(`   Run: npm install -g vercel`);
  process.exit(1);
}

try {
  const user = execSync('vercel whoami', { encoding: 'utf8' }).trim();
  console.log(`   ✓ Logged in as: ${user}`);
} catch (e) {
  console.log(`   ${RED}✗ Not logged in to Vercel${NC}`);
  console.log(`   Run: vercel login`);
  console.log(`   Account: ayushbhai9336@gmail.com`);
  process.exit(1);
}

// Step 2: Verify build exists
console.log(`\n${YELLOW}[2/5] Verifying build artifacts...${NC}`);
if (fs.existsSync(path.join(PROJECT_DIR, '.next'))) {
  console.log('   ✓ Build artifacts exist');
} else {
  console.log('   Building project...');
  execSync('npm run build', { cwd: PROJECT_DIR, stdio: 'inherit' });
}

// Step 3: Deploy to Vercel
console.log(`\n${YELLOW}[3/5] Deploying to Vercel (production)...${NC}`);
console.log(`   This may take 1-2 minutes...\n`);

try {
  const output = execSync('vercel --prod --force', {
    cwd: PROJECT_DIR,
    encoding: 'utf8',
    stdio: 'pipe'
  });
  console.log(`   ✓ Deployment sent to Vercel`);
} catch (e) {
  console.log(`   ${RED}✗ Deployment failed${NC}`);
  console.log(`   Error: ${e.message}`);
  process.exit(1);
}

// Step 4: Verify deployment
console.log(`\n${YELLOW}[4/5] Verifying deployment...${NC}`);
console.log(`   Waiting for deployment to complete...\n`);

let attempts = 0;
const maxAttempts = 30;
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function checkHealth() {
  const fetch = (await import('node-fetch')).default;
  try {
    const res = await fetch(`${DEPLOYED_URL}/api/health`);
    if (res.ok) return true;
  } catch (e) {}
  return false;
}

async function waitForHealth() {
  while (attempts < maxAttempts) {
    attempts++;
    if (await checkHealth()) return true;
    await delay(5000);
    process.stdout.write('.');
  }
  return false;
}

waitForHealth().then(healthy => {
  if (healthy) {
    console.log(`\n   ✓ Health check passed!`);
  } else {
    console.log(`\n   ${YELLOW}⚠ Health check not yet available${NC}`);
    console.log(`   The deployment may still be initializing.`);
  }

  // Step 5: Show next steps
  console.log(`\n${YELLOW}[5/5] Post-deployment configuration${NC}`);
  console.log(`\n${GREEN}Next steps:${NC}\n`);

  console.log(`1. Set Environment Variables in Vercel Dashboard:`);
  console.log(`   URL: ${DEPLOYED_URL}/settings/environment-variables\n`);

  console.log(`   Required variables:`);
  console.log(`   - NEXT_PUBLIC_API_URL=${DEPLOYED_URL}`);
  console.log(`   - AGENT_REACH_API_KEY=[set in deployment secrets]`);
  console.log(`   - YOUTUBE_API_KEY=[set in deployment secrets]`);
  console.log(`   - YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS=UC4OCY0qDwQqFnSCZw12sKxA`);
  console.log(`   - YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER=UCr8jSmLa_o2BwNh8HuyZHAQ`);
  console.log(`   - YOUTUBE_CHANNEL_ID_NEXUSNODE=UCx9O8VivWkiEylDjs5_Zzag`);
  console.log(`   - INSTAGRAM_ACCESS_TOKEN=<from .env>`);
  console.log(`   - WEBHOOK_SECRET=[set in deployment secrets]`);
  console.log(`   - DATABASE_URL=<from .env>`);
  console.log(`   - REDIS_URL=https://outgoing-anteater-198675.upstash.io`);
  console.log(`   - ANALYTICS_WEBHOOK_URL=${DEPLOYED_URL}/api/webhooks/analytics\n`);

  console.log(`2. Verify Cron Jobs:`);
  console.log(`   URL: ${DEPLOYED_URL}/settings/functions/cron-jobs\n`);
  console.log(`   Schedule: */30 * * * *  -> /api/cron/schedule (every 30 min)`);
  console.log(`   Schedule: 0 * * * *    -> /api/cron/analytics (hourly)`);
  console.log(`   Schedule: 0 */2 * * *  -> /api/cron/viral (every 2 hours)`);
  console.log(`   Schedule: 0 6 * * 0    -> /api/cron/weekly (Sundays 6 AM)\n`);

  console.log(`3. Test Endpoints:`);
  console.log(`   curl ${DEPLOYED_URL}/api/health`);
  console.log(`   curl ${DEPLOYED_URL}/api/swarm`);
  console.log(`   curl ${DEPLOYED_URL}/api/agent-reach/agents\n`);

  console.log(`${GREEN}========================================${NC}`);
  console.log(`${GREEN}  DEPLOYMENT COMPLETE!${NC}`);
  console.log(`${GREEN}========================================${NC}\n`);

  process.exit(healthy ? 0 : 1);
});
