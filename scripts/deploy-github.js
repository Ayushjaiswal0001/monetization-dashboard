#!/usr/bin/env node

/**
 * GitHub Pages Deployment Script
 * Deploys the monetization dashboard to GitHub Pages
 *
 * Usage: node scripts/deploy-github.js
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PROJECT_DIR = __dirname.replace('/scripts', '');
const REPO_URL = 'https://github.com/Ayushjaiswal0001/monetization-dashboard.git';

// Colors for output
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const NC = '\x1b[0m';

console.log(`${GREEN}===================================${NC}`);
console.log(`${GREEN}Monetization Dashboard - GitHub Pages Deploy${NC}`);
console.log(`${GREEN}===================================${NC}\n`);

// Check if git is available
function checkGit() {
  try {
    const version = execSync('git --version', { encoding: 'utf8' }).trim();
    console.log(`${GREEN}✓ Git version: ${version}${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Git not found${NC}`);
    console.log(`${YELLOW}Install Git first${NC}\n`);
    return false;
  }
}

// Check if we're in a git repo
function checkGitRepo() {
  try {
    execSync('git status', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'ignore' });
    console.log(`${GREEN}✓ Git repository initialized${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${YELLOW}⚠ Not a git repository - will initialize${NC}\n`);
    return false;
  }
}

// Initialize git repo if needed
function initGitRepo() {
  console.log(`${YELLOW}[INIT] Initializing git repository...${NC}`);
  try {
    execSync('git init', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'inherit' });
    console.log(`${GREEN}✓ Git initialized${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Git init failed${NC}\n`);
    return false;
  }
}

// Configure git remote
function configureRemote() {
  console.log(`${YELLOW}[REMOTE] Configuring remote...${NC}`);
  try {
    // Check if remote exists
    try {
      execSync('git remote get-url origin', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'ignore' });
      execSync('git remote set-url origin ' + REPO_URL, { cwd: PROJECT_DIR, encoding: 'utf8' });
    } catch (e) {
      execSync('git remote add origin ' + REPO_URL, { cwd: PROJECT_DIR, encoding: 'utf8' });
    }
    console.log(`${GREEN}✓ Remote configured: ${REPO_URL}${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Remote configuration failed${NC}\n`);
    return false;
  }
}

// Add all files
function addFiles() {
  console.log(`${YELLOW}[ADD] Adding files...${NC}`);
  try {
    execSync('git add .', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'inherit' });
    console.log(`${GREEN}✓ Files added${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${RED}✗ Git add failed${NC}\n`);
    return false;
  }
}

// Commit changes
function commitChanges() {
  console.log(`${YELLOW}[COMMIT] Committing changes...${NC}`);
  try {
    const message = `Deploy to GitHub Pages - ${new Date().toISOString()}`;
    execSync(`git commit -m "${message}"`, { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'inherit' });
    console.log(`${GREEN}✓ Changes committed${NC}\n`);
    return true;
  } catch (error) {
    console.log(`${YELLOW}⚠ No changes to commit or commit failed${NC}\n`);
    return true; // Not fatal
  }
}

// Push to GitHub
function pushToGitHub() {
  console.log(`${YELLOW}[PUSH] Pushing to GitHub...${NC}`);
  try {
    execSync('git push -u origin main', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'inherit' });
    console.log(`${GREEN}✓ Pushed to GitHub!${NC}\n`);
    return true;
  } catch (error) {
    // Try with force if main branch doesn't exist
    try {
      execSync('git push -u origin main --force', { cwd: PROJECT_DIR, encoding: 'utf8', stdio: 'inherit' });
      console.log(`${GREEN}✓ Force pushed to GitHub!${NC}\n`);
      return true;
    } catch (e) {
      console.log(`${RED}✗ Push failed${NC}`);
      console.log(`Error: ${e.message}\n`);
      return false;
    }
  }
}

// Build project
function buildProject() {
  console.log(`${YELLOW}[BUILD] Building project...${NC}`);
  try {
    execSync('npm run build', {
      cwd: PROJECT_DIR,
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

// Show post-deployment instructions
function showInstructions() {
  console.log(`${GREEN}===================================${NC}`);
  console.log(`${GREEN}GitHub Deployment Complete!${NC}`);
  console.log(`${GREEN}===================================${NC}\n`);

  console.log(`Repository: ${REPO_URL}`);
  console.log(`\nGitHub Actions will now:`);
  console.log(`  1. Build the Next.js application`);
  console.log(`  2. Deploy to GitHub Pages`);
  console.log(`  3. Run cron jobs on schedule\n`);

  console.log(`Monitor deployment:`);
  console.log(`  - GitHub Actions: https://github.com/Ayushjaiswal0001/monetization-dashboard/actions`);
  console.log(`  - GitHub Pages: Repository → Settings → Pages\n`);

  console.log(`Environment Variables to add in GitHub:`);
  console.log(`  Repository → Settings → Secrets and variables → Actions\n`);

  console.log(`Required Variables:`);
  console.log(`  NEXT_PUBLIC_API_URL=https://monetization-dashboard-rho.vercel.app/`);
  console.log(`  AGENT_REACH_API_KEY=[your_key]`);
  console.log(`  YOUTUBE_API_KEY=[your_key]`);
  console.log(`  YOUTUBE_CHANNEL_ID_NATKHAAT_TOOLS=UC4OCY0qDwQqFnSCZw12sKxA`);
  console.log(`  YOUTUBE_CHANNEL_ID_ACADEMIC_BIOHACKER=UCr8jSmLa_o2BwNh8HuyZHAQ`);
  console.log(`  YOUTUBE_CHANNEL_ID_NEXUSNODE=UCx9O8VivWkiEylDjs5_Zzag`);
  console.log(`  INSTAGRAM_ACCESS_TOKEN=[your_token]`);
  console.log(`  WEBHOOK_SECRET=[your_secret]`);
  console.log(`  DATABASE_URL=[your_db_url]`);
  console.log(`  REDIS_URL=https://outgoing-anteater-198675.upstash.io`);
  console.log(`  ANALYTICS_WEBHOOK_URL=https://monetization-dashboard-rho.vercel.app/api/webhooks/analytics`);
  console.log(`  CRON_SECRET=[set in deployment secrets]`);

  console.log(`Cron Schedule (via GitHub Actions):`);
  console.log(`  */30 * * * *  - /api/cron/schedule (every 30 min)`);
  console.log(`  0 * * * *    - /api/cron/analytics (hourly)`);
  console.log(`  0 */2 * * *  - /api/cron/viral (every 2 hours)`);
  console.log(`  0 6 * * 0    - /api/cron/weekly (Sundays 6 AM)\n`);

  console.log(`Visit: https://monetization-dashboard-rho.vercel.app/\n`);
}

// Main execution
async function main() {
  // Check prerequisites
  if (!checkGit()) process.exit(1);

  const isRepo = checkGitRepo();
  if (!isRepo) {
    if (!initGitRepo()) process.exit(1);
  }

  if (!configureRemote()) process.exit(1);

  // Build
  if (!buildProject()) process.exit(1);

  // Git operations
  if (!addFiles()) process.exit(1);
  if (!commitChanges()) process.exit(1);
  if (!pushToGitHub()) process.exit(1);

  // Show instructions
  showInstructions();
}

main().catch(error => {
  console.error(`${RED}Error: ${error.message}${NC}`);
  process.exit(1);
});
