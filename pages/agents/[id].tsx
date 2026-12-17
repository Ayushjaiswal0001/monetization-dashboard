import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { DashboardNav } from '../../components/dashboard-ui';
import {
  Users,
  ChevronLeft,
  Brain,
  Video,
  Instagram,
  Youtube,
  TrendingUp,
  BarChart3,
  Clock,
  CheckCircle,
  Activity,
  FileText,
  Search,
  Filter,
  RefreshCw,
  History,
  Settings,
  PlayCircle,
  AlertCircle,
  Loader2,
  Zap,
  Sparkles,
  Terminal,
  XCircle,
  Download,
  Copy,
  MessageSquare,
  LayoutDashboard,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Code2,
  Globe,
  Target,
  Share2,
  Plus,
  Trash2,
  Cloud,
  Database
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid } from 'recharts';

// WebSocket connection for real-time execution updates
let executionSocket: Socket | null = null;
let socketInitialized = false;

function initSocket() {
  if (executionSocket || socketInitialized) return;

  try {
    executionSocket = io(process.env.NEXT_PUBLIC_WS_URL || '/', {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    executionSocket.on('connect', () => {
      console.log('WebSocket connected for execution updates');
    });

    executionSocket.on('connect_error', (error) => {
      console.error('WebSocket connect error:', error);
    });

    executionSocket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
    });

    socketInitialized = true;
  } catch (error) {
    console.error('Failed to initialize socket:', error);
  }
}

interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle' | 'stopped' | 'paused';
  channel: string;
  platform: string;
  description?: string;
  tasks: number;
  successRate: number;
  lastActivity?: string;
  last_run?: string;
  metrics?: {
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

interface RufloSkill {
  id: string;
  name: string;
  platform: 'youtube' | 'instagram';
  category: string;
  description: string;
  parameters: Record<string, any>;
}

interface ExecutionStatus {
  executionId?: string;
  skillId?: string;
  status: 'idle' | 'queued' | 'running' | 'completed' | 'failed';
  progress?: number;
  message?: string;
  output?: any;
  error?: string;
  logs: Array<{ id: string; timestamp: string; level: string; message: string }>;
}

interface SkillExecution {
  skill: RufloSkill;
  input: Record<string, any>;
  status: 'idle' | 'running' | 'completed' | 'failed';
}

const STATUS_COLORS = {
  online: 'bg-green-500',
  running: 'bg-emerald-500',
  working: 'bg-amber-500',
  idle: 'bg-blue-500',
  stopped: 'bg-gray-500',
  paused: 'bg-slate-500',
  offline: 'bg-slate-400'
};

const AGENT_TYPE_TO_RUFLO_SKILLS: Record<string, string[]> = {
  'planner': ['yt-plan', 'ig-plan'],
  'script': ['yt-script', 'ig-reel'],
  'viral': ['yt-viral', 'ig-viral'],
  'shorts': ['yt-shorts'],
  'package': ['yt-package'],
  'seo': ['yt-seo'],
  'audit': ['yt-audit', 'ig-audit'],
  'edit': ['yt-edit', 'yt-chapters'],
  'retention': ['yt-retention'],
  'comment': ['yt-comment', 'ig-comment', 'ig-reply'],
  'caption': ['ig-caption'],
  'carousel': ['ig-carousel'],
  'story': ['ig-story'],
  'profile': ['ig-profile'],
  'repurpose': ['ig-repurpose', 'yt-shorts'],
  'dm': ['ig-dm'],
};

// Agent skill mapping - maps agent IDs to their default skill
const AGENT_SKILL_MAPPING: Record<string, string> = {
  'yt-plan': 'yt-plan-content',
  'yt-script': 'script-writer',
  'yt-viral': 'viral-find',
  'ig-audit': 'ig-audit-profile',
  'biohacker-plan': 'yt-plan-content',
  'biohacker-script': 'script-writer',
  'nexus-plan': 'yt-plan-content',
  'nexus-script': 'script-writer',
  'nexus-viral': 'viral-find',
  'nexus-shorts': 'yt-shorts-gen'
};

// Agent data with default configurations
const agents: Agent[] = [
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
  }
];

interface TaskHistory {
  id: string;
  timestamp: string;
  status: 'completed' | 'failed' | 'pending';
  duration: number;
  output?: string;
}

interface Swarm {
  id: string;
  topology: string;
  status: string;
  agents: number;
  created: string;
  maxAgents?: number;
  max_agents?: number;
  strategy?: string;
  current_agents?: number;
  agents_list?: Array<{ id: string; type: string; name: string; status: string }>;
  metrics?: any;
}

interface SpawnForm {
  agentType: string;
  agentName: string;
  capabilities: string[];
  newCapability: string;
}

interface WorkflowForm {
  name: string;
  description: string;
  steps: Array<{ id: string; action: string; agent: string; parallel: boolean; depends_on: string[] }>;
  triggers: string[];
}

interface ExecuteWorkflowForm {
  selectedWorkflow: string;
  inputData: string;
}

interface Workflow {
  id: string;
  name: string;
  status: string;
  last_run: string;
}

