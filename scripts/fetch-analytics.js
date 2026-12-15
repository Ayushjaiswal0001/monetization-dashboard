#!/usr/bin/env node

/**
 * Analytics Data Fetcher
 * Fetches real-time analytics from all channels
 *
 * Usage: node scripts/fetch-analytics.js
 *
 * Run as cron: 0 * * * * (every hour)
 */

const fetch = require('node-fetch');

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
const AGENT_REACH_API_KEY = process.env.AGENT_REACH_API_KEY || 'dev-key';

const AUTH_HEADER = {
  Authorization: `Bearer ${AGENT_REACH_API_KEY}`,
  'Content-Type': 'application/json'
};

async function fetchSwarmAnalytics() {
  try {
    const response = await fetch(`${API_BASE}/api/swarm`, {
      headers: AUTH_HEADER
    });
    return await response.json();
  } catch (error) {
    console.error('Failed to fetch swarm analytics:', error.message);
    return null;
  }
}

async function fetchAgentAnalytics(agentId) {
  try {
    const response = await fetch(`${API_BASE}/api/agent-reach/agents/${agentId}`, {
      headers: AUTH_HEADER
    });
    return await response.json();
  } catch (error) {
    console.error(`Failed to fetch agent ${agentId} analytics:`, error.message);
    return null;
  }
}

async function fetchScheduledJobs() {
  try {
    const response = await fetch(`${API_BASE}/api/agent-reach/schedule`, {
      headers: AUTH_HEADER
    });
    return await response.json();
  } catch (error) {
    console.error('Failed to fetch scheduled jobs:', error.message);
    return null;
  }
}

async function main() {
  console.log(`[Analytics Fetcher] Starting at ${new Date().toISOString()}`);

  // Fetch swarm-wide analytics
  const swarmData = await fetchSwarmAnalytics();
  if (swarmData?.success) {
    console.log(`[Analytics] Swarm status: ${swarmData.channels?.length || 0} channels, ${swarmData.agents?.length || 0} agents`);
    console.log(`[Analytics] Overall success rate: ${(swarmData.metrics?.successRate || 0) * 100}%`);
  }

  // Fetch individual agent analytics
  const agents = ['yt-plan', 'yt-script', 'yt-viral', 'ig-audit', 'biohacker-plan', 'nexus-plan', 'nexus-shorts'];
  for (const agentId of agents) {
    const agentData = await fetchAgentAnalytics(agentId);
    if (agentData?.success) {
      console.log(`[Analytics] Agent ${agentId}: ${agentData.data?.status}, success rate: ${agentData.data?.successRate}`);
    }
  }

  // Fetch scheduled jobs
  const jobsData = await fetchScheduledJobs();
  if (jobsData?.success) {
    console.log(`[Analytics] Scheduled jobs: ${jobsData.count || 0}`);
  }

  console.log(`[Analytics Fetcher] Completed at ${new Date().toISOString()}`);
}

main().catch(error => {
  console.error('[Analytics Fetcher] Failed:', error);
  process.exit(1);
});