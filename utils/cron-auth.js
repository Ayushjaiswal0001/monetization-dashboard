export function authorizeCronRequest(req, res) {
  // Allow GET and POST methods
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    res.status(405).json({ error: 'Method not allowed' });
    return false;
  }

  // Check for CRON_SECRET
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'CRON_SECRET not configured' });
    return false;
  }

  // Validate authorization header
  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }

  return true;
}

// Helper function for use in Next.js API routes (returns boolean only)
export function checkCronAuth(req) {
  // Allow GET and POST methods
  if (req.method !== 'GET' && req.method !== 'POST') {
    return { allowed: false, status: 405, message: 'Method not allowed' };
  }

  // Check for CRON_SECRET
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return { allowed: false, status: 500, message: 'CRON_SECRET not configured' };
  }

  // Validate authorization header
  const authHeader = req.headers.authorization;
  if (!authHeader || authHeader !== `Bearer ${secret}`) {
    return { allowed: false, status: 401, message: 'Unauthorized' };
  }

  return { allowed: true };
}