export default function AgentDetailPage() {
  const router = useRouter();
  const routeId = router.query.id;
  const agentId = Array.isArray(routeId) ? routeId[0] : routeId || '';
  const [agent, setAgent] = useState<Agent | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'skills' | 'history' | 'metrics' | 'settings' | 'swarm'>('overview');
  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>({ status: 'idle', logs: [] });
  const [logs, setLogs] = useState<Array<{ id: string; timestamp: string; level: string; message: string; agentId: string }>>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [availableSkills, setAvailableSkills] = useState<RufloSkill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<RufloSkill | null>(null);
  const [skillInputs, setSkillInputs] = useState<Record<string, any>>({});
  const [skillHistory, setSkillHistory] = useState<Array<{ skillId: string; executionId: string; timestamp: string; status: string; output?: any }>>([]);
  const [isPolling, setIsPolling] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [configureForm, setConfigureForm] = useState({ name: '', description: '', channel: '' });
  const [swarms, setSwarms] = useState<Swarm[]>([]);
  const [activeSwarm, setActiveSwarm] = useState<Swarm | null>(null);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [swarmAction, setSwarmAction] = useState<'idle' | 'join' | 'create' | 'status' | 'scale' | 'spawn' | 'workflow_create' | 'workflow_execute'>('idle');
  const [swarmForm, setSwarmForm] = useState({
    topology: 'hierarchical',
    maxAgents: 8,
    strategy: 'specialized',
    swarmId: '',
    targetAgents: 6,
    workflowName: '',
    workflowDescription: '',
    workflowId: '',
    inputData: {}
  });
  const [scaleForm, setScaleForm] = useState({
    targetAgents: 6
  });
  const [spawnForm, setSpawnForm] = useState({
    agentType: 'researcher',
    agentName: '',
    capabilities: [] as string[],
    newCapability: ''
  });
  const [workflowForm, setWorkflowForm] = useState({
    name: '',
    description: '',
    steps: [{ id: '1', action: 'requirements', agent: 'coordinator', parallel: false, depends_on: [] as string[] }],
    triggers: ['manual_trigger'] as string[]
  });
  const [executeWorkflowForm, setExecuteWorkflowForm] = useState({
    selectedWorkflow: '',
    inputData: '{}'
  });
  const [swarmLoading, setSwarmLoading] = useState(false);
  const [swarmError, setSwarmError] = useState<string | null>(null);

  // Pages Router query values may be empty on the first client render. Wait for
  // isReady so direct loads and in-app navigation both resolve the same ID.
  useEffect(() => {
    if (!router.isReady) return;
    if (!agentId) {
      setAgent(null);
      setAgentError('No agent was specified in the URL.');
      setLoading(false);
      return;
    }
    void fetchAgent(agentId);
    void fetchAvailableSkills(agentId);
    if (process.env.NEXT_PUBLIC_WS_URL) initSocket();
  }, [router.isReady, agentId]);

  // Initialize configure form when agent loads
  useEffect(() => {
    if (agent) {
      setConfigureForm({ name: agent.name, description: agent.description || '', channel: agent.channel });
    }
  }, [agent]);

  async function fetchAgent(id: string) {
    setLoading(true);
    setAgentError(null);
    try {
      const response = await fetch(`/api/agent-reach/agent/${encodeURIComponent(id)}`);
      const data = await response.json().catch(() => ({}));
      const record = data?.data;
      if (!response.ok || !record || typeof record !== 'object' || Array.isArray(record) || record.id !== id || typeof record.name !== 'string' || typeof record.type !== 'string' || typeof record.status !== 'string' || typeof record.channel !== 'string' || typeof record.platform !== 'string' || typeof record.tasks !== 'number' || typeof record.successRate !== 'number') {
        setAgent(null);
        setAgentError(data?.error || `Agent could not be loaded (HTTP ${response.status}).`);
        return;
      }
      setAgent(record as Agent);
    } catch {
      setAgent(null);
      setAgentError('Agent details are temporarily unavailable. Try refreshing the page.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchAvailableSkills(id: string) {
    try {
      const agentRes = await fetch(`/api/agent-reach/agent/${encodeURIComponent(id)}`);
      const agentData = await agentRes.json().catch(() => ({}));
      if (!agentRes.ok || !agentData?.data) {
        setAvailableSkills([]);
        return;
      }
      const platform = agentData.data?.platform === 'instagram' ? 'instagram' : 'youtube';
      const skillsRes = await fetch(`/api/ruflo/skills?platform=${platform}`);
      const skillsData = await skillsRes.json().catch(() => ({}));
      setAvailableSkills(Array.isArray(skillsData?.data) ? skillsData.data : []);
    } catch {
      setAvailableSkills([]);
    }
  }

  const getStatusColor = (status: string) => STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-amber-500';

  const getAgentIcon = (channel: string, platform: string) => {
    if (platform === 'youtube' || channel === 'NatkhatToons-n5' || channel === 'academicbiohacker' || channel === 'nexusnode012')
      return <Youtube className="w-6 h-6 text-red-500" />;
    if (platform === 'instagram' || channel === 'clipnest7876')
      return <Instagram className="w-6 h-6 text-pink-500" />;
    return <Video className="w-6 h-6 text-blue-500" />;
  };

  async function fetchLogs() {
    try {
      // Try to get logs from API - using correct query parameter format
      const response = await fetch(`/api/agent-reach/agents?logs=true&id=${agentId}`);
      const data = await response.json();
      setLogs(data.data?.logs || []);
    } catch (error) {
      console.error('Failed to fetch logs from API:', error);
      // Fall back to empty - will be populated by WebSocket
      setLogs([]);
    }
  }

  // Set up WebSocket listener for real-time logs
  useEffect(() => {
    if (!agentId) return;

    // Only connect when a persistent WebSocket runtime is configured.
    if (process.env.NEXT_PUBLIC_WS_URL) initSocket();

    // Listen for various WebSocket events for execution updates
    const handleLog = (log: { id: string; timestamp: string; level: string; message: string; agentId: string }) => {
      if (log.agentId === agentId) {
        setLogs(prev => [log, ...prev].slice(0, 100));
      }
    };

    const handleProgress = (data: { executionId: string; progress: number; status: string }) => {
      if (data.executionId === executionStatus.executionId) {
        setExecutionStatus(prev => ({
          ...prev,
          progress: data.progress,
          status: data.status as 'queued' | 'running' | 'completed' | 'failed'
        }));
      }
    };

    const handleComplete = (data: { executionId: string; status: string; output?: any; error?: string }) => {
      if (data.executionId === executionStatus.executionId) {
        setExecutionStatus(prev => ({
          ...prev,
          status: data.status as 'queued' | 'running' | 'completed' | 'failed',
          output: data.output,
          error: data.error,
          progress: data.status === 'completed' ? 100 : 0
        }));
        clearIntervals();
        setIsPolling(false);
      }
    };

    const handleStatus = (data: { executionId: string; status: string; progress?: number }) => {
      if (data.executionId === executionStatus.executionId) {
        setExecutionStatus(prev => ({
          ...prev,
          status: data.status as 'queued' | 'running' | 'completed' | 'failed',
          progress: data.progress !== undefined ? data.progress : prev.progress
        }));
      }
    };

    const handleAgentExecutionProgress = (data: { executionId: string; agentId: string; progress: number; timestamp: string }) => {
      if (data.agentId === agentId) {
        setExecutionStatus(prev => ({
          ...prev,
          progress: data.progress
        }));
        // Add a log entry for progress
        setLogs(prev => [{
          id: `progress_${Date.now()}`,
          timestamp: data.timestamp,
          level: 'info',
          message: `Progress: ${data.progress}%`,
          agentId: data.agentId
        }, ...prev].slice(0, 100));
      }
    };

    const handleAgentExecutionComplete = (data: { executionId: string; agentId: string; status: string; output?: any; error?: string; duration?: number; timestamp: string }) => {
      if (data.agentId === agentId || data.executionId === executionStatus.executionId) {
        setExecutionStatus(prev => ({
          ...prev,
          status: data.status as 'queued' | 'running' | 'completed' | 'failed',
          output: data.output,
          error: data.error,
          progress: 100
        }));
        // Update last_run on the agent when execution completes
        setAgent(prev => prev && { ...prev, last_run: new Date().toISOString() });
        setLogs(prev => [{
          id: `complete_${Date.now()}`,
          timestamp: data.timestamp,
          level: 'info',
          message: data.status === 'completed' ? 'Execution completed successfully' : `Execution ${data.status}`,
          agentId: data.agentId
        }, ...prev].slice(0, 100));
        clearIntervals();
        setIsPolling(false);
      }
    };

    // Register event listeners with both naming conventions
    executionSocket?.on('log', handleLog);
    executionSocket?.on('progress', handleProgress);
    executionSocket?.on('complete', handleComplete);
    executionSocket?.on('status', handleStatus);
    // Alternative event names for consistency with server broadcast
    executionSocket?.on('agentExecutionProgress', handleAgentExecutionProgress);
    executionSocket?.on('agentExecutionComplete', handleAgentExecutionComplete);

    return () => {
      executionSocket?.off('log', handleLog);
      executionSocket?.off('progress', handleProgress);
      executionSocket?.off('complete', handleComplete);
      executionSocket?.off('status', handleStatus);
      executionSocket?.off('agentExecutionProgress', handleAgentExecutionProgress);
      executionSocket?.off('agentExecutionComplete', handleAgentExecutionComplete);
    };
  }, [agentId, executionStatus.executionId]);

  function clearIntervals() {
    // Clear any active polling intervals
    setIsPolling(false);
  }

  // Execute agent via agent-reach API with real execution and WebSocket updates
  async function executeAgent() {
    if (!agentId) return;

    // Map agent skill to ruflo skill parameters
    const skillName = AGENT_SKILL_MAPPING[agentId] || 'generic-agent';
    const mappedParams = mapSkillParametersForExecution(agentId);

    setExecutionStatus({ status: 'queued', message: 'Starting execution...', logs: [], progress: 0, executionId: undefined });

    try {
      // Start execution via the real API endpoint
      const response = await fetch(`/api/agent-reach/agents?agentId=${agentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'execute',
          parameters: mappedParams
        })
      });
      const data = await response.json();

      if (data.success && data.data.executionId) {
        const executionId = data.data.executionId;

        setExecutionStatus({
          status: 'queued',
          executionId,
          message: 'Execution started',
          logs: [],
          progress: 0
        });

        // Subscribe only when a persistent WebSocket runtime is configured.
        executionSocket?.emit('subscribe', { agentId, executionId });

        // Poll for completion as fallback (WebSocket will take over)
        setTimeout(() => {
          fetchExecutionStatus(executionId);
        }, 100);
      } else {
        setExecutionStatus({ status: 'failed', message: data.error || 'Failed to start execution', logs: [] });
      }
    } catch (error) {
      console.error('Execution error:', error);
      setExecutionStatus({ status: 'failed', message: 'Network error', logs: [] });
    }
  }

  // Execute Ruflo Skill with WebSocket real-time updates
  async function executeRufloSkill(skill: RufloSkill, input: Record<string, any>) {
    if (!agentId) return;

    setSelectedSkill(skill);
    setExecutionStatus({
      status: 'queued',
      skillId: skill.id,
      message: `Starting ${skill.name}...`,
      logs: [],
      progress: 0,
      executionId: undefined
    });

    try {
      // Start skill execution via the real API endpoint
      const response = await fetch('/api/ruflo/skills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillId: skill.id,
          input: { ...input, agentId },
          agentId
        })
      });
      const data = await response.json();

      if (data.success && data.data.executionId) {
        const executionId = data.data.executionId;

        setExecutionStatus({
          status: 'queued',
          executionId,
          skillId: skill.id,
          message: 'Skill execution queued',
          logs: [],
          progress: 0
        });

        // Subscribe only when a persistent WebSocket runtime is configured.
        executionSocket?.emit('subscribe', { agentId, executionId });

        // Poll for completion as fallback (WebSocket will take over)
        setTimeout(() => {
          fetchExecutionStatus(executionId);
        }, 100);
      } else {
        setExecutionStatus({ status: 'failed', message: data.error || 'Failed to start skill execution', logs: [] });
      }
    } catch (error) {
      console.error('Skill execution error:', error);
      setExecutionStatus({ status: 'failed', message: 'Network error', logs: [] });
    }
  }

  // Poll execution status (fallback when WebSocket not available)
  async function fetchExecutionStatus(executionId: string) {
    if (!executionId) return;

    setExecutionStatus(prev => ({ ...prev, progress: 0 }));
    setIsPolling(true);

    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/ruflo/executions/${executionId}`);
        const data = await response.json();

        if (data.success) {
          const exec = data.data;
          setExecutionStatus(prev => ({
            ...prev,
            status: exec.status,
            progress: exec.progress,
            output: exec.output,
            error: exec.error,
            logs: exec.logs
          }));

          if (exec.status === 'completed' || exec.status === 'failed') {
            clearInterval(interval);
            setIsPolling(false);
            // Add to history
            if (executionStatus.skillId) {
              setSkillHistory(prev => [{
                skillId: executionStatus.skillId!,
                executionId,
                timestamp: new Date().toISOString(),
                status: exec.status,
                output: exec.output
              }, ...prev].slice(0, 20));
            }
            fetchLogs();
          }
        } else {
          clearInterval(interval);
          setIsPolling(false);
        }
      } catch (error) {
        console.error('Polling error:', error);
      }
    }, 1000);

    // Timeout after 60 seconds
    setTimeout(() => {
      clearInterval(interval);
      setIsPolling(false);
    }, 60000);
  }

  function startPolling(executionId: string) {
    fetchExecutionStatus(executionId);
  }

  // Cancel execution
  async function cancelExecution(executionId: string) {
    try {
      await fetch(`/api/ruflo/executions/${executionId}`, { method: 'DELETE' });
      setExecutionStatus({ status: 'idle', logs: [], message: 'Cancelled' });
      setIsPolling(false);
    } catch (error) {
      console.error('Cancel error:', error);
    }
  }

  // Refresh agent status
  async function refreshAgent() {
    if (!agentId) return;
    setLoading(true);
    await fetchAgent(agentId);
    await fetchAvailableSkills(agentId);
    setLoading(false);
  }

  // Swarm API calls
  async function callSwarmAPI(action: string, payload: any) {
    try {
      const response = await fetch('/api/swarm/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...payload })
      });
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.error || 'Swarm API call failed');
      }
      return data.data;
    } catch (error: any) {
      console.error(`Swarm API error (${action}):`, error);
      throw error;
    }
  }

  async function initializeSwarm(topology: string, maxAgents: number, strategy: string) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('init', { topology, maxAgents, strategy });
      setActiveSwarm({ ...result, topology, maxAgents, strategy });
      await fetchSwarms();
      setSwarmAction('idle');
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function spawnAgent(type: string, name: string, capabilities: string[]) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('spawn', { agentType: type, agentName: name, capabilities });
      if (activeSwarm) {
        setActiveSwarm({ ...activeSwarm, agents_list: [...(activeSwarm.agents_list || []), result] });
      }
      await fetchSwarms();
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function orchestrateTask(task: string, strategy: string, maxAgents: number, priority: string) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('orchestrate', { task, executionStrategy: strategy, maxAgents, priority });
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function fetchSwarmStatus(swarmId?: string) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('status', { swarmId });
      setActiveSwarm(result);
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function fetchSwarms() {
    try {
      const result = await callSwarmAPI('list', {});
      setSwarms(result.swarms || []);
      return result.swarms || [];
    } catch (error: any) {
      setSwarmError(error.message);
      return [];
    }
  }

  async function scaleSwarm(targetAgents: number, swarmId?: string) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('scale', { targetAgents, swarmId });
      await fetchSwarmStatus(swarmId);
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function destroySwarm(swarmId?: string) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('destroy', { swarmId });
      setActiveSwarm(null);
      await fetchSwarms();
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function createWorkflow(name: string, description: string, steps: any[], triggers: string[], metadata: any) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('workflow_create', { workflowName: name, workflowDescription: description, workflowSteps: steps, workflowTriggers: triggers, workflowMetadata: metadata });
      await fetchWorkflows();
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function executeWorkflow(workflowId: string, inputData: any, async: boolean = true) {
    setSwarmLoading(true);
    setSwarmError(null);
    try {
      const result = await callSwarmAPI('workflow_execute', { workflowId, inputData, asyncExecution: async });
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
    } finally {
      setSwarmLoading(false);
    }
  }

  async function fetchWorkflows() {
    try {
      const result = await callSwarmAPI('workflow_list', {});
      setWorkflows(result.workflows || []);
      return result.workflows || [];
    } catch (error: any) {
      setSwarmError(error.message);
      return [];
    }
  }

  async function fetchQueueStatus() {
    try {
      const result = await callSwarmAPI('queue_status', {});
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
      return null;
    }
  }

  async function fetchTemplates() {
    try {
      const result = await callSwarmAPI('templates', {});
      return result;
    } catch (error: any) {
      setSwarmError(error.message);
      return null;
    }
  }

  // Get default input values for skill
  function getDefaultInputs(skill: RufloSkill): Record<string, any> {
    const defaults: Record<string, any> = {};
    Object.entries(skill.parameters).forEach(([key, type]) => {
      if (type === 'string') defaults[key] = '';
      else if (type === 'number') defaults[key] = 0;
      else if (type === 'boolean') defaults[key] = false;
      else if (type === 'string[]') defaults[key] = [];
    });
    return defaults;
  }

  // Map agent-specific parameters to skill parameters for execution
  function mapSkillParametersForExecution(agentId: string): Record<string, any> {
    // Find agent in the system
    const agent = agents.find(a => a.id === agentId);
    if (!agent) return {};

    const skillName = agent.skill || AGENT_SKILL_MAPPING[agentId] || 'generic-agent';

    // Use the SKILL_PARAM_MAPPING from the API routes
    // Build params based on agent type and skill
    const baseParams: Record<string, any> = {
      platform: agent.platform || 'youtube',
    };

    // Add agent-specific parameters
    if (agent.skillConfig?.params) {
      Object.assign(baseParams, agent.skillConfig.params);
    }

    // Default parameters based on skill type
    if (skillName.includes('yt-plan')) {
      baseParams.days = baseParams.days || 7;
      baseParams.format = baseParams.format || 'schedule';
    } else if (skillName.includes('script-writer') || skillName.includes('reel')) {
      baseParams.style = baseParams.style || 'engaging';
      baseParams.length = baseParams.length || 'medium';
      baseParams.hookCount = baseParams.hookCount || 3;
    } else if (skillName.includes('viral-find')) {
      baseParams.limit = baseParams.limit || 50;
      baseParams.timeframe = baseParams.timeframe || '7d';
    } else if (skillName.includes('ig-audit')) {
      baseParams.channel = baseParams.channel || 'default';
      baseParams.platform = 'instagram';
    } else if (skillName.includes('yt-shorts')) {
      baseParams.format = baseParams.format || 'short';
      baseParams.duration = baseParams.duration || '60s';
      if (agent.channel) baseParams.channel = agent.channel;
    }

    return { ...baseParams };
  }

  // Handle skill input change
  function handleInputChange(skillId: string, field: string, value: any) {
    setSkillInputs(prev => ({
      ...prev,
      [skillId]: { ...prev[skillId], [field]: value }
    }));
  }

  async function handleSaveConfigure() {
    if (!agentId) return;
    try {
      const response = await fetch(`/api/agent-reach/agents?agentId=${agentId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...configureForm,
          skill: agent?.skill,
          skillConfig: agent?.skillConfig
        })
      });
      const data = await response.json();
      if (data.success) {
        setAgent(data.data);
        setShowConfigureModal(false);
      }
    } catch (error) {
      console.error('Failed to save configuration:', error);
    }
  }

  if (!router.isReady || loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-600 dark:text-slate-400">Loading agent details...</p>
        </div>
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center p-6">
          <p className="text-slate-500 dark:text-slate-400 mb-2">{agentError || 'Agent not found'}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">Check the agent link or return to the agent dashboard.</p>
          <Link href="/agents" className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
            <ChevronLeft className="w-4 h-4" />
            Back to Agents
          </Link>
        </div>
      </div>
    );
  }

  // Filter skills relevant to this agent's type
  const relevantSkillIds = AGENT_TYPE_TO_RUFLO_SKILLS[agent.type] || [];
  const relevantSkills = availableSkills.filter(s => relevantSkillIds.includes(s.id));
  const otherSkills = availableSkills.filter(s => !relevantSkillIds.includes(s.id));

  // Mock history data
  const historyData: TaskHistory[] = agent ? [
    { id: '1', timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString(), status: 'completed', duration: 2450, output: 'Generated content plan for 7 days' },
    { id: '2', timestamp: new Date(Date.now() - 1000 * 60 * 30).toISOString(), status: 'completed', duration: 3120, output: 'Analyzed viral patterns from 50 recent videos' },
    { id: '3', timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(), status: 'failed', duration: 1200, output: 'Script generation timeout' },
    { id: '4', timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(), status: 'completed', duration: 1890, output: 'Scheduled content for next week' },
  ] : [];

  // Metrics chart data
  const metricsData = agent?.metrics ? [
    { name: 'Retention', value: agent.metrics.retention },
    { name: 'Hook Score', value: agent.metrics.hookScore },
    { name: 'Quality', value: agent.metrics.quality * 10 },
    { name: 'Viral Multi', value: agent.metrics.viralMultiplier * 10 }
  ] : [];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="page-header-row mb-3">
            <Link href="/agents" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              {getAgentIcon(agent.channel, agent.platform)}
              {agent.name}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400 px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded">
              {agent.type.toUpperCase()}
            </span>
          </div>
          <div className="flex min-w-0 items-center justify-between flex-wrap gap-2">
            <p className="text-slate-600 dark:text-slate-400 text-sm flex-1 min-w-0">
              {agent.description}
            </p>
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 text-xs rounded-full text-white ${getStatusColor(agent.status)} flex items-center gap-1`}>
                <span className={`w-2 h-2 rounded-full ${agent.status === 'online' || agent.status === 'running' ? 'animate-pulse' : ''}`} />
                {agent.status.toUpperCase()}
              </span>
              <button type="button"
                onClick={refreshAgent}
                disabled={loading}
                className="px-3 py-1 text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3 inline mr-1" /> Refresh
              </button>
            </div>
          </div>
        </div>
      </header>
      <DashboardNav active="/agents" />

      {/* Execution Status Banner */}
      {executionStatus.status !== 'idle' && (
        <div className={`bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 py-3 ${executionStatus.status === 'running' || executionStatus.status === 'queued' ? 'bg-emerald-50 dark:bg-emerald-900/20' : executionStatus.status === 'completed' ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
          <div className="max-w-7xl mx-auto flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                {executionStatus.status === 'queued' && <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />}
                {executionStatus.status === 'running' && <Zap className="w-5 h-5 text-emerald-500 animate-pulse" />}
                {executionStatus.status === 'completed' && <CheckCircle className="w-5 h-5 text-green-500" />}
                {executionStatus.status === 'failed' && <AlertCircle className="w-5 h-5 text-red-500" />}
                <span className="font-medium text-slate-900 dark:text-slate-100 capitalize">
                  {executionStatus.skillId ? 'Skill' : 'Agent'} Execution: {executionStatus.status}
                </span>
              </div>
              {executionStatus.progress !== undefined && executionStatus.progress > 0 && (
                <div className="w-48 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${executionStatus.progress}%` }}
                  />
                </div>
              )}
              {executionStatus.message && <span className="text-sm text-slate-600 dark:text-slate-400">{executionStatus.message}</span>}
            </div>
            <div className="flex items-center gap-2">
              {executionStatus.status === 'running' || executionStatus.status === 'queued' ? (
                <button type="button"
                  onClick={() => cancelExecution(executionStatus.executionId!)}
                  className="px-3 py-1 text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded hover:bg-red-200 dark:hover:bg-red-900/50"
                >
                  <XCircle className="w-3 h-3 inline mr-1" /> Cancel
                </button>
              ) : executionStatus.status === 'completed' ? (
                <>
                  <button type="button"
                    onClick={() => navigator.clipboard.writeText(JSON.stringify(executionStatus.output, null, 2))}
                    className="px-3 py-1 text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded hover:bg-blue-200 dark:hover:bg-blue-900/50"
                  >
                    <Copy className="w-3 h-3 inline mr-1" /> Copy Output
                  </button>
                  <button type="button"
                    onClick={() => setShowLogs(true)}
                    className="px-3 py-1 text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-600"
                  >
                    <Terminal className="w-3 h-3 inline mr-1" /> View Logs
                  </button>
                </>
              ) : (
                <button type="button"
                  onClick={() => setExecutionStatus({ status: 'idle', logs: [] })}
                  className="px-3 py-1 text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-600"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="border-b border-slate-200 dark:border-slate-700 mb-6">
          <nav aria-label="Agent details tabs" role="tablist" className="flex space-x-1 overflow-x-auto pb-1 nav-x-scroll">
            {[
              { id: 'overview', name: 'Overview', icon: Activity },
              { id: 'skills', name: 'Ruflo Skills', icon: Sparkles },
              { id: 'history', name: 'History', icon: History },
              { id: 'metrics', name: 'Metrics', icon: BarChart3 },
              { id: 'settings', name: 'Settings', icon: Settings },
              { id: 'swarm', name: 'Swarm', icon: Users },
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button type="button"
                  key={tab.id}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-4 py-2 text-sm border-b-2 transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.name}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Quick Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Status" value={agent.status} icon={Activity} status="live" />
              <StatCard label="Tasks Completed" value={agent.tasks.toString()} icon={CheckCircle} status={agent.tasks > 0 ? 'active' : 'idle'} />
              <StatCard label="Success Rate" value={`${Math.round(agent.successRate * 100)}%`} icon={TrendingUp} status={agent.successRate > 0.8 ? 'good' : 'warning'} />
              <StatCard label="Channel" value={agent.channel} icon={Youtube} status="info" />
            </div>

            {/* Quick Actions */}
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <Zap className="w-5 h-5 text-blue-500" />
                Quick Actions
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <ActionButton
                  icon={RefreshCw}
                  label="Refresh Status"
                  onClick={refreshAgent}
                  loading={loading}
                  color="blue"
                />
                <ActionButton
                  icon={PlayCircle}
                  label="Run Agent"
                  onClick={executeAgent}
                  color="emerald"
                />
                <ActionButton
                  icon={Settings}
                  label="Configure"
                  onClick={() => setShowConfigureModal(true)}
                  color="amber"
                />
                <ActionButton
                  icon={History}
                  label="View Logs"
                  onClick={() => { fetchLogs(); setShowLogs(true); }}
                  color="slate"
                  outline
                />
              </div>
            </div>

            {/* Agent Info */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-500" />
                  Agent Details
                </h3>
                <dl className="space-y-3">
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Type</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100 capitalize">{agent.type}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Platform</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100 capitalize">{agent.platform}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Channel</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">{agent.channel}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Last Activity</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {agent.lastActivity ? new Date(agent.lastActivity).toLocaleString() : 'Never'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">Available Ruflo Skills</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">{relevantSkills.length} primary, {otherSkills.length} secondary</dd>
                  </div>
                </dl>
              </div>

              <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                  <Target className="w-5 h-5 text-blue-500" />
                  Performance Metrics
                </h3>
                <div className="space-y-3">
                  <MetricBar label="Retention" value={agent.metrics?.retention || 0} max={100} color="blue" />
                  <MetricBar label="Hook Score" value={agent.metrics?.hookScore || 0} max={100} color="emerald" />
                  <MetricBar label="Quality" value={(agent.metrics?.quality || 0) * 10} max={100} color="amber" />
                  <MetricBar label="Viral Multiplier" value={(agent.metrics?.viralMultiplier || 0) * 10} max={100} color="purple" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Ruflo Skills Tab */}
        {activeTab === 'skills' && (
          <div className="space-y-6">
            {/* Skill Execution Panel */}
            {executionStatus.status !== 'idle' && executionStatus.skillId && (
              <ExecutionPanel
                status={executionStatus}
                onCancel={() => cancelExecution(executionStatus.executionId!)}
                onCopy={() => navigator.clipboard.writeText(JSON.stringify(executionStatus.output, null, 2))}
                onViewLogs={() => setShowLogs(true)}
              />
            )}

            {/* Primary Skills for this Agent Type */}
            {relevantSkills.length > 0 && (
              <SkillSection
                title="Primary Skills"
                subtitle={`Optimized for ${agent.type} agents`}
                icon={Zap}
                skills={relevantSkills}
                selectedSkill={selectedSkill}
                onSelectSkill={setSelectedSkill}
                skillInputs={skillInputs}
                onInputChange={handleInputChange}
                onExecute={executeRufloSkill}
                executing={executionStatus.status === 'running' || executionStatus.status === 'queued'}
                getDefaultInputs={getDefaultInputs}
              />
            )}

            {/* Other Available Skills */}
            {otherSkills.length > 0 && (
              <SkillSection
                title="Other Available Skills"
                subtitle="Additional Ruflo skills for cross-platform work"
                icon={Globe}
                skills={otherSkills}
                selectedSkill={selectedSkill}
                onSelectSkill={setSelectedSkill}
                skillInputs={skillInputs}
                onInputChange={handleInputChange}
                onExecute={executeRufloSkill}
                executing={executionStatus.status === 'running' || executionStatus.status === 'queued'}
                getDefaultInputs={getDefaultInputs}
              />
            )}

            {/* Execution History */}
            {skillHistory.length > 0 && (
              <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                  <History className="w-5 h-5 text-blue-500" />
                  Skill Execution History
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Skill</th>
                        <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Time</th>
                        <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Status</th>
                        <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {skillHistory.map((item, i) => (
                        <tr key={i} className="border-b border-slate-200 dark:border-slate-700 last:border-0">
                          <td className="px-4 py-2 text-sm text-slate-900 dark:text-slate-100 font-medium">{item.skillId}</td>
                          <td className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400">
                            {new Date(item.timestamp).toLocaleString()}
                          </td>
                          <td className="px-4 py-2">
                            <span className={`px-2 py-1 text-xs rounded-full text-white ${
                              item.status === 'completed' ? 'bg-green-500' :
                              item.status === 'failed' ? 'bg-red-500' :
                              'bg-slate-500'
                            }`}>
                              {item.status}
                            </span>
                          </td>
                          <td className="px-4 py-2">
                            {item.status === 'completed' && item.output && (
                              <button type="button"
                                onClick={() => { setExecutionStatus({ ...executionStatus, status: 'completed', output: item.output, skillId: item.skillId }); setShowLogs(false); }}
                                className="text-xs text-blue-500 hover:underline"
                              >
                                View Output
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <History className="w-5 h-5 text-blue-500" />
              Task History
            </h2>
            {historyData.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400 text-center py-8">No task history available</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Time</th>
                      <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Status</th>
                      <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Duration</th>
                      <th className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300">Output</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyData.map(task => (
                      <tr key={task.id} className="border-b border-slate-200 dark:border-slate-700 last:border-0">
                        <td className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400">
                          {new Date(task.timestamp).toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          <span className={`px-2 py-1 text-xs rounded-full text-white ${
                            task.status === 'completed' ? 'bg-green-500' :
                            task.status === 'failed' ? 'bg-red-500' :
                            'bg-slate-500'
                          }`}>
                            {task.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400">
                          {task.duration}ms
                        </td>
                        <td className="px-4 py-2 text-sm text-slate-900 dark:text-slate-100">
                          {task.output}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'metrics' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-blue-500" />
                Performance Metrics
              </h2>
              {metricsData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={metricsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="name" stroke="#6b7280" />
                    <YAxis domain={[0, 100]} stroke="#6b7280" />
                    <Tooltip />
                    <Bar dataKey="value" fill="#3b82f6" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-slate-500 dark:text-slate-400 text-center py-8">No metrics available</p>
              )}
            </div>

            <div className="space-y-4">
              <MetricDetailCard
                title="Quality Score"
                value={agent?.metrics?.quality || 0}
                max={10}
                description="Output quality metric"
              />
              <MetricDetailCard
                title="Viral Multiplier"
                value={agent?.metrics?.viralMultiplier || 0}
                max={5}
                description="Predicted viral potential"
              />
              <MetricDetailCard
                title="Hook Score"
                value={agent?.metrics?.hookScore || 0}
                max={100}
                description="Hook effectiveness"
              />
              <MetricDetailCard
                title="Retention Rate"
                value={agent?.metrics?.retention || 0}
                max={100}
                description="Audience retention"
              />
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
              <Settings className="w-5 h-5 text-blue-500" />
              Agent Settings
            </h2>
            <div className="space-y-4 max-w-md">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Agent Name
                </label>
                <input
                  type="text"
                  value={configureForm.name}
                  onChange={(e) => setConfigureForm({...configureForm, name: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Description
                </label>
                <textarea
                  value={configureForm.description}
                  onChange={(e) => setConfigureForm({...configureForm, description: e.target.value})}
                  rows={3}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Target Channel
                </label>
                <select
                  value={configureForm.channel}
                  onChange={(e) => setConfigureForm({...configureForm, channel: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                >
                  <option value="NatkhatToons-n5">NatkhatToons-n5 (YouTube)</option>
                  <option value="clipnest7876">clipnest7876 (Instagram)</option>
                  <option value="academicbiohacker">academicbiohacker (YouTube)</option>
                  <option value="nexusnode012">nexusnode012 (YouTube)</option>
                  <option value="both">Cross-Platform</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Default Ruflo Skills
                </label>
                <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-lg text-sm text-slate-600 dark:text-slate-400">
                  Primary: {relevantSkillIds.join(', ') || 'None mapped'}
                </div>
              </div>
              <button type="button"
                onClick={handleSaveConfigure}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
              >
                Save Settings
              </button>
            </div>
          </div>
        )}

        {activeTab === 'swarm' && (
          <div className="space-y-6">
            {/* Swarm Overview */}
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-blue-500" />
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Flow Nexus Swarm Integration</h2>
                </div>
                {swarmLoading && <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />}
              </div>
              <p className="text-slate-600 dark:text-slate-400 mb-6">
                Orchestrate multi-agent workflows using Flow Nexus. This agent can participate in swarms for coordinated content creation.
              </p>

              {/* Swarm Actions */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <SwarmActionCard
                  title="Create Swarm"
                  description="Start a new swarm with this agent as lead"
                  icon={Zap}
                  onClick={() => setSwarmAction('create')}
                  disabled={swarmLoading}
                />
                <SwarmActionCard
                  title="Join Swarm"
                  description="Add this agent to an existing swarm"
                  icon={Share2}
                  onClick={() => { fetchSwarms(); setSwarmAction('join'); }}
                  disabled={swarmLoading}
                />
                <SwarmActionCard
                  title="Swarm Status"
                  description="View active swarms and their progress"
                  icon={LayoutDashboard}
                  onClick={() => { fetchSwarmStatus(); setSwarmAction('status'); }}
                  disabled={swarmLoading}
                />
              </div>

              {/* Dynamic Action Panels */}
              {swarmAction === 'create' && <CreateSwarmPanel
                form={swarmForm}
                onFormChange={setSwarmForm}
                onSubmit={initializeSwarm}
                onCancel={() => setSwarmAction('idle')}
                loading={swarmLoading}
                error={swarmError}
              />}
              {swarmAction === 'join' && <JoinSwarmPanel
                swarms={swarms}
                onSelect={async (swarmId) => { await fetchSwarmStatus(swarmId); setSwarmAction('status'); }}
                onCancel={() => setSwarmAction('idle')}
                loading={swarmLoading}
              />}
              {swarmAction === 'status' && activeSwarm && <SwarmStatusPanel
                swarm={activeSwarm}
                onScale={() => setSwarmAction('scale')}
                onSpawn={() => setSwarmAction('spawn')}
                onDestroy={() => destroySwarm(activeSwarm.id)}
                onCreateWorkflow={() => setSwarmAction('workflow_create')}
                onExecuteWorkflow={() => setSwarmAction('workflow_execute')}
                loading={swarmLoading}
              />}
              {swarmAction === 'scale' && activeSwarm && <ScaleSwarmPanel
                currentAgents={activeSwarm.current_agents || activeSwarm.agents || 0}
                maxAgents={activeSwarm.max_agents || activeSwarm.maxAgents || 8}
                targetAgents={scaleForm.targetAgents}
                onTargetChange={(value) => setScaleForm({ targetAgents: value })}
                onSubmit={(target) => scaleSwarm(target, activeSwarm.id)}
                onCancel={() => setSwarmAction('status')}
                loading={swarmLoading}
              />}
              {swarmAction === 'spawn' && <SpawnAgentPanel
                form={spawnForm}
                onFormChange={setSpawnForm}
                onSubmit={(type, name, capabilities) => spawnAgent(type, name, capabilities)}
                onCancel={() => setSwarmAction('status')}
                loading={swarmLoading}
              />}
              {swarmAction === 'workflow_create' && <CreateWorkflowPanel
                form={workflowForm}
                onFormChange={setWorkflowForm}
                onSubmit={(name, description, steps, triggers, metadata) => createWorkflow(name, description, steps, triggers, metadata)}
                onCancel={() => setSwarmAction('status')}
                loading={swarmLoading}
              />}
              {swarmAction === 'workflow_execute' && <ExecuteWorkflowPanel
                form={executeWorkflowForm}
                onFormChange={setExecuteWorkflowForm}
                workflows={workflows}
                onSubmit={(workflowId, inputData) => executeWorkflow(workflowId, inputData)}
                onCancel={() => setSwarmAction('status')}
                loading={swarmLoading}
              />}

              {/* Active Swarms List */}
              {swarmAction === 'idle' && swarms.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                    <LayoutDashboard className="w-5 h-5 text-blue-500" />
                    Active Swarms
                  </h3>
                  <div className="space-y-3">
                    {swarms.map(swarm => (
                      <SwarmListItem key={swarm.id} swarm={swarm} onClick={() => { fetchSwarmStatus(swarm.id); setSwarmAction('status'); }} />
                    ))}
                  </div>
                </div>
              )}

              {/* Templates */}
              {swarmAction === 'idle' && swarms.length === 0 && (
                <div className="mt-6">
                  <TemplatesPanel onCreateTemplate={async (templateName) => {
                    const templates = await fetchTemplates();
                    // Use template to create swarm
                  }} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Logs Modal */}
        {showLogs && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowLogs(false)}>
            <div className="bg-white dark:bg-slate-800 rounded-lg w-full max-w-4xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Terminal className="w-5 h-5" />
                  Execution Logs
                </h3>
                <button type="button" onClick={() => setShowLogs(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded">
                  ✕
                </button>
              </div>
              <div className="flex-1 overflow-auto p-4 font-mono text-sm bg-slate-950 text-green-300">
                {executionStatus.logs.length > 0 ? (
                  executionStatus.logs.map(log => (
                    <div key={log.id} className="py-1 border-b border-slate-800">
                      <span className="text-slate-500">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                      <span className={`mx-2 px-1 rounded ${log.level === 'error' ? 'bg-red-900/30 text-red-400' : log.level === 'warn' ? 'bg-yellow-900/30 text-yellow-400' : 'text-green-400'}`}>
                        {log.level.toUpperCase()}
                      </span>
                      <span>{log.message}</span>
                    </div>
                  ))
                ) : logs.length > 0 ? (
                  logs.map(log => (
                    <div key={log.id} className="py-1 border-b border-slate-800">
                      <span className="text-slate-500">[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                      <span className="mx-2 px-1 rounded bg-blue-900/30 text-blue-400">{log.level.toUpperCase()}</span>
                      <span>{log.message}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500 text-center py-8">No logs available</p>
                )}
              </div>
              <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
                <button type="button" onClick={() => setShowLogs(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-600">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Configure Modal */}
        {showConfigureModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={() => setShowConfigureModal(false)}>
            <div className="bg-white dark:bg-slate-800 rounded-lg w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">Configure Agent</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Agent Name
                  </label>
                  <input
                    type="text"
                    value={configureForm.name}
                    onChange={(e) => setConfigureForm({...configureForm, name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Description
                  </label>
                  <textarea
                    value={configureForm.description}
                    onChange={(e) => setConfigureForm({...configureForm, description: e.target.value})}
                    rows={3}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Target Channel
                  </label>
                  <select
                    value={configureForm.channel}
                    onChange={(e) => setConfigureForm({...configureForm, channel: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="NatkhatToons-n5">NatkhatToons-n5</option>
                    <option value="clipnest7876">clipnest7876</option>
                    <option value="academicbiohacker">academicbiohacker</option>
                    <option value="nexusnode012">nexusnode012</option>
                    <option value="both">Cross-Platform</option>
                  </select>
                </div>
                <div className="flex gap-3 justify-end">
                  <button type="button"
                    onClick={() => setShowConfigureModal(false)}
                    className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button type="button"
                    onClick={handleSaveConfigure}
                    className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Components
function StatCard({ label, value, icon: Icon, status }: { label: string; value: string; icon: React.ComponentType<any>; status: 'live' | 'active' | 'idle' | 'good' | 'warning' | 'info' }) {
  const colors = {
    live: 'text-green-600 bg-green-50 dark:bg-green-900/20',
    active: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20',
    idle: 'text-slate-500 bg-slate-50 dark:bg-slate-900/20',
    good: 'text-green-600 bg-green-50 dark:bg-green-900/20',
    warning: 'text-amber-500 bg-amber-50 dark:bg-amber-900/20',
    info: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20'
  };

  return (
    <div className={`p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 ${colors[status]}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
          <p className="text-lg font-semibold mt-1">{value}</p>
        </div>
        <Icon className="w-8 h-8 opacity-30" />
      </div>
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick, loading, color = 'blue', outline = false }: {
  icon: React.ComponentType<any>;
  label: string;
  onClick: () => void;
  loading?: boolean;
  color?: string;
  outline?: boolean;
}) {
  const baseColors = {
    blue: { bg: 'bg-blue-500 hover:bg-blue-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-blue-500 border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20' },
    emerald: { bg: 'bg-emerald-500 hover:bg-emerald-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-emerald-500 border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20' },
    amber: { bg: 'bg-amber-500 hover:bg-amber-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-amber-500 border-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20' },
    slate: { bg: 'bg-slate-500 hover:bg-slate-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-slate-500 border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700' },
  };

  const colors = baseColors[color as keyof typeof baseColors] || baseColors.blue;

  return (
    <button type="button"
      onClick={onClick}
      disabled={loading}
      className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border transition-colors ${
        outline ? colors.outline : `${colors.bg} ${colors.text}`
      } disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
      {label}
    </button>
  );
}

function MetricBar({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  const percentage = Math.min((value / max) * 100, 100);
  const colors = {
    blue: 'bg-blue-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    purple: 'bg-purple-500'
  };

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-slate-600 dark:text-slate-400">{label}</span>
        <span className="font-medium text-slate-900 dark:text-slate-100">{value.toFixed(1)}</span>
      </div>
      <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${colors[color as keyof typeof colors] || 'bg-blue-500'}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function MetricDetailCard({ title, value, max, description }: { title: string; value: number; max: number; description: string }) {
  const percentage = Math.min((value / max) * 100, 100);

  return (
    <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300">{title}</h3>
        <span className="text-lg font-semibold text-slate-900 dark:text-slate-100">{value.toFixed(1)}</span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">{description}</p>
      <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-blue-500 transition-all duration-300"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function SkillSection({
  title,
  subtitle,
  icon: Icon,
  skills,
  selectedSkill,
  onSelectSkill,
  skillInputs,
  onInputChange,
  onExecute,
  executing,
  getDefaultInputs
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<any>;
  skills: RufloSkill[];
  selectedSkill: RufloSkill | null;
  onSelectSkill: (skill: RufloSkill) => void;
  skillInputs: Record<string, any>;
  onInputChange: (skillId: string, field: string, value: any) => void;
  onExecute: (skill: RufloSkill, input: Record<string, any>) => void;
  executing: boolean;
  getDefaultInputs: (skill: RufloSkill) => Record<string, any>;
}) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Icon className="w-5 h-5 text-blue-500" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        </div>
        <span className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</span>
      </div>

      {selectedSkill ? (
        <SkillExecutionPanel
          skill={selectedSkill}
          inputs={skillInputs[selectedSkill.id] || getDefaultInputs(selectedSkill)}
          onInputChange={(field, value) => onInputChange(selectedSkill.id, field, value)}
          onExecute={() => onExecute(selectedSkill, skillInputs[selectedSkill.id] || getDefaultInputs(selectedSkill))}
          onClose={() => onSelectSkill(null as any)}
          executing={executing}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {skills.map(skill => (
            <SkillCard
              key={skill.id}
              skill={skill}
              onClick={() => onSelectSkill(skill)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SkillCard({ skill, onClick }: { skill: RufloSkill; onClick: () => void }) {
  return (
    <button type="button"
      onClick={onClick}
      className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:shadow-md transition-all text-left group"
    >
      <div className="flex items-start justify-between mb-2">
        <div>
          <h4 className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-500 transition-colors">
            {skill.name}
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">{skill.category}</span>
        </div>
        <ArrowRight className="w-5 h-5 text-slate-400 group-hover:text-blue-500 transition-colors" />
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">{skill.description}</p>
      <div className="flex items-center gap-2 text-xs">
        <span className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded">
          {skill.platform}
        </span>
        <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded">
          {Object.keys(skill.parameters).length} params
        </span>
      </div>
    </button>
  );
}

function SkillExecutionPanel({
  skill,
  inputs,
  onInputChange,
  onExecute,
  onClose,
  executing
}: {
  skill: RufloSkill;
  inputs: Record<string, any>;
  onInputChange: (field: string, value: any) => void;
  onExecute: () => void;
  onClose: () => void;
  executing: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-500" />
          {skill.name}
        </h4>
        <button type="button" onClick={onClose} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded">
          ✕
        </button>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">{skill.description}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Object.entries(skill.parameters).map(([key, type]) => (
          <div key={key} className={type === 'string[]' ? 'sm:col-span-2' : ''}>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1 capitalize">
              {key.replace(/([A-Z])/g, ' $1')}
            </label>
            {type === 'string' && (
              <input
                type="text"
                value={inputs[key] || ''}
                onChange={e => onInputChange(key, e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                placeholder={`Enter ${key}`}
              />
            )}
            {type === 'number' && (
              <input
                type="number"
                value={inputs[key] || ''}
                onChange={e => onInputChange(key, parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                placeholder={`Enter ${key}`}
              />
            )}
            {type === 'boolean' && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inputs[key] || false}
                  onChange={e => onInputChange(key, e.target.checked)}
                  className="w-4 h-4 text-blue-500 border-slate-300 rounded focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">Enable</span>
              </label>
            )}
            {type === 'string[]' && (
              <textarea
                value={(inputs[key] || []).join('\n')}
                onChange={e => onInputChange(key, e.target.value.split('\n').filter(Boolean))}
                rows={4}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                placeholder={`One per line...`}
              />
            )}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
        <button type="button"
          onClick={onClose}
          className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          Cancel
        </button>
        <button type="button"
          onClick={onExecute}
          disabled={executing}
          className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 disabled:opacity-50 flex items-center gap-2"
        >
          {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          {executing ? 'Executing...' : 'Execute Skill'}
        </button>
      </div>
    </div>
  );
}

function ExecutionPanel({ status, onCancel, onCopy, onViewLogs }: {
  status: ExecutionStatus;
  onCancel: () => void;
  onCopy: () => void;
  onViewLogs: () => void;
}) {
  return (
    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-medium text-emerald-800 dark:text-emerald-200">
            Executing: {status.skillId || 'Agent'}
          </span>
          {status.progress !== undefined && (
            <div className="w-32 h-2 bg-emerald-100 dark:bg-emerald-900 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500" style={{ width: `${status.progress}%` }} />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onViewLogs} className="px-3 py-1 text-xs bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded hover:bg-emerald-200">
            <Terminal className="w-3 h-3 inline mr-1" /> Logs
          </button>
          <button type="button" onClick={onCancel} className="px-3 py-1 text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded hover:bg-red-200">
            <XCircle className="w-3 h-3 inline mr-1" /> Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

function SwarmActionCard({ title, description, icon: Icon, onClick, disabled }: {
  title: string;
  description: string;
  icon: React.ComponentType<any>;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button type="button"
      onClick={onClick}
      disabled={disabled}
      className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:shadow-md transition-all text-left group disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-lg flex items-center justify-center">
          <Icon className="w-5 h-5 text-blue-500" />
        </div>
        <h4 className="font-medium text-slate-900 dark:text-slate-100">{title}</h4>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
    </button>
  );
}

function CreateSwarmPanel({ form, onFormChange, onSubmit, onCancel, loading, error }: {
  form: any;
  onFormChange: (form: any) => void;
  onSubmit: (topology: string, maxAgents: number, strategy: string) => Promise<any>;
  onCancel: () => void;
  loading: boolean;
  error: string | null;
}) {
  return (
    <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Create New Swarm</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>
      {error && <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded text-red-600 dark:text-red-400 text-sm">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Topology</label>
          <select
            value={form.topology}
            onChange={e => onFormChange({ ...form, topology: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="hierarchical">Hierarchical (Tree)</option>
            <option value="mesh">Mesh (Full Connectivity)</option>
            <option value="ring">Ring (Sequential)</option>
            <option value="star">Star (Central Hub)</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Max Agents</label>
          <input
            type="number"
            value={form.maxAgents}
            onChange={e => onFormChange({ ...form, maxAgents: parseInt(e.target.value) || 8 })}
            min="1"
            max="20"
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Strategy</label>
          <select
            value={form.strategy}
            onChange={e => onFormChange({ ...form, strategy: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="specialized">Specialized</option>
            <option value="balanced">Balanced</option>
            <option value="adaptive">Adaptive</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
        <button type="button"
          onClick={() => onSubmit(form.topology, form.maxAgents, form.strategy)}
          disabled={loading}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          {loading ? 'Creating...' : 'Create Swarm'}
        </button>
      </div>
    </div>
  );
}

function JoinSwarmPanel({ swarms, onSelect, onCancel, loading }: {
  swarms: any[];
  onSelect: (swarmId: string) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Join Existing Swarm</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>

      {swarms.length === 0 && !loading ? (
        <p className="text-slate-500 dark:text-slate-400 text-center py-8">No active swarms available</p>
      ) : (
        <div className="space-y-3">
          {swarms.map(swarm => (
            <button type="button"
              key={swarm.id}
              onClick={() => onSelect(swarm.id)}
              disabled={loading}
              className="w-full p-4 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:shadow-md transition-all text-left"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">{swarm.id}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{swarm.topology} • {swarm.agents}/{swarm.maxAgents || 8} agents</p>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-400" />
              </div>
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
      </div>
    </div>
  );
}

function SwarmStatusPanel({ swarm, onScale, onSpawn, onDestroy, onCreateWorkflow, onExecuteWorkflow, loading }: {
  swarm: any;
  onScale: () => void;
  onSpawn: () => void;
  onDestroy: () => void;
  onCreateWorkflow: () => void;
  onExecuteWorkflow: () => void;
  loading: boolean;
}) {
  return (
    <div className="space-y-4 mt-4">
      {/* Swarm Header */}
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{swarm.swarm_id || swarm.id}</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {swarm.topology} • {swarm.strategy} • {swarm.current_agents || swarm.agents || 0}/{swarm.max_agents || swarm.maxAgents || 8} agents
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 text-xs rounded-full text-white ${swarm.status === 'active' ? 'bg-green-500' : 'bg-slate-500'}`}>
              {swarm.status?.toUpperCase() || 'UNKNOWN'}
            </span>
          </div>
        </div>
      </div>

      {/* Metrics */}
      {swarm.metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <MetricBox label="Tasks Completed" value={swarm.metrics.tasks_completed || 0} icon={CheckCircle} color="green" />
          <MetricBox label="In Progress" value={swarm.metrics.tasks_in_progress || 0} icon={Zap} color="blue" />
          <MetricBox label="Pending" value={swarm.metrics.tasks_pending || 0} icon={Clock} color="amber" />
          <MetricBox label="Success Rate" value={`${Math.round((swarm.metrics.success_rate || 0) * 100)}%`} icon={TrendingUp} color="emerald" />
        </div>
      )}

      {/* Agents List */}
      {swarm.agents_list && swarm.agents_list.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700">
            <h4 className="font-medium text-slate-900 dark:text-slate-100">Agents</h4>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {swarm.agents_list.map((agent: any, i: number) => (
              <div key={i} className="px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${agent.status === 'active' || agent.status === 'working' ? 'bg-green-500 animate-pulse' : 'bg-slate-400'}`} />
                  <div>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{agent.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{agent.type}</p>
                  </div>
                </div>
                <span className={`px-2 py-1 text-xs rounded-full text-white ${
                  agent.status === 'active' ? 'bg-green-500' :
                  agent.status === 'working' ? 'bg-blue-500' :
                  'bg-slate-500'
                }`}>
                  {agent.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ActionButtonOutline icon={Zap} label="Scale Swarm" onClick={onScale} color="blue" />
        <ActionButtonOutline icon={Users} label="Spawn Agent" onClick={onSpawn} color="emerald" />
        <ActionButtonOutline icon={Plus} label="Create Workflow" onClick={onCreateWorkflow} color="purple" />
        <ActionButtonOutline icon={PlayCircle} label="Execute Workflow" onClick={onExecuteWorkflow} color="amber" />
        <ActionButtonOutline icon={RefreshCw} label="Refresh Status" onClick={() => {}} loading={loading} color="slate" />
        <ActionButtonOutline icon={Trash2} label="Destroy Swarm" onClick={onDestroy} color="red" outline />
      </div>
    </div>
  );
}

function ScaleSwarmPanel({ currentAgents, maxAgents, targetAgents, onTargetChange, onSubmit, onCancel, loading }: {
  currentAgents: number;
  maxAgents: number;
  targetAgents: number;
  onTargetChange: (value: number) => void;
  onSubmit: (target: number) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Scale Swarm</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>

      <div className="mb-4">
        <p className="text-slate-600 dark:text-slate-400 mb-2">Current: {currentAgents} agents (Max: {maxAgents})</p>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Target Agents</label>
        <input
          type="number"
          value={targetAgents}
          onChange={e => onTargetChange(Math.min(Math.max(parseInt(e.target.value) || 1, 1), maxAgents))}
          min="1"
          max={maxAgents}
          className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        />
      </div>

      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
        <button type="button"
          onClick={() => onSubmit(targetAgents)}
          disabled={loading}
          className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          {loading ? 'Scaling...' : 'Scale Swarm'}
        </button>
      </div>
    </div>
  );
}

function SpawnAgentPanel({ form, onFormChange, onSubmit, onCancel, loading }: {
  form: SpawnForm;
  onFormChange: (form: SpawnForm) => void;
  onSubmit: (type: string, name: string, capabilities: string[]) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
}) {
  const agentTypes = [
    { value: 'researcher', label: 'Researcher', desc: 'Information gathering and analysis' },
    { value: 'coder', label: 'Coder', desc: 'Code generation and implementation' },
    { value: 'analyst', label: 'Analyst', desc: 'Data analysis and insights' },
    { value: 'optimizer', label: 'Optimizer', desc: 'Performance optimization' },
    { value: 'coordinator', label: 'Coordinator', desc: 'Task coordination and management' }
  ];

  return (
    <div className="bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Spawn New Agent</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Agent Type</label>
          <select
            value={form.agentType}
            onChange={e => onFormChange({ ...form, agentType: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            {agentTypes.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {agentTypes.find(t => t.value === form.agentType)?.desc}
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Agent Name</label>
          <input
            type="text"
            value={form.agentName}
            onChange={e => onFormChange({ ...form, agentName: e.target.value })}
            placeholder="Auto-generated if empty"
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Capabilities</label>
          <div className="flex gap-2 mb-2">
            <input
              type="text"
              value={form.newCapability}
              onChange={e => onFormChange({ ...form, newCapability: e.target.value })}
              onKeyDown={e => e.key === 'Enter' && form.newCapability.trim() && (onFormChange({ ...form, capabilities: [...form.capabilities, form.newCapability.trim()], newCapability: '' }))}
              placeholder="Add capability..."
              className="flex-1 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => form.newCapability.trim() && (onFormChange({ ...form, capabilities: [...form.capabilities, form.newCapability.trim()], newCapability: '' }))}
              className="px-3 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.capabilities.map((cap, i) => (
              <span key={i} className="px-2 py-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded text-sm flex items-center gap-1">
                {cap}
                <button type="button" onClick={() => onFormChange({ ...form, capabilities: form.capabilities.filter((_, idx) => idx !== i) })} className="text-slate-400 hover:text-red-500">✕</button>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
        <button type="button"
          onClick={() => onSubmit(form.agentType, form.agentName, form.capabilities)}
          disabled={loading}
          className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {loading ? 'Spawning...' : 'Spawn Agent'}
        </button>
      </div>
    </div>
  );
}

function CreateWorkflowPanel({ form, onFormChange, onSubmit, onCancel, loading }: {
  form: WorkflowForm;
  onFormChange: (form: WorkflowForm) => void;
  onSubmit: (name: string, description: string, steps: any[], triggers: string[], metadata: any) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
}) {
  return (
    <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Create Workflow</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Workflow Name</label>
          <input
            type="text"
            value={form.name}
            onChange={e => onFormChange({ ...form, name: e.target.value })}
            placeholder="e.g., Content Creation Pipeline"
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
          <textarea
            value={form.description}
            onChange={e => onFormChange({ ...form, description: e.target.value })}
            rows={2}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Steps</label>
          <div className="space-y-2">
            {form.steps.map((step: any, i: number) => (
              <div key={step.id} className="flex gap-2 p-2 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                <input
                  type="text"
                  value={step.action}
                  onChange={e => onFormChange({ ...form, steps: form.steps.map((s, idx) => idx === i ? { ...s, action: e.target.value } : s) })}
                  placeholder="Action"
                  className="flex-1 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={step.agent}
                  onChange={e => onFormChange({ ...form, steps: form.steps.map((s, idx) => idx === i ? { ...s, agent: e.target.value } : s) })}
                  placeholder="Agent Type"
                  className="flex-1 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <label className="flex items-center gap-1 px-2 py-1">
                  <input
                    type="checkbox"
                    checked={step.parallel}
                    onChange={e => onFormChange({ ...form, steps: form.steps.map((s, idx) => idx === i ? { ...s, parallel: e.target.checked } : s) })}
                    className="w-4 h-4 text-blue-500"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-400">Parallel</span>
                </label>
                <button
                  type="button"
                  onClick={() => onFormChange({ ...form, steps: form.steps.filter((_, idx) => idx !== i) })}
                  className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => onFormChange({ ...form, steps: [...form.steps, { id: String(Date.now()), action: '', agent: '', parallel: false, depends_on: [] }] })}
              className="w-full py-2 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg text-slate-500 hover:border-blue-500 hover:text-blue-500 transition-colors"
            >
              + Add Step
            </button>
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
        <button type="button"
          onClick={() => onSubmit(form.name, form.description, form.steps, form.triggers, {})}
          disabled={loading || !form.name}
          className="px-4 py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {loading ? 'Creating...' : 'Create Workflow'}
        </button>
      </div>
    </div>
  );
}

function ExecuteWorkflowPanel({ form, onFormChange, workflows, onSubmit, onCancel, loading }: {
  form: ExecuteWorkflowForm;
  onFormChange: (form: ExecuteWorkflowForm) => void;
  workflows: any[];
  onSubmit: (workflowId: string, inputData: any) => Promise<void>;
  onCancel: () => void;
  loading: boolean;
}) {
  const handleExecute = () => {
    try {
      const inputData = JSON.parse(form.inputData);
      onSubmit(form.selectedWorkflow, inputData);
    } catch (e) {
      onFormChange({ ...form, selectedWorkflow: '' });
    }
  };

  return (
    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg p-6 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Execute Workflow</h3>
        <button type="button" onClick={onCancel} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded">✕</button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Select Workflow</label>
          <select
            value={form.selectedWorkflow}
            onChange={e => onFormChange({ ...form, selectedWorkflow: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="">Choose a workflow...</option>
            {workflows.map(w => <option key={w.id} value={w.id}>{w.name} ({w.status})</option>)}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Input Data (JSON)</label>
          <textarea
            value={form.inputData}
            onChange={e => onFormChange({ ...form, inputData: e.target.value })}
            rows={6}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-sm"
            placeholder='{"topic": "AI content creation", "platform": "youtube", "count": 5}'
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6">
        <button type="button" onClick={onCancel} className="px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
          Cancel
        </button>
        <button type="button"
          onClick={handleExecute}
          disabled={loading || !form.selectedWorkflow}
          className="px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-4 h-4" />}
          {loading ? 'Executing...' : 'Execute Workflow'}
        </button>
      </div>
    </div>
  );
}

function SwarmListItem({ swarm, onClick }: { swarm: any; onClick: () => void }) {
  return (
    <button type="button"
      onClick={onClick}
      className="w-full p-4 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:shadow-md transition-all text-left"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">{swarm.id}</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">{swarm.topology} • {swarm.agents} agents</p>
        </div>
        <ArrowRight className="w-5 h-5 text-slate-400" />
      </div>
    </button>
  );
}

function TemplatesPanel({ onCreateTemplate }: { onCreateTemplate: (name: string) => Promise<void> }) {
  const templates = {
    quickstart: [
      { name: 'full-stack-dev', description: 'Complete web development swarm', agents: 6 },
      { name: 'research-team', description: 'Research and analysis swarm', agents: 5 },
      { name: 'code-review', description: 'Automated code review swarm', agents: 4 },
      { name: 'data-pipeline', description: 'ETL and data processing', agents: 5 }
    ],
    specialized: [
      { name: 'ml-development', description: 'Machine learning project swarm', agents: 8 },
      { name: 'mobile-dev', description: 'Mobile app development', agents: 6 },
      { name: 'devops-automation', description: 'Infrastructure and deployment', agents: 7 },
      { name: 'security-audit', description: 'Security analysis and testing', agents: 5 }
    ],
    enterprise: [
      { name: 'enterprise-migration', description: 'Large-scale system migration', agents: 12 },
      { name: 'multi-repo-sync', description: 'Multi-repository coordination', agents: 8 },
      { name: 'compliance-review', description: 'Regulatory compliance workflows', agents: 6 },
      { name: 'incident-response', description: 'Automated incident management', agents: 5 }
    ]
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
      <div className="p-4 border-b border-slate-200 dark:border-slate-700">
        <h3 className="font-medium text-slate-900 dark:text-slate-100">Swarm Templates</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Quick-start templates for common use cases</p>
      </div>
      <div className="p-4 space-y-4">
        {Object.entries(templates).map(([category, tmpls]) => (
          <div key={category}>
            <h4 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 capitalize">{category}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {tmpls.map(t => (
                <button type="button"
                  key={t.name}
                  onClick={() => onCreateTemplate(t.name)}
                  className="p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 transition-all text-left"
                >
                  <p className="font-medium text-slate-900 dark:text-slate-100">{t.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.description}</p>
                  <p className="text-xs text-blue-500 mt-1">{t.agents} agents</p>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricBox({ label, value, icon: Icon, color }: { label: string; value: any; icon: React.ComponentType<any>; color: string }) {
  const colors = {
    green: 'text-green-600 bg-green-50 dark:bg-green-900/20',
    blue: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20',
    amber: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20',
    emerald: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20',
    purple: 'text-purple-600 bg-purple-50 dark:bg-purple-900/20',
    red: 'text-red-600 bg-red-50 dark:bg-red-900/20',
    slate: 'text-slate-600 bg-slate-50 dark:bg-slate-900/20'
  };

  return (
    <div className={`p-3 rounded-lg border ${colors[color as keyof typeof colors] || colors.slate}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
          <p className="text-lg font-semibold mt-1">{value}</p>
        </div>
        <Icon className="w-6 h-6 opacity-50" />
      </div>
    </div>
  );
}

function ActionButtonOutline({ icon: Icon, label, onClick, loading, color = 'blue', outline = false }: {
  icon: React.ComponentType<any>;
  label: string;
  onClick: () => void;
  loading?: boolean;
  color?: string;
  outline?: boolean;
}) {
  const baseColors = {
    blue: { bg: 'bg-blue-500 hover:bg-blue-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-blue-500 border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20' },
    emerald: { bg: 'bg-emerald-500 hover:bg-emerald-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-emerald-500 border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20' },
    amber: { bg: 'bg-amber-500 hover:bg-amber-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-amber-500 border-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20' },
    slate: { bg: 'bg-slate-500 hover:bg-slate-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-slate-500 border-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700' },
    purple: { bg: 'bg-purple-500 hover:bg-purple-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-purple-500 border-purple-500 hover:bg-purple-50 dark:hover:bg-purple-900/20' },
    red: { bg: 'bg-red-500 hover:bg-red-600', text: 'text-white', outline: 'bg-white dark:bg-slate-800 text-red-500 border-red-500 hover:bg-red-50 dark:hover:bg-red-900/20' }
  };

  const colors = baseColors[color as keyof typeof baseColors] || baseColors.blue;

  return (
    <button type="button"
      onClick={onClick}
      disabled={loading}
      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border transition-colors text-sm ${
        outline ? colors.outline : `${colors.bg} ${colors.text}`
      } disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
      {label}
    </button>
  );
}