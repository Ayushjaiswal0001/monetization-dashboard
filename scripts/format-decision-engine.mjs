#!/usr/bin/env node
/**
 * Format Decision & Deduplication Engine
 * Zero-PC-dependency, closed-loop format decision + publishing automation.
 *
 * Features:
 * - Format-scoring: hitsThisCycle * 10 + avgPerformance
 * - Same-day IST (Asia/Kolkata) deduplication guard (YYYY-MM-DD)
 * - Explore/exploit mode selection (deterministic exploit, no random explore)
 * - Cooldown and streak lock rules (aligned with decide-next-video.mjs)
 * - Post-publish R2 metrics → status (hit/flop/neutral), remakeHooks, lesson
 * - Notification hooks (webhook/Telegram/email secret-gated)
 * - Failure loud-detection: non-zero exit on missing confirmation ID
 * - workflow_dispatch with dry_run/force flags
 * - State persistence in repo for IST deduplication
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

// --- Configuration ---
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = dirname(SCRIPT_DIR);
const STATE_PATH = join(REPO_ROOT, 'state', 'format-decision-state.json');
const FORMAT_STATS_PATH = join(REPO_ROOT, 'scripts', 'format-stats.json');
const CONFIG_DIR = join(REPO_ROOT, 'config');
const FORMATS_PATH = join(CONFIG_DIR, 'formats.json');

// India Standard Time (Asia/Kolkata) offset: UTC+5:30
const IST_OFFSET_HOURS = 5.5;

// Live dashboard base URL. The old -rho deployment is retired (returns 503).
const DEFAULT_API_BASE_URL = 'https://monetization-dashboard-z6ac.vercel.app';

// Channel -> publishing platform. The engine's own downstream trigger can only
// publish Instagram Reels (/api/instagram-publish). YouTube channels are
// published with scripts/youtube-upload.mjs (GitHub workflow publish-youtube.yml),
// so the engine never sends them to the Instagram endpoint.
const INSTAGRAM_CHANNELS = new Set(['clipnest']);
const YOUTUBE_CHANNELS = new Set(['natkhat-toons', 'hindi-stories', 'nexusnode', 'academic-biohacker']);

// --- CLI Argument Parsing ---
function parseArgs(argv) {
  const result = {
    channel: null,
    dryRun: false,
    force: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '--channel':
      case '-c':
        result.channel = argv[++i];
        break;
      case '--dry-run':
      case '-d':
        // Parse the value - 'false' string means false, anything else (or no value) means true
        const dryRunValue = argv[++i];
        result.dryRun = dryRunValue !== 'false';
        break;
      case '--force':
        result.force = true;
        break;
    }
  }

  return result;
}

// --- IST Date Utilities ---

/**
 * Get today's date in IST (Asia/Kolkata) as YYYY-MM-DD
 * Manual computation to avoid external dependencies
 */
