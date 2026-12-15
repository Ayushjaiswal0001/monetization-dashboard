/**
* Agent-Reach Agents API Routes
* Agent management and status endpoints
* Integrates with /api/swarm.ts for agent monitoring
*/

import { NextApiRequest, NextApiResponse } from 'next';
import { RufloSkillExecutor, getExecutor, ExecutionStatus, ErrorCode } from '../../../ruflo-skill-executor';

// Import shared agent store - single source of truth
import {
  AGENTS as sharedAgents,
  AGENT_SKILL_MAPPING,
  AGENT_TYPE_TO_SKILL,
  executionHistory as importedExecutionHistory,
  activeExecutions as importedActiveExecutions,
  executionLogs as importedExecutionLogs,
  emitWebSocketUpdate as importedEmitWebSocketUpdate,
  getAgentById as sharedGetAgentById,
  getAllAgents as sharedGetAllAgents,
  Agent as SharedAgent
} from '../../../lib/agent-store';

// Agent type definition matching swarm.ts
interface Agent extends SharedAgent {}

type SkillParams = {
  [key: string]: string | number | boolean | string[] | undefined;
};

// Initialize ruflo executor for real skill execution (singleton pattern)
const executor = getExecutor({
  defaultTimeout: 180000, // 3 minutes
  maxConcurrentExecutions: 10,
  rufloCliPath: 'npx ruflo@latest'
});

// Use shared agents array - this is the key change for state sharing
let agents: Agent[] = sharedAgents;

// Alias for backward compatibility functions
const getFullAgentById = (id: string) => sharedGetAgentById(id);
const getAgentsByChannel = (channel: string) => agents.filter(a => a.channel === channel);
const getAgentsByPlatform = (platform: string) => agents.filter(a => a.platform === platform || a.platform === 'cross');
const getAgentsByType = (type: string) => agents.filter(a => a.type === type);

// Re-export shared emitWebSocketUpdate function
const emitWebSocketUpdate = importedEmitWebSocketUpdate;

// Get the broadcast function from globalThis (set by server.js)
const broadcastAgentUpdateFn = globalThis.broadcastAgentUpdate;

// Skill parameter mapping from agent-specific to skill parameters
const SKILL_PARAM_MAPPING: Record<string, (agentId: string, overrideParams?: any) => SkillParams> = {
  'yt-plan-content': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: agent?.platform || 'youtube',
      days: overrideParams?.days || 7,
      format: overrideParams?.format || 'schedule'
    };
    if (agent?.skillConfig?.params?.focus) {
      baseParams.focus = agent.skillConfig.params.focus as string;
    }
    return { ...baseParams, ...overrideParams };
  },
  'script-writer': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      platform: agent?.platform || 'youtube',
      style: overrideParams?.style || 'engaging',
      length: overrideParams?.length || 'medium',
      hookCount: 3
    };
    if (agent?.skillConfig?.params?.depth) {
      baseParams.depth = agent.skillConfig.params.depth as string;
    }
    return { ...baseParams, ...overrideParams };
  },
  'viral-find': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      platform: agent?.platform || 'youtube',
      limit: 50,
      timeframe: '7d'
    };
    if (agent?.skillConfig?.params?.focus) {
      baseParams.focus = agent.skillConfig.params.focus as string;
    }
    return { ...baseParams, ...overrideParams };
  },
  'ig-audit-profile': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'instagram'
    };
    return { ...baseParams, ...overrideParams };
  },
  'yt-shorts-gen': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      platform: 'youtube',
      format: 'short',
      duration: '60s'
    };
    if (agent?.channel) {
      baseParams.channel = agent.channel;
    }
    return { ...baseParams, ...overrideParams };
  },
  'channel-audit': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      depth: 'full'
    };
    return { ...baseParams, ...overrideParams };
  },
  'thumbnail-design': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      style: 'optimized'
    };
    if (agent?.skillConfig?.params?.style) {
      baseParams.style = agent.skillConfig.params.style as string;
    }
    return { ...baseParams, ...overrideParams };
  },
  'retention-analysis': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      segment: 'whole-video'
    };
    return { ...baseParams, ...overrideParams };
  },
  'chapters-generator': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      format: 'standard'
    };
    return { ...baseParams, ...overrideParams };
  },
  'seo-optimizer': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      keywords: 'optimize'
    };
    return { ...baseParams, ...overrideParams };
  },
  'comment-handler': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      mode: 'respond'
    };
    return { ...baseParams, ...overrideParams };
  },
  'video-editor': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'youtube',
      style: 'professional'
    };
    return { ...baseParams, ...overrideParams };
  },
  'reel-writer': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'instagram',
      format: 'reel',
      duration: '30s'
    };
    return { ...baseParams, ...overrideParams };
  },
  'carousel-creator': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'instagram',
      slides: 5
    };
    return { ...baseParams, ...overrideParams };
  },
  'ig-viral-find': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'instagram',
      limit: 50,
      timeframe: '7d'
    };
    return { ...baseParams, ...overrideParams };
  },
  'ig-plan-content': (agentId, overrideParams) => {
    const agent = agents.find(a => a.id === agentId);
    const baseParams: SkillParams = {
      channel: agent?.channel || 'default',
      platform: 'instagram',
      days: overrideParams?.days || 7,
      format: overrideParams?.format || 'schedule'
    };
    return { ...baseParams, ...overrideParams };
  }
};

