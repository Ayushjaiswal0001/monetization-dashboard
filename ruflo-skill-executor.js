/**
 * Ruflo Skill Invocation System
 * Handles skill execution, parameter passing, status tracking, and result handling
 */

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');

// Execution status enum
const ExecutionStatus = {
  PENDING: 'pending',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
  TIMEOUT: 'timeout',
  CANCELLED: 'cancelled'
};

// Error codes
const ErrorCode = {
  SKILL_NOT_FOUND: 'SKILL_NOT_FOUND',
  INVALID_PARAMETERS: 'INVALID_PARAMETERS',
  EXECUTION_TIMEOUT: 'EXECUTION_TIMEOUT',
  CLI_NOT_FOUND: 'CLI_NOT_FOUND',
  EXECUTION_ERROR: 'EXECUTION_ERROR',
  PERMISSION_DENIED: 'PERMISSION_DENIED'
};

class RufloSkillExecutor extends EventEmitter {
  constructor(options = {}) {
    super();
    this.executions = new Map();
    this.defaultTimeout = options.defaultTimeout || 120000; // 2 minutes default
    this.maxConcurrentExecutions = options.maxConcurrentExecutions || 5;
    this.runningCount = 0;
    this.rufloCliPath = options.rufloCliPath || 'npx ruflo@latest';

    // Skill-to-command mapping
    this.skillCommands = new Map([
      // Core skills
      ['init-project', { command: 'init', subcommand: 'project' }],
      ['init-wizard', { command: 'init', subcommand: 'wizard' }],
      ['init-preset', { command: 'init', subcommand: 'preset' }],
      ['init-skills', { command: 'init', subcommand: 'skills' }],
      ['init-hooks', { command: 'init', subcommand: 'hooks' }],

      // Agent skills
      ['agent-spawn', { command: 'agent', subcommand: 'spawn' }],
      ['agent-list', { command: 'agent', subcommand: 'list' }],
      ['agent-status', { command: 'agent', subcommand: 'status' }],
      ['agent-stop', { command: 'agent', subcommand: 'stop' }],
      ['agent-metrics', { command: 'agent', subcommand: 'metrics' }],
      ['agent-pool', { command: 'agent', subcommand: 'pool' }],
      ['agent-health', { command: 'agent', subcommand: 'health' }],
      ['agent-logs', { command: 'agent', subcommand: 'logs' }],

      // Swarm skills
      ['swarm-init', { command: 'swarm', subcommand: 'init' }],
      ['swarm-status', { command: 'swarm', subcommand: 'status' }],
      ['swarm-scale', { command: 'swarm', subcommand: 'scale' }],
      ['swarm-topology', { command: 'swarm', subcommand: 'topology' }],
      ['swarm-coordinate', { command: 'swarm', subcommand: 'coordinate' }],
      ['swarm-destroy', { command: 'swarm', subcommand: 'destroy' }],

      // Memory skills
      ['memory-store', { command: 'memory', subcommand: 'store' }],
      ['memory-retrieve', { command: 'memory', subcommand: 'retrieve' }],
      ['memory-search', { command: 'memory', subcommand: 'search' }],
      ['memory-delete', { command: 'memory', subcommand: 'delete' }],
      ['memory-list', { command: 'memory', subcommand: 'list' }],
      ['memory-namespace', { command: 'memory', subcommand: 'namespace' }],
      ['memory-embed', { command: 'memory', subcommand: 'embed' }],
      ['memory-batch', { command: 'memory', subcommand: 'batch' }],
      ['memory-init', { command: 'memory', subcommand: 'init' }],
      ['memory-stats', { command: 'memory', subcommand: 'stats' }],
      ['memory-export', { command: 'memory', subcommand: 'export' }],

      // MCP skills
      ['mcp-start', { command: 'mcp', subcommand: 'start' }],
      ['mcp-stop', { command: 'mcp', subcommand: 'stop' }],
      ['mcp-status', { command: 'mcp', subcommand: 'status' }],
      ['mcp-tools', { command: 'mcp', subcommand: 'tools' }],
      ['mcp-execute', { command: 'mcp', subcommand: 'execute' }],
      ['mcp-servers', { command: 'mcp', subcommand: 'servers' }],
      ['mcp-add', { command: 'mcp', subcommand: 'add' }],
      ['mcp-remove', { command: 'mcp', subcommand: 'remove' }],
      ['mcp-health', { command: 'mcp', subcommand: 'health' }],

      // Task skills
      ['task-create', { command: 'task', subcommand: 'create' }],
      ['task-assign', { command: 'task', subcommand: 'assign' }],
      ['task-status', { command: 'task', subcommand: 'status' }],
      ['task-complete', { command: 'task', subcommand: 'complete' }],
      ['task-list', { command: 'task', subcommand: 'list' }],
      ['task-cancel', { command: 'task', subcommand: 'cancel' }],

      // Session skills
      ['session-start', { command: 'session', subcommand: 'start' }],
      ['session-end', { command: 'session', subcommand: 'end' }],
      ['session-restore', { command: 'session', subcommand: 'restore' }],
      ['session-list', { command: 'session', subcommand: 'list' }],
      ['session-export', { command: 'session', subcommand: 'export' }],
      ['session-import', { command: 'session', subcommand: 'import' }],
      ['session-cleanup', { command: 'session', subcommand: 'cleanup' }],

      // Hooks skills
      ['hooks-pre-task', { command: 'hooks', subcommand: 'pre-task' }],
      ['hooks-post-task', { command: 'hooks', subcommand: 'post-task' }],
      ['hooks-pre-edit', { command: 'hooks', subcommand: 'pre-edit' }],
      ['hooks-post-edit', { command: 'hooks', subcommand: 'post-edit' }],
      ['hooks-pre-command', { command: 'hooks', subcommand: 'pre-command' }],
      ['hooks-post-command', { command: 'hooks', subcommand: 'post-command' }],
      ['hooks-session-start', { command: 'hooks', subcommand: 'session-start' }],
      ['hooks-session-end', { command: 'hooks', subcommand: 'session-end' }],
      ['hooks-session-restore', { command: 'hooks', subcommand: 'session-restore' }],
      ['hooks-notify', { command: 'hooks', subcommand: 'notify' }],
      ['hooks-route', { command: 'hooks', subcommand: 'route' }],
      ['hooks-explain', { command: 'hooks', subcommand: 'explain' }],
      ['hooks-pretrain', { command: 'hooks', subcommand: 'pretrain' }],
      ['hooks-build-agents', { command: 'hooks', subcommand: 'build-agents' }],
      ['hooks-transfer', { command: 'hooks', subcommand: 'transfer' }],
      ['hooks-intelligence', { command: 'hooks', subcommand: 'intelligence' }],
      ['hooks-teammate-idle', { command: 'hooks', subcommand: 'teammate-idle' }],
      ['hooks-task-completed', { command: 'hooks', subcommand: 'task-completed' }],

      // Hive-mind skills
      ['hive-mind-init', { command: 'hive-mind', subcommand: 'init' }],
      ['hive-mind-status', { command: 'hive-mind', subcommand: 'status' }],
      ['hive-mind-propose', { command: 'hive-mind', subcommand: 'propose' }],
      ['hive-mind-vote', { command: 'hive-mind', subcommand: 'vote' }],
      ['hive-mind-result', { command: 'hive-mind', subcommand: 'result' }],
      ['hive-mind-destroy', { command: 'hive-mind', subcommand: 'destroy' }],

      // Daemon skills
      ['daemon-start', { command: 'daemon', subcommand: 'start' }],
      ['daemon-stop', { command: 'daemon', subcommand: 'stop' }],
      ['daemon-status', { command: 'daemon', subcommand: 'status' }],
      ['daemon-trigger', { command: 'daemon', subcommand: 'trigger' }],
      ['daemon-enable', { command: 'daemon', subcommand: 'enable' }],

      // Neural skills
      ['neural-train', { command: 'neural', subcommand: 'train' }],
      ['neural-status', { command: 'neural', subcommand: 'status' }],
      ['neural-patterns', { command: 'neural', subcommand: 'patterns' }],
      ['neural-predict', { command: 'neural', subcommand: 'predict' }],
      ['neural-optimize', { command: 'neural', subcommand: 'optimize' }],

      // Security skills
      ['security-scan', { command: 'security', subcommand: 'scan' }],
      ['security-audit', { command: 'security', subcommand: 'audit' }],
      ['security-cve', { command: 'security', subcommand: 'cve' }],
      ['security-threats', { command: 'security', subcommand: 'threats' }],
      ['security-validate', { command: 'security', subcommand: 'validate' }],
      ['security-report', { command: 'security', subcommand: 'report' }],

      // Performance skills
      ['performance-benchmark', { command: 'performance', subcommand: 'benchmark' }],
      ['performance-profile', { command: 'performance', subcommand: 'profile' }],
      ['performance-metrics', { command: 'performance', subcommand: 'metrics' }],
      ['performance-optimize', { command: 'performance', subcommand: 'optimize' }],
      ['performance-report', { command: 'performance', subcommand: 'report' }],

      // Plugin skills
      ['plugins-list', { command: 'plugins', subcommand: 'list' }],
      ['plugins-install', { command: 'plugins', subcommand: 'install' }],
      ['plugins-uninstall', { command: 'plugins', subcommand: 'uninstall' }],
      ['plugins-enable', { command: 'plugins', subcommand: 'enable' }],
      ['plugins-disable', { command: 'plugins', subcommand: 'disable' }],

      // Config skills
      ['config-get', { command: 'config', subcommand: 'get' }],
      ['config-set', { command: 'config', subcommand: 'set' }],
      ['config-list', { command: 'config', subcommand: 'list' }],
      ['config-reset', { command: 'config', subcommand: 'reset' }],
      ['config-validate', { command: 'config', subcommand: 'validate' }],
      ['config-export', { command: 'config', subcommand: 'export' }],
      ['config-import', { command: 'config', subcommand: 'import' }],

      // Status skills
      ['status-system', { command: 'status', subcommand: 'system' }],
      ['status-agents', { command: 'status', subcommand: 'agents' }],
      ['status-watch', { command: 'status', subcommand: 'watch' }],

      // Workflow skills
      ['workflow-run', { command: 'workflow', subcommand: 'run' }],
      ['workflow-list', { command: 'workflow', subcommand: 'list' }],
      ['workflow-create', { command: 'workflow', subcommand: 'create' }],
      ['workflow-validate', { command: 'workflow', subcommand: 'validate' }],
      ['workflow-status', { command: 'workflow', subcommand: 'status' }],
      ['workflow-cancel', { command: 'workflow', subcommand: 'cancel' }],

      // Dual-mode Codex skills
      ['codex-dual-run', { command: 'codex', subcommand: 'dual run' }],
      ['codex-dual-status', { command: 'codex', subcommand: 'dual status' }],
      ['codex-dual-templates', { command: 'codex', subcommand: 'dual templates' }],

      // Headless execution
      ['headless-execute', { command: 'headless', subcommand: 'execute' }],

      // Doctor
      ['doctor-check', { command: 'doctor', subcommand: 'check' }],

      // Cost
      ['cost-track', { command: 'cost', subcommand: 'track' }],
      ['cost-report', { command: 'cost', subcommand: 'report' }],

      // MetaHarness integration
      ['metaharness-score', { command: 'metaharness', subcommand: 'score' }],
      ['metaharness-genome', { command: 'metaharness', subcommand: 'genome' }],
      ['metaharness-mcp-scan', { command: 'metaharness', subcommand: 'mcp-scan' }],
      ['metaharness-threat-model', { command: 'metaharness', subcommand: 'threat-model' }],
      ['metaharness-oia-audit', { command: 'metaharness', subcommand: 'oia-audit' }],
      ['metaharness-audit-list', { command: 'metaharness', subcommand: 'audit-list' }],
      ['metaharness-audit-trend', { command: 'metaharness', subcommand: 'audit-trend' }],
      ['metaharness-similarity', { command: 'metaharness', subcommand: 'similarity' }],
      ['metaharness-drift', { command: 'metaharness', subcommand: 'drift-from-history' }],
      ['metaharness-mint', { command: 'metaharness', subcommand: 'mint' }],
      ['metaharness-redblue', { command: 'metaharness', subcommand: 'redblue' }],
      ['metaharness-learn', { command: 'metaharness', subcommand: 'learn' }],
      ['metaharness-gepa', { command: 'metaharness', subcommand: 'gepa' }],
      ['metaharness-evolve', { command: 'metaharness', subcommand: 'evolve' }],
      ['metaharness-bench', { command: 'metaharness', subcommand: 'bench' }],
      ['metaharness-flywheel', { command: 'metaharness', subcommand: 'flywheel' }],

      // Agent content generation skills (simulated - no actual ruflo CLI command)
      ['yt-plan-content', { command: 'simulate', subcommand: 'yt-plan-content' }],
      ['script-writer', { command: 'simulate', subcommand: 'script-writer' }],
      ['viral-find', { command: 'simulate', subcommand: 'viral-find' }],
      ['ig-audit-profile', { command: 'simulate', subcommand: 'ig-audit-profile' }],
      ['yt-shorts-gen', { command: 'simulate', subcommand: 'yt-shorts-gen' }],
      ['channel-audit', { command: 'simulate', subcommand: 'channel-audit' }],
      ['thumbnail-design', { command: 'simulate', subcommand: 'thumbnail-design' }],
      ['retention-analysis', { command: 'simulate', subcommand: 'retention-analysis' }],
      ['chapters-generator', { command: 'simulate', subcommand: 'chapters-generator' }],
      ['seo-optimizer', { command: 'simulate', subcommand: 'seo-optimizer' }],
      ['comment-handler', { command: 'simulate', subcommand: 'comment-handler' }],
      ['video-editor', { command: 'simulate', subcommand: 'video-editor' }],
      ['reel-writer', { command: 'simulate', subcommand: 'reel-writer' }],
      ['carousel-creator', { command: 'simulate', subcommand: 'carousel-creator' }],
      ['ig-viral-find', { command: 'simulate', subcommand: 'ig-viral-find' }],
      ['ig-plan-content', { command: 'simulate', subcommand: 'ig-plan-content' }],
    ]);

    // Simulated skill outputs for agent content generation skills
    this.simulatedSkills = new Set([
      'yt-plan-content',
      'script-writer',
      'viral-find',
      'ig-audit-profile',
      'yt-shorts-gen',
      'channel-audit',
      'thumbnail-design',
      'retention-analysis',
      'chapters-generator',
      'seo-optimizer',
      'comment-handler',
      'video-editor',
      'reel-writer',
      'carousel-creator',
      'ig-viral-find',
      'ig-plan-content'
    ]);
  }