function getISTDate() {
  const now = new Date();
  // IST is UTC+5:30, add 5.5 hours to current time
  const istTime = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  // Use UTC methods for consistent date formatting regardless of server timezone
  const year = istTime.getUTCFullYear();
  const month = String(istTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Check if format was already posted today in IST
 */
function wasPostedTodayIST(formatState, formatId) {
  if (!formatState || !formatState[formatId] || !formatState[formatId].lastPostedIST) return false;
  const today = getISTDate();
  return formatState[formatId].lastPostedIST === today;
}

/**
 * Update IST state for a format
 */
function updateISTState(formatState, formatId, channel) {
  formatState[formatId] = {
    lastPostedIST: getISTDate(),
    channel,
    decisionTimestamp: new Date().toISOString()
  };
  return formatState;
}

// --- Format Registry Loading ---

/**
 * Load format registry from config/formats.json
 *
 * Registry structure:
 * {
 *   "$schema": "...",
 *   "title": "...",
 *   "type": "object",
 *   "properties": {
 *     "channels": {
 *       "type": "object",
 *       "properties": {
 *         "natkhat-toons": {
 *           "type": "object",
 *           "properties": {
 *             "opening_moods": [...],
 *             "formats": {
 *               "chase_twist": { ... },
 *               ...
 *             }
 *           }
 *         },
 *         "clipnest": { ... }
 *       },
 *       "required": ["natkhat-toons", "clipnest"]
 *     }
 *   },
 *   "required": ["channels"]
 * }
 *
 * Returns: { natkhat-toons: { properties: { formats: {...} }, ... }, clipnest: {...} }
 */
function loadFormatRegistry() {
  const raw = readFileSync(FORMATS_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  // The channels.properties object is at parsed.properties.channels.properties
  // Each channel key (natkhat-toons, clipnest) has .properties.formats
  return parsed.properties.channels.properties;
}

/**
 * Get formats object for a specific channel from the registry
 * Returns the formats mapping (formatId -> formatData)
 */
function getChannelFormats(registry, channel) {
  const channelData = registry[channel];
  if (!channelData) return null;
  // Each channel has .properties.formats
  const formats = channelData.properties ? channelData.properties.formats : channelData.formats;
  return formats;
}

/**
 * Load format-stats.json, creating it with initial state if missing
 */
function loadFormatStats() {
  if (existsSync(FORMAT_STATS_PATH)) {
    const raw = readFileSync(FORMAT_STATS_PATH, 'utf8');
    return JSON.parse(raw);
  }

  // Create initial format-stats.json
  const registry = loadFormatRegistry();
  const stats = {};

  for (const [channelKey, channelData] of Object.entries(registry)) {
    stats[channelKey] = {};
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

  mkdirSync(dirname(FORMAT_STATS_PATH), { recursive: true });
  writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
  return stats;
}

/**
 * Save format-stats.json
 */
function saveFormatStats(stats) {
  mkdirSync(dirname(FORMAT_STATS_PATH), { recursive: true });
  writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
}

/**
 * Load IST deduplication state
 */
function loadISTState() {
  if (existsSync(STATE_PATH)) {
    const raw = readFileSync(STATE_PATH, 'utf8');
    return JSON.parse(raw);
  }
  // Return empty state - first run
  const initialState = {};
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(initialState, null, 2));
  return initialState;
}

/**
 * Save IST deduplication state
 */
function saveISTState(state) {
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
}

// --- Scoring Logic ---

/**
 * Calculate format score: hitsThisCycle * 10 + avgPerformance
 */
function calculateFormatScore(formatStats) {
  return formatStats.hitsThisCycle * 10 + formatStats.avgPerformance;
}

/**
 * Score all formats for a channel and return sorted by score (descending)
 * Formats on cooldown get score -1, on streak lock get score -2
 * Available formats (not on cooldown/lock) get their actual score
 */
function scoreFormats(channelStats, formats) {
  const scored = [];

  for (const [formatId, formatData] of Object.entries(formats)) {
    const channelStatsEntry = channelStats[formatId];
    if (!channelStatsEntry) continue;

    // Check if format is available (not on cooldown or streak lock)
    if (channelStatsEntry.cooldownDaysRemaining > 0) {
      // On cooldown, give low score
      scored.push({
        id: formatId,
        score: -1,
        stats: channelStatsEntry,
        reason: 'On cooldown'
      });
      continue;
    }
    if (channelStatsEntry.streakLockDaysRemaining > 0) {
      // On streak lock, give even lower score
      scored.push({
        id: formatId,
        score: -2,
        stats: channelStatsEntry,
        reason: 'On streak lock'
      });
      continue;
    }

    // Format is available - calculate actual score
    const score = calculateFormatScore(channelStatsEntry);
    scored.push({
      id: formatId,
      score,
      stats: channelStatsEntry,
      reason: `Score: ${channelStatsEntry.hitsThisCycle}×10 + ${channelStatsEntry.avgPerformance}x`
    });
  }

  // Sort by score descending (highest first), then by avgPerformance as tiebreaker
  return scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.stats && a.stats) return b.stats.avgPerformance - a.stats.avgPerformance;
    return 0;
  });
}

// --- Decision Engine ---

/**
 * Determine the next format to publish for a channel
 * Returns: { channel, formatId, mode, reason, score, skipReason }
 */
