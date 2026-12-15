#!/usr/bin/env node

/**
 * Auto Schedule Script
 * Runs every 30 minutes to schedule posts across all channels
 *
 * Usage: node scripts/auto-schedule.js
 * Or via cron: */30 * * * * node /path/to/scripts/auto-schedule.js
 */

const { createClient } = require('@supabase/supabase-js');

// Configuration
const CONFIG = {
  schedule: {
    interval: '30m',
    timezone: 'UTC',
    batchSize: 5
  },
  channels: [
    {
      id: 'natkhat-toons',
      name: 'NatkhatToons-n5',
      type: 'youtube',
      priority: 'high'
    },
    {
      id: 'academic-biohacker',
      name: 'Academic Biohacker',
      type: 'youtube',
      priority: 'medium'
    },
    {
      id: 'nexusnode',
      name: 'Nexus Node 12',
      type: 'youtube',
      priority: 'low'
    },
    {
      id: 'clipnest',
      name: 'ClipNest 7876',
      type: 'instagram',
      priority: 'high'
    }
  ]
};

async function schedulePosts() {
  console.log(`[${new Date().toISOString()}] Starting auto-schedule run`);

  const results = {
    totalScheduled: 0,
    channels: {},
    errors: []
  };

  for (const channel of CONFIG.channels) {
    try {
      console.log(`Scheduling for ${channel.name}...`);

      // Fetch pending content from queue
      const pendingContent = await fetchPendingContent(channel);

      // Schedule next batch
      const scheduled = await scheduleChannelContent(channel, pendingContent);

      results.channels[channel.id] = {
        scheduled: scheduled.length,
        status: 'success'
      };
      results.totalScheduled += scheduled.length;

      console.log(`  → ${scheduled.length} items scheduled for ${channel.name}`);
    } catch (error) {
      console.error(`  ✗ Error scheduling for ${channel.name}: ${error.message}`);
      results.channels[channel.id] = {
        scheduled: 0,
        status: 'error',
        error: error.message
      };
      results.errors.push({
        channel: channel.id,
        error: error.message
      });
    }
  }

  console.log(`[${new Date().toISOString()}] Completed. Total scheduled: ${results.totalScheduled}`);
  return results;
}

async function fetchPendingContent(channel) {
  // This would connect to your content queue/database
  // For now, return mock data structure
  return [
    { id: `content-${Date.now()}-1`, platform: channel.type, priority: channel.priority, title: 'Pending Content' },
    { id: `content-${Date.now()}-2`, platform: channel.type, priority: channel.priority, title: 'Pending Content' }
  ];
}

async function scheduleChannelContent(channel, content) {
  const scheduled = [];

  for (let i = 0; i < Math.min(content.length, CONFIG.schedule.batchSize); i++) {
    const item = content[i];

    // Calculate next posting time (every 30 mins)
    const now = new Date();
    const nextSlot = new Date(now.getTime() + ((i + 1) * 30 * 60 * 1000));

    scheduled.push({
      channelId: channel.id,
      contentId: item.id,
      scheduledAt: nextSlot.toISOString(),
      platform: item.platform
    });
  }

  return scheduled;
}

// Run if executed directly
if (require.main === module) {
  schedulePosts()
    .then(results => {
      console.log('\n=== Schedule Results ===');
      console.log(JSON.stringify(results, null, 2));
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

module.exports = { schedulePosts, CONFIG };