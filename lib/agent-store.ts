/**
 * Shared Agent Store Module (TypeScript wrapper)
 * Re-exports from the CommonJS agent-store.js module for runtime sharing
 * between Express server (server.js) and Next.js API routes
 */

// Dynamic import for CommonJS module compatibility
const cjsModule = require('./agent-store.js');

// Re-export all values from CommonJS module
export const AGENTS = cjsModule.AGENTS as any;
export const AGENT_SKILL_MAPPING = cjsModule.AGENT_SKILL_MAPPING as Record<string, string>;
export const AGENT_TYPE_TO_SKILL = cjsModule.AGENT_TYPE_TO_SKILL as Record<string, string>;
export const executionHistory = cjsModule.executionHistory as Record<string, any>;
export const executionLogs = cjsModule.executionLogs as Record<string, any>;
export const activeExecutions = cjsModule.activeExecutions as Record<string, any>;
export const getAgentById = cjsModule.getAgentById;
export const getFullAgentById = cjsModule.getFullAgentById;
export const getAgentsByChannel = cjsModule.getAgentsByChannel;
export const getAgentsByPlatform = cjsModule.getAgentsByPlatform;
export const getAgentsByType = cjsModule.getAgentsByType;
export const getAllAgents = cjsModule.getAllAgents;
export const emitWebSocketUpdate = cjsModule.emitWebSocketUpdate;

// broadcastAgentUpdate is accessed via globalThis.broadcastAgentUpdate to avoid
// the property descriptor conflict during hot reload/build
export function getBroadcastAgentUpdate() {
  return globalThis.broadcastAgentUpdate;
}

// Re-export types (redefine to avoid circular reference issues)
export interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle' | 'stopped' | 'paused';
  channel: string;
  platform: string;
  description: string;
  tasks: number;
  successRate: number;
  lastActivity: string;
  metrics: {
    retention: number;
    hookScore: number;
    quality: number;
    viralMultiplier: number;
  };
  skill?: string;
  skillConfig?: {
    params: Record<string, any>;
    timeout: number;
  };
}

export interface ExecutionRecord {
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

export interface ExecutionLog {
  id: string;
  timestamp: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  agentId: string;
  executionId?: string;
  data?: any;
}

// WebSocket broadcast function - will be set by server.js or mock implementation
declare global {
  var broadcastAgentUpdate: ((data: any) => void) | undefined;
}

export interface ExecutionHistory {
  [key: string]: ExecutionRecord;
}

export interface ActiveExecutionsMap {
  [key: string]: {
    executionId: string;
    startTime: number;
    [key: string]: any;
  };
}