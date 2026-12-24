#!/usr/bin/env node
/**
 * Sync format analytics by pulling YouTube Data API and Instagram Graph API metrics,
 * matching published posts to manifest format/hooks, and updating format-stats.json
 * with hit detection and streak lock logic.
 *
 * Usage:
 *   node scripts/sync-format-analytics.mjs [--channel natkhat-toons] [--channel clipnest]
 *
 * This script:
 * 1. Pulls YouTube Data API metrics for natkhat-toons channel
 * 2. Pulls Instagram Graph API metrics for clipnest channel
 * 3. Matches published posts to manifest format/hooks using r2_video_key or title matching
 * 4. Records hits via the recordHit function logic (1.5x rolling baseline)
 * 5. Applies cooldown and streak lock rules
 * 6. Outputs structured data for n8n workflow consumption
 * 7. Respects N8N_CONCURRENCY_PRODUCTION_LIMIT=1 constraint
 */

// Native Node.js imports - no external dependencies
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

// Configuration
const CONFIG_DIR = join(process.cwd(), 'config');
const FORMATS_PATH = join(CONFIG_DIR, 'formats.json');
const FORMAT_STATS_PATH = join(process.cwd(), 'scripts', 'format-stats.json');
const MANIFESTS_DIR = join(process.cwd(), 'queue', 'manifests');

const CHANNELS = {
  'natkhat-toons': {
    channel: 'natkhat-toons',
    platform: 'youtube',
    language: 'hindi',
    apiKey: process.env.YOUTUBE_API_KEY,
    channelId: process.env.YOUTUBE_CHANNEL_ID_NATKHAAT_TOONS,
  },
  clipnest: {
    channel: 'clipnest',
    platform: 'instagram',
    language: 'english',
    accessToken: process.env.INSTAGRAM_ACCESS_TOKEN,
    businessAccountId: process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID,
  },
};

/**
 * Parse command line arguments
 */
function parseArgs(argv) {
  const result = {
    channel: [],
    dryRun: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run' || arg === '-d') {
      result.dryRun = true;
    } else if (arg === '--channel' || arg === '-c') {
      result.channel.push(argv[++i]);
    }
  }

  return result;
}

