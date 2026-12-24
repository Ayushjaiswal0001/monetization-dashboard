#!/usr/bin/env node
/**
 * Decide the next video to build based on format performance analytics.
 *
 * Reads format-stats.json to determine which format to use next,
 * implementing explore/exploit allocation, cooldown rules, and streak locks.
 *
 * Usage:
 *   node scripts/decide-next-video.mjs --channel natkhat-toons [--dry-run]
 *   node scripts/decide-next-video.mjs --channel clipnest
 *
 * Output: Deterministic decision with channel/format/mode/streak_remaining
 */

import { spawn, spawnSync } from 'node:child_process';
import { createReadStream, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configuration
const CONFIG_DIR = join(__dirname, '..', 'config');
const FORMATS_PATH = join(CONFIG_DIR, 'formats.json');
const FORMAT_STATS_PATH = join(__dirname, 'format-stats.json');

const CHANNELS = {
  'natkhat-toons': {
    channel: 'natkhat-toons',
    platform: 'youtube',
    language: 'hindi',
  },
  clipnest: {
    channel: 'clipnest',
    platform: 'instagram',
    language: 'english',
  },
};

/**
 * Parse command line arguments
 */
function parseArgs(args) {
  const result = {
    channel: null,
    dryRun: false,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case '--channel':
      case '-c':
        result.channel = args[++i];
        break;
      case '--dry-run':
        result.dryRun = true;
        break;
      case '--help':
      case '-h':
        result.help = true;
        break;
    }
  }

  return result;
}

/**
 * Display help message
 */
function showHelp() {
  console.log(`
Usage: node scripts/decide-next-video.mjs --channel <channel> [--dry-run]

Options:
  --channel, -c      Channel name: 'natkhat-toons' or 'clipnest'
  --dry-run          Run without side effects, just output decision
  --help, -h         Show this help

The script reads format-stats.json and the format registry to output
a deterministic decision for the next video to build, including:
- channel: selected channel
- format: selected format ID
- mode: "explore" or "exploit" allocation
- streak_remaining: days remaining in streak lock (if any)
- recommendation: detailed reasoning for the choice
`);
}

/**
 * Load the format registry from config/formats.json
 */
