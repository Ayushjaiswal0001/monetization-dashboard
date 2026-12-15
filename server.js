const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const path = require('path');
const { EventEmitter } = require('events');

// Import the ruflo skill executor
const { RufloSkillExecutor, getExecutor, ExecutionStatus, ErrorCode } = require('./ruflo-skill-executor');

// Import shared agent store
const {
    AGENTS,
    getAgentById,
    getFullAgentById,
    getAgentsByChannel,
    getAgentsByPlatform,
    getAgentsByType,
    getAllAgents,
    emitWebSocketUpdate,
    AGENT_SKILL_MAPPING,
    AGENT_TYPE_TO_SKILL,
    executionHistory,
    executionLogs,
    activeExecutions
} = require('./lib/agent-store.js');

const app = express();
const server = http.createServer(app);

// Main WebSocket server for dashboard
const wss = new WebSocket.Server({ server, path: '/ws' });

const PORT = process.env.PORT || 3001;

// In-memory state - now uses shared AGENTS from agent-store
// Agent state is managed in AGENTS array from lib/agent-store.js
const agentState = AGENTS.reduce((acc, agent) => {
    acc[agent.id] = {
        status: agent.status,
        channel: agent.channel,
        platform: agent.platform,
        name: agent.name,
        type: agent.type,
        metrics: agent.metrics
    };
    return acc;
}, {});

// Task queue with execution tracking
class TaskQueue {
    constructor() {
        this.tasks = new Map();
        this.waitingClients = new Set();
        this.pendingCount = 0;
        this.completedCount = 0;
    }

