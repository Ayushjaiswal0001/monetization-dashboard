/** @type {import('next').NextConfig} */
const path = require('path');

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
  // /api/channel-health reads state/ and queue/ files at runtime; include them in the serverless bundle.
  experimental: {
    outputFileTracingIncludes: {
      '/api/channel-health': ['./state/**/*', './queue/**/*'],
    },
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