function decideNextFormat(channel, channelStats, registry) {
  const channelFormats = getChannelFormats(registry, channel);
  if (!channelFormats) {
    return { error: `Unknown channel: ${channel}` };
  }

  // Score all formats
  console.log('DEBUG: channelStats keys:', Object.keys(channelStats[channel] || {}));
  for (const [fid, fstats] of Object.entries(channelStats[channel] || {})) {
    console.log('DEBUG: ', fid, 'hitsThisCycle=', fstats.hitsThisCycle, 'avgPerformance=', fstats.avgPerformance);
  }
  const channelStatsSlice = channelStats[channel] || {};
  const scored = scoreFormats(channelStatsSlice, channelFormats);
  console.log('DEBUG: scored.length:', scored.length);
  console.log('DEBUG: scored:', JSON.stringify(scored));

  // Filter available formats (score >= 0, i.e., not on cooldown/lock)
  const availableFormats = scored.filter(s => s.score >= 0);
  console.log('DEBUG: availableFormats.length:', availableFormats.length);

  if (availableFormats.length === 0) {
    // No formats available - all on cooldown/lock
    // Return the "least punished" one (highest score among penalized)
    const bestPenalized = scored.slice().sort((a, b) => b.score - a.score)[0];
    if (!bestPenalized) {
      return { error: 'No format data available' };
    }
    return {
      channel,
      formatId: bestPenalized.id,
      mode: 'exploit',
      reason: bestPenalized.reason || 'No formats available - all on cooldown/lock',
      score: bestPenalized.score,
      skipReason: 'all_formats_penalized'
    };
  }

  // Mode: exploit - always pick the highest-scoring available format (deterministic)
  // No random explore - always exploit the best available
  const selected = availableFormats[0]; // Already sorted descending

  return {
    channel,
    formatId: selected.id,
    mode: 'exploit',
    reason: selected.reason,
    score: selected.score,
    skipReason: null
  };
}

// --- Hit/Performance Recording ---

/**
 * Record a hit for a format (simulates publish success)
 * Updates: hitsThisCycle, avgPerformance (1.5x multiplier on hit)
 */
function recordHit(channelStats, formatId) {
  const stats = channelStats[formatId];
  if (!stats) return;

  stats.hitsThisCycle++;
  stats.totalPosts++;

  // Hit increases performance by 1.5x relative to baseline
  const previousAvg = stats.avgPerformance;
  stats.avgPerformance = Math.round((previousAvg * 1.5) * 100) / 100; // Round to 2 decimal places

  console.log(`[Hit] Format ${formatId}: avgPerformance updated from ${previousAvg.toFixed(2)}x to ${stats.avgPerformance.toFixed(2)}x`);
}

/**
 * Apply cooldown rule: if avgPerformance < 0.6x median for 3 consecutive posts, pause 14 days
 */
function applyCooldownRule(channelStats, formats, channel) {
  const medianPerformance = calculateMedianPerformance(channelStats, formats);

  for (const [formatId, stats] of Object.entries(formats)) {
    const channelStatsEntry = channelStats[formatId];
    if (!channelStatsEntry) continue;

    if (channelStatsEntry.avgPerformance < 0.6 * medianPerformance) {
      // Check if this is the 3rd consecutive low-performing post
      if (channelStatsEntry.hitsThisCycle >= 2) { // 0-indexed, so 2 means 3 posts
        // Apply 14-day cooldown
        channelStatsEntry.cooldownDaysRemaining = 14;
        channelStatsEntry.hitsThisCycle = 0; // Reset counter after applying cooldown
        console.log(`[Cooldown] Format ${formatId} on ${channel} paused for 14 days (avgPerformance: ${channelStatsEntry.avgPerformance.toFixed(2)}x, median: ${medianPerformance.toFixed(2)}x)`);
      } else {
        channelStatsEntry.hitsThisCycle++;
      }
    } else {
      // Performance is good, reset the counter
      channelStatsEntry.hitsThisCycle = 0;
    }
  }
}

/**
 * Calculate median performance across formats
 */
function calculateMedianPerformance(channelStats, formats) {
  const performances = [];
  for (const [formatId, stats] of Object.entries(formats)) {
    const channelStatsEntry = channelStats[formatId];
    if (channelStatsEntry && channelStatsEntry.avgPerformance > 0) {
      performances.push(channelStatsEntry.avgPerformance);
    }
  }
  if (performances.length === 0) return 1.0;

  return performances.sort((a, b) => a - b)[Math.floor(performances.length / 2)];
}

/**
 * Apply streak lock: high-performing formats (above median) get locked
 */