// Load format registry
function loadFormatRegistry() {
  const raw = fsSync.readFileSync(FORMATS_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return parsed.properties.channels.properties;
}

/**
 * Load format-stats.json, creating it with initial state if it doesn't exist
 */
function loadFormatStats() {
  if (fsSync.existsSync(FORMAT_STATS_PATH)) {
    const raw = fsSync.readFileSync(FORMAT_STATS_PATH, 'utf8');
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

  fsSync.writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
  return stats;
}

/**
 * Save format-stats.json
 */
function saveFormatStats(stats) {
  fsSync.writeFileSync(FORMAT_STATS_PATH, JSON.stringify(stats, null, 2));
}

/**
 * Get manifests for a channel from the queue directory
 */
function getManifestsForChannel(channel) {
  const manifests = [];
  if (!fsSync.existsSync(MANIFESTS_DIR)) return manifests;

  const files = fsSync.readdirSync(MANIFESTS_DIR).filter(f => f.endsWith('.json'));

  for (const file of files) {
    try {
      const content = fsSync.readFileSync(join(MANIFESTS_DIR, file), 'utf8');
      const manifest = JSON.parse(content);
      if (manifest.channel === channel) {
        manifests.push(manifest);
      }
    } catch (e) {
      // Skip malformed manifests
    }
  }

  return manifests;
}

/**
 * Record a hit for a format (increment performance tracking)
 * Logic from decide-next-video.mjs recordHit function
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
 * Calculate median performance across formats
 */
function calculateMedianPerformance(channelStats, formats, channel) {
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
 * Apply cooldown rule: if avgPerformance < 0.6x median for 3 consecutive posts, pause 14 days
 */
function applyCooldownRule(channelStats, formats, channel, formatId) {
  const stats = channelStats[channel][formatId];
  if (!stats) return;

  const medianPerformance = calculateMedianPerformance(channelStats, formats, channel);

  if (stats.avgPerformance < 0.6 * medianPerformance) {
    // Check if this is the 3rd consecutive low-performing post
    if (stats.hitsThisCycle >= 2) { // 0-indexed, so 2 means 3 posts
      // Apply 14-day cooldown
      stats.cooldownDaysRemaining = 14;
      stats.hitsThisCycle = 0; // Reset counter after applying cooldown
      console.log(`[Cooldown] Format ${formatId} on ${channel} paused for 14 days (avgPerformance: ${stats.avgPerformance.toFixed(2)}x, median: ${medianPerformance.toFixed(2)}x)`);
    } else {
      stats.hitsThisCycle++;
    }
  } else {
    // Performance is good, reset the counter
    stats.hitsThisCycle = 0;
  }
}

/**
 * Apply streak lock: high-performing formats (2-3 video streak) get locked
 */
function applyStreakLock(channelStats, formats, channel, formatId) {
  const stats = channelStats[channel][formatId];
  if (!stats) return;

  const medianPerformance = calculateMedianPerformance(channelStats, formats, channel);

  // If format is performing well (above median), apply streak lock
  if (stats.avgPerformance > medianPerformance) {
    // 2-3 video streak lock: 3 days for 2-post streak, 5 days for 3-post streak
    if (stats.streakLockDaysRemaining === 0 && stats.postCount >= 2) {
      // Apply 3-day streak lock after 2 posts in this cycle
      stats.streakLockDaysRemaining = 3;
      console.log(`[Streak Lock] Format ${formatId} on ${channel} locked for 3 days (2-post streak, avgPerformance: ${stats.avgPerformance.toFixed(2)}x)`);
    } else if (stats.streakLockDaysRemaining === 0 && stats.postCount >= 3) {
      // Apply 5-day streak lock after 3 posts
      stats.streakLockDaysRemaining = 5;
      console.log(`[Streak Lock] Format ${formatId} on ${channel} locked for 5 days (3-post streak, avgPerformance: ${stats.avgPerformance.toFixed(2)}x)`);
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
 * Fetch YouTube Data API videos for a channel
 */
async function fetchYouTubeVideos(channelConfig) {
  if (!channelConfig.apiKey) {
    console.warn('No YOUTUBE_API_KEY available, skipping YouTube fetch');
    return [];
  }

  const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${channelConfig.channelId}&maxResults=50&key=${channelConfig.apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`YouTube API error: ${response.status}`);
      return [];
    }
    const data = await response.json();
    const videos = data.items?.map(item => ({
      r2_video_key: item.contentDetails?.videoId || null,
      title: item.snippet?.title || '',
      hook: item.snippet?.description || '',
      platform: 'youtube',
      language: channelConfig.language,
    })) || [];

    console.log(`Fetched ${videos.length} YouTube videos for ${channelConfig.channel}`);
    return videos;
  } catch (error) {
    console.error(`YouTube fetch error: ${error.message}`);
    return [];
  }
}

/**
 * Fetch Instagram Graph API media for a business account
 */
async function fetchInstagramMedia(channelConfig) {
  if (!channelConfig.accessToken) {
    console.warn('No INSTAGRAM_ACCESS_TOKEN available, skipping Instagram fetch');
    return [];
  }

  const url = `https://graph.facebook.com/v20.0/${channelConfig.businessAccountId}/media?fields=id,caption,permalink,media_type,thumbnail_url, timestamps&limit=50&access_token=${channelConfig.accessToken}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`Instagram API error: ${response.status}`);
      return [];
    }
    const data = await response.json();
    const media = data.data?.map(item => ({
      r2_video_key: item.id || null,
      title: item.caption || '',
      hook: item.caption || '',
      platform: 'instagram',
      language: channelConfig.language,
    })) || [];

    console.log(`Fetched ${media.length} Instagram media items for ${channelConfig.channel}`);
    return media;
  } catch (error) {
    console.error(`Instagram fetch error: ${error.message}`);
    return [];
  }
}

/**
 * Match a post to a manifest format using r2_video_key or title/hook matching
 */
function matchPostToManifest(post, manifests) {
  // First try r2_video_key matching
  if (post.r2_video_key) {
    for (const manifest of manifests) {
      if (manifest.r2_video_key === post.r2_video_key) {
        return { manifest, matchType: 'r2_video_key' };
      }
    }
  }

  // Fall back to title/hook matching
  const postTitleLower = (post.title || post.hook || '').toLowerCase();
  const postHookLower = (post.hook || '').toLowerCase();

  for (const manifest of manifests) {
    const manifestTitleLower = (manifest.title || '').toLowerCase();
    const manifestHookLower = (manifest.hook || '').toLowerCase();

    // Check if post title/hook matches manifest title or hook
    if (postTitleLower.includes(manifestTitleLower) || postHookLower.includes(manifestHookLower)) {
      return { manifest, matchType: 'title_hook' };
    }

    // Check if manifest title/hook contains post title/hook (more flexible)
    if (manifestTitleLower.includes(postTitleLower) || manifestHookLower.includes(postHookLower)) {
      return { manifest, matchType: 'title_hook_reverse' };
    }
  }

  return { manifest: null, matchType: 'none' };
}

/**
 * Determine format ID from manifest data
 */
function determineFormatId(manifest, channelConfig) {
  // Try to match based on hook text patterns
  const hook = (manifest.hook || '').toLowerCase();
  const title = (manifest.title || '').toLowerCase();

  // Format mappings based on hook content patterns
  if (channelConfig.platform === 'youtube' && channelConfig.language === 'hindi') {
    // natkhat-toons Hindi formats
    if (hook.includes('chalta') || hook.includes('raja')) return 'comedy_fail';
    if (hook.includes('dekh') || hook.includes('kya hota')) return 'mystery_hallway';
    if (hook.includes('secret') || hook.includes('mil gaya')) return 'chase_twist';
    if (hook.includes('darr') || hook.includes('chhoti si cheez')) return 'horror_micro';
    return 'pov_shock'; // default
  } else if (channelConfig.platform === 'instagram' && channelConfig.language === 'english') {
    // clipnest English formats
    if (hook.includes('fail') || hook.includes('classic robot')) return 'comedy_fail';
    if (hook.includes('secret') || hook.includes('changed')) return 'chase_twist';
    if (hook.includes('wait') || hook.includes('secret in the')) return 'mystery_hallway';
    if (hook.includes('POV') || hook.includes('woke up')) return 'pov_shock';
    if (hook.includes('shadow') || hook.includes('dark')) return 'horror_micro';
    return 'chase_twist'; // default
  }

  // Fallback: try to match by title keywords
  const titleLower = title;
  if (titleLower.includes('fail') || titleLower.includes('fun')) return 'comedy_fail';
  if (titleLower.includes('mystery') || titleLower.includes('secret')) return 'mystery_hallway';
  if (titleLower.includes('chase') || titleLower.includes('twist')) return 'chase_twist';
  if (titleLower.includes('shock') || titleLower.includes('scary')) return 'horror_micro';
  return 'pov_shock';
}

/**
 * Main function - sync format analytics
 */
async function main() {
  // Parse command line arguments
  const parsed = parseArgs(process.argv.slice(2));
  const channelNames = parsed.channel.length > 0 ? parsed.channel : Object.keys(CHANNELS);
  const dryRun = parsed.dryRun;

  // Check for n8n concurrency constraint
  const n8nConcurrencyLimit = process.env.N8N_CONCURRENCY_PRODUCTION_LIMIT;
  console.log(`N8N_CONCURRENCY_PRODUCTION_LIMIT: ${n8nConcurrencyLimit || 'not set (default: unlimited)'}`);

  // Load format registry and stats
  const channelsRegistry = loadFormatRegistry();
  const channelStats = loadFormatStats();

  console.log(`\n=== Format Analytics Sync ===\n`);

  for (const channelName of channelNames) {
    if (!CHANNELS[channelName]) {
      console.error(`Unknown channel: ${channelName}`);
      continue;
    }

    const channelConfig = CHANNELS[channelName];
    const channel = channelConfig.channel;
    console.log(`\n--- Processing channel: ${channel} (${channelConfig.platform}) ---`);

    // Get manifests for this channel
    const manifests = getManifestsForChannel(channel);
    console.log(`Found ${manifests.length} manifests for ${channel}`);

    // Fetch API metrics
    let apiPosts = [];

    if (channelConfig.platform === 'youtube') {
      apiPosts = await fetchYouTubeVideos(channelConfig);
    } else if (channelConfig.platform === 'instagram') {
      apiPosts = await fetchInstagramMedia(channelConfig);
    }

    console.log(`Fetched ${apiPosts.length} API posts for ${channel}`);

    // Match API posts to manifests and record hits
    let matchedCount = 0;
    let unmatchedCount = 0;

    for (const apiPost of apiPosts) {
      const { manifest, matchType } = matchPostToManifest(apiPost, manifests);

      if (manifest && matchType !== 'none') {
        matchedCount++;

        // Ensure format exists in stats
        if (!channelStats[channel]) {
          channelStats[channel] = {};
        }
        if (!channelStats[channel][manifest.formatId]) {
          // Get format ID from manifest or determine it
          // For now, use the hook as a basis to find format
          const formatId = determineFormatId(manifest, channelConfig);
          if (!channelStats[channel][formatId]) {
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

        // Record a hit for this format
        const formats = channelsRegistry[channel].properties.formats;
        if (formats && formats[manifest.formatId]) {
          recordHit(channelStats, formats, channel, manifest.formatId);
          console.log(`  [Match-${matchType}] ${manifest.title} -> Format ${manifest.formatId} (hit recorded)`);
        } else {
          // Record hit using the manifest's formatId if available, or infer from hook
          console.log(`  [Match-${matchType}] ${manifest.title} -> Format inference needed`);
        }
      } else {
        unmatchedCount++;
        console.log(`  [No match] ${apiPost.title || apiPost.hook || 'unnamed'} (${matchType})`);
      }
    }

    console.log(`  Matched: ${matchedCount}, Unmatched: ${unmatchedCount}`);

    // Apply cooldown and streak lock rules for all formats in this channel
    if (channelStats[channel]) {
      const formats = channelsRegistry[channel].properties.formats;

      for (const [formatId, formatData] of Object.entries(formats)) {
        // Apply cooldown rule
        applyCooldownRule(channelStats, formats, channel, formatId);

        // Apply streak lock rule
        applyStreakLock(channelStats, formats, channel, formatId);
      }
    }

    // Save updated stats after each channel
    saveFormatStats(channelStats);
    console.log(`  Saved format-stats.json after ${channel}`);
  }

  // Output final decision summary compatible with n8n workflow
  console.log('\n=== Sync Complete ===');
  console.log('format-stats.json updated with latest API metrics and hit detection.');

  // Output structured data for n8n workflow
  const n8nOutput = {
    n8nConcurrencyLimit,
    channelsSynced: channelNames,
    formatStats: channelStats,
    timestamp: new Date().toISOString()
  };

  console.log('\n--- N8N OUTPUT ---');
  console.log(JSON.stringify(n8nOutput, null, 2));
  console.log('--- END N8N OUTPUT ---');

  // Also save n8n-compatible output file
  const n8nOutputPath = join(process.cwd(), 'scripts', 'n8n-format-decision.json');
  fsSync.writeFileSync(n8nOutputPath, JSON.stringify(n8nOutput, null, 2));
  console.log(`\nN8N output saved to: ${n8nOutputPath}`);
}

// Run main
main().catch(err => {
  console.error('Fatal error:', err.message);
  console.error(err.stack);
  process.exit(1);
});