import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

// Event types matching server
export interface ExecutionProgress {
  executionId: string;
  progress: number;
  stage: string;
  message: string;
  timestamp: number;
}

export interface ExecutionLog {
  executionId: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  timestamp: number;
  source?: string;
}

export interface ExecutionComplete {
  executionId: string;
  status: 'completed' | 'failed' | 'cancelled' | 'timeout';
  output?: any;
  error?: { code: string; message: string };
  duration: number;
  timestamp: number;
}

export interface ExecutionCreated {
  executionId: string;
  agentId?: string;
  agentName?: string;
  skillName?: string;
  params?: Record<string, any>;
  timestamp: number;
}

export interface AgentStatus {
  agentId: string;
  status: 'idle' | 'running' | 'error' | 'offline';
  currentExecutionId?: string;
  timestamp: number;
}

interface UseExecutionWebSocketOptions {
  executionId?: string;
  agentId?: string;
  onProgress?: (progress: ExecutionProgress) => void;
  onLog?: (log: ExecutionLog) => void;
  onComplete?: (complete: ExecutionComplete) => void;
  onCreated?: (created: ExecutionCreated) => void;
  onAgentStatus?: (status: AgentStatus) => void;
  onError?: (error: Error) => void;
}

export function useExecutionWebSocket(options: UseExecutionWebSocketOptions) {
  const {
    executionId,
    agentId,
    onProgress,
    onLog,
    onComplete,
    onCreated,
    onAgentStatus,
    onError
  } = options;

  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [subscribedExecution, setSubscribedExecution] = useState<string | null>(null);
  const [subscribedAgent, setSubscribedAgent] = useState<string | null>(null);

  useEffect(() => {
    // Initialize socket connection
    const socket = io('/', {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      autoConnect: true
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[WebSocket] Connected:', socket.id);
      setConnected(true);

      // Subscribe to execution if provided
      if (executionId) {
        socket.emit('subscribe_execution', { executionId });
        setSubscribedExecution(executionId);
      }

      // Subscribe to agent if provided
      if (agentId) {
        socket.emit('subscribe_agent', { agentId });
        setSubscribedAgent(agentId);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[WebSocket] Disconnected:', reason);
      setConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('[WebSocket] Connection error:', error);
      onError?.(error);
    });

    // Execution events
    socket.on('execution_progress', (data: ExecutionProgress) => {
      onProgress?.(data);
    });

    socket.on('execution_log', (data: ExecutionLog) => {
      onLog?.(data);
    });

    socket.on('execution_complete', (data: ExecutionComplete) => {
      onComplete?.(data);
      // Auto-unsubscribe on completion
      if (subscribedExecution) {
        socket.emit('unsubscribe_execution', { executionId: subscribedExecution });
        setSubscribedExecution(null);
      }
    });

    socket.on('execution_created', (data: ExecutionCreated) => {
      onCreated?.(data);
    });

    socket.on('agent_status', (data: AgentStatus) => {
      onAgentStatus?.(data);
    });

    return () => {
      if (subscribedExecution) {
        socket.emit('unsubscribe_execution', { executionId: subscribedExecution });
      }
      if (subscribedAgent) {
        socket.emit('unsubscribe_agent', { agentId: subscribedAgent });
      }
      socket.disconnect();
    };
  }, [executionId, agentId, onProgress, onLog, onComplete, onCreated, onAgentStatus, onError, subscribedExecution, subscribedAgent]);

  // Public methods for manual subscription management
  const subscribe = useCallback((execId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('subscribe_execution', { executionId: execId });
      setSubscribedExecution(execId);
    }
  }, []);

  const unsubscribe = useCallback((execId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('unsubscribe_execution', { executionId: execId });
      if (subscribedExecution === execId) setSubscribedExecution(null);
    }
  }, [subscribedExecution]);

  const subscribeAgent = useCallback((agentId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('subscribe_agent', { agentId });
      setSubscribedAgent(agentId);
    }
  }, []);

  const unsubscribeAgent = useCallback((agentId: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('unsubscribe_agent', { agentId });
      if (subscribedAgent === agentId) setSubscribedAgent(null);
    }
  }, [subscribedAgent]);

  const cancelExecution = useCallback((execId: string, reason?: string) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit('cancel_execution', { executionId: execId, reason });
    }
  }, []);

  return {
    connected,
    subscribe,
    unsubscribe,
    subscribeAgent,
    unsubscribeAgent,
    cancelExecution
  };
}

// Hook for dashboard-wide agent monitoring
export function useAgentMonitoring(agentIds: string[] = []) {
  const [agentStatuses, setAgentStatuses] = useState<Map<string, AgentStatus>>(new Map());
  const [connected, setConnected] = useState(false);

  const { connected: wsConnected, subscribeAgent, unsubscribeAgent } = useExecutionWebSocket({
    onAgentStatus: (status) => {
      setAgentStatuses(prev => {
        const next = new Map(prev);
        next.set(status.agentId, status);
        return next;
      });
    },
    onError: (error) => {
      console.error('[AgentMonitoring] WebSocket error:', error);
    }
  });

  useEffect(() => {
    setConnected(wsConnected);

    // Subscribe to all agent IDs
    agentIds.forEach(id => subscribeAgent(id));

    return () => {
      agentIds.forEach(id => unsubscribeAgent(id));
    };
  }, [agentIds, wsConnected, subscribeAgent, unsubscribeAgent]);

  const getAgentStatus = useCallback((agentId: string) => {
    return agentStatuses.get(agentId);
  }, [agentStatuses]);

  const getAllStatuses = useCallback(() => {
    return Array.from(agentStatuses.values());
  }, [agentStatuses]);

  return {
    connected,
    getAgentStatus,
    getAllStatuses,
    agentStatuses
  };
}