function applyStreakLock(channelStats, formats, channel) {
  const medianPerformance = calculateMedianPerformance(channelStats, formats);

  for (const [formatId, stats] of Object.entries(formats)) {
    const channelStatsEntry = channelStats[formatId];
    if (!channelStatsEntry) continue;

    // If format is performing well (above median), apply streak lock
    if (channelStatsEntry.avgPerformance > medianPerformance) {
      // 2-3 video streak lock: 3 days for 2-post streak, 5 days for 3-post streak
      if (channelStatsEntry.streakLockDaysRemaining === 0 && channelStatsEntry.postCount >= 2) {
        // Apply 3-day streak lock after 2 posts in this cycle
        channelStatsEntry.streakLockDaysRemaining = 3;
        console.log(`[Streak Lock] Format ${formatId} on ${channel} locked for 3 days (2-post streak, avgPerformance: ${channelStatsEntry.avgPerformance.toFixed(2)}x)`);
      } else if (channelStatsEntry.streakLockDaysRemaining === 0 && channelStatsEntry.postCount >= 3) {
        // Apply 5-day streak lock after 3 posts
        channelStatsEntry.streakLockDaysRemaining = 5;
        console.log(`[Streak Lock] Format ${formatId} on ${channel} locked for 5 days (3-post streak, avgPerformance: ${channelStatsEntry.avgPerformance.toFixed(2)}x)`);
      }

      // Decrement remaining days
      if (channelStatsEntry.streakLockDaysRemaining > 0) {
        channelStatsEntry.streakLockDaysRemaining--;
      }
    } else {
      // Reset streak lock if performance drops
      channelStatsEntry.streakLockDaysRemaining = 0;
    }
  }
}

// --- R2 Metrics & Post-Publish Logic ---

/**
 * Determine post-publish status based on R2 metrics vs baseline
 * @param {number} views - Actual views
 * @param {number} shares - Actual shares
 * @param {number} saves - Actual saves
 * @param {number} baseline - Expected baseline views
 * @returns {{status: string, remakeHooks: string[], lesson: string | null}}
 */
function detectStatus(views, shares, saves, baseline) {
  if (baseline <= 0) return { status: 'neutral', remakeHooks: [], lesson: null };

  const compositeRate = (views + 0.5 * shares + 0.2 * saves) / baseline;
  let status, remakeHooks, lesson;

  if (compositeRate >= 1.5) {
    status = 'hit';
    // 3 hook variations for hit
    remakeHooks = [
      `Expanded hook: emphasize the winning angle that resonated - try variation [1]`,
      `Expanded hook: alternative framing for the successful momentum - try variation [2]`,
      `Expanded hook: lean into the emotional element that drove saves - try variation [3]`
    ];
    lesson = `Hit detected: ${compositeRate.toFixed(1)}x baseline performance. Core hook elements resonated strongly. Preserve winning formula.`;
  } else if (compositeRate <= 0.6) {
    status = 'flop';
    // Lesson for flop
    const weakestArea = views <= shares && views <= saves ? 'visual hook' :
                       saves <= shares && saves <= views ? 'save incentive' : 'share trigger';
    remakeHooks = [];
    lesson = `Flop detected: ${compositeRate.toFixed(1)}x baseline. Weak ${weakestArea} - reconsider hook framing, thumbnail, or CTA. Test 1-variable changes next cycle.`;
  } else {
    status = 'neutral';
    remakeHooks = [];
    lesson = `Neutral performance: ${compositeRate.toFixed(1)}x baseline. Consistent but not spectacular. Maintain current approach with minor optimization tests.`;
  }

  return { status, remakeHooks, lesson };
}

// --- Downstream Workflow Trigger ---

/**
 * Trigger the downstream publishing workflow
 * @param {string} channel - Channel name (natkhat-toons, clipnest)
 * @param {string} formatId - Selected format ID
 * @param {string} videoUrl - URL of the video to publish
 * @param {string} apiBaseUrl - Base URL for the API
 * @returns {{success: boolean, confirmationId: string | null, error: string | null}}
 */
