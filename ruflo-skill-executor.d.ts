/**
 * TypeScript declarations for Ruflo Skill Executor (CommonJS module)
 * This allows TypeScript to import from the CommonJS ruflo-skill-executor.js file
 */

import { EventEmitter } from 'events';

// Execution status enum
export enum ExecutionStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
  TIMEOUT = 'timeout',
  CANCELLED = 'cancelled'
}

// Error codes
export enum ErrorCode {
  SKILL_NOT_FOUND = 'SKILL_NOT_FOUND',
  INVALID_PARAMETERS = 'INVALID_PARAMETERS',
  EXECUTION_TIMEOUT = 'EXECUTION_TIMEOUT',
  CLI_NOT_FOUND = 'CLI_NOT_FOUND',
  EXECUTION_ERROR = 'EXECUTION_ERROR',
  PERMISSION_DENIED = 'PERMISSION_DENIED'
}

// Skill command mapping type
export interface SkillCommand {
  command: string;
  subcommand?: string;
}

// Execution options
export interface ExecuteOptions {
  timeout?: number;
  cwd?: string;
  env?: Record<string, string>;
}

// Execution result
export interface ExecutionResult {
  executionId: string;
  id: string; // Alias for executionId
  skillName: string;
  status: ExecutionStatus;
  startTime: number;
  endTime?: number;
  exitCode?: number;
  output?: string;
  error?: {
    code: string;
    message: string;
  };
  params?: Record<string, any>;
  timeout?: number;
  cancelled?: boolean;
}

// Execution info (for listing)
export interface ExecutionInfo {
  executionId: string;
  id: string; // Alias for executionId
  skillName: string;
  status: ExecutionStatus;
  startTime: number;
  endTime?: number;
  params?: Record<string, any>;
  error?: {
    code: string;
    message: string;
  };
  timeout?: number;
  cancelled?: boolean;
  output?: string;
  exitCode?: number;
}

// RufloSkillExecutor class (extends EventEmitter for real-time updates)
export class RufloSkillExecutor extends EventEmitter {
  constructor(options?: {
    defaultTimeout?: number;
    maxConcurrentExecutions?: number;
    rufloCliPath?: string;
  });

  listSkills(): string[];
  getSkillCommand(skillName: string): SkillCommand | undefined;
  buildCliArgs(skillName: string, params: Record<string, any>): string[];
  executeSkill(skillName: string, params: Record<string, any>, options?: ExecuteOptions): Promise<ExecutionResult>;
  getExecution(executionId: string): ExecutionInfo | undefined;
  cancelExecution(executionId: string): boolean;
  listExecutions(filters?: {
    status?: ExecutionStatus;
    skillName?: string;
    since?: number;
    limit?: number;
  }): ExecutionInfo[];
  cleanupExecutions(maxAge?: number): number;
  generateExecutionId(): string;
  validateParams(skillName: string, params: Record<string, any>): { valid: boolean; error?: string };
}

// Singleton getter
export function getExecutor(options?: {
  defaultTimeout?: number;
  maxConcurrentExecutions?: number;
  rufloCliPath?: string;
}): RufloSkillExecutor;

export function resetExecutor(): void;

export { ExecutionStatus as default };