#!/usr/bin/env node

/**
 * Railway Deployment Script
 * Deploys the Monetization Dashboard to Railway with 24x7 cron automation
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CONFIG = {
  projectName: 'monetization-dashboard',
  region: 'iad', // US East (Virginia)
  envVars: [
    'NEXT_PUBLIC_API_URL',
    'AGENT_REACH_API_KEY',
    'YOUTUBE_API_KEY',
    'YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS',
    'YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER',
    'YOUTUBE_CHANNEL_ID_NEXUSNODE',
    'YOUTUBE_CHANNEL_ID',
    'INSTAGRAM_ACCESS_TOKEN',
    'INSTAGRAM_BUSINESS_ACCOUNT_ID',
    'INSTAGRAM_CLIENT_ID',
    'INSTAGRAM_CLIENT_SECRET',
    'WEBHOOK_SECRET',
    'DATABASE_URL',
    'REDIS_URL',
    'ANALYTICS_WEBHOOK_URL',
    'DEBUG_MODE',
    'LOG_LEVEL'
  ],
  cronJobs: [
    { path: '/api/cron/schedule', schedule: '*/30 * * * *', description: 'Content scheduling every 30 min' },
    { path: '/api/cron/analytics', schedule: '0 * * * *', description: 'Analytics collection hourly' },
    { path: '/api/cron/viral', schedule: '0 */2 * * *', description: 'Viral discovery every 2 hours' },
    { path: '/api/cron/weekly', schedule: '0 6 * * 0', description: 'Weekly planning Sundays 6 AM' }
  ]
};

async function log(message, type = 'info') {
  const colors = {
    info: '\x1b[36m',
    success: '\x1b[32m',
    warning: '\x1b[33m',
    error: '\x1b[31m'
  };
  console.log(`${colors[type]}[${type.toUpperCase()}]\x1b[0m ${message}`);
}

function checkRailwayInstalled() {
  try {
    const version = execSync('railway --version', { encoding: 'utf8' }).trim();
    log(`Railway CLI found: ${version}`, 'success');
    return true;
  } catch (error) {
    log('Railway CLI not found. Please install it first:', 'warning');
    console.log('  npm install -g railway');
    return false;
  }
}

async function deployToRailway() {
  log('Starting Railway deployment...', 'info');

  try {
    // Initialize Railway project
    log('Initializing Railway project...', 'info');
    execSync('railway init', { stdio: 'inherit' });

    // Build the Next.js app
    log('Building Next.js application...', 'info');
    execSync('npm run build', { stdio: 'inherit' });

    // Deploy to Railway
    log('Deploying to Railway...', 'info');
    execSync('railway up', { stdio: 'inherit' });

    log('Deployment successful!', 'success');
  } catch (error) {
    log(`Deployment failed: ${error.message}`, 'error');
    process.exit(1);
  }
}

async function setEnvironmentVariables() {
  log('Setting environment variables...', 'info');

  const envFile = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envFile)) {
    log('.env file not found!', 'error');
    console.log('Please create .env file with your API keys first.');
    return false;
  }

  const envContent = fs.readFileSync(envFile, 'utf8');
  const envVars = {};

  envContent.split('\n').forEach(line => {
    const match = line.match(/^([^=]+)=(.*)$/);
    if (match) {
      envVars[match[1]] = match[2];
    }
  });

  for (const key of CONFIG.envVars) {
    if (envVars[key]) {
      try {
        execSync(`railway variables set ${key}="${envVars[key]}"`, { stdio: 'pipe' });
        log(`Set ${key}`, 'success');
      } catch (error) {
        log(`Failed to set ${key}`, 'warning');
      }
    } else {
      log(`Missing ${key} in .env`, 'warning');
    }
  }

  return true;
}

async function createCronConfig() {
  log('Creating cron configuration...', 'info');

  const cronConfig = {
    jobs: CONFIG.cronJobs.map(job => ({
      name: job.path.replace('/api/cron/', ''),
      command: `curl -X POST \${RAILWAY_URL}${job.path}`,
      schedule: job.schedule,
      description: job.description
    }))
  };

  fs.writeFileSync(
    path.join(__dirname, '..', 'railway.json'),
    JSON.stringify(cronConfig, null, 2)
  );

  log('Cron configuration saved to railway.json', 'success');
}

async function main() {
  console.log('\n========================================');
  console.log('  Monetization Dashboard - Railway Deploy');
  console.log('========================================\n');

  if (!checkRailwayInstalled()) {
    console.log('\nInstallation instructions:');
    console.log('  npm install -g railway');
    console.log('  railway login (use ayushbhai9336@gmail.com)');
    console.log('  railway init');
    console.log('  node scripts/deploy-railway.js');
    process.exit(1);
  }

  await createCronConfig();
  await setEnvironmentVariables();
  await deployToRailway();

  console.log('\n========================================');
  log('Deployment complete!', 'success');
  log('Your dashboard is now running on Railway', 'info');
  console.log('========================================\n');
}

main().catch(console.error);