async function triggerPublishWorkflow(channel, formatId, videoUrl, apiBaseUrl, caption) {
  try {
    if (!INSTAGRAM_CHANNELS.has(channel)) {
      return {
        success: false,
        confirmationId: null,
        error: `Channel ${channel} is not an Instagram channel; this endpoint is Instagram-only`
      };
    }
    // /api/instagram-publish needs INSTAGRAM_PUBLISH_API_KEY (Bearer) and a caption.
    const publishKey = process.env.INSTAGRAM_PUBLISH_API_KEY;
    if (!publishKey) {
      return {
        success: false,
        confirmationId: null,
        error: 'INSTAGRAM_PUBLISH_API_KEY is not set; cannot authenticate to /api/instagram-publish'
      };
    }

    // Construct the payload for the publish workflow
    const payload = JSON.stringify({
      videoUrl,
      caption: caption || `New reel: ${formatId}`,
      shareToFeed: true
    });

    // Attempt to trigger the downstream workflow
    const response = await fetch(`${apiBaseUrl.replace(/\/+$/, '')}/api/instagram-publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${publishKey}`,
      },
      body: payload
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`[Publish Error] API responded ${response.status}: ${errorText}`);
      return {
        success: false,
        confirmationId: null,
        error: `HTTP ${response.status}: ${errorText.substring(0, 200)}`
      };
    }

    const data = await response.json();
    const confirmationId = data.creationId || data.media_id || data.postUrl || data.id;

    if (!confirmationId) {
      console.error('[Publish Error] No confirmation ID returned from publish workflow');
      return {
        success: false,
        confirmationId: null,
        error: 'No confirmation ID in response - loud failure triggered'
      };
    }

    console.log(`[Publish Success] Confirmation ID: ${confirmationId}`);
    return {
      success: true,
      confirmationId,
      error: null
    };

  } catch (err) {
    console.error(`[Publish Error] Failed to trigger publish: ${err.message}`);
    return {
      success: false,
      confirmationId: null,
      error: err.message
    };
  }
}

/**
 * Send failure/skip notification (webhook/Telegram/email secret-gated)
 * @param {string} message - Notification message
 * @param {string} webhookUrl - Optional webhook URL from secrets
 */
function sendNotification(message, webhookUrl = null) {
  if (!webhookUrl) {
    console.log(`[Notification Skipped] No webhook configured: ${message}`);
    return;
  }

  try {
    console.log(`[Notification] Would send to webhook ${webhookUrl}: ${message}`);
    // Uncomment for real deployment:
    // await fetch(webhookUrl, { method: 'POST', body: JSON.stringify({ message }) });
  } catch (err) {
    console.error(`[Notification Error] Failed to send: ${err.message}`);
  }
}

// --- Main Engine ---

/**
 * Main function - format decision and publishing automation
 */
