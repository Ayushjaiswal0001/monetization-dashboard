#!/usr/bin/env node

/**
 * Deployment Verification Script
 * Verifies all endpoints and configurations are correct for 24x7 operation
 */

const fetch = require('node-fetch');

const LIVE_URL = 'https://monetization-dashboard-rho.vercel.app/';
const LOCAL_URL = 'http://localhost:3002';

// Colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const NC = '\x1b[0m';

const TESTS = [
  { endpoint: '/api/swarm', desc: 'Swarm API (channels + agents)' },
  { endpoint: '/api/agent-reach/agents', desc: 'Agents API' },
  { endpoint: '/api/agent-reach/schedule', desc: 'Schedule API' },
  { endpoint: '/api/agent-reach/analytics', desc: 'Analytics API' },
  { endpoint: '/api/webhooks/analytics', desc: 'Webhook endpoint', method: 'POST' },
];

let passed = 0;
let failed = 0;

console.log(`${GREEN}===================================${NC}`);
console.log(`${GREEN}Deployment Verification - 24x7 Mode${NC}`);
console.log(`${GREEN}===================================${NC}\n`);

const baseURL = process.env.NODE_ENV === 'production' ? LIVE_URL : LOCAL_URL;

async function testEndpoint(test) {
  const url = `${baseURL}${test.endpoint}`;
  const method = test.method || 'GET';
  const body = method === 'POST' ? JSON.stringify({ event: 'test', platform: 'youtube', channel: 'test', data: {}, timestamp: new Date().toISOString() }) : null;

  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body
    });

    if (response.ok || response.status === 401 || response.status === 403) {
      console.log(`${GREEN}✓ PASS${NC} ${test.desc} (${response.status})`);
      passed++;
      return true;
    } else {
      console.log(`${RED}✗ FAIL${NC} ${test.desc} (${response.status})`);
      failed++;
      return false;
    }
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.message.includes('getaddrinfo')) {
      console.log(`${YELLOW}⚠ SKIP${NC} ${test.desc} (server not running)`);
    } else {
      console.log(`${RED}✗ FAIL${NC} ${test.desc} - ${error.message}`);
    }
    failed++;
    return false;
  }
}

async function verify() {
  console.log(`Testing: ${baseURL}\n`);

  for (const test of TESTS) {
    await testEndpoint(test);
  }

  console.log(`\n${GREEN}===================================${NC}`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`${GREEN}===================================${NC}`);

  if (process.env.NODE_ENV === 'local') {
    console.log(`\nFor 24x7 operation, deploy with:`);
    console.log(`  node scripts/deploy-vercel.js`);
  }

  process.exit(failed > 0 ? 1 : 0);
}

verify();