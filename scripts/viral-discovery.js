#!/usr/bin/env node

/**
 * Viral Content Discovery Script
 * Finds trending content in each channel niche
 *
 * Usage: node scripts/viral-discovery.js
 *
 * Run as cron: 0 */2 * * * (every 2 hours)
 */

const fetch = require('node-fetch');

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
const AGENT_REACH_API_KEY = process.env.AGENT_REACH_API_KEY || 'dev-key';

const AUTH_HEADER = {
  Authorization: `Bearer ${AGENT_REACH_API_KEY}`,
  'Content-Type': 'application/json'
};

// Platform-specific search configurations
const DISCOVERY_CONFIG = {
  youtube: {
    channels: {
      'NatkhatToons-n5': {
        searchTerms: ['kids animation', 'cartoon for kids', 'children entertainment', 'funny animals'],
        trendingThreshold: 0.7,
        contentTypes: ['short', 'storytime', 'animation']
      },
      'academicbiohacker': {
        searchTerms: ['science facts', 'biohacking tips', 'research summary', 'health optimization'],
        trendingThreshold: 0.65,
        contentTypes: ['educational', 'explainer', 'tutorial']
      },
      'nexusnode012': {
        searchTerms: ['tech tutorial', 'coding tips', 'AI tools', 'software development'],
        trendingThreshold: 0.7,
        contentTypes: ['shorts', 'tutorial', 'demo']
      }
    }
  },
  instagram: {
    channels: {
      'clipnest7876': {
        searchTerms: ['viral reels', 'trending audio', 'life hacks', 'short clips'],
        trendingThreshold: 0.75,
        contentTypes: ['reel', 'story', 'carousel']
      }
    }
  }
};

async function searchTrendingContent(platform, channelId) {
  try {
    const response = await fetch(`${API_BASE}/api/agent-reach/analytics`, {
      method: 'POST',
      headers: AUTH_HEADER,
      body: JSON.stringify({
        action: 'discover_trending',
        platform,
        channel: channelId,
        config: DISCOVERY_CONFIG[platform]?.channels?.[channelId]
      })
    });
    return await response.json();
  } catch (error) {
    console.error(`Failed to discover trends for ${channelId}:`, error.message);
    return null;
  }
}

async function main() {
  console.log(`[Viral Discovery] Starting at ${new Date().toISOString()}`);

  // Discover trends for YouTube channels
  const ytChannels = DISCOVERY_CONFIG.youtube.channels;
  for (const [channelId, config] of Object.entries(ytChannels)) {
    const result = await searchTrendingContent('youtube', channelId);
    if (result?.success) {
      console.log(`[Viral Discovery] ${channelId}: Found ${result.trends?.length || 0} trending topics`);
      if (result.trends?.length > 0) {
        const topTrend = result.trends[0];
        console.log(`[Viral Discovery] Top trend: "${topTrend.title}" (${topTrend.engagement || 0} engagement)`);
      }
    }
  }

  // Discover trends for Instagram channels
  const igChannels = DISCOVERY_CONFIG.instagram.channels;
  for (const [channelId, config] of Object.entries(igChannels)) {
    const result = await searchTrendingContent('instagram', channelId);
    if (result?.success) {
      console.log(`[Viral Discovery] ${channelId}: Found ${result.trends?.length || 0} trending topics`);
      if (result.trends?.length > 0) {
        const topTrend = result.trends[0];
        console.log(`[Viral Discovery] Top trend: "${topTrend.title}" (${topTrend.engagement || 0} engagement)`);
      }
    }
  }

  console.log(`[Viral Discovery] Completed at ${new Date().toISOString()}`);
}

main().catch(error => {
  console.error('[Viral Discovery] Failed:', error);
  process.exit(1);
});