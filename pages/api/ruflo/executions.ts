/**
 * Ruflo Execution Status API
 * Poll for execution status and logs
 */

import { NextApiRequest, NextApiResponse } from 'next';

interface RufloExecution {
  id: string;
  skillId: string;
  agentId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  input: any;
  output?: any;
  error?: string;
  startTime: string;
  endTime?: string;
  progress: number;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

// In-memory storage (use database in production)
const executions: Record<string, RufloExecution> = {};

// This is imported from skills.ts - in real implementation, would share via module
// For now, we'll use the same storage pattern
function getExecution(executionId: string): RufloExecution | undefined {
  return executions[executionId];
}

function setExecution(execution: RufloExecution) {
  executions[execution.id] = execution;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method } = req;
  const { executionId } = req.query;

  if (!executionId || typeof executionId !== 'string') {
    return res.status(400).json({ error: 'executionId required' });
  }

  try {
    switch (method) {
      case 'GET':
        const execution = getExecution(executionId);
        if (!execution) {
          return res.status(404).json({ error: 'Execution not found' });
        }
        return res.status(200).json({ success: true, data: execution });

      case 'DELETE':
        // Cancel execution
        const exec = getExecution(executionId);
        if (!exec) {
          return res.status(404).json({ error: 'Execution not found' });
        }
        if (exec.status === 'completed' || exec.status === 'failed') {
          return res.status(400).json({ error: 'Cannot cancel completed execution' });
        }
        exec.status = 'failed';
        exec.error = 'Cancelled by user';
        exec.endTime = new Date().toISOString();
        exec.logs.push({
          timestamp: new Date().toISOString(),
          level: 'warn',
          message: 'Execution cancelled by user'
        });
        setExecution(exec);
        return res.status(200).json({ success: true, message: 'Execution cancelled' });

      default:
        res.setHeader('Allow', ['GET', 'DELETE']);
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Execution API error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

// Export for use by skills.ts
export { executions, getExecution, setExecution };