import type { NextApiRequest, NextApiResponse } from 'next';
import { getAgentById } from '../../../../lib/agent-store';

export default function agentByIdHandler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const rawId = req.query.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  if (!id) return res.status(400).json({ success: false, error: 'Agent ID is required' });

  const agent = getAgentById(id);
  if (!agent) return res.status(404).json({ success: false, error: 'Agent not found' });

  return res.status(200).json({ success: true, data: agent });
}
