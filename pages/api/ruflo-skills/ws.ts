import type { NextApiRequest, NextApiResponse } from 'next';
import { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { RufloSkillExecutor, getExecutor, ExecutionStatus } from '../../../ruflo-skill-executor';

// Global WebSocket server instance
let wss: WebSocketServer | null = null;
const executor = getExecutor();

// Client subscriptions: Map<executionId, Set<WebSocket>>
const subscriptions = new Map<string, Set<WebSocket>>();
// Client info: Map<WebSocket, { executionIds: Set<string> }>
const clientInfo = new Map<WebSocket, { executionIds: Set<string> }>();

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  // This is a placeholder - WebSocket upgrade happens at the HTTP server level
  res.status(200).json({
    message: 'WebSocket endpoint for real-time skill execution updates',
    endpoint: 'ws://localhost:3001/ws/ruflo-skills'
  });
}

// Initialize WebSocket server (call this from server.js)
export function initializeWebSocketServer(server: HttpServer) {
  if (wss) return wss;

  wss = new WebSocketServer({
    server,
    path: '/ws/ruflo-skills'
  });

  wss.on('connection', (ws: WebSocket, req) => {
    console.log('Ruflo skills WebSocket client connected');

    clientInfo.set(ws, { executionIds: new Set() });

    ws.on('message', (message: string) => {
      try {
        const data = JSON.parse(message);
        handleClientMessage(ws, data);
      } catch (e) {
        console.error('Invalid WebSocket message:', e);
      }
    });

    ws.on('close', () => {
      handleClientDisconnect(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      handleClientDisconnect(ws);
    });

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'connected',
      message: 'Connected to Ruflo Skills WebSocket',
      timestamp: new Date().toISOString()
    }));
  });

  // Listen for execution updates from executor
  executor.on('statusUpdate', (data) => {
    broadcastExecutionUpdate(data);
  });

  executor.on('executionComplete', (execution) => {
    broadcastExecutionUpdate({
      executionId: execution.id,
      status: execution.status,
      output: execution.output,
      error: execution.error,
      endTime: execution.endTime
    });
  });

  executor.on('output', (data) => {
    // Real-time output streaming
    if (data.executionId) {
      broadcastToExecution(data.executionId, {
        type: 'output',
        executionId: data.executionId,
        data: data.data,
        timestamp: new Date().toISOString()
      });
    }
  });

  console.log('Ruflo Skills WebSocket server initialized at /ws/ruflo-skills');
  return wss;
}

function handleClientMessage(ws: WebSocket, data: any) {
  const client = clientInfo.get(ws);
  if (!client) return;

  switch (data.type) {
    case 'subscribe':
      if (data.executionId) {
        subscribeToExecution(ws, client, data.executionId);
      } else if (data.executionIds) {
        data.executionIds.forEach((id: string) => subscribeToExecution(ws, client, id));
      }
      break;

    case 'unsubscribe':
      if (data.executionId) {
        unsubscribeFromExecution(ws, client, data.executionId);
      }
      break;

    case 'ping':
      ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
      break;

    default:
      ws.send(JSON.stringify({
        type: 'error',
        message: `Unknown message type: ${data.type}`
      }));
  }
}

function subscribeToExecution(ws: WebSocket, client: any, executionId: string) {
  // Add to subscriptions
  if (!subscriptions.has(executionId)) {
    subscriptions.set(executionId, new Set());
  }
  subscriptions.get(executionId)!.add(ws);
  client.executionIds.add(executionId);

  // Send current status if execution exists
  const execution = executor.getExecution(executionId);
  if (execution) {
    ws.send(JSON.stringify({
      type: 'status',
      executionId: execution.id,
      skillName: execution.skillName,
      status: execution.status,
      startTime: execution.startTime ? new Date(execution.startTime).toISOString() : null,
      output: execution.output,
      error: execution.error,
      timestamp: new Date().toISOString()
    }));
  }

  ws.send(JSON.stringify({
    type: 'subscribed',
    executionId,
    timestamp: new Date().toISOString()
  }));
}

function unsubscribeFromExecution(ws: WebSocket, client: any, executionId: string) {
  const subs = subscriptions.get(executionId);
  if (subs) {
    subs.delete(ws);
    if (subs.size === 0) {
      subscriptions.delete(executionId);
    }
  }
  client.executionIds.delete(executionId);

  ws.send(JSON.stringify({
    type: 'unsubscribed',
    executionId,
    timestamp: new Date().toISOString()
  }));
}

function handleClientDisconnect(ws: WebSocket) {
  const client = clientInfo.get(ws);
  if (client) {
    client.executionIds.forEach(executionId => {
      const subs = subscriptions.get(executionId);
      if (subs) {
        subs.delete(ws);
        if (subs.size === 0) {
          subscriptions.delete(executionId);
        }
      }
    });
    clientInfo.delete(ws);
  }
  console.log('Ruflo skills WebSocket client disconnected');
}

function broadcastExecutionUpdate(data: any) {
  const { executionId, ...update } = data;
  if (!executionId) return;

  const message = JSON.stringify({
    type: 'status',
    executionId,
    ...update,
    timestamp: new Date().toISOString()
  });

  broadcastToExecution(executionId, JSON.parse(message));
}

function broadcastToExecution(executionId: string, message: any) {
  const subs = subscriptions.get(executionId);
  if (!subs) return;

  const messageStr = typeof message === 'string' ? message : JSON.stringify(message);

  subs.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(messageStr);
      } catch (e) {
        console.error('Failed to send WebSocket message:', e);
      }
    }
  });
}

// Broadcast to all connected clients
export function broadcastAll(message: any) {
  if (!wss) return;

  const messageStr = JSON.stringify(message);
  wss.clients.forEach(ws => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(messageStr);
    }
  });
}

// Get connection stats
export function getConnectionStats() {
  return {
    totalConnections: wss?.clients.size || 0,
    subscriptions: Array.from(subscriptions.entries()).map(([execId, clients]) => ({
      executionId: execId,
      subscriberCount: clients.size
    }))
  };
}