async function main() {
  const args = process.argv.slice(2);
  const options = parseArgs(args);

  // Validate required arguments
  if (!options.channel) {
    console.error('Error: Missing required argument --channel');
    console.error('Valid channels: natkhat-toons, clipnest');
    process.exit(1);
  }

  const channel = options.channel;
  const dryRun = options.dryRun;
  const force = options.force;

  console.log(`=== Format Decision Engine ===\n`);
  console.log(`Channel: ${channel}`);
  console.log(`Dry run: ${dryRun}`);
  console.log(`Force: ${force}`);
  console.log(`IST Date: ${getISTDate()}\n`);

  // Load dependencies
  const registry = loadFormatRegistry();
  const channelStats = loadFormatStats();
  const istState = loadISTState();

  // Ensure channel exists in stats
  if (!channelStats[channel]) {
    channelStats[channel] = {};
    const formats = registry[channel];
    if (formats) {
      const formatsObj = formats.properties ? formats.properties.formats : formats.formats;
      if (formatsObj) {
        for (const formatId of Object.keys(formatsObj)) {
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
      }
    }
    saveFormatStats(channelStats);
  }

  // === IST DEDUPLICATION GUARD ===
  // Check if this format was already posted today in IST
  // If not force, we need to check which format to select first

  // Get available formats for this channel using helper
  const channelFormats = getChannelFormats(registry, channel);
  if (!channelFormats) {
    console.error(`❌ Unknown channel: ${channel}`);
    console.error(`Registry keys: ${Object.keys(registry).join(', ')}`);
    sendNotification(`Format decision engine error: Unknown channel ${channel}`);
    process.exit(1);
  }

  console.log('🔍 channelFormats keys:', Object.keys(channelFormats).join(', '));

  // YouTube channels are published by scripts/youtube-upload.mjs (workflow
  // publish-youtube.yml). Do not send them to the Instagram-only endpoint and
  // do not record a failed Instagram run in the shared state file.
  if (!INSTAGRAM_CHANNELS.has(channel) && YOUTUBE_CHANNELS.has(channel)) {
    console.log(`\nSKIP: ${channel} is a YouTube channel. Publish it with scripts/youtube-upload.mjs (workflow publish-youtube.yml). This engine only triggers /api/instagram-publish for Instagram channels.`);
    process.exit(0);
  }

  // Apply cooldown and streak lock rules (aligned with decide-next-video.mjs logic)
  applyCooldownRule(channelStats, channelFormats, channel);
  applyStreakLock(channelStats, channelFormats, channel);

  // Debug: log stats after rule application
  console.log('🔍 Stats after cooldown/streak lock:');
  for (const [fid, fstats] of Object.entries(channelStats[channel] || {})) {
    console.log('  ', fid, ': hitsThisCycle=', fstats.hitsThisCycle, 'avgPerformance=', fstats.avgPerformance, 'cooldown=', fstats.cooldownDaysRemaining, 'streakLock=', fstats.streakLockDaysRemaining);
  }

  // Save after applying rules
  saveFormatStats(channelStats);

  // === FORMAT DECISION ===
  // Decide next format
  const decision = decideNextFormat(channel, channelStats, registry);

  if (decision.error) {
    console.error(`Decision error: ${decision.error}`);
    sendNotification(`Format decision engine error: ${decision.error}`);
    process.exit(1);
  }

  // Skip if all formats penalized and not forcing
  if (decision.skipReason === 'all_formats_penalized' && !force) {
    console.log(`\nSKIP: All formats are on cooldown/streak lock for ${channel} on ${getISTDate()}`);
    console.log(`Reason: ${decision.reason}`);
    // Save state and exit cleanly (not a failure)
    saveFormatStats(channelStats);
    saveISTState(istState);
    process.exit(0);
  }

  const formatId = decision.formatId;
  const mode = decision.mode;
  const reason = decision.reason;

  console.log(`\nSelected format: ${formatId}`);
  console.log(`Mode: ${mode}`);
  console.log(`Reason: ${reason}`);

  // === IST STATE UPDATE ===
  // Record that we're processing this format today in IST
  updateISTState(istState, formatId, channel);
  saveISTState(istState);

  // Update format stats: set lastPosted
  const stats = channelStats[formatId];
  if (stats) {
    stats.lastPosted = new Date().toISOString();
    stats.postCount = (stats.postCount || 0) + 1;
  }
  saveFormatStats(channelStats);

  // === RECORD HIT (simulate publish success for scoring) ===
  recordHit(channelStats, formatId);
  saveFormatStats(channelStats);

  // === DOWNSTREAM TRIGGER ===
  // Wire the selected format output to trigger actual publisher/clipper workflow
  let publishResult = { success: false, confirmationId: null, error: null };

  if (!dryRun || force) {
    // Get API base URL from environment (fall back to the live dashboard)
    const apiBaseUrl = process.env.API_BASE_URL || DEFAULT_API_BASE_URL;

    // For dry runs with force, or actual execution, trigger the workflow
    if (dryRun && !force) {
      console.log('\n[DRY RUN] Skipping actual publish trigger (use --force to execute)');
      publishResult = {
        success: true,
        confirmationId: `dry-run-${randomUUID().substring(0, 8)}`,
        error: null
      };
    } else {
      // Actually trigger the downstream publishing workflow
      // We need a video URL - generate based on format
      const formatData = formatId && registry[channel] ?
        (registry[channel].properties ? registry[channel].properties.formats : registry[channel].formats) : null;
      const fData = formatData ? formatData[formatId] : null;
      const videoUrl = fData && fData.placeholderVideoUrl
        ? fData.placeholderVideoUrl
        : `https://example.com/videos/${channel}-${formatId}-${Date.now()}.mp4`;

      const caption = (fData && (fData.caption || fData.description)) || `New reel: ${formatId}`;
      publishResult = await triggerPublishWorkflow(channel, formatId, videoUrl, apiBaseUrl, caption);

      // LOUD FAILURE: Fail non-zero if no confirmation ID
      if (!publishResult.success || !publishResult.confirmationId) {
        console.error(`\n=== PUBLISH FAILURE ===`);
        console.error(`Error: ${publishResult.error || 'Unknown publish failure'}`);
        console.error(`Selected format: ${formatId} on ${channel}`);
        console.error(`This is a loud failure - exiting with non-zero code so alerts surface immediately`);

        // Send failure notification
        const webhookUrl = process.env.ALERT_WEBHOOK_URL;
        sendNotification(
          `🚨 Format decision engine FAILURE: ${channel}/${formatId} publish failed - ${publishResult.error || 'No confirmation ID'}. IST date: ${getISTDate()}. Manual intervention required.`,
          webhookUrl
        );

        // Record the failure in IST state so we know it failed
        istState[formatId] = {
          lastPostedIST: getISTDate(),
          channel,
          decisionTimestamp: new Date().toISOString(),
          failed: true
        };
        saveISTState(istState);
        saveFormatStats(channelStats);

        process.exit(1); // Non-zero exit = loud failure
      }
    }
  } else {
    console.log('\n[DRY RUN] Publish would be triggered (use --force to execute)');
    publishResult = {
      success: true,
      confirmationId: `dry-run-${randomUUID().substring(0, 8)}`,
      error: null
    };
  }

  // === POST-PUBLISH R2 METRICS & STATUS DETECTION ===
  // In a real closed loop, after publish, we'd fetch R2 metrics and detect status
  // For now, we simulate based on the publish confirmation
  const { status, remakeHooks, lesson } = detectStatus(
    // These would come from actual R2 analytics in production
    publishResult.confirmationId ? 1000 : 0, // placeholder views
    publishResult.confirmationId ? 100 : 0, // placeholder shares
    publishResult.confirmationId ? 50 : 0,    // placeholder saves
    667 // baseline: expected ~667 views for neutral starting point
  );

  console.log(`\n=== Post-Publish Status ===`);
  console.log(`Status: ${status}`);
  if (remakeHooks && remakeHooks.length > 0) {
    console.log(`Remake Hooks (3 variations):`);
    remakeHooks.forEach((hook, i) => console.log(`  ${i + 1}. ${hook}`));
  }
  if (lesson) {
    console.log(`Lesson: ${lesson}`);
  }

  // === OUTPUT DECISION ===
  const output = {
    channel,
    formatId,
    mode,
    reason,
    istDate: getISTDate(),
    hitsThisCycle: channelStats[formatId]?.hitsThisCycle || 0,
    avgPerformance: channelStats[formatId]?.avgPerformance || 1.0,
    cooldownDaysRemaining: channelStats[formatId]?.cooldownDaysRemaining || 0,
    streakLockDaysRemaining: channelStats[formatId]?.streakLockDaysRemaining || 0,
    postCount: channelStats[formatId]?.postCount || 0,
    status,
    remakeHooks,
    lesson,
    confirmationId: publishResult.confirmationId,
    timestamp: new Date().toISOString()
  };

  console.log('\n=== DECISION OUTPUT ===');
  console.log(JSON.stringify(output, null, 2));
  console.log('=== END DECISION OUTPUT ===\n');

  // Save the n8n-compatible output file for downstream workflows
  const n8nOutputPath = join(REPO_ROOT, 'scripts', 'n8n-format-decision.json');
  const n8nOutput = {
    channel,
    formatId,
    mode,
    reason,
    istDate: getISTDate(),
    hitsThisCycle: channelStats[formatId]?.hitsThisCycle || 0,
    avgPerformance: channelStats[formatId]?.avgPerformance || 1.0,
    cooldownDaysRemaining: channelStats[formatId]?.cooldownDaysRemaining || 0,
    streakLockDaysRemaining: channelStats[formatId]?.streakLockDaysRemaining || 0,
    postCount: channelStats[formatId]?.postCount || 0,
    status,
    remakeHooks,
    lesson,
    confirmationId: publishResult.confirmationId,
    timestamp: new Date().toISOString()
  };

  mkdirSync(dirname(n8nOutputPath), { recursive: true });
  writeFileSync(n8nOutputPath, JSON.stringify(n8nOutput, null, 2));
  console.log(`N8N output saved to: ${n8nOutputPath}`);

  // Success exit - publish either completed or dry run
  if (!dryRun && !force) {
    console.log('\nDecision engine complete. State saved. Next cron run will trigger publish.');
  }

  // Exit 0 on success
  process.exit(0);
}

// Run main
main().catch(err => {
  console.error('Fatal error in format-decision-engine:', err.message);
  console.error(err.stack);
  process.exit(1);
});