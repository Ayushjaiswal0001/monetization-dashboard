// Health check endpoint for Vercel and other platforms
// Used to verify the application is running correctly.
// Reports 503 (degraded) when a required secret is missing so uptime
// monitors and deployment checks catch misconfiguration instead of a false green.

const REQUIRED_VARS = [
  'YOUTUBE_API_KEY',
  'AGENT_REACH_API_KEY',
  'WEBHOOK_SECRET',
  'CRON_SECRET',
  'DATABASE_URL'
];

export default function healthHandler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', ['GET', 'HEAD']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const missingVars = REQUIRED_VARS.filter(varName => !process.env[varName]);
  const healthy = missingVars.length === 0;

  res.setHeader('Cache-Control', 'no-store');
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    service: 'Monetization Dashboard',
    version: '1.0.0',
    uptime: 'N/A', // Not available in Edge Runtime
    environment: process.env.NODE_ENV || 'production',
    ...(healthy ? {} : { warnings: [`Missing env vars: ${missingVars.join(', ')}`] })
  });
}
