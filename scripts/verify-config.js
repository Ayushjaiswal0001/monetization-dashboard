#!/usr/bin/env node

/**
 * Configuration Verification Script
 * Verifies all files and configurations are ready for Vercel deployment
 */

const fs = require('fs');
const path = require('path');

const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const NC = '\x1b[0m';

let passed = 0;
let failed = 0;

function check(file, description) {
  if (fs.existsSync(file)) {
    console.log(`${GREEN}✓${NC} ${description}`);
    passed++;
    return true;
  } else {
    console.log(`${RED}✗${NC} ${description}`);
    failed++;
    return false;
  }
}

function checkContent(file, patterns, description) {
  if (!fs.existsSync(file)) {
    console.log(`${RED}✗${NC} ${description} (file not found)`);
    failed++;
    return false;
  }

  const content = fs.readFileSync(file, 'utf8');
  const allFound = patterns.every(p => content.includes(p));

  if (allFound) {
    console.log(`${GREEN}✓${NC} ${description}`);
    passed++;
    return true;
  } else {
    console.log(`${RED}✗${NC} ${description} (missing patterns)`);
    failed++;
    return false;
  }
}

console.log('\n========================================');
console.log('  Monetization Dashboard - Verification');
console.log('========================================\n');

console.log('Core Configuration Files:');
check('./vercel.json', 'vercel.json - Vercel configuration');
check('./next.config.js', 'next.config.js - Next.js configuration');
check('./tsconfig.json', 'tsconfig.json - TypeScript configuration');
check('./.env', '.env - Environment variables');

console.log('\nAPI Endpoints:');
check('./pages/api/health.js', 'health.js - Health check endpoint');
check('./pages/api/swarm.ts', 'swarm.ts - Main dashboard API');
check('./pages/api/agent-reach/agents.ts', 'agents.ts - Agent management');
check('./pages/api/agent-reach/schedule.ts', 'schedule.ts - Scheduler');

console.log('\nCron Endpoints:');
check('./pages/api/cron/schedule.js', 'schedule.js - Every 30 min');
check('./pages/api/cron/analytics.js', 'analytics.js - Hourly');
check('./pages/api/cron/viral.js', 'viral.js - Every 2 hours');
check('./pages/api/cron/weekly.js', 'weekly.js - Sundays 6 AM');

console.log('\nAgent-Reach Modules:');
check('./agent-reach/type-definitions.d.ts', 'type-definitions.d.ts - Types');
check('./agent-reach/scheduler/scheduler.ts', 'scheduler.ts - Scheduler class');
check('./agent-reach/channels/youtube/distribution.ts', 'youtube/distribution.ts - YouTube engine');
check('./agent-reach/channels/instagram/distribution.ts', 'instagram/distribution.ts - Instagram engine');
check('./agent-reach/distribution/cross_platform_adapter.ts', 'cross_platform_adapter.ts - Cross-platform');
check('./agent-reach/analytics/analytics_collector.ts', 'analytics_collector.ts - Analytics');

console.log('\nAgent Endpoints:');
check('./pages/api/agent-reach/agents/yt-plan.ts', 'yt-plan.ts - YouTube planner');
check('./pages/api/agent-reach/agents/yt-viral.ts', 'yt-viral.ts - Viral detector');

console.log('\nContent Verification:');
checkContent('./.env', ['YOUTUBE_API_KEY', 'INSTAGRAM_ACCESS_TOKEN', 'WEBHOOK_SECRET'], '.env - API keys present');
checkContent('./vercel.json', ['crons', '"*/30 * * * *"', '"0 * * * *"', '"0 */2 * * *"', '"0 6 * * 0"'], 'vercel.json - Cron schedules');
checkContent('./pages/api/agent-reach/schedule.ts', ['youtube', 'instagram', 'tiktok'], 'schedule.ts - Multi-platform');

console.log('\nChannels Configured:');
const envContent = fs.readFileSync('.env', 'utf8');
const channels = [
  ['YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS', 'NatkhatToons-n5'],
  ['YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER', 'Academic Biohacker'],
  ['YOUTUBE_CHANNEL_ID_NEXUSNODE', 'Nexus Node'],
  ['INSTAGRAM_ACCESS_TOKEN', 'clipnest7876']
];

channels.forEach(([key, name]) => {
  if (envContent.includes(key)) {
    console.log(`${GREEN}✓${NC} ${name} configured`);
    passed++;
  } else {
    console.log(`${RED}✗${NC} ${name} not configured`);
    failed++;
  }
});

console.log('\n========================================');
console.log(`  Results: ${GREEN}${passed} passed${NC}, ${RED}${failed} failed${NC}`);
console.log('========================================\n');

if (failed > 0) {
  console.log(`${YELLOW}Some checks failed. Please review the configuration.${NC}\n`);
  process.exit(1);
} else {
  console.log(`${GREEN}All configuration checks passed! Ready for deployment.${NC}`);
  console.log(`\nDeploy commands:
  vercel login
  vercel --prod
`);
}

process.exit(failed > 0 ? 1 : 0);