// Helper to authenticate requests
async function authenticate(req: NextApiRequest): Promise<boolean> {
  const authHeader = req.headers.authorization;
  const apiKey = process.env.AGENT_REACH_API_KEY || '[set in deployment secrets]';

  // Allow in dev mode when no API key configured (via env var or fallback)
  if (!process.env.AGENT_REACH_API_KEY) {
    console.warn('AGENT_REACH_API_KEY not configured - allowing dev mode access');
    return true;
  }

  return authHeader === `Bearer ${apiKey}`;
}

// Execution history storage (in production, use database)
interface ExecutionRecord {
  id: string;
  agentId: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  startTime: string;
  endTime?: string;
  duration?: number;
  result?: any;
  error?: string;
  progress: number;
  skillName?: string;
  output?: string;
}

// Execution history is shared from lib/agent-store.ts
// Note: We use a proxy to the shared storage
const executionHistory: Record<string, ExecutionRecord> = importedExecutionHistory as any;

// Log collection and storage
interface ExecutionLog {
  id: string;
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  agentId: string;
  executionId?: string;
  data?: any;
}

// Execution logs is shared from lib/agent-store.ts
const executionLogs: Record<string, ExecutionLog[]> = (importedExecutionLogs as any) as Record<string, ExecutionLog[]>;

// In-memory storage for active executions (for cancellation)
// Active executions is shared from lib/agent-store.ts
const activeExecutions: Record<string, { agentId: string; startTime: number; cancelled: boolean }> = (importedActiveExecutions as any) as Record<string, { agentId: string; startTime: number; cancelled: boolean }>;

// WebSocket broadcast function - will be set by server.js or mock implementation
declare global {
  var broadcastAgentUpdate: ((data: any) => void) | undefined;
}

// Helper function to broadcast WebSocket updates
function emitWebSocketUpdateLocal(data: any) {
  if (global.broadcastAgentUpdate) {
    global.broadcastAgentUpdate(data);
  } else if (broadcastAgentUpdateFn) {
    broadcastAgentUpdateFn(data);
  } else {
    // Fallback: log the event (for development/testing without WebSocket server)
    console.log('[WebSocket Broadcast]', data.type, data);
  }
}

/**
 * Map agent parameters to skill parameters
 */
function mapSkillParameters(agentId: string, skillName: string, overrideParams: any): any {
  const mappingFn = SKILL_PARAM_MAPPING[skillName] || ((_agentId, params) => params);
  return mappingFn(agentId, overrideParams);
}

/**
 * Add a log entry to the execution logs
 */
function addLogEntry(agentId: string, executionId: string | undefined, level: 'debug' | 'info' | 'warn' | 'error', message: string, data?: any): void {
  const logEntry: ExecutionLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    timestamp: new Date().toISOString(),
    level,
    message,
    agentId,
    executionId,
    data
  };

  if (!executionLogs[agentId]) {
    executionLogs[agentId] = [];
  }
  executionLogs[agentId].push(logEntry);

  // Also store recent logs (keep last 1000 per agent)
  if (executionLogs[agentId].length > 1000) {
    executionLogs[agentId] = executionLogs[agentId].slice(-1000);
  }
}