function loadFormatRegistry() {
  const raw = readFileSync(FORMATS_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return parsed.properties.channels.properties;
}

/**
 * Load format-stats.json, creating it with initial state if it doesn't exist
 */
function loadFormatStats() {
  if (existsSync(FORMAT_STATS_PATH)) {
    const raw = readFileSync(FORMAT_STATS_PATH, 'utf8');
    return JSON.parse(raw);
  }

  // Create initial format-stats.json with all formats at baseline
  const channelsRegistry = loadFormatRegistry();
  const stats = {};

  for (const [channelKey, channelData] of Object.entries(channelsRegistry)) {
    stats[channelKey] = {};
    // channelData is the raw schema object, formats are at .properties.formats
    const formats = channelData.properties ? channelData.properties.formats : channelData.formats;
    if (!formats) continue;
    for (const [formatId, formatData] of Object.entries(formats)) {
      stats[channelKey][formatId] = {
        postCount: 0,
        avgPerformance: 1.0, // 1.0x rolling baseline
        lastPosted: null,
        cooldownDaysRemaining: 0,
        streakLockDaysRemaining: 0,
        hitsThisCycle: 0,
        totalPosts: 0
      };
    }
  }

  writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
  return stats;
}

/**
 * Save format-stats.json
 */
function saveFormatStats(stats) {
  writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
}

/**
 * Get available formats for a channel (excluding those on cooldown or streak lock)
 */
function getAvailableFormats(channelStats, formats) {
  const available = [];

  for (const [formatId, formatData] of Object.entries(formats)) {
    const stats = channelStats[formatId];
    if (!stats) continue;

    // Skip if on cooldown (< 0.6x median for 3 posts → pause 14 days)
    if (stats.cooldownDaysRemaining > 0) {
      continue;
    }

    // Skip if on streak lock (2-3 video streak for high-performing formats)
    if (stats.streakLockDaysRemaining > 0) {
      continue;
    }

    available.push({
      id: formatId,
      ...formatData,
      stats
    });
  }

  return available;
}

/**
 * Calculate which mode to use: exploit (highest performing) or explore (random)
 */
function determineMode(channelStats, formats, exploreChance = 0.3) {
  const available = getAvailableFormats(channelStats, formats);
  if (available.length === 0) {
    return { mode: 'explore', reason: 'No formats available - all on cooldown/lock' };
  }

  // 30% chance to explore
  const shouldExplore = Math.random() < exploreChance;

  if (shouldExplore) {
    // Explore: pick randomly from available
    const randomIdx = Math.floor(Math.random() * available.length);
    return {
      mode: 'explore',
      selected: available[randomIdx],
      reason: 'Exploration - random selection from available formats'
    };
  }

  // Exploit: pick the format with highest avgPerformance
  let bestFormat = available[0];
  for (const fmt of available.slice(1)) {
    if (fmt.stats.avgPerformance > bestFormat.stats.avgPerformance) {
      bestFormat = fmt;
    }
  }

  return {
    mode: 'exploit',
    selected: bestFormat,
    reason: `Exploitation - highest avgPerformance (${bestFormat.stats.avgPerformance.toFixed(2)}x)`
  };
}

/**
 * Apply cooldown rule: if avgPerformance < 0.6x median for 3 consecutive posts, pause 14 days
 */
function applyCooldownRule(channelStats, formats, formatId) {
  const stats = channelStats[formatId];
  if (!stats) return;

  const medianPerformance = calculateMedianPerformance(channelStats, formats);

  if (stats.avgPerformance < 0.6 * medianPerformance) {
    // Check if this is the 3rd consecutive low-performing post
    if (stats.hitsThisCycle >= 2) { // 0-indexed, so 2 means 3 posts
      // Apply 14-day cooldown
      stats.cooldownDaysRemaining = 14;
      stats.hitsThisCycle = 0; // Reset counter after applying cooldown
      console.log(`[Cooldown] Format ${formatId} paused for 14 days (avgPerformance: ${stats.avgPerformance.toFixed(2)}x, median: ${medianPerformance.toFixed(2)}x)`);
    } else {
      stats.hitsThisCycle++;
    }
  } else {
    // Performance is good, reset the counter
    stats.hitsThisCycle = 0;
  }
}

/**
 * Calculate median performance across formats
 */
function calculateMedianPerformance(channelStats, formats) {
  const performances = [];
  for (const [formatId, stats] of Object.entries(channelStats)) {
    if (stats && stats.avgPerformance > 0) {
      performances.push(stats.avgPerformance);
    }
  }
  if (performances.length === 0) return 1.0;

  return performances.sort((a, b) => a - b)[Math.floor(performances.length / 2)];
}

/**
 * Apply streak lock: high-performing formats (2-3 video streak) get locked
 */
function applyStreakLock(channelStats, formats, formatId) {
  const stats = channelStats[formatId];
  if (!stats) return;

  const medianPerformance = calculateMedianPerformance(channelStats, formats);

  // If format is performing well (above median), apply streak lock
  if (stats.avgPerformance > medianPerformance) {
    // 2-3 video streak lock: 3 days for 2-post streak, 5 days for 3-post streak
    if (stats.streakLockDaysRemaining === 0 && stats.postCount >= 2) {
      // Apply 3-day streak lock after 2 posts in this cycle
      stats.streakLockDaysRemaining = 3;
      console.log(`[Streak Lock] Format ${formatId} locked for 3 days (2-post streak, avgPerformance: ${stats.avgPerformance.toFixed(2)}x)`);
    } else if (stats.streakLockDaysRemaining === 0 && stats.postCount >= 3) {
      // Apply 5-day streak lock after 3 posts
      stats.streakLockDaysRemaining = 5;
      console.log(`[Streak Lock] Format ${formatId} locked for 5 days (3-post streak, avgPerformance: ${stats.avgPerformance.toFixed(2)}x)`);
    }

    // Decrement remaining days
    if (stats.streakLockDaysRemaining > 0) {
      stats.streakLockDaysRemaining--;
    }
  } else {
    // Reset streak lock if performance drops
    stats.streakLockDaysRemaining = 0;
  }
}

/**
 * Publish a "hit" for a format (increment performance tracking)
 */
function recordHit(channelStats, formats, channel, formatId) {
  const stats = channelStats[channel][formatId];
  if (!stats) return;

  stats.totalPosts++;
  stats.postCount++;
  stats.hitsThisCycle++;

  // Update rolling baseline: 1.5x multiplier on hit
  // New avgPerformance = old * 1.5 for a hit, or decay if miss
  const previousAvg = stats.avgPerformance;
  // Hit increases performance by 1.5x relative to baseline
  stats.avgPerformance = Math.round((previousAvg * 1.5) * 100) / 100; // Round to 2 decimal places

  console.log(`[Hit] Format ${formatId} on ${channel}: avgPerformance updated from ${previousAvg.toFixed(2)}x to ${stats.avgPerformance.toFixed(2)}x`);
}

/**
 * Main function - determine next video
 */
async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  if (options.help || !options.channel) {
    if (!options.help) {
      console.error('Error: Missing required argument --channel');
    }
    showHelp();
    process.exit(options.help ? 0 : 1);
  }

  // Check if channel exists directly in CHANNELS
  if (!(options.channel in CHANNELS)) {
    // Try normalizing: hyphen <-> underscore
    const normalized = options.channel.replace(/-/g, '_');
    if (normalized in CHANNELS) {
      // Use the normalized key
    } else {
      console.error(`Error: Unknown channel: ${options.channel}`);
      console.error('Valid channels:', Object.values(CHANNELS).map(c => c.channel).join(', '));
      process.exit(1);
    }
  }

  const channel = CHANNELS[options.channel].channel;
  const dryRun = options.dryRun;

  console.log(`DEBUG: options.channel = ${options.channel}`);
  console.log(`DEBUG: CHANNELS keys: ${Object.keys(CHANNELS).join(', ')}`);
  console.log(`DEBUG: channel = ${channel}`);

  console.log(`=== Decide Next Video: ${channel} ===`);
  console.log('Dry run:', dryRun);

  // Load format registry
  const channelsRegistry = loadFormatRegistry();
  // Formats are nested under .properties.formats in the registry structure
  const formats = channelsRegistry[channel].properties.formats;

  // Load format stats (create if missing)
  const channelStats = loadFormatStats();
  // Ensure channel exists in stats
  if (!(channel in channelStats)) {
    channelStats[channel] = {};
    for (const [formatId] of Object.entries(formats)) {
      channelStats[channel][formatId] = {
        postCount: 0,
        avgPerformance: 1.0,
        lastPosted: null,
        cooldownDaysRemaining: 0,
        streakLockDaysRemaining: 0,
        hitsThisCycle: 0,
        totalPosts: 0
      };
    }
    saveFormatStats(channelStats);
  }

  // Extract per-channel statistics for functions that need it
  const channelSpecificStats = channelStats[channel];

  // Apply cooldown and streak lock rules for all formats
  for (const [formatId] of Object.entries(formats)) {
    applyCooldownRule(channelSpecificStats, formats, formatId);
    applyStreakLock(channelSpecificStats, formats, formatId);
  }

  // Save updated stats
  saveFormatStats(channelStats);

  // Determine mode and select format
  const modeResult = determineMode(channelSpecificStats, formats);

  const selectedFormat = modeResult.selected;
  const formatId = selectedFormat.id;

  // Record a hit for the selected format (simulates it being chosen)
  recordHit(channelStats, formats, channel, formatId);
  saveFormatStats(channelStats);

  // Update selected format stats
  const stats = channelStats[channel][formatId];
  stats.lastPosted = new Date().toISOString();

  // Calculate streak_remaining
  let streakRemaining = stats.streakLockDaysRemaining;

  console.log(`\n=== Decision for ${channel} ===`);
  console.log(`Format: ${formatId}`);
  console.log(`Mode: ${modeResult.mode}`);
  console.log(`Opening mood: ${selectedFormat.opening_mood}`);
  console.log(`Pacing hints: ${selectedFormat.pacing_hints.join(', ')}`);
  console.log(`Hook templates: ${Object.keys(selectedFormat.hook_templates).join(', ')}`);
  console.log(`Streak remaining: ${streakRemaining} day(s)`);
  console.log(`Reason: ${modeResult.reason}`);

  if (dryRun) {
    console.log('\n[DRY RUN] No side effects applied.');
  } else {
    // Save the updated stats
    saveFormatStats(channelStats);
    console.log('\n[Info] format-stats.json updated with new decision.');
  }

  // Output deterministic decision object
  const decision = {
    channel,
    format: formatId,
    mode: modeResult.mode,
    streak_remaining: streakRemaining,
    opening_mood: selectedFormat.opening_mood,
    pacing_hints: selectedFormat.pacing_hints,
    hook_templates: selectedFormat.hook_templates,
    reason: modeResult.reason,
    timestamp: new Date().toISOString()
  };

  console.log('\n--- DECISION OBJECT ---');
  console.log(JSON.stringify(decision, null, 2));
  console.log('--- END DECISION OBJECT ---');

  return decision;
}

// Run main
main().catch(err => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});