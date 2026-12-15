/**
 * Shared Agent Store Module (CommonJS)
 * This module provides a centralized store for agent data that can be accessed
 * by both the Next.js API routes and the Express server for WebSocket broadcasting.
 */

// Agent type definition
const Agent = {};

// Execution record type
const ExecutionRecord = {};

// Execution log type
const ExecutionLog = {};

// Execution history storage
const executionHistory = {};

// Log collection and storage
const executionLogs = {};

// In-memory storage for active executions (for cancellation)
const activeExecutions = {};

// WebSocket broadcast function - will be set by server.js or mock implementation
let broadcastAgentUpdateFn = null;

Object.defineProperty(global, 'broadcastAgentUpdate', {
  configurable: true,
  get: () => broadcastAgentUpdateFn,
  set: (fn) => { broadcastAgentUpdateFn = fn; }
});

// All 24 agents - matches the agent-store.ts file
const AGENTS = [
  // YouTube Planner & Script agents for NatkhatToons-n5
  {
    id: 'yt-plan',
    name: 'YouTube Planner',
    type: 'planner',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Content planning and scheduling',
    tasks: 0,
    successRate: 0.85,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 80, hookScore: 75, quality: 7.0, viralMultiplier: 2.0 },
    skill: 'yt-plan-content',
    skillConfig: {
      params: { channel: 'NatkhatToons-n5', platform: 'youtube' },
      timeout: 120000
    }
  },
  {
    id: 'yt-script',
    name: 'YouTube Script Writer',
    type: 'script',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Script writing with viral hooks',
    tasks: 0,
    successRate: 0.90,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 85, hookScore: 80, quality: 7.5, viralMultiplier: 2.5 },
    skill: 'script-writer',
    skillConfig: {
      params: { style: 'viral', platform: 'youtube' },
      timeout: 180000
    }
  },
  {
    id: 'yt-viral',
    name: 'YouTube Viral Detector',
    type: 'viral',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Viral content identification',
    tasks: 0,
    successRate: 0.80,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 75, hookScore: 70, quality: 6.5, viralMultiplier: 3.0 },
    skill: 'viral-find',
    skillConfig: {
      params: { platform: 'youtube', limit: 50 },
      timeout: 90000
    }
  },
  {
    id: 'yt-shorts',
    name: 'YouTube Shorts Generator',
    type: 'shorts',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Short-form content generation for YouTube Shorts',
    tasks: 0,
    successRate: 0.85,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 82, hookScore: 78, quality: 7.3, viralMultiplier: 2.6 },
    skill: 'yt-shorts-gen',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', format: 'short' },
      timeout: 60000
    }
  },
  {
    id: 'yt-audit',
    name: 'YouTube Channel Auditor',
    type: 'audit',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Channel performance audit and optimization recommendations',
    tasks: 0,
    successRate: 0.78,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 75, hookScore: 72, quality: 6.8, viralMultiplier: 1.5 },
    skill: 'channel-audit',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', depth: 'full' },
      timeout: 300000
    }
  },
  {
    id: 'yt-package',
    name: 'YouTube Thumbnail Designer',
    type: 'package',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Title/thumbnail optimization for maximum CTR',
    tasks: 0,
    successRate: 0.88,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 80, hookScore: 75, quality: 7.0, viralMultiplier: 2.2 },
    skill: 'thumbnail-design',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', style: 'kids-content' },
      timeout: 120000
    }
  },
  {
    id: 'yt-retention',
    name: 'YouTube Retention Optimizer',
    type: 'retention',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Audience retention analysis and improvement suggestions',
    tasks: 0,
    successRate: 0.75,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 70, hookScore: 68, quality: 6.5, viralMultiplier: 1.8 },
    skill: 'retention-analysis',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', segment: 'beginning' },
      timeout: 180000
    }
  },
  {
    id: 'yt-chapters',
    name: 'YouTube Chapter Creator',
    type: 'chapters',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Video chapter creation and timestamp optimization',
    tasks: 0,
    successRate: 0.82,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 78, hookScore: 74, quality: 6.9, viralMultiplier: 2.0 },
    skill: 'chapters-generator',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', format: 'kids-friendly' },
      timeout: 90000
    }
  },
  {
    id: 'yt-seo',
    name: 'YouTube SEO Optimizer',
    type: 'seo',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Keyword research and SEO optimization',
    tasks: 0,
    successRate: 0.80,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 72, hookScore: 70, quality: 6.7, viralMultiplier: 1.9 },
    skill: 'seo-optimizer',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', target: 'children-content' },
      timeout: 150000
    }
  },
  {
    id: 'yt-comment',
    name: 'YouTube Comment Response Agent',
    type: 'comment',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Comment moderation and engagement',
    tasks: 0,
    successRate: 0.70,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 65, hookScore: 60, quality: 6.0, viralMultiplier: 1.2 },
    skill: 'comment-handler',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', mode: 'moderate' },
      timeout: 120000
    }
  },
  {
    id: 'yt-edit',
    name: 'YouTube Video Editor',
    type: 'edit',
    status: 'online',
    channel: 'NatkhatToons-n5',
    platform: 'youtube',
    description: 'Video editing and content optimization',
    tasks: 0,
    successRate: 0.83,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 77, hookScore: 76, quality: 7.4, viralMultiplier: 2.3 },
    skill: 'video-editor',
    skillConfig: {
      params: { platform: 'youtube', channel: 'NatkhatToons-n5', style: 'kids-friendly' },
      timeout: 300000
    }
  },
  {
    id: 'biohacker-plan',
    name: 'Biohacker Content Planner',
    type: 'planner',
    status: 'online',
    channel: 'academicbiohacker',
    platform: 'youtube',
    description: 'Scientific content planning and research-based scheduling',
    tasks: 0,
    successRate: 0.75,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 70, hookScore: 65, quality: 6.5, viralMultiplier: 1.5 },
    skill: 'yt-plan-content',
    skillConfig: {
      params: { channel: 'academicbiohacker', platform: 'youtube', focus: 'scientific' },
      timeout: 120000
    }
  },
  {
    id: 'biohacker-script',
    name: 'Biohacker Script Writer',
    type: 'script',
    status: 'online',
    channel: 'academicbiohacker',
    platform: 'youtube',
    description: 'Research-based script writing with scientific accuracy',
    tasks: 0,
    successRate: 0.85,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 78, hookScore: 72, quality: 7.8, viralMultiplier: 2.0 },
    skill: 'script-writer',
    skillConfig: {
      params: { style: 'scientific', platform: 'youtube', depth: 'research' },
      timeout: 300000
    }
  },
  {
    id: 'nexus-plan',
    name: 'Nexus Node Content Planner',
    type: 'planner',
    status: 'online',
    channel: 'nexusnode012',
    platform: 'youtube',
    description: 'Tech content planning and development-focused scheduling',
    tasks: 0,
    successRate: 0.78,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 72, hookScore: 68, quality: 6.8, viralMultiplier: 1.8 },
    skill: 'yt-plan-content',
    skillConfig: {
      params: { channel: 'nexusnode012', platform: 'youtube', focus: 'tech' },
      timeout: 120000
    }
  },
  {
    id: 'nexus-script',
    name: 'Nexus Node Script Writer',
    type: 'script',
    status: 'online',
    channel: 'nexusnode012',
    platform: 'youtube',
    description: 'Development and tech tutorial script writing',
    tasks: 0,
    successRate: 0.82,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 76, hookScore: 70, quality: 7.2, viralMultiplier: 2.1 },
    skill: 'script-writer',
    skillConfig: {
      params: { style: 'technical', platform: 'youtube', topic: 'development' },
      timeout: 180000
    }
  },
  {
    id: 'nexus-viral',
    name: 'Nexus Viral Detector',
    type: 'viral',
    status: 'online',
    channel: 'nexusnode012',
    platform: 'youtube',
    description: 'Tech trend and viral content identification',
    tasks: 0,
    successRate: 0.77,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 74, hookScore: 71, quality: 7.0, viralMultiplier: 2.3 },
    skill: 'viral-find',
    skillConfig: {
      params: { platform: 'youtube', focus: 'tech', limit: 50 },
      timeout: 90000
    }
  },
  {
    id: 'nexus-shorts',
    name: 'Nexus Shorts Generator',
    type: 'shorts',
    status: 'online',
    channel: 'nexusnode012',
    platform: 'youtube',
    description: 'Short-form tech content generation for YouTube Shorts',
    tasks: 0,
    successRate: 0.80,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 79, hookScore: 76, quality: 7.5, viralMultiplier: 2.8 },
    skill: 'yt-shorts-gen',
    skillConfig: {
      params: { platform: 'youtube', channel: 'nexusnode012', format: 'short' },
      timeout: 60000
    }
  },
  {
    id: 'ig-audit',
    name: 'Instagram Channel Auditor',
    type: 'audit',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Instagram performance audit',
    tasks: 0,
    successRate: 0.88,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 82, hookScore: 78, quality: 7.2, viralMultiplier: 2.2 },
    skill: 'ig-audit-profile',
    skillConfig: {
      params: { channel: 'clipnest7876', platform: 'instagram' },
      timeout: 120000
    }
  },
  {
    id: 'ig-reel',
    name: 'Instagram Reel Writer',
    type: 'reel',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Reel script generation with trending audio',
    tasks: 0,
    successRate: 0.86,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 78, hookScore: 75, quality: 7.2, viralMultiplier: 2.4 },
    skill: 'reel-writer',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', format: 'reel' },
      timeout: 120000
    }
  },
  {
    id: 'ig-caption',
    name: 'Instagram Caption Writer',
    type: 'caption',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Caption creation with hashtags and CTAs',
    tasks: 0,
    successRate: 0.89,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 80, hookScore: 77, quality: 7.5, viralMultiplier: 2.1 },
    skill: 'caption-writer',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', tone: 'engaging' },
      timeout: 60000
    }
  },
  {
    id: 'ig-story',
    name: 'Instagram Story Creator',
    type: 'story',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Story sequence creation with interactive elements',
    tasks: 0,
    successRate: 0.84,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 76, hookScore: 73, quality: 7.0, viralMultiplier: 1.9 },
    skill: 'story-creator',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', interactive: true },
      timeout: 90000
    }
  },
  {
    id: 'ig-carousel',
    name: 'Instagram Carousel Creator',
    type: 'carousel',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Multi-image carousel content creation',
    tasks: 0,
    successRate: 0.81,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 74, hookScore: 71, quality: 6.8, viralMultiplier: 1.7 },
    skill: 'carousel-creator',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', slides: 5 },
      timeout: 150000
    }
  },
  {
    id: 'ig-viral',
    name: 'Instagram Viral Finder',
    type: 'viral',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Find viral content trends on Instagram',
    tasks: 0,
    successRate: 0.78,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 72, hookScore: 70, quality: 6.5, viralMultiplier: 3.5 },
    skill: 'ig-viral-find',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', limit: 50 },
      timeout: 90000
    }
  },
  {
    id: 'ig-plan',
    name: 'Instagram Content Planner',
    type: 'planner',
    status: 'online',
    channel: 'clipnest7876',
    platform: 'instagram',
    description: 'Content planning and scheduling for Instagram',
    tasks: 0,
    successRate: 0.82,
    lastActivity: new Date().toISOString(),
    metrics: { retention: 76, hookScore: 73, quality: 6.9, viralMultiplier: 1.8 },
    skill: 'ig-plan-content',
    skillConfig: {
      params: { platform: 'instagram', channel: 'clipnest7876', days: 7, format: 'content-schedule' },
      timeout: 120000
    }
  }
];