// GET /api/agent-reach/agents - List all agents
// GET /api/agent-reach/agents/:id - Get specific agent
// GET /api/agent-reach/agents/:id/logs - Get agent execution logs
// POST /api/agent-reach/agents - Create new agent
// POST /api/agent-reach/agents/:id - Execute agent (with action=execute)
// PUT /api/agent-reach/agents/:id - Update agent
// DELETE /api/agent-reach/agents/:id - Remove agent
export default async function agentsHandler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { method } = req;
    const { id } = req.query;
    const sensitiveRead = method === 'GET' && (req.query.logs === 'true' || req.query.status === 'true');

    // The dashboard may read agent names and public status without exposing its
    // server key. Execution, updates, logs, and detailed run status stay protected.
    if (method !== 'GET' || sensitiveRead) {
      const auth = await authenticate(req);
      if (!auth) {
        return res.status(401).json({ error: 'Unauthorized' });
      }
    }

    // Handle execution endpoint (POST with action=execute or /execute path)
    // This handles both /api/agent-reach/agents with action=execute
    // and /api/agent-reach/agents/execute?agentId=xyz
    if (method === 'POST') {
      // Check for action parameter (execute, pause, resume, status)
      const action = req.body?.action || req.query.action;
      const agentId = id as string || req.body.agentId;

      if (action) {
        if (action === 'execute') {
          if (agentId) {
            return await handleExecuteAgent(req, res, agentId);
          }
          return res.status(400).json({ error: 'Agent ID required for execution' });
        }
        if (action === 'pause') {
          if (agentId) {
            return await handlePauseAgent(req, res, agentId);
          }
          return res.status(400).json({ error: 'Agent ID required for pause' });
        }
        if (action === 'resume') {
          if (agentId) {
            return await handleResumeAgent(req, res, agentId);
          }
          return res.status(400).json({ error: 'Agent ID required for resume' });
        }
        if (action === 'status') {
          if (agentId) {
            return await handleSetAgentStatus(req, res, agentId);
          }
          return res.status(400).json({ error: 'Agent ID required for status update' });
        }
        return res.status(400).json({ error: `Unknown action: ${action}` });
      }
      return handlePost(req, res);
    }

    // Handle logs endpoint
    if (method === 'GET' && id && req.query.logs === 'true') {
      return handleGetAgentLogs(req, res, id as string);
    }

    // Handle execution status endpoint
    if (method === 'GET' && id && req.query.status === 'true') {
      return handleGetExecutionStatus(req, res, id as string);
    }

    // Handle individual agent operations (GET, PUT, DELETE with ID)
    if (id && typeof id === 'string') {
      switch (method) {
        case 'GET':
          return handleGetAgentById(req, res, id);
        case 'PUT':
          return handlePut(req, res, id);
        case 'DELETE':
          return handleDelete(req, res, id);
        default:
          res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
          return res.status(405).json({ error: 'Method Not Allowed' });
      }
    }

    // Handle list all agents
    if (method === 'GET') {
      return handleGet(req, res);
    }

    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (error) {
    console.error('Agents API error:', error);
    return res.status(500).json({ error: 'Internal Server Error', details: error instanceof Error ? error.message : String(error) });
  }
}

async function handleGet(req: NextApiRequest, res: NextApiResponse) {
  const { id, platform, type, status } = req.query;

  // Filter by ID
  if (id && typeof id === 'string') {
    const agent = agents.find(a => a.id === id);
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }
    return res.status(200).json({ success: true, data: agent });
  }

  // Filter by platform
  let filteredAgents = [...agents];
  if (platform && typeof platform === 'string') {
    filteredAgents = filteredAgents.filter(a => a.platform === platform || a.platform === 'cross');
  }

  // Filter by type
  if (type && typeof type === 'string') {
    filteredAgents = filteredAgents.filter(a => a.type === type);
  }

  // Filter by status
  if (status && typeof status === 'string') {
    filteredAgents = filteredAgents.filter(a => a.status === status);
  }

  return res.status(200).json({
    success: true,
    data: filteredAgents,
    count: filteredAgents.length
  });
}

