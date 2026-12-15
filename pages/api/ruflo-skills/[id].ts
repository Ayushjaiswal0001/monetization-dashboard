import type { NextApiRequest, NextApiResponse } from 'next';
import { RufloSkillExecutor, getExecutor, ExecutionStatus } from '../../../ruflo-skill-executor';

const executor = getExecutor();

// In-memory storage (shared with index.ts)
const executionStore = new Map();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method, query } = req;
  const executionId = query.id as string;

  if (!executionId) {
    return res.status(400).json({ error: 'Execution ID required' });
  }

  try {
    switch (method) {
      case 'GET':
        return handleGetExecution(executionId, res);
      case 'DELETE':
        return handleCancelExecution(executionId, res);
      default:
        res.setHeader('Allow', ['GET', 'DELETE']);
        return res.status(405).json({ error: `Method ${method} not allowed` });
    }
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

function handleGetExecution(executionId: string, res: NextApiResponse) {
  const execution = executionStore.get(executionId) || executor.getExecution(executionId);

  if (!execution) {
    return res.status(404).json({ error: 'Execution not found' });
  }

  const response: any = {
    executionId: execution.id,
    skillName: execution.skillName,
    params: execution.params,
    status: execution.status,
    startTime: execution.startTime ? new Date(execution.startTime).toISOString() : null,
    endTime: execution.endTime ? new Date(execution.endTime).toISOString() : null,
    duration: execution.endTime ? execution.endTime - execution.startTime : (Date.now() - execution.startTime),
    exitCode: execution.exitCode
  };

  if (execution.status === ExecutionStatus.COMPLETED) {
    response.output = execution.output;
  } else if (execution.status === ExecutionStatus.FAILED || execution.status === ExecutionStatus.TIMEOUT) {
    response.error = execution.error;
  }

  return res.json(response);
}

function handleCancelExecution(executionId: string, res: NextApiResponse) {
  try {
    const cancelled = executor.cancelExecution(executionId);
    if (!cancelled) {
      return res.status(400).json({ error: 'Execution cannot be cancelled (not running)' });
    }

    const execution = executor.getExecution(executionId);
    if (execution) {
      executionStore.set(executionId, execution);
    }

    return res.json({ success: true, executionId, status: ExecutionStatus.CANCELLED });
  } catch (error) {
    if (error instanceof Error && error.message === 'Execution not found') {
      return res.status(404).json({ error: 'Execution not found' });
    }
    throw error;
  }
}