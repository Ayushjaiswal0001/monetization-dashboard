/** @type {import('next').NextConfig} */
const path = require('path');
const fs = require('fs');

// Build-time snapshot of local state/ and queue/ files for /api/channel-health.
// Vercel serverless does not ship those folders, so read them once at build time.
function buildChannelHealthSnapshot() {
  const root = __dirname;
  const draftCount = (dir) => {
    try {
      return fs.readdirSync(path.join(root, dir)).filter((name) => /\.(mp4|mov)$/i.test(name)).length;
    } catch {
      return null;
    }
  };
  const episodeCount = (dir) => {
    try {
      return fs.readdirSync(path.join(root, dir), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, dir, entry.name, 'episode.json')))
        .length;
    } catch {
      return null;
    }
  };
  const dirs = ['queue/natkhat-toons', 'queue/hindi-stories', 'queue/clipnest'];
  const drafts = {};
  const episodes = {};
  for (const dir of dirs) {
    drafts[dir] = draftCount(dir);
    episodes[dir] = episodeCount(dir);
  }
  try {
    const decisionState = JSON.parse(fs.readFileSync(path.join(root, 'state', 'format-decision-state.json'), 'utf8'));
    return { builtAt: new Date().toISOString(), decisionState, drafts, episodes };
  } catch (error) {
    return {
      builtAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
      drafts,
      episodes,
    };
  }
}

// Build-time snapshot of the Natkhat Toons episode manifest for the read-only
// manifest inspector on the dashboard home page. Read-only, no state changes.
function buildManifestSnapshot() {
  const file = path.join(__dirname, 'queue', 'natkhat-toons', 'momo-sneeze-kite', 'resolved-manifest.json');
  const manifestPath = 'queue/natkhat-toons/momo-sneeze-kite/resolved-manifest.json';
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    const clips = Array.isArray(m.clips) ? m.clips : [];
    const characters = Array.isArray(m.characters) ? m.characters : [];
    return {
      available: true,
      manifestPath,
      episode: m.episode || 'momo-sneeze-kite',
      title: m.title || '',
      channel: m.channel || 'natkhat-toons',
      language: m.language || '',
      clipCount: clips.length,
      totalDurationSec: Number(m.total_duration_sec) || 0,
      wordCount: Number(m.word_count) || 0,
      voice: m.voice || null,
      characters: characters.map((c) => ({
        id: String(c.id || ''),
        move: String(c.move || ''),
      })),
      clips: clips.map((c) => ({
        sceneId: Number(c.scene_id) || 0,
        durationSec: Number(c.duration_sec) || 0,
        narration: String(c.narration || ''),
      })),
      // Render target from scripts/build_momo_episode.py (loudnorm I=-14, 48 kHz stereo AAC 192k).
      renderSpec: { loudnessLufs: -14, truePeakDb: -1.5, sampleRate: 48000, channels: 2, codec: 'AAC', bitrateKbps: 192 },
    };
  } catch (error) {
    return { available: false, manifestPath, error: error instanceof Error ? error.message : String(error) };
  }
}

const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  // Removed output: 'standalone' - Vercel handles Next.js deployment natively
  typescript: {
    // TypeScript compiles successfully - no need to ignore errors
  },
  eslint: {
    // eslint-disable-next-line
  },
  webpack: (config, { isServer }) => {
    // Alias large directories to empty placeholder to speed up builds
    if (!isServer) {
      config.resolve.alias['pluggins-extracted'] = path.join(__dirname, 'EMPTY');
      config.resolve.alias['.agents'] = path.join(__dirname, 'EMPTY');
      config.resolve.alias['audits'] = path.join(__dirname, 'EMPTY');
      config.resolve.alias['ruflo'] = path.join(__dirname, 'EMPTY');
    }
    return config;
  },
  // Local channel-health snapshot, computed at build time and read by /api/channel-health.
  env: {
    CHANNEL_HEALTH_SNAPSHOT: JSON.stringify(buildChannelHealthSnapshot()),
    MOMO_MANIFEST_SNAPSHOT: JSON.stringify(buildManifestSnapshot()),
  },
  // Optimize images
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.githubusercontent.com',
      },
      {
        protocol: 'https',
        hostname: '**.vercel.app',
      },
    ],
  },
};

module.exports = nextConfig;