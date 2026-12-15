/**
 * Schedule Detail API Route
 * GET /api/agent-reach/schedule/[id] - Get a single schedule
 */

import { NextApiRequest, NextApiResponse } from 'next';
import scheduleHandler from '../schedule';

export default async function scheduleDetailHandler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Inject the id as a query parameter for the main handler
  if (req.query.id) {
    (req.query as any).method = 'GET';
    return scheduleHandler(req, res);
  }

  return res.status(400).json({ error: 'Schedule ID required' });
}