  /**
   * Get skill command configuration
   */
  getSkillCommand(skillName) {
    return this.skillCommands.get(skillName);
  }

  /**
   * List all available skills
   */
  listSkills() {
    return Array.from(this.skillCommands.keys()).sort();
  }

  /**
   * Build CLI arguments from skill name and parameters
   */
  buildCliArgs(skillName, params = {}) {
    const skillCmd = this.skillCommands.get(skillName);
    if (!skillCmd) {
      throw new Error(`Skill not found: ${skillName}`);
    }

    const args = [];

    // Add main command
    args.push(skillCmd.command);

    // Add subcommand if present
    if (skillCmd.subcommand) {
      const subParts = skillCmd.subcommand.split(' ');
      args.push(...subParts);
    }

    // Add parameters as flags
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;

      const flag = `--${key}`;

      if (typeof value === 'boolean') {
        if (value) args.push(flag);
      } else if (Array.isArray(value)) {
        value.forEach(v => {
          args.push(flag, String(v));
        });
      } else {
        args.push(flag, String(value));
      }
    }

    return args;
  }

  /**
   * Execute a ruflo skill
   */
  async executeSkill(skillName, params = {}, options = {}) {
    const executionId = this.generateExecutionId();
    const timeout = options.timeout || this.defaultTimeout;

    // Check concurrent execution limit
    if (this.runningCount >= this.maxConcurrentExecutions) {
      throw new Error('Maximum concurrent executions reached');
    }

    const execution = {
      id: executionId,
      skillName,
      params,
      status: ExecutionStatus.PENDING,
      startTime: Date.now(),
      endTime: null,
      output: '',
      error: null,
      exitCode: null,
      timeout: timeout,
      cancelled: false
    };

    this.executions.set(executionId, execution);
    this.emit('executionCreated', execution);

    // Update status to running
    execution.status = ExecutionStatus.RUNNING;
    this.runningCount++;
    this.emit('statusUpdate', { executionId, status: ExecutionStatus.RUNNING });

    // Set up timeout
    const timeoutHandle = setTimeout(() => {
      if (execution.status === ExecutionStatus.RUNNING) {
        execution.status = ExecutionStatus.TIMEOUT;
        execution.error = { code: ErrorCode.EXECUTION_TIMEOUT, message: `Execution timed out after ${timeout}ms` };
        execution.endTime = Date.now();
        this.runningCount--;
        this.emit('statusUpdate', { executionId, status: ExecutionStatus.TIMEOUT, error: execution.error });
        this.emit('executionComplete', { ...execution });
      }
    }, timeout);

    try {
      // Simulated skills run in-process without spawning the ruflo CLI
      if (this.simulatedSkills.has(skillName)) {
        await new Promise(resolve => setTimeout(resolve, 1500));

        execution.status = ExecutionStatus.COMPLETED;
        execution.exitCode = 0;
        execution.output = JSON.stringify({
          skill: skillName,
          params,
          message: `${skillName} executed successfully`,
          processed: true
        }, null, 2);
        execution.endTime = Date.now();
        this.runningCount--;

        this.emit('statusUpdate', {
          executionId,
          status: execution.status,
          output: execution.output
        });
        this.emit('executionComplete', { ...execution });

        return execution;
      }

      // Build CLI arguments
      const cliArgs = this.buildCliArgs(skillName, params);

      // Parse the command (npx ruflo@latest ...)
      const cmdParts = this.rufloCliPath.split(' ');
      const command = cmdParts[0];
      const baseArgs = cmdParts.slice(1);
      const fullArgs = [...baseArgs, ...cliArgs];

      // Execute via spawn
      const result = await this.spawnProcess(command, fullArgs, {
        cwd: options.cwd || process.cwd(),
        env: { ...process.env, ...options.env }
      });

      clearTimeout(timeoutHandle);

      execution.status = result.exitCode === 0 ? ExecutionStatus.COMPLETED : ExecutionStatus.FAILED;
      execution.exitCode = result.exitCode;
      execution.output = result.stdout;
      execution.error = result.stderr ? { code: ErrorCode.EXECUTION_ERROR, message: result.stderr } : null;
      execution.endTime = Date.now();
      this.runningCount--;

      this.emit('statusUpdate', {
        executionId,
        status: execution.status,
        output: execution.output,
        error: execution.error
      });
      this.emit('executionComplete', { ...execution });

      return execution;
    } catch (error) {
      clearTimeout(timeoutHandle);

      execution.status = ExecutionStatus.FAILED;
      execution.error = {
        code: error.code || ErrorCode.EXECUTION_ERROR,
        message: error.message
      };
      execution.endTime = Date.now();
      this.runningCount--;

      this.emit('statusUpdate', {
        executionId,
        status: ExecutionStatus.FAILED,
        error: execution.error
      });
      this.emit('executionComplete', { ...execution });

      return execution;
    }
  }

  /**
   * Spawn a child process
   */
  spawnProcess(command, args, options = {}) {
    return new Promise((resolve, reject) => {
      const proc = spawn(command, args, {
        ...options,
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
        // Emit real-time output
        this.emit('output', { executionId: null, data: data.toString() });
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        resolve({ exitCode: code, stdout, stderr });
      });

      proc.on('error', (err) => {
        if (err.code === 'ENOENT') {
          reject({ code: ErrorCode.CLI_NOT_FOUND, message: `Command not found: ${command}` });
        } else {
          reject({ code: ErrorCode.EXECUTION_ERROR, message: err.message });
        }
      });
    });
  }

  /**
   * Get execution status
   */
  getExecution(executionId) {
    return this.executions.get(executionId);
  }

  /**
   * Cancel an execution
   */
  cancelExecution(executionId) {
    const execution = this.executions.get(executionId);
    if (!execution) {
      throw new Error('Execution not found');
    }

    if (execution.status === ExecutionStatus.RUNNING || execution.status === ExecutionStatus.PENDING) {
      execution.status = ExecutionStatus.CANCELLED;
      execution.cancelled = true;
      execution.endTime = Date.now();
      this.runningCount--;
      this.emit('statusUpdate', { executionId, status: ExecutionStatus.CANCELLED });
      this.emit('executionComplete', { ...execution });
      return true;
    }
    return false;
  }

  /**
   * List executions with optional filters
   */
  listExecutions(filters = {}) {
    let executions = Array.from(this.executions.values());

    if (filters.status) {
      executions = executions.filter(e => e.status === filters.status);
    }
    if (filters.skillName) {
      executions = executions.filter(e => e.skillName === filters.skillName);
    }
    if (filters.since) {
      executions = executions.filter(e => e.startTime >= filters.since);
    }
    if (filters.limit) {
      executions = executions.slice(-filters.limit);
    }

    return executions.sort((a, b) => b.startTime - a.startTime);
  }

  /**
   * Clean up old executions
   */
  cleanupExecutions(maxAge = 3600000) { // 1 hour default
    const now = Date.now();
    let cleaned = 0;

    for (const [id, execution] of this.executions.entries()) {
      if (execution.endTime && (now - execution.endTime) > maxAge) {
        this.executions.delete(id);
        cleaned++;
      }
    }

    return cleaned;
  }

  /**
   * Generate unique execution ID
   */
  generateExecutionId() {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Validate skill parameters
   */
  validateParams(skillName, params) {
    const skillCmd = this.skillCommands.get(skillName);
    if (!skillCmd) {
      return { valid: false, error: `Unknown skill: ${skillName}` };
    }

    // Could add more sophisticated validation here based on skill definitions
    return { valid: true };
  }
}

// Singleton instance
let executorInstance = null;

function getExecutor(options) {
  if (!executorInstance) {
    executorInstance = new RufloSkillExecutor(options);
  }
  return executorInstance;
}

function resetExecutor() {
  executorInstance = null;
}

module.exports = {
  RufloSkillExecutor,
  getExecutor,
  resetExecutor,
  ExecutionStatus,
  ErrorCode
};