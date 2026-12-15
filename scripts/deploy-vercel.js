#!/usr/bin/env node

/**
 * Vercel Deployment Script
 * Deploys the monetization dashboard to Vercel with proper configuration
 *
 * Usage: node scripts/deploy-vercel.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PROJECT_DIR = __dirname;
const ENV_FILE = path.join(require('path').dirname(PROJECT_DIR), '.env');

// Colors for output
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const NC = '\x1b[0m';

console.log(`${GREEN}===================================${NC}`);
console.log(`${GREEN}Monetization Dashboard - Deploy${NC}`);
console.log(`${GREEN}===================================${NC}\n`);

// Check if Vercel CLI is installed
function checkVercelCLI() {
  try {
    const version = execSync('vercel --version', { encoding: 'utf8' }).trim();
    console.log(`${GREEN}✓ Vercel CLI version: ${version}${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Vercel CLI not found${NC}`);
    console.log(`${YELLOW}Install with: npm install -g vercel@latest${NC}\n`);
    return false;
  }
}

// Check if logged in to Vercel
function checkVercelLogin() {
  try {
    const output = execSync('vercel whoami', { encoding: 'utf8' }).trim();
    console.log(`${GREEN}✓ Logged in as: ${output}${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Not logged in to Vercel${NC}`);
    console.log(`${YELLOW}Login with: vercel login${NC}\n`);
    return false;
  }
}

// Build the project
function buildProject() {
  console.log(`${YELLOW}[BUILD] Building project...${NC}`);
  try {
    execSync('npm run build', {
      cwd: path.dirname(PROJECT_DIR),
      stdio: 'inherit',
      encoding: 'utf8'
    });
    console.log(`${GREEN}✓ Build successful${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Build failed${NC}\n`);
    return false;
  }
}

// Deploy to Vercel
function deployToVercel() {
  console.log(`${YELLOW}[DEPLOY] Deploying to Vercel (production)...${NC}`);
  try {
    const output = execSync('vercel --prod --confirm', {
      cwd: path.dirname(PROJECT_DIR),
      encoding: 'utf8'
    });

    console.log(`${GREEN}✓ Deployment successful!${NC}\n`);
    console.log(`${GREEN}Deployment URL: https://monetization-dashboard-rho.vercel.app/${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Deployment failed${NC}`);
    console.log(`Error: ${error.message}\n`);
    return false;
  }
}

// Show post-deployment instructions
function showInstructions() {
  console.log(`${GREEN}===================================${NC}`);
  console.log(`${GREEN}Deployment Complete!${NC}`);
  console.log(`${GREEN}===================================${NC}\n`);

  console.log(`Environment Variables to add in Vercel Dashboard:`);
  console.log(`  Project → Settings → Environment Variables\n`);

  console.log(`Required Variables:`);
  console.log(`  NEXT_PUBLIC_API_URL=https://monetization-dashboard-rho.vercel.app/`);
  console.log(`  AGENT_REACH_API_KEY=[set in deployment secrets]`);
  console.log(`  YOUTUBE_API_KEY=[set in deployment secrets]`);
  console.log(`  YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS=UC4OCY0qDwQqFnSCZw12sKxA`);
  console.log(`  YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER=UCr8jSmLa_o2BwNh8HuyZHAQ`);
  console.log(`  YOUTUBE_CHANNEL_ID_NEXUSNODE=UCx9O8VivWkiEylDjs5_Zzag`);
  console.log(`  INSTAGRAM_ACCESS_TOKEN=<your_token>`);
  console.log(`  WEBHOOK_SECRET=[set in deployment secrets]`);
  console.log(`  DATABASE_URL=<your_neon_db_url>`);
  console.log(`  REDIS_URL=https://outgoing-anteater-198675.upstash.io`);
  console.log(`  ANALYTICS_WEBHOOK_URL=https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics\n`);

  console.log(`${YELLOW}24x7 Automation will start automatically once env vars are set${NC}\n`);
  console.log(`Cron Schedule:`);
  console.log(`  */30 * * * *  - /api/cron/schedule (every 30 min)`);
  console.log(`  0 * * * *    - /api/cron/analytics (hourly)`);
  console.log(`  0 */2 * * *  - /api/cron/viral (every 2 hours)`);
  console.log(`  0 6 * * 0    - /api/cron/weekly (Sundays 6 AM)\n`);

  console.log(`Visit: https://monetization-dashboard-rho.vercel.app/\n`);
}

// Main execution
async function main() {
  // Check prerequisites
  if (!checkVercelCLI()) process.exit(1);
  if (!checkVercelLogin()) process.exit(1);

  // Build
  if (!buildProject()) process.exit(1);

  // Deploy
  if (!deployToVercel()) process.exit(1);

  // Show instructions
  showInstructions();
}

main().catch(error => {
  console.error(`${RED}Error: ${error.message}${NC}`);
  process.exit(1);
});
