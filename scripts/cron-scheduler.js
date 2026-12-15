#!/usr/bin/env node

/**
 * 24x7 Cron Scheduler for Monetization Dashboard
 * Runs automation tasks on schedule
 *
 * Usage: node scripts/cron-scheduler.js
 * Deploy to Vercel as serverless function with cron schedule
 */

const fetch = require('node-fetch');

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://monetization-dashboard-rho.vercel.app/';
const API_KEY = process.env.AGENT_REACH_API_KEY || 'dev-key';

const AUTH_HEADER = {
  Authorization: `Bearer ${API_KEY}`,
  'Content-Type': 'application/json'
};

async function runTask(taskName, taskFn) {
  console.log(`[${new Date().toISOString()}] Running: ${taskName}`);
  try {
    await taskFn();
    console.log(`[${new Date().toISOString()}] ✓ ${taskName} completed`);
    return true;
  } catch (error) {
    console.error(`[${new Date().toISOString()}] ✗ ${taskName} failed:`, error.message);
    return false;
  }
}

async function autoScheduleTask() {
  const response = await fetch(`${API_BASE}/api/agent-reach/schedule`, {
    method: 'POST',
    headers: AUTH_HEADER,
    body: JSON.stringify({
      name: `cron-${Date.now()}`,
      content: { generated: true },
      platform: 'all',
      schedule: '0 * * * *',
      priority: 'high'
    })
  });
  return response.json();
}

async function analyticsTask() {
  const response = await fetch(`${API_BASE}/api/agent-reach/analytics`, {
    headers: AUTH_HEADER
  });
  return response.json();
}

async function viralDiscoveryTask() {
  const response = await fetch(`${API_BASE}/api/swarm/trending`, {
    headers: AUTH_HEADER
  });
  return response.json();
}

async function weeklyPlanningTask() {
  const response = await fetch(`${API_BASE}/api/agent-reach/planning/weekly`, {
    method: 'POST',
    headers: AUTH_HEADER,
    body: JSON.stringify({
      weekStart: new Date().toISOString()
    })
  });
  return response.json();
}

// Export for Vercel cron deployment
module.exports = async function cronHandler(req, res) {
  const task = req.query.task || 'all';

  const tasks = {
    schedule: autoScheduleTask,
    analytics: analyticsTask,
    viral: viralDiscoveryTask,
    weekly: weeklyPlanningTask
  };

  let results = {};

  if (task === 'all') {
    for (const [name, fn] of Object.entries(tasks)) {
      results[name] = await runTask(name, fn);
    }
  } else if (tasks[task]) {
    results[task] = await runTask(task, tasks[task]);
  } else {
    res.status(400).json({ error: `Unknown task: ${task}` });
    return;
  }

  const success = Object.values(results).every(r => r === true);
  res.status(success ? 200 : 500).json({
    success,
    timestamp: new Date().toISOString(),
    results
  });
};

// CLI execution
if (require.main === module) {
  const task = process.argv[2] || 'all';

  (async () => {
    console.log(`[Cron Scheduler] Starting: ${task}`);

    if (task === 'all') {
      await runTask('schedule', autoScheduleTask);
      await runTask('analytics', analyticsTask);
      await runTask('viral', viralDiscoveryTask);
    } else {
      const tasks = { schedule: autoScheduleTask, analytics: analyticsTask, viral: viralDiscoveryTask, weekly: weeklyPlanningTask };
      if (tasks[task]) {
        await runTask(task, tasks[task]);
      } else {
        console.error(`Unknown task: ${task}`);
        process.exit(1);
      }
    }

    console.log('[Cron Scheduler] Done');
  })();
}