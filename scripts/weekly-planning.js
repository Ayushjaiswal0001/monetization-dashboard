#!/usr/bin/env node

/**
 * Weekly Content Planning Script
 * Generates a weekly content calendar for all channels
 *
 * Usage: node scripts/weekly-planning.js
 *
 * Run as cron: 0 6 * * 0 (Sundays at 6 AM)
 */

const fetch = require('node-fetch');

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
const AGENT_REACH_API_KEY = process.env.AGENT_REACH_API_KEY || 'dev-key';

const AUTH_HEADER = {
  Authorization: `Bearer ${AGENT_REACH_API_KEY}`,
  'Content-Type': 'application/json'
};

// Content themes by day
const WEEKLY_THEMES = {
  0: { day: 'Sunday', theme: 'Inspiration & Planning', color: 'blue' },
  1: { day: 'Monday', theme: 'Motivation Monday', color: 'red' },
  2: { day: 'Tuesday', theme: 'Tutorial Tuesday', color: 'green' },
  3: { day: 'Wednesday', theme: 'Hump Day Hack', color: 'orange' },
  4: { day: 'Thursday', theme: 'Throwback/Review', color: 'purple' },
  5: { day: 'Friday', theme: 'Fun Friday', color: 'pink' },
  6: { day: 'Saturday', theme: 'Weekend Special', color: 'yellow' }
};

// Channel-specific weekly plan templates
const CHANNEL_WEEKLY_PLAN = {
  'NatkhatToons-n5': {
    platforms: ['youtube', 'instagram'],
    themes: ['Motivation Monday', 'Tutorial Tuesday', 'Fun Friday'],
    contentTypes: ['short', 'storytime', 'animation', 'reel'],
    weeklyGoal: 'Engaging kids content with educational value'
  },
  'academicbiohacker': {
    platforms: ['youtube'],
    themes: ['Tutorial Tuesday', 'Throwback Thursday', 'Inspiration Sunday'],
    contentTypes: ['educational', 'science', 'research'],
    weeklyGoal: 'Simplify complex science for general audience'
  },
  'nexusnode012': {
    platforms: ['youtube', 'instagram'],
    themes: ['Tutorial Tuesday', 'Hump Day Hack', 'Fun Friday'],
    contentTypes: ['tech', 'tutorial', 'shorts', 'reel'],
    weeklyGoal: 'Tech tips and coding tutorials'
  }
};

async function createWeeklySchedule(weekStart) {
  const schedule = [];
  const startDate = new Date(weekStart);

  for (let i = 0; i < 7; i++) {
    const day = new Date(startDate);
    day.setDate(startDate.getDate() + i);
    const dayOfWeek = day.getDay();
    const theme = WEEKLY_THEMES[dayOfWeek];

    for (const [channelId, config] of Object.entries(CHANNEL_WEEKLY_PLAN)) {
      if (config.themes.includes(theme.theme)) {
        for (const platform of config.platforms) {
          const contentType = config.contentTypes[Math.floor(Math.random() * config.contentTypes.length)];

          schedule.push({
            date: day.toISOString().split('T')[0],
            channel: channelId,
            platform,
            contentType,
            theme: theme.theme,
            description: `${theme.theme} content for ${channelId}`,
            goal: config.weeklyGoal
          });
        }
      }
    }
  }

  return schedule;
}

async function syncScheduleToSwarm(schedule) {
  try {
    const response = await fetch(`${API_BASE}/api/agent-reach/schedule`, {
      method: 'POST',
      headers: AUTH_HEADER,
      body: JSON.stringify({
        action: 'bulk_create',
        schedule,
        week_start: new Date().toISOString()
      })
    });
    return await response.json();
  } catch (error) {
    console.error('Failed to sync schedule:', error.message);
    return null;
  }
}

async function main() {
  console.log(`[Weekly Planning] Starting at ${new Date().toISOString()}`);

  // Get next Sunday as week start
  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() + (1 - today.getDay()));

  console.log(`[Weekly Planning] Planning week starting ${weekStart.toISOString().split('T')[0]}`);

  // Create weekly schedule
  const schedule = await createWeeklySchedule(weekStart);
  console.log(`[Weekly Planning] Created ${schedule.length} scheduled items`);

  // Display schedule
  console.log('\n=== Weekly Content Calendar ===');
  for (const item of schedule) {
    console.log(`${item.date} | ${item.channel} | ${item.platform} | ${item.contentType} | ${item.theme}`);
  }

  // Sync with swarm
  const result = await syncScheduleToSwarm(schedule);
  if (result?.success) {
    console.log('\n[Weekly Planning] Schedule synced successfully!');
  } else {
    console.log('\n[Weekly Planning] Schedule created but not synced (API may not be available)');
  }

  console.log(`\n[Weekly Planning] Completed at ${new Date().toISOString()}`);
}

main().catch(error => {
  console.error('[Weekly Planning] Failed:', error);
  process.exit(1);
});