// Helper functions
function getAgentById(id) {
  return AGENTS.find(a => a.id === id);
}

function getFullAgentById(id) {
  return getAgentById(id);
}

function getAgentsByChannel(channel) {
  return AGENTS.filter(a => a.channel === channel);
}

function getAgentsByPlatform(platform) {
  return AGENTS.filter(a => a.platform === platform || a.platform === 'cross');
}

function getAgentsByType(type) {
  return AGENTS.filter(a => a.type === type);
}

function getAllAgents() {
  return [...AGENTS];
}

// Helper function to broadcast WebSocket updates
function emitWebSocketUpdate(data) {
  if (global.broadcastAgentUpdate) {
    global.broadcastAgentUpdate(data);
  } else {
    // Fallback: log the event (for development/testing without WebSocket server)
    console.log('[WebSocket Broadcast]', data.type, data);
  }
}

// Ruflo skill mapping for agents
const AGENT_SKILL_MAPPING = {
  'yt-plan': 'yt-plan-content',
  'yt-script': 'script-writer',
  'yt-viral': 'viral-find',
  'ig-audit': 'ig-audit-profile',
  'biohacker-plan': 'yt-plan-content',
  'biohacker-script': 'script-writer',
  'nexus-plan': 'yt-plan-content',
  'nexus-script': 'script-writer',
  'nexus-viral': 'viral-find',
  'nexus-shorts': 'yt-shorts-gen',
  'yt-shorts': 'yt-shorts-gen',
  'yt-audit': 'channel-audit',
  'yt-package': 'thumbnail-design',
  'yt-retention': 'retention-analysis',
  'yt-chapters': 'chapters-generator',
  'yt-seo': 'seo-optimizer',
  'yt-comment': 'comment-handler',
  'yt-edit': 'video-editor',
  'ig-reel': 'reel-writer',
  'ig-caption': 'caption-writer',
  'ig-story': 'story-creator',
  'ig-carousel': 'carousel-creator',
  'ig-viral': 'ig-viral-find',
  'ig-plan': 'ig-plan-content'
};

// Agent type to skill mapping for route determination
const AGENT_TYPE_TO_SKILL = {
  planner: 'planner',
  script: 'script',
  viral: 'viral',
  shorts: 'shorts',
  audit: 'audit',
  reel: 'reel',
  caption: 'caption',
  video: 'video',
  package: 'package'
};

/**
 * Get the broadcastAgentUpdate function from globalThis
 * This avoids property descriptor conflicts during hot reload/build
 */
function getBroadcastAgentUpdate() {
  return globalThis.broadcastAgentUpdate;
}

module.exports = {
  AGENTS,
  getAgentById,
  getFullAgentById,
  getAgentsByChannel,
  getAgentsByPlatform,
  getAgentsByType,
  getAllAgents,
  emitWebSocketUpdate,
  getBroadcastAgentUpdate,
  AGENT_SKILL_MAPPING,
  AGENT_TYPE_TO_SKILL,
  executionHistory,
  executionLogs,
  activeExecutions
};