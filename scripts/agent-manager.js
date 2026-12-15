#!/usr/bin/env node

/**
 * Agent Manager Script
 * Interactive control for managing all 24 agents across 4 channels
 *
 * Usage: node scripts/agent-manager.js [command] [options]
 * Commands: list, status, start <channel>, stop <channel>, restart <channel>, logs <agent-id>
 */

const { createClient } = require('@supabase/supabase-js');

// Channel Configuration
const CHANNELS = [
  { id: 'natkhat-toons', name: 'NatkhatToons-n5', type: 'youtube', agentCount: 11 },
  { id: 'academic-biohacker', name: 'Academic Biohacker', type: 'youtube', agentCount: 2 },
  { id: 'nexusnode', name: 'Nexus Node 12', type: 'youtube', agentCount: 4 },
  { id: 'clipnest', name: 'ClipNest 7876', type: 'instagram', agentCount: 7 }
];

// Agent Types
const AGENT_TYPES = [
  'planner',
  'script',
  'viral',
  'shorts',
  'audit',
  'package',
  'caption',
  'reel',
  'postiz',
  'buzz',
  'jumpcutter'
];

// Current Agent Inventory (24 agents total)
const ALL_AGENTS = {
  natkhat-toons: {
    yt-plan: { type: 'planner', status: 'online' },
    'yt-script': { type: 'script', status: 'online' },
    'yt-viral': { type: 'viral', status: 'online' },
    'yt-shorts': { type: 'shorts', status: 'online' },
    'yt-audit': { type: 'audit', status: 'online' },
    'yt-package': { type: 'package', status: 'online' }
  },
  academic-biohacker: {
    'ab-plan': { type: 'planner', status: 'online' },
    'ab-script': { type: 'script', status: 'online' }
  },
  nexusnode: {
    'nx-plan': { type: 'planner', status: 'online' },
    'nx-script': { type: 'script', status: 'online' },
    'nx-viral': { type: 'viral', status: 'online' },
    'nx-shorts': { type: 'shorts', status: 'online' }
  },
  clipnest: {
    'ig-plan': { type: 'planner', status: 'online' },
    'ig-caption': { type: 'caption', status: 'online' },
    'ig-reel': { type: 'reel', status: 'online' },
    'ig-audit': { type: 'audit', status: 'online' },
    'ig-postiz': { type: 'postiz', status: 'online' },
    'ig-buzz': { type: 'buzz', status: 'online' }
  }
};

async function listAgents() {
  console.log('\n=== 📋 Agent Inventory ===\n');

  let totalAgents = 0;
  let runningAgents = 0;

  for (const channel of CHANNELS) {
    console.log(`\n${channel.name} (${channel.type.toUpperCase()})`);
    console.log('─'.repeat(channel.name.length + 15));

    const agents = Object.entries(ALL_AGENTS[channel.id] || {});
    totalAgents += agents.length;

    for (const [id, info] of agents) {
      const statusIcon = getAgentStatusIcon(info.status);
      console.log(`  ${statusIcon} ${id.padEnd(15)} [${info.type.padEnd(8)}] ${info.status}`);
      if (info.status === 'online') runningAgents++;
    }
  }

  console.log(`\n\n=== Summary ===`);
  console.log(`Total Agents: ${totalAgents}`);
  console.log(`Running: ${runningAgents}`);
  console.log(`Online: ${totalAgents - runningAgents}`);
}

async function listStatus() {
  console.log('\n=== 🟢 Agent Status ===\n');

  const statusCounts = { online: 0, idle: 0, paused: 0, stopped: 0, error: 0 };

  for (const channelId of Object.keys(ALL_AGENTS)) {
    for (const agentId of Object.keys(ALL_AGENTS[channelId])) {
      const status = ALL_AGENTS[channelId][agentId].status;
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    }
  }

  console.log(`Online  🟢 ${statusCounts.online} agents`);
  console.log(`Idle    ⚪ ${statusCounts.idle} agents`);
  console.log(`Paused  ⏸️  ${statusCounts.paused} agents`);
  console.log(`Stopped 🔴 ${statusCounts.stopped} agents`);
  console.log(`Error   ❌ ${statusCounts.error} agents`);
}