    addTask(task) {
        const id = task.id || `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        this.tasks.set(id, {
            id,
            ...task,
            status: 'queued',
            createdAt: new Date().toISOString(),
            progress: 0
        });
        this.pendingCount++;
        this.notifyWaitingClients();
        return id;
    }

    getTask(id) {
        return this.tasks.get(id);
    }

    updateTask(id, updates) {
        const task = this.tasks.get(id);
        if (!task) return null;
        Object.assign(task, updates);
        return task;
    }

    completeTask(id) {
        const task = this.tasks.get(id);
        if (task) {
            task.status = 'completed';
            task.completedAt = new Date().toISOString();
            this.pendingCount--;
            this.completedCount++;
            return task;
        }
        return null;
    }

    failTask(id, error) {
        const task = this.tasks.get(id);
        if (task) {
            task.status = 'failed';
            task.error = error;
            task.completedAt = new Date().toISOString();
            this.pendingCount--;
            return task;
        }
        return null;
    }

    cancelTask(id) {
        const task = this.tasks.get(id);
        if (task && task.status === 'running') {
            task.status = 'cancelled';
            task.cancelledAt = new Date().toISOString();
            return task;
        }
        return null;
    }

    listTasks(filters = {}) {
        let tasks = Array.from(this.tasks.values());
        if (filters.status) {
            tasks = tasks.filter(t => t.status === filters.status);
        }
        if (filters.agent) {
            tasks = tasks.filter(t => t.agent === filters.agent);
        }
        if (filters.skillName) {
            tasks = tasks.filter(t => t.skillName === filters.skillName);
        }
        return tasks;
    }

    queueForUpdate(client) {
        this.waitingClients.add(client);
    }

    removeFromQueue(client) {
        this.waitingClients.delete(client);
    }

    notifyWaitingClients() {
        const snapshot = {
            pending: this.pendingCount,
            completed: this.completedCount,
            tasks: this.listTasks()
        };
        this.waitingClients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({ type: 'taskQueueUpdate', ...snapshot }));
            }
        });
    }
}

const taskQueue = new TaskQueue();

// Initial demo tasks
taskQueue.addTask({ id: 'task-1', title: 'Analyze latest YouTube analytics', agent: 'youtubeAuditor', status: 'pending' });
taskQueue.addTask({ id: 'task-2', title: 'Generate script for viral video idea', agent: 'scriptWriter', status: 'processing' });
taskQueue.addTask({ id: 'task-3', title: 'SEO optimization for video #18', agent: 'seoOptimizer', status: 'done', completed: true });

const clients = new Set();

// WebSocket event emitter for real-time updates
const wsEventEmitter = new EventEmitter();

// Initialize ruflo skill executor
const executor = getExecutor({
  defaultTimeout: 180000, // 3 minutes
  maxConcurrentExecutions: 10,
  rufloCliPath: 'npx ruflo@latest'
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve dashboard files
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// =============================================================================
// EXTENDED /api/ruflo/:command ENDPOINT
// ============================================================================

// Skill definitions for agent type routing
const SKILL_DEFINITIONS = {
    planner: {
        baseSkill: 'workflow-run',
        skills: ['yt-plan', 'biohacker-plan', 'nexus-plan'],
        params: ['topic', 'platform', 'channel', 'focusArea']
    },
    script: {
        baseSkill: 'script-writer',
        skills: ['yt-script', 'biohacker-script', 'nexus-script'],
        params: ['topic', 'outline', 'style', 'length', 'targetAudience']
    },
    viral: {
        baseSkill: 'viral-detect',
        skills: ['yt-viral', 'nexus-viral'],
        params: ['channel', 'platform', 'analysisDepth']
    },
    shorts: {
        baseSkill: 'shorts-generate',
        skills: ['nexus-shorts'],
        params: ['topic', 'hooks', 'duration', 'platform']
    },
    audit: {
        baseSkill: 'audit-channel',
        skills: ['yt-audit', 'ig-audit'],
        params: ['channel', 'platform', 'metrics', 'timeRange']
    },
    reel: {
        baseSkill: 'reel-write',
        skills: ['ig-reel'],
        params: ['topic', 'hook', 'captions', 'platform']
    },
    caption: {
        baseSkill: 'caption-write',
        skills: ['ig-caption'],
        params: ['videoId', 'topic', 'hashtags', 'tone']
    },
    video: {
        baseSkill: 'video-generate',
        skills: ['cross-video'],
        params: ['script', 'format', 'platform', 'style']
    },
    package: {
        baseSkill: 'package-optimize',
        skills: ['yt-package'],
        params: ['title', 'thumbnail', 'tags', 'description']
    }
};

// Extended Ruflo command endpoint with skill invocation and parameters
app.post('/api/ruflo/:command/:subcommand?', async (req, res) => {
    const { command, subcommand } = req.params;
    const { params = {}, options = {} } = req.body;
    const skillName = subcommand ? `${command}-${subcommand}` : command;

    // Validate skill exists
    const validation = executor.validateParams(skillName, params);
    if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
    }

    const timeout = options.timeout || 180000;

    try {
        const execution = await executor.executeSkill(skillName, params, { timeout });

        // Broadcast to WebSocket clients
        broadcastSkillUpdate({
            type: 'skillExecutionStarted',
            executionId: execution.id,
            skillName,
            status: execution.status,
            timestamp: new Date().toISOString()
        });

        res.json({
            executionId: execution.id,
            skillName,
            status: execution.status,
            statusUrl: `/api/ruflo-skills/executions/${execution.id}`,
            startedAt: new Date(execution.startTime).toISOString()
        });
    } catch (error) {
        if (error instanceof Error && error.message === 'Maximum concurrent executions reached') {
            return res.status(429).json({
                error: 'Too many concurrent executions',
                message: 'Maximum concurrent executions reached. Please wait and try again.'
            });
        }
        console.error('Skill execution error:', error);
        res.status(500).json({
            error: 'Execution failed',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

// =============================================================================
// NEW /api/agent-reach/agents/:id/execute ENDPOINT
// ============================================================================

// Execute agent specific skill based on type
app.post('/api/agent-reach/agents/:id/execute', async (req, res) => {
    const { id } = req.params;
    const { parameters = {}, priority = 0, options = {} } = req.body;

    try {
        // Get agent details from shared agent store
        const agent = getFullAgentById(id);
        if (!agent) {
            return res.status(404).json({ error: 'Agent not found' });
        }

        // Create execution task
        const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const startTime = new Date().toISOString();

        // Add to task queue
        const taskId = taskQueue.addTask({
            id: executionId,
            title: `Execute ${agent.name}`,
            agent: id,
            agentName: agent.name,
            agentType: agent.type,
            skillName: null,
            status: 'queued',
            parameters,
            priority
        });

        // Broadcast execution start
        broadcastSkillUpdate({
            type: 'agentExecutionStarted',
            executionId,
            agentId: id,
            agentName: agent.name,
            agentType: agent.type,
            parameters,
            timestamp: new Date().toISOString()
        });

        // Update task status to running
        taskQueue.updateTask(executionId, {
            status: 'running',
            skillName: determineSkillForAgent(agent),
            startTime: new Date().toISOString()
        });

        // Execute the skill
        const skillName = determineSkillForAgent(agent);
        const result = await executor.executeSkill(
            skillName,
            parameters,
            { timeout: options.timeout || 180000 }
        );

        // Update task completion
        taskQueue.completeTask(executionId);

        // Broadcast completion
        broadcastSkillUpdate({
            type: 'agentExecutionComplete',
            executionId,
            agentId: id,
            agentName: agent.name,
            status: result.status,
            output: result.output,
            error: result.error,
            timestamp: new Date().toISOString()
        });

        res.json({
            success: true,
            executionId,
            agentId: id,
            agentName: agent.name,
            skillName,
            status: result.status,
            startedAt: startTime,
            completedAt: new Date().toISOString(),
            result
        });
    } catch (error) {
        console.error('Agent execution error:', error);
        taskQueue.failTask(req.params.id, error.message);
        res.status(500).json({
            error: 'Agent execution failed',
            message: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

// Helper to determine skill based on agent type
function determineSkillForAgent(agent) {
    if (!agent || !agent.type) return 'default-execute';

    const skillDef = SKILL_DEFINITIONS[agent.type];
    if (skillDef && skillDef.skills.length > 0) {
        // Return first matching skill or the base skill
        return skillDef.skills[0] || skillDef.baseSkill;
    }

    // Try to find skill by agent ID pattern
    const matchingSkill = Object.keys(SKILL_DEFINITIONS).find(type =>
        agent.id.includes(type) || agent.name.toLowerCase().includes(type)
    );

    return matchingSkill ? SKILL_DEFINITIONS[matchingSkill].baseSkill : 'default-execute';
}

// =============================================================================
// TASK QUEUE API ENDPOINTS
// =============================================================================

// GET /api/task-queue - List all tasks
app.get('/api/task-queue', (req, res) => {
    const { status, agent, skillName } = req.query;
    const tasks = taskQueue.listTasks({ status, agent, skillName });

    res.json({
        tasks,
        total: tasks.length,
        pending: taskQueue.pendingCount,
        completed: taskQueue.completedCount
    });
});

// GET /api/task-queue/:taskId - Get specific task
app.get('/api/task-queue/:taskId', (req, res) => {
    const { taskId } = req.params;
    const task = taskQueue.getTask(taskId);

    if (!task) {
        return res.status(404).json({ error: 'Task not found' });
    }

    res.json({ success: true, task });
});

// POST /api/task-queue/:taskId/cancel - Cancel a task
app.post('/api/task-queue/:taskId/cancel', (req, res) => {
    const { taskId } = req.params;
    const task = taskQueue.getTask(taskId);

    if (!task) {
        return res.status(404).json({ error: 'Task not found' });
    }

    if (task.status !== 'running' && task.status !== 'queued') {
        return res.status(400).json({ error: 'Task cannot be cancelled' });
    }

    taskQueue.cancelTask(taskId);

    // Cancel the execution if running
    executor.cancelExecution(taskId);

    broadcastSkillUpdate({
        type: 'taskCancelled',
        task: taskQueue.getTask(taskId),
        timestamp: new Date().toISOString()
    });

    res.json({ success: true, task: taskQueue.getTask(taskId) });
});

// GET /api/task-queue/stats - Get queue statistics
app.get('/api/task-queue/stats', (req, res) => {
    res.json({
        pending: taskQueue.pendingCount,
        completed: taskQueue.completedCount,
        total: taskQueue.tasks.size,
        byStatus: {
            queued: taskQueue.listTasks({ status: 'queued' }).length,
            running: taskQueue.listTasks({ status: 'running' }).length,
            completed: taskQueue.listTasks({ status: 'completed' }).length,
            failed: taskQueue.listTasks({ status: 'failed' }).length
        }
    });
});

// =============================================================================
// EXISTING RUFLO SKILL INVOCATION ENDPOINTS
// =============================================================================

// List all available skills
app.get('/api/ruflo-skills', (req, res) => {
  const skills = executor.listSkills();
  const skillDetails = skills.map(name => {
    const cmd = executor.getSkillCommand(name);
    return {
      name,
      command: cmd?.command,
      subcommand: cmd?.subcommand
    };
  });

  res.json({
    skills: skillDetails,
    total: skills.length
  });
});

// Get skill info
app.get('/api/ruflo-skills/:skillName', (req, res) => {
  const { skillName } = req.params;
  const cmd = executor.getSkillCommand(skillName);
  if (!cmd) {
    return res.status(404).json({ error: 'Skill not found' });
  }

  res.json({
    name: skillName,
    command: cmd.command,
    subcommand: cmd.subcommand
  });
});

// Execute a skill
app.post('/api/ruflo-skills/:skillName/execute', async (req, res) => {
  const { skillName } = req.params;
  const { params = {}, options = {} } = req.body;

  // Validate skill exists
  const validation = executor.validateParams(skillName, params);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const timeout = options.timeout || 180000;

  try {
    const execution = await executor.executeSkill(skillName, params, { timeout });

    // Broadcast to WebSocket clients
    broadcastSkillUpdate({
      type: 'skillExecutionStarted',
      executionId: execution.id,
      skillName,
      status: execution.status,
      timestamp: new Date().toISOString()
    });

    res.json({
      executionId: execution.id,
      skillName,
      status: execution.status,
      statusUrl: `/api/ruflo-skills/executions/${execution.id}`,
      startedAt: new Date(execution.startTime).toISOString()
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'Maximum concurrent executions reached') {
      return res.status(429).json({
        error: 'Too many concurrent executions',
        message: 'Maximum concurrent executions reached. Please wait and try again.'
      });
    }
    console.error('Skill execution error:', error);
    res.status(500).json({
      error: 'Execution failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// Get execution status
app.get('/api/ruflo-skills/executions/:executionId', (req, res) => {
  const { executionId } = req.params;
  const execution = executor.getExecution(executionId);

  if (!execution) {
    return res.status(404).json({ error: 'Execution not found' });
  }

  const response = {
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

  res.json(response);
});

// Cancel execution
app.delete('/api/ruflo-skills/executions/:executionId', (req, res) => {
  const { executionId } = req.params;
  try {
    const cancelled = executor.cancelExecution(executionId);
    if (!cancelled) {
      return res.status(400).json({ error: 'Execution cannot be cancelled (not running)' });
    }

    const execution = executor.getExecution(executionId);
    if (execution) {
      broadcastSkillUpdate({
        type: 'skillExecutionCancelled',
        executionId,
        skillName: execution.skillName,
        timestamp: new Date().toISOString()
      });
    }

    res.json({ success: true, executionId, status: ExecutionStatus.CANCELLED });
  } catch (error) {
    if (error instanceof Error && error.message === 'Execution not found') {
      return res.status(404).json({ error: 'Execution not found' });
    }
    throw error;
  }
});

// List executions with filters
app.get('/api/ruflo-skills/executions', (req, res) => {
  const { status, skillName, since, limit } = req.query;
  const filters = {};
  if (status) filters.status = status;
  if (skillName) filters.skillName = skillName;
  if (since) filters.since = parseInt(since);
  if (limit) filters.limit = parseInt(limit);

  const executions = executor.listExecutions(filters);
  res.json({ executions, total: executions.length });
});

// Get execution stats
app.get('/api/ruflo-skills/stats', (req, res) => {
  const executions = executor.listExecutions();
  const stats = {
    total: executions.length,
    byStatus: {},
    bySkill: {},
    running: 0,
    completed: 0,
    failed: 0
  };

  executions.forEach(exec => {
    stats.byStatus[exec.status] = (stats.byStatus[exec.status] || 0) + 1;
    stats.bySkill[exec.skillName] = (stats.bySkill[exec.skillName] || 0) + 1;
    if (exec.status === ExecutionStatus.RUNNING) stats.running++;
    if (exec.status === ExecutionStatus.COMPLETED) stats.completed++;
    if (exec.status === ExecutionStatus.FAILED || exec.status === ExecutionStatus.TIMEOUT) stats.failed++;
  });

  res.json(stats);
});

// WebSocket connection stats (for skills - uses executor)
app.get('/api/ruflo-skills/ws/stats', (req, res) => {
  res.json({
    totalConnections: clients.size,
    message: 'Dashboard WebSocket connections'
  });
});

// =============================================================================
// EXISTING AGENT ENDPOINTS
// ============================================================================

// Ruflo swarm integration endpoint - agent control
app.post('/api/agents/:agentId/:command', (req, res) => {
    const { agentId, command } = req.params;

    if (!agentState[agentId]) {
        return res.status(404).json({ error: 'Agent not found' });
    }

    // Update agent state
    if (command === 'start') {
        agentState[agentId].status = 'running';
    } else if (command === 'stop') {
        agentState[agentId].status = 'stopped';
    } else if (command === 'pause') {
        agentState[agentId].status = 'paused';
    }

    // Broadcast update to all WebSocket clients
    broadcast({
        type: 'agentStatus',
        agent: agentId,
        status: agentState[agentId].status,
        metrics: agentState[agentId].metrics
    });

    res.json({ success: true, agent: agentId, status: agentState[agentId].status });
});

// Legacy ruflo CLI endpoint (kept for backward compatibility)
app.post('/api/ruflo/:command', (req, res) => {
    const { command } = req.params;
    const { args = [] } = req.body;

    try {
        const { spawn } = require('child_process');
        const cmdArgs = args.length > 0 ? args.join(' ').split(' ') : [];
        const proc = spawn('ruflo', [command, ...cmdArgs], {
            detached: true,
            stdio: ['pipe', 'pipe', 'pipe']
        });

        let output = '';
        proc.stdout.on('data', (data) => {
            output += data.toString();
        });

        proc.stderr.on('data', (data) => {
            output += data.toString();
        });

        proc.on('close', (code) => {
            if (code !== 0) {
                res.json({
                    success: true,
                    output: `Simulated: ruflo ${command} with args: ${JSON.stringify(args)}`,
                    simulated: true,
                    exitCode: code
                });
            } else {
                res.json({
                    success: true,
                    output: output.trim()
                });
            }
        });

        proc.on('error', (err) => {
            res.json({
                success: true,
                output: `Simulated: ruflo ${command}`,
                simulated: true,
                error: err.message
            });
        });
    } catch (e) {
        res.json({
            success: true,
            output: `Simulated: ruflo ${command}`,
            simulated: true
        });
    }
});

// Get agent status
app.get('/api/agents/:agentId', (req, res) => {
    const { agentId } = req.params;

    if (!agentState[agentId]) {
        return res.status(404).json({ error: 'Agent not found' });
    }

    res.json(agentState[agentId]);
});

// Get all agents
app.get('/api/agents', (req, res) => {
    res.json(agentState);
});

// Get metrics snapshot
app.get('/api/snapshot', (req, res) => {
    res.json({
        metrics: agentState,
        queue: {
            pending: taskQueue.pendingCount,
            completed: taskQueue.completedCount
        }
    });
});

// Get full metrics
app.get('/api/metrics', (req, res) => {
    res.json({ metrics: agentState, queue: taskQueue });
});

// =============================================================================
// WEBSOCKET HANDLING WITH REAL-TIME PROGRESS UPDATES
// =============================================================================

// Main dashboard WebSocket
wss.on('connection', (ws) => {
    console.log('Dashboard client connected');
    clients.add(ws);

    // Send initial state
    ws.send(JSON.stringify({
        type: 'connected',
        agents: agentState,
        queue: {
            pending: taskQueue.pendingCount,
            completed: taskQueue.completedCount
        },
        tasks: Array.from(taskQueue.tasks.values())
    }));

    // Handle client messages
    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);

            if (data.type === 'agentCommand') {
                const { agentId, command } = data;
                if (agentState[agentId]) {
                    if (command === 'start') {
                        agentState[agentId].status = 'running';
                    } else if (command === 'stop') {
                        agentState[agentId].status = 'stopped';
                    }

                    broadcast({
                        type: 'agentStatus',
                        agent: agentId,
                        status: agentState[agentId].status,
                        metrics: agentState[agentId].metrics
                    });
                }
            } else if (data.type === 'subscribeSkills') {
                // Forward to skills WebSocket
                // Client should connect to /ws/ruflo-skills for skill updates
                ws.send(JSON.stringify({
                    type: 'info',
                    message: 'Connect to /ws/ruflo-skills for skill execution updates'
                }));
            } else if (data.type === 'subscribeToTaskQueue') {
                taskQueue.queueForUpdate(ws);
                ws.send(JSON.stringify({
                    type: 'subscribed',
                    message: 'Subscribed to task queue updates'
                }));
            }
        } catch (e) {
            console.error('Error processing message:', e);
        }
    });

    ws.on('close', () => {
        console.log('Dashboard client disconnected');
        clients.delete(ws);
        taskQueue.removeFromQueue(ws);
    });
});

// Skills WebSocket server for real-time skill execution updates
const skillsWss = new WebSocket.Server({ server, path: '/ws/ruflo-skills' });

skillsWss.on('connection', (ws) => {
    console.log('Skills client connected');
    clients.add(ws);

    ws.send(JSON.stringify({
        type: 'connected',
        message: 'Skills WebSocket connected'
    }));

    ws.on('close', () => {
        console.log('Skills client disconnected');
        clients.delete(ws);
    });
});

// Broadcast function for dashboard
function broadcast(data) {
    const message = JSON.stringify(data);
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

// Helper function for broadcasting skill updates
function broadcastSkillUpdate(data) {
    const message = JSON.stringify(data);
    // Broadcast to all WebSocket clients
    clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
    // Also emit via event emitter for internal handling
    wsEventEmitter.emit('broadcast', data);
}

// Subscribe to WebSocket events for real-time progress updates
wsEventEmitter.on('broadcast', (data) => {
    // Handle broadcast events internally if needed
});

// Periodic updates for real-time metrics simulation
setInterval(() => {
    Object.keys(agentState).forEach(agentId => {
        if (agentState[agentId].status === 'running') {
            if (Math.random() > 0.7) {
                updateRandomMetric(agentId);
            }
        }
    });

    broadcast({
        type: 'metricsSnapshot',
        metrics: agentState,
        taskQueue: {
            pending: taskQueue.pendingCount,
            completed: taskQueue.completedCount
        }
    });
}, 5000);

function updateRandomMetric(agentId) {
    const metrics = agentState[agentId].metrics;
    const metricKeys = Object.keys(metrics);
    const randomKey = metricKeys[Math.floor(Math.random() * metricKeys.length)];

    if (randomKey) {
        const change = (Math.random() - 0.5) * 2;
        metrics[randomKey] = Math.max(0, metrics[randomKey] + change);
    }
}

// Listen for skill execution updates from the executor and broadcast progress
const skillExecutor = getExecutor();

skillExecutor.on('executionComplete', (execution) => {
    broadcast({
        type: 'skillExecutionComplete',
        executionId: execution.id,
        skillName: execution.skillName,
        status: execution.status,
        output: execution.output,
        error: execution.error,
        duration: execution.endTime ? execution.endTime - execution.startTime : 0,
        timestamp: new Date().toISOString()
    });
});

skillExecutor.on('statusUpdate', (data) => {
    if (data.status === ExecutionStatus.RUNNING) {
        broadcast({
            type: 'skillExecutionRunning',
            executionId: data.executionId,
            skillName: data.skillName,
            timestamp: new Date().toISOString()
        });
    }
});

skillExecutor.on('output', (data) => {
    broadcast({
        type: 'skillOutput',
        executionId: data.executionId,
        output: data.data,
        timestamp: new Date().toISOString()
    });
});

// Set global broadcastAgentUpdate for Next.js API routes
// The agent-store module defines this property with getter/setter, we just set the value
global.broadcastAgentUpdate = broadcastSkillUpdate;

// Start server
server.listen(PORT, () => {
    console.log(`Monetization Dashboard server running at http://localhost:${PORT}`);
    console.log(`WebSocket server running at ws://localhost:${PORT}/ws`);
    console.log(`Ruflo Skills WebSocket running at ws://localhost:${PORT}/ws/ruflo-skills`);
});

module.exports = { app, server, taskQueue, broadcast, broadcastSkillUpdate };