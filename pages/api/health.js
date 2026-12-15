// Health check endpoint for Vercel and other platforms
// Used to verify the application is running correctly

export default function healthHandler(req, res) {
  const healthStatus = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Monetization Dashboard',
    version: '1.0.0',
    uptime: 'N/A', // Not available in Edge Runtime
    environment: process.env.NODE_ENV || 'production',
  };

  // Check required environment variables
  const requiredVars = [
    'YOUTUBE_API_KEY',
    'AGENT_REACH_API_KEY',
    'WEBHOOK_SECRET',
  ];

  const missingVars = requiredVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    healthStatus.warnings = [`Missing env vars: ${missingVars.join(', ')}`];
  }

  res.status(200).json(healthStatus);
}
