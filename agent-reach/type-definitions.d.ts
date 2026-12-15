/**
 * Type declarations for agent-reach modules
 */

declare module 'agent-reach/scheduler/scheduler' {
  export interface Job {
    id: string;
    name: string;
    enabled: boolean;
    nextRun?: Date;
    lastRun?: Date;
  }

  export interface JobDefinition {
    id: string;
    name: string;
    cronExpr: string;
    data: any;
    enabled: boolean;
    nextRun?: Date;
    lastRun?: Date;
  }

  export class Scheduler {
    constructor();
    addJob(name: string, cronExpr: string, data: any): Job;
    removeJob(name: string): boolean;
    listJobs(): Job[];
    getDueJobs(): Job[];
    onExecuteJob?: (job: any) => Promise<any>;
  }
}

declare module 'agent-reach/channels/youtube/distribution' {
  export interface Content {
    title: string;
    description: string;
    platform: string;
    contentType: string;
    duration?: string;
    hook?: string;
    timestamp: string;
    tags: string[];
    metadata?: any;
  }

  export interface ValidationResult {
    valid: boolean;
    errors?: string[];
  }

  export class YouTubeDistributionEngine {
    validateContent(content: Content, type: string): Promise<ValidationResult>;
    scheduleContent(content: Content, type: string, options: any): Promise<any>;
  }
}

declare module 'agent-reach/channels/instagram/distribution' {
  export interface Content {
    title: string;
    description: string;
    platform: string;
    contentType: string;
    duration?: string;
    hook?: string;
    timestamp: string;
    tags: string[];
    metadata?: any;
  }

  export interface ValidationResult {
    valid: boolean;
    errors?: string[];
  }

  export class InstagramDistributionEngine {
    validateContent(content: Content, type: string): Promise<ValidationResult>;
    scheduleContent(content: Content, type: string, options: any): Promise<any>;
  }
}

declare module 'agent-reach/distribution/cross_platform_adapter' {
  export interface CrossPlatformAdapter {
    transform(content: any, platform: string): Promise<any>;
    enhanceWithTimestamps(caption: string, timestamps?: any[]): string;
    makeEducational(caption: string): string;
    extractHookAndCTA(caption: string): string;
    extractFirstLine(caption: string): string;
  }

  export class CrossPlatformAdapter {
    transform(content: any, platform: string): Promise<any>;
    enhanceWithTimestamps(caption: string, timestamps?: any[]): string;
    makeEducational(caption: string): string;
    extractHookAndCTA(caption: string): string;
    extractFirstLine(caption: string): string;
  }
}

declare module 'ruflo-skill-executor' {
  // Execution status enum object (matches RufloSkillExecutor implementation)
  export const ExecutionStatus: {
    PENDING: 'pending';
    RUNNING: 'running';
    COMPLETED: 'completed';
    FAILED: 'failed';
    TIMEOUT: 'timeout';
    CANCELLED: 'cancelled';
  };

  export type ExecutionStatusType = 'pending' | 'running' | 'completed' | 'failed' | 'timeout' | 'cancelled';

  export interface ExecutionResult {
    id: string;
    skillName: string;
    params: any;
    status: ExecutionStatusType;
    startTime: number;
    endTime?: number;
    output: string;
    error?: { code: string; message: string };
    exitCode?: number;
    timeout: number;
    cancelled: boolean;
  }

  export interface SkillCommand {
    command: string;
    subcommand: string;
  }

  export interface ExecutorOptions {
    defaultTimeout: number;
    maxConcurrentExecutions: number;
    rufloCliPath: string;
  }

  export interface ExecutionOptions {
    timeout: number;
    cwd?: string;
    env?: Record<string, string>;
  }

  export class RufloSkillExecutor {
    constructor(options?: ExecutorOptions);

    getSkillCommand(skillName: string): SkillCommand | undefined;
    listSkills(): string[];
    buildCliArgs(skillName: string, params?: any): string[];
    executeSkill(skillName: string, params?: any, options?: ExecutionOptions): Promise<ExecutionResult>;
    getExecution(executionId: string): ExecutionResult | undefined;
    cancelExecution(executionId: string): boolean;
    listExecutions(filters?: { status?: ExecutionStatusType; skillName?: string; since?: number; limit?: number }): ExecutionResult[];
    cleanupExecutions(maxAge?: number): number;
    emit(event: string, data: any): void;

    static ExecutionStatus: typeof ExecutionStatus;
    static ErrorCode: {
      SKILL_NOT_FOUND: 'SKILL_NOT_FOUND';
      INVALID_PARAMETERS: 'INVALID_PARAMETERS';
      EXECUTION_TIMEOUT: 'EXECUTION_TIMEOUT';
      CLI_NOT_FOUND: 'CLI_NOT_FOUND';
      EXECUTION_ERROR: 'EXECUTION_ERROR';
      PERMISSION_DENIED: 'PERMISSION_DENIED';
    };
  }

  export function getExecutor(options: ExecutorOptions): RufloSkillExecutor;
  export function resetExecutor(): void;
}