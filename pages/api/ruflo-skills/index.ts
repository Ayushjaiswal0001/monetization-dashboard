import type { NextApiRequest, NextApiResponse } from 'next';
import { RufloSkillExecutor, getExecutor, ExecutionStatus, ErrorCode } from '../../../ruflo-skill-executor';

// Initialize executor
const executor = getExecutor({
  defaultTimeout: 180000, // 3 minutes
  maxConcurrentExecutions: 10,
  rufloCliPath: 'npx ruflo@latest'
});

// In-memory storage for execution results (in production, use Redis or database)
const executionStore = new Map();

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method, query, body } = req;
  const skillName = query.skill as string;
  const executionId = query.id as string;

  try {
    switch (method) {
      case 'GET':
        if (executionId) {
          // Get specific execution status
          return handleGetExecution(executionId, res);
        } else if (skillName) {
          // Get skill info
          return handleGetSkill(skillName, res);
        } else {
          // List all skills
          return handleListSkills(res);
        }

      case 'POST':
        if (skillName) {
          // Execute skill
          return handleExecuteSkill(skillName, body, res);
        }
        return res.status(400).json({ error: 'Skill name required' });

      case 'DELETE':
        if (executionId) {
          // Cancel execution
          return handleCancelExecution(executionId, res);
        }
        return res.status(400).json({ error: 'Execution ID required' });

      default:
        res.setHeader('Allow', ['GET', 'POST', 'DELETE']);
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

function handleListSkills(res: NextApiResponse) {
  const skills = executor.listSkills();
  const skillDetails = skills.map(name => {
    const cmd = executor.getSkillCommand(name);
    return {
      name,
      command: cmd?.command,
      subcommand: cmd?.subcommand
    };
  });

  return res.json({
    skills: skillDetails,
    total: skills.length
  });
}

function handleGetSkill(skillName: string, res: NextApiResponse) {
  const cmd = executor.getSkillCommand(skillName);
  if (!cmd) {
    return res.status(404).json({ error: 'Skill not found' });
  }

  return res.json({
    name: skillName,
    command: cmd.command,
    subcommand: cmd.subcommand,
    // Could add parameter schema here
  });
}

async function handleExecuteSkill(skillName: string, params: any, res: NextApiResponse) {
  // Validate skill exists
  const validation = executor.validateParams(skillName, params);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  // Extract execution options
  const { options = {}, ...skillParams } = params;
  const timeout = options.timeout || 180000;

  try {
    // Execute skill asynchronously
    const execution = await executor.executeSkill(skillName, skillParams, { timeout });

    // Store for polling
    executionStore.set(execution.id, execution);

    // Set up WebSocket notification (if available)
    notifyExecutionUpdate(execution);

    return res.json({
      executionId: execution.id,
      skillName,
      status: execution.status,
      statusUrl: `/api/ruflo-skills?id=${execution.id}`,
      startedAt: new Date(execution.startTime).toISOString()
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'Maximum concurrent executions reached') {
      return res.status(429).json({
        error: 'Too many concurrent executions',
        message: 'Maximum concurrent executions reached. Please wait and try again.'
      });
    }
    throw error;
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
      notifyExecutionUpdate(execution);
    }

    return res.json({ success: true, executionId, status: ExecutionStatus.CANCELLED });
  } catch (error) {
    if (error instanceof Error && error.message === 'Execution not found') {
      return res.status(404).json({ error: 'Execution not found' });
    }
    throw error;
  }
}

// WebSocket notification helper (integrate with existing WebSocket server)
function notifyExecutionUpdate(execution: any) {
  // This would integrate with the WebSocket server in server.js
  // For now, we'll emit an event that the server can listen to
  executor.emit('executionUpdate', execution);
}

// Cleanup old executions periodically
setInterval(() => {
  const cleaned = executor.cleanupExecutions(3600000); // 1 hour
  // Also clean up executionStore
  const now = Date.now();
  for (const [id, exec] of Array.from(executionStore.entries())) {
    if (exec.endTime && (now - exec.endTime) > 3600000) {
      executionStore.delete(id);
    }
  }
  if (cleaned > 0) {
    console.log(`Cleaned up ${cleaned} old executions`);
  }
}, 300000); // Every 5 minutes