// GET /api/agent-reach/agents/:id - Get single agent by ID
async function handleGetAgentById(req: NextApiRequest, res: NextApiResponse, id: string) {
  const agent = agents.find(a => a.id === id);
  if (!agent) {
    return res.status(404).json({ error: 'Agent not found' });
  }
  return res.status(200).json({
    success: true,
    data: agent
  });
}

async function handlePost(req: NextApiRequest, res: NextApiResponse) {
  const { name, type, description, channel, platform, skill } = req.body;

  if (!name || !type || !platform) {
    return res.status(400).json({
      error: 'Missing required fields',
      required: ['name', 'type', 'platform']
    });
  }

  const newAgent: Agent = {
    id: `agent_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    name,
    type,
    status: 'online',
    channel: channel || 'default',
    platform,
    description: description || '',
    tasks: 0,
    successRate: 0.85,
    lastActivity: new Date().toISOString(),
    metrics: {
      retention: 80 + Math.random() * 20,
      hookScore: 75 + Math.random() * 25,
      quality: 6.5 + Math.random() * 3.5,
      viralMultiplier: 1.5 + Math.random() * 4.0
    },
    skill: skill || undefined,
    skillConfig: req.body.skillConfig
  };

  agents.push(newAgent);
  if (skill) {
    AGENT_SKILL_MAPPING[newAgent.id] = skill;
  }

  return res.status(201).json({
    success: true,
    data: newAgent
  });
}

async function handlePut(req: NextApiRequest, res: NextApiResponse, id: string) {
  const { name, type, description, channel, platform, status, skill, skillConfig } = req.body;

  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const existingAgent = agents[agentIndex];

  // Update agent properties
  if (name) existingAgent.name = name;
  if (type) existingAgent.type = type;
  if (description) existingAgent.description = description;
  if (channel) existingAgent.channel = channel;
  if (platform) existingAgent.platform = platform;
  if (status) existingAgent.status = status;
  if (skill) {
    existingAgent.skill = skill;
    AGENT_SKILL_MAPPING[id] = skill;
  }
  if (skillConfig) existingAgent.skillConfig = skillConfig;

  existingAgent.lastActivity = new Date().toISOString();

  return res.status(200).json({
    success: true,
    data: existingAgent
  });
}

async function handleDelete(req: NextApiRequest, res: NextApiResponse, id: string) {
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const removedAgent = agents.splice(agentIndex, 1)[0];

  // Clean up mappings
  delete AGENT_SKILL_MAPPING[id];
  if (executionLogs[id]) {
    delete executionLogs[id];
  }

  return res.status(200).json({
    success: true,
    message: `Agent ${id} removed`,
    data: removedAgent
  });
}

// POST /api/agent-reach/agents/:id?action=pause - Pause an agent
async function handlePauseAgent(req: NextApiRequest, res: NextApiResponse, id: string) {
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const agent = agents[agentIndex];
  const oldStatus = agent.status;
  agent.status = 'paused';
  agent.lastActivity = new Date().toISOString();

  // Cancel any active executions
  for (const [execId, exec] of Object.entries(activeExecutions)) {
    if (exec.agentId === id && !exec.cancelled) {
      exec.cancelled = true;
      const execution = executionHistory[execId];
      if (execution) {
        execution.status = 'cancelled';
        execution.endTime = new Date().toISOString();
      }
      delete activeExecutions[execId];
    }
  }

  addLogEntry(id, undefined, 'info', `Agent paused by request. Previous status: ${oldStatus}`);

  // Emit WebSocket event
  emitWebSocketUpdateLocal({
    type: 'agentStatusChanged',
    agentId: id,
    agentName: agent.name,
    status: 'paused',
    previousStatus: oldStatus,
    timestamp: new Date().toISOString()
  });

  return res.status(200).json({
    success: true,
    data: {
      agentId: id,
      agentName: agent.name,
      status: 'paused',
      previousStatus: oldStatus,
      message: `Agent ${agent.name} paused successfully`
    }
  });
}

// POST /api/agent-reach/agents/:id?action=resume - Resume a paused agent
async function handleResumeAgent(req: NextApiRequest, res: NextApiResponse, id: string) {
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const agent = agents[agentIndex];
  const oldStatus = agent.status;
  agent.status = 'online';
  agent.lastActivity = new Date().toISOString();

  addLogEntry(id, undefined, 'info', `Agent resumed by request. Previous status: ${oldStatus}`);

  // Emit WebSocket event
  emitWebSocketUpdateLocal({
    type: 'agentStatusChanged',
    agentId: id,
    agentName: agent.name,
    status: 'online',
    previousStatus: oldStatus,
    timestamp: new Date().toISOString()
  });

  return res.status(200).json({
    success: true,
    data: {
      agentId: id,
      agentName: agent.name,
      status: 'online',
      previousStatus: oldStatus,
      message: `Agent ${agent.name} resumed successfully`
    }
  });
}

// POST /api/agent-reach/agents/:id?action=status - Set agent status (running, stopped, idle)
async function handleSetAgentStatus(req: NextApiRequest, res: NextApiResponse, id: string) {
  const { status } = req.body;
  const validStatuses = ['online', 'offline', 'running', 'working', 'idle', 'stopped', 'paused'];

  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
    });
  }

  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const agent = agents[agentIndex];
  const oldStatus = agent.status;
  agent.status = status;
  agent.lastActivity = new Date().toISOString();

  addLogEntry(id, undefined, 'info', `Agent status changed: ${oldStatus} -> ${status}`);

  // Emit WebSocket event
  emitWebSocketUpdateLocal({
    type: 'agentStatusChanged',
    agentId: id,
    agentName: agent.name,
    status: status,
    previousStatus: oldStatus,
    timestamp: new Date().toISOString()
  });

  return res.status(200).json({
    success: true,
    data: {
      agentId: id,
      agentName: agent.name,
      status: status,
      previousStatus: oldStatus,
      message: `Agent status updated to ${status}`
    }
  });
}

/**
 * Execute agent using ruflo skill executor with real execution and progress tracking
 */
async function handleExecuteAgent(req: NextApiRequest, res: NextApiResponse, id: string) {
  const { parameters, priority = 'normal', timeout } = req.body;

  // Find agent
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const agent = agents[agentIndex];

  // Determine skill to execute
  const skillName = agent.skill || AGENT_SKILL_MAPPING[id] || 'generic-agent';
  const skillTimeout = timeout || agent.skillConfig?.timeout || 180000;

  const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  const startTime = new Date().toISOString();

  const execution: ExecutionRecord = {
    id: executionId,
    agentId: id,
    status: 'queued',
    startTime,
    progress: 0,
    skillName,
    result: { message: 'Execution queued', progress: 0 }
  };

  // Store execution in shared history
  executionHistory[executionId] = execution;

  // Initialize logs for this agent if not exists
  if (!executionLogs[id]) {
    executionLogs[id] = [];
  }

  // Add log entry for queue
  addLogEntry(id, executionId, 'info', `Execution queued for agent ${id} with skill ${skillName}`);

  // Emit WebSocket event for queue
  emitWebSocketUpdateLocal({
    type: 'agentExecutionQueued',
    executionId,
    agentId: id,
    agentName: agent.name,
    agentType: agent.type,
    skillName,
    parameters,
    timestamp: new Date().toISOString()
  });

  // Start execution asynchronously
  executeAgentWithRuflo(req, res, id, agent, executionId, skillName, skillTimeout, parameters || {});

  return res.status(200).json({
    success: true,
    data: {
      executionId,
      agentId: id,
      agentName: agent.name,
      status: 'queued',
      startTime,
      skillName,
      message: 'Execution started successfully'
    }
  });
}

/**
 * Execute agent using ruflo skill executor with real execution and progress tracking
 */
async function executeAgentWithRuflo(
  req: NextApiRequest,
  res: NextApiResponse,
  agentId: string,
  agent: Agent,
  executionId: string,
  skillName: string,
  timeout: number,
  overrideParams: any
) {
  const execution = executionHistory[executionId];
  if (!execution) return;

  try {
    // Mark as running
    execution.status = 'running';
    execution.startTime = new Date().toISOString();
    addLogEntry(agentId, executionId, 'info', `Starting execution with skill: ${skillName}`);

    // Emit progress event
    emitWebSocketUpdateLocal({
      type: 'agentExecutionProgress',
      executionId,
      agentId,
      agentName: agent.name,
      status: 'running',
      progress: 10,
      message: `Execution started for ${agent.name}`
    });

    // Map parameters from agent-specific format to skill parameters
    const mappedParams = mapSkillParameters(agentId, skillName, overrideParams);
    addLogEntry(agentId, executionId, 'debug', 'Mapped parameters', { params: mappedParams });

    // Build CLI arguments
    let cliArgs: string[] = [];
    try {
      const skillCmd = executor.getSkillCommand(skillName);
      if (skillCmd) {
        cliArgs = executor.buildCliArgs(skillName, mappedParams);
      } else {
        // Fall back to generic execution
        addLogEntry(agentId, executionId, 'warn', `Skill ${skillName} not found in executor, using generic execution`);
      }
    } catch (e) {
      addLogEntry(agentId, executionId, 'warn', 'Error building CLI args, using parameter-based execution');
    }

    // Execute the skill
    addLogEntry(agentId, executionId, 'info', 'Executing ruflo skill', { args: cliArgs });

    // Register execution as active for cancellation
    const execStartTime = Date.now();
    activeExecutions[executionId] = { agentId, startTime: execStartTime, cancelled: false };

    // Simulate progress updates during execution with WebSocket broadcast
    const progressInterval = setInterval(() => {
      if (execution.status === 'running') {
        // Check if this execution has been cancelled
        const activeExec = activeExecutions[executionId];
        if (activeExec?.cancelled) {
          execution.status = 'cancelled';
          execution.endTime = new Date().toISOString();
          clearInterval(progressInterval);
          addLogEntry(agentId, executionId, 'warn', 'Execution was cancelled');

          // Emit cancellation event
          emitWebSocketUpdateLocal({
            type: 'agentExecutionComplete',
            executionId,
            agentId,
            agentName: agent.name,
            status: 'cancelled',
            progress: execution.progress,
            message: 'Execution was cancelled',
            error: 'cancelled'
          });
          delete activeExecutions[executionId];
          return;
        }
        execution.progress = Math.min(75, execution.progress + 10);
        emitWebSocketUpdateLocal({
          type: 'agentExecutionProgress',
          executionId,
          agentId,
          agentName: agent.name,
          status: 'running',
          progress: execution.progress,
          message: `Executing... ${Math.round(execution.progress)}% complete`
        });
      }
    }, 500);

    let rufloExecution;
    try {
      // Check for cancellation before starting execution
      if (activeExecutions[executionId]?.cancelled) {
        execution.status = 'cancelled';
        execution.endTime = new Date().toISOString();
        clearInterval(progressInterval);
        delete activeExecutions[executionId];
        return;
      }

      rufloExecution = await executor.executeSkill(skillName, mappedParams, {
        timeout,
        cwd: process.cwd()
      });
    } finally {
      clearInterval(progressInterval);
      // Clean up active execution
      delete activeExecutions[executionId];
    }

    // Handle execution result
    if (rufloExecution.status === ExecutionStatus.COMPLETED) {
      execution.status = 'completed';
      execution.endTime = new Date().toISOString();
      execution.duration = rufloExecution.endTime ? rufloExecution.endTime - rufloExecution.startTime : 0;
      execution.result = {
        status: 'completed',
        output: rufloExecution.output,
        exitCode: rufloExecution.exitCode
      };
      execution.progress = 100;
      addLogEntry(agentId, executionId, 'info', `Execution completed in ${execution.duration}ms`, {
        output: rufloExecution.output?.substring(0, 1000)
      });

      // Emit completion event
      emitWebSocketUpdateLocal({
        type: 'agentExecutionComplete',
        executionId,
        agentId,
        agentName: agent.name,
        status: 'completed',
        progress: 100,
        message: `Execution completed successfully`,
        result: execution.result
      });
    } else if (rufloExecution.status === ExecutionStatus.FAILED) {
      execution.status = 'failed';
      execution.endTime = new Date().toISOString();
      execution.duration = rufloExecution.endTime ? rufloExecution.endTime - rufloExecution.startTime : 0;
      execution.error = rufloExecution.error?.message || 'Execution failed';
      addLogEntry(agentId, executionId, 'error', `Execution failed: ${execution.error}`);

      // Emit failure event
      emitWebSocketUpdateLocal({
        type: 'agentExecutionComplete',
        executionId,
        agentId,
        agentName: agent.name,
        status: 'failed',
        progress: execution.progress,
        message: `Execution failed: ${execution.error}`,
        error: execution.error
      });
    } else if (rufloExecution.status === ExecutionStatus.TIMEOUT) {
      execution.status = 'failed';
      execution.endTime = new Date().toISOString();
      execution.duration = timeout;
      execution.error = `Execution timed out after ${timeout}ms`;
      addLogEntry(agentId, executionId, 'error', execution.error);

      // Emit timeout event
      emitWebSocketUpdateLocal({
        type: 'agentExecutionComplete',
        executionId,
        agentId,
        agentName: agent.name,
        status: 'failed',
        progress: execution.progress,
        message: execution.error,
        error: execution.error
      });
    } else if (rufloExecution.status === ExecutionStatus.CANCELLED) {
      execution.status = 'cancelled';
      execution.endTime = new Date().toISOString();
      execution.duration = rufloExecution.endTime ? rufloExecution.endTime - rufloExecution.startTime : 0;
      addLogEntry(agentId, executionId, 'warn', 'Execution was cancelled');

      // Emit cancellation event
      emitWebSocketUpdateLocal({
        type: 'agentExecutionComplete',
        executionId,
        agentId,
        agentName: agent.name,
        status: 'cancelled',
        progress: execution.progress,
        message: 'Execution was cancelled',
        error: 'cancelled'
      });
    }

    // Update agent metrics (find index by agentId)
    const currentAgentIndex = agents.findIndex(a => a.id === agentId);
    if (currentAgentIndex >= 0) {
      agents[currentAgentIndex].tasks += 1;
      agents[currentAgentIndex].successRate = Math.min(1, agents[currentAgentIndex].successRate + 0.01);
      agents[currentAgentIndex].lastActivity = new Date().toISOString();
    }

  } catch (error) {
    execution.status = 'failed';
    execution.endTime = new Date().toISOString();
    execution.error = error instanceof Error ? error.message : String(error);
    addLogEntry(agentId, executionId, 'error', `Execution error: ${execution.error}`);

    // Emit error event
    emitWebSocketUpdateLocal({
      type: 'agentExecutionComplete',
      executionId,
      agentId,
      agentName: agent.name,
      status: 'failed',
      progress: execution.progress,
      message: `Execution error: ${execution.error}`,
      error: execution.error
    });
  }
}

// GET /api/agent-reach/agents/:id/logs - Get agent execution logs
async function handleGetAgentLogs(req: NextApiRequest, res: NextApiResponse, id: string) {
  // Find agent
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  const logs = executionLogs[id] || [];

  // Get executions for this agent
  const agentExecutions = Object.values(executionHistory).filter(e => e.agentId === id);

  return res.status(200).json({
    success: true,
    data: {
      agentId: id,
      agentName: agents[agentIndex].name,
      logs,
      count: logs.length,
      executions: agentExecutions
    }
  });
}

// GET /api/agent-reach/agents/:id/status - Get execution status
async function handleGetExecutionStatus(req: NextApiRequest, res: NextApiResponse, id: string) {
  const { executionId } = req.query;

  // Find agent
  const agentIndex = agents.findIndex(a => a.id === id);
  if (agentIndex < 0) {
    return res.status(404).json({ error: 'Agent not found' });
  }

  if (executionId && typeof executionId === 'string') {
    const execution = executionHistory[executionId];
    if (!execution) {
      return res.status(404).json({ error: 'Execution not found' });
    }
    return res.status(200).json({
      success: true,
      data: {
        executionId: execution.id,
        agentId: execution.agentId,
        status: execution.status,
        progress: execution.progress,
        startTime: execution.startTime,
        endTime: execution.endTime,
        duration: execution.duration,
        skillName: execution.skillName,
        result: execution.result,
        error: execution.error
      }
    });
  }

  // Get all executions for this agent
  const executions = Object.values(executionHistory).filter(e => e.agentId === id);

  return res.status(200).json({
    success: true,
    data: {
      agentId: id,
      executions,
      count: executions.length
    }
  });
}