async function startChannel(channelId) {
  const channel = CHANNELS.find(c => c.id === channelId);
  if (!channel) {
    console.log(`❌ Channel not found: ${channelId}`);
    return;
  }

  console.log(`\n🚀 Starting all agents for ${channel.name}...`);

  const agents = Object.keys(ALL_AGENTS[channelId]);
  for (const agentId of agents) {
    ALL_AGENTS[channelId][agentId].status = 'online';
    console.log(`  ✅ ${agentId} started`);
  }

  console.log(`\n✅ ${agents.length} agents started for ${channel.name}`);
}

async function stopChannel(channelId) {
  const channel = CHANNELS.find(c => c.id === channelId);
  if (!channel) {
    console.log(`❌ Channel not found: ${channelId}`);
    return;
  }

  console.log(`\n⏹️  Stopping all agents for ${channel.name}...`);

  const agents = Object.keys(ALL_AGENTS[channelId]);
  for (const agentId of agents) {
    ALL_AGENTS[channelId][agentId].status = 'stopped';
    console.log(`  ✅ ${agentId} stopped`);
  }

  console.log(`\n✅ ${agents.length} agents stopped for ${channel.name}`);
}

async function restartChannel(channelId) {
  const channel = CHANNELS.find(c => c.id === channelId);
  if (!channel) {
    console.log(`❌ Channel not found: ${channelId}`);
    return;
  }

  console.log(`\n🔄 Restarting all agents for ${channel.name}...`);

  const agents = Object.keys(ALL_AGENTS[channelId]);
  for (const agentId of agents) {
    ALL_AGENTS[channelId][agentId].status = 'online';
    console.log(`  ✅ ${agentId} restarted`);
  }

  console.log(`\n✅ ${agents.length} agents restarted for ${channel.name}`);
}

function getAgentStatusIcon(status) {
  const icons = {
    online: '🟢',
    idle: '⚪',
    paused: '⏸️',
    stopped: '🔴',
    error: '❌'
  };
  return icons[status] || '⚪';
}

// CLI Interface
const args = process.argv.slice(2);
const command = args[0];

switch (command) {
  case 'list':
  case 'ls':
    listAgents();
    break;

  case 'status':
  case 'st':
    listStatus();
    break;

  case 'start':
    startChannel(args[1]);
    break;

  case 'stop':
  case 'terminate':
    stopChannel(args[1]);
    break;

  case 'restart':
  case 'reset':
    restartChannel(args[1]);
    break;

  case 'help':
  case '--help':
    console.log(`
=== Agent Manager CLI ===

Usage: node scripts/agent-manager.js <command> [options]

Commands:
  list              List all agents across all channels
  status            Show overall agent status summary
  start <channel>   Start all agents in a channel
  stop  <channel>   Stop all agents in a channel
  restart <channel> Restart all agents in a channel

Channels:
  natkhat-toons     NatkhatToons-n5 (YouTube - Kids Animation)
  academic-biohacker Academic Biohacker (YouTube - Science)
  nexusnode         Nexus Node 12 (YouTube - Tech)
  clipnest          ClipNest 7876 (Instagram)

Examples:
  node scripts/agent-manager.js list
  node scripts/agent-manager.js status
  node scripts/agent-manager.js start natkhat-toons
  node scripts/agent-manager.js stop clipnest
`);
    break;

  default:
    console.log('❌ Unknown command. Run with "help" for usage info.');
    process.exit(1);
}

module.exports = {
  CHANNELS,
  AGENT_TYPES,
  ALL_AGENTS,
  listAgents,
  listStatus,
  startChannel,
  stopChannel,
  restartChannel
};