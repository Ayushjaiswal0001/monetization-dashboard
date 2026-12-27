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