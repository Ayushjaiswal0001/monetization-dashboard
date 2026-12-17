import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { DashboardNav, OperatorKeyPanel } from '../../components/dashboard-ui';
import {
  Users,
  ChevronLeft,
  ChevronRight,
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
  Package,
  Play,
  Pause,
  RefreshCw,
  BarChart2,
  MessageCircle,
  Settings,
  Send,
  Scissors,
  UserCheck,
  Shield,
  FileVideo,
  User,
  StopCircle,
  Volume2,
  Share2,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  Grid,
  List,
  Calendar,
  Gauge,
  Globe,
  Check,
  X
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle' | 'stopped' | 'paused';
  channel: string;
  platform: string;
  description?: string;
  tasks?: number;
  successRate?: number;
  lastActivity?: string;
  metrics?: {
    retention: number;
    hookScore: number;
    quality: number;
    viralMultiplier: number;
  };
}

interface ExecutionStatus {
  agentId: string;
  isRunning: boolean;
  lastRun?: string;
  duration?: number;
  currentTask?: string;
  taskId?: string;
  output?: any;
  error?: string;
}

// Channel configuration
const CHANNELS = [
  { id: 'natkhattoons-n5', name: 'NatkhatToons-n5', platform: 'youtube', color: 'red', agentCount: 11 },
  { id: 'academicbiohacker', name: 'Academic Biohacker', platform: 'youtube', color: 'blue', agentCount: 2 },
  { id: 'nexusnode012', name: 'Nexus Node 12', platform: 'youtube', color: 'indigo', agentCount: 4 },
  { id: 'clipnest7876', name: 'ClipNest 7876', platform: 'instagram', color: 'pink', agentCount: 7 },
];

const AGENT_TYPES = [
  { id: 'all', name: 'All Agents', icon: Brain, channels: [] },
  { id: 'planner', name: 'Planners', icon: FileText, channels: ['natkhattoons-n5', 'academicbiohacker', 'nexusnode012'] },
  { id: 'script', name: 'Script Writers', icon: FileText, channels: ['natkhattoons-n5', 'academicbiohacker', 'nexusnode012'] },
  { id: 'viral', name: 'Viral Detectors', icon: Search, channels: ['natkhattoons-n5', 'academicbiohacker', 'nexusnode012'] },
  { id: 'shorts', name: 'Shorts', icon: Video, channels: ['natkhattoons-n5', 'nexusnode012'] },
  { id: 'audit', name: 'Auditors', icon: BarChart3, channels: ['natkhattoons-n5', 'academicbiohacker', 'nexusnode012', 'clipnest7876'] },
  { id: 'package', name: 'Packaging', icon: Package, channels: ['natkhattoons-n5', 'nexusnode012'] },
  { id: 'reel', name: 'Reel Writers', icon: Video, channels: ['clipnest7876'] },
  { id: 'caption', name: 'Caption Writers', icon: FileText, channels: ['clipnest7876'] },
  { id: 'video', name: 'Video', icon: Video, channels: ['natkhattoons-n5', 'nexusnode012'] },
  { id: 'openshorts', name: 'OpenShorts', icon: Play, channels: ['nexusnode012'] },
  { id: 'openmotion', name: 'OpenMotion', icon: Scissors, channels: ['nexusnode012'] },
  { id: 'postiz', name: 'Postiz', icon: Send, channels: ['clipnest7876'] },
  { id: 'buzz', name: 'Buzz', icon: Users, channels: ['clipnest7876'] },
  { id: 'jumpcutter', name: 'JumpCutter', icon: FileVideo, channels: ['clipnest7876'] },
  { id: 'instagram', name: 'Instagram AI', icon: Instagram, channels: ['clipnest7876'] }
];

const PLATFORM_FILTERS = [
  { id: 'all', name: 'All Platforms', icon: Globe },
  { id: 'youtube', name: 'YouTube', icon: Youtube, color: 'red' },
  { id: 'instagram', name: 'Instagram', icon: Instagram, color: 'pink' },
  { id: 'cross', name: 'Cross-Platform', icon: Share2, color: 'blue' }
];

const STATUS_LABELS = {
  online: 'Online',
  running: 'Running',
  working: 'Working',
  idle: 'Idle',
  stopped: 'Stopped',
  paused: 'Paused',
  offline: 'Offline'
};

const STATUS_COLORS = {
  online: 'bg-emerald-500',
  running: 'bg-emerald-500',
  working: 'bg-amber-500',
  idle: 'bg-stone-500',
  stopped: 'bg-gray-500',
  paused: 'bg-amber-600',
  offline: 'bg-slate-400'
};

// Platform-specific colors
const PLATFORM_COLORS = {
  youtube: 'text-red-500',
  instagram: 'text-pink-500',
  cross: 'text-blue-500'
};

const CHANNEL_COLORS = {
  'natkhattoons-n5': 'bg-red-100 dark:bg-red-900/20 border-red-200 dark:border-red-800',
  'academicbiohacker': 'bg-blue-100 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800',
  'nexusnode012': 'bg-indigo-100 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800',
  'clipnest7876': 'bg-pink-100 dark:bg-pink-900/20 border-pink-200 dark:border-pink-800'
};

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [executionStatus, setExecutionStatus] = useState<Record<string, ExecutionStatus>>({});
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [expandedChannels, setExpandedChannels] = useState<Record<string, boolean>>({});
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [showBulkActions, setShowBulkActions] = useState(false);
  // Serverless deployments have no persistent WebSocket server, so the page
  // falls back to polling agent state. The operator key is only sent when set.
  const [operatorKey, setOperatorKey] = useState('');
  const [operatorKeyDraft, setOperatorKeyDraft] = useState('');
  const [operatorKeyAttention, setOperatorKeyAttention] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const operatorKeyInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const storedKey = window.sessionStorage.getItem('agentOperatorKey') || '';
    setOperatorKey(storedKey);
    setOperatorKeyDraft(storedKey);
  }, []);

  useEffect(() => {
    fetchAgents();

    const socketHost = process.env.NEXT_PUBLIC_WS_URL;
    const socketInstance = socketHost
      ? io(socketHost, {
          transports: ['websocket'],
          reconnection: true,
          reconnectionAttempts: 5,
          reconnectionDelay: 1000
        })
      : null;

    if (socketInstance) {
      socketInstance.on('agent_status', (agent: Agent) => {
        setAgents(prev => prev.map(a => a.id === agent.id ? agent : a));
      });

      socketInstance.on('execution_status', (data: { agentId: string; status: ExecutionStatus }) => {
        setExecutionStatus(prev => ({
          ...prev,
          [data.agentId]: data.status
        }));
      });

      socketInstance.on('execution_completed', (data: { agentId: string; success: boolean }) => {
        setExecutionStatus(prev => ({
          ...prev,
          [data.agentId]: {
            ...prev[data.agentId],
            isRunning: false
          }
        }));
      });

      socketInstance.on('connect', () => {
        console.log('Connected to real-time status stream');
      });

      socketInstance.on('disconnect', () => {
        console.log('Disconnected from status stream');
      });
    }

    setSocket(socketInstance);

    return () => {
      socketInstance?.disconnect();
    };
  }, [selectedType, selectedPlatform, selectedChannel, searchTerm]);

  // Poll while no real-time stream is configured or connected.
  useEffect(() => {
    if (socket) return;
    const timer = setInterval(() => {
      fetchAgents();
    }, 30_000);
    return () => clearInterval(timer);
  }, [socket, selectedType, selectedPlatform, selectedChannel, searchTerm]);

  async function fetchAgents() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedType !== 'all') params.append('type', selectedType);
      if (selectedPlatform !== 'all') params.append('platform', selectedPlatform);
      if (selectedChannel !== 'all') params.append('channel', selectedChannel);

      const response = await fetch(`/api/agent-reach/agents?${params}`);
      const data = await response.json();
      setAgents(data.data || []);
    } catch (error) {
      console.error('Failed to fetch agents:', error);
    } finally {
      setLoading(false);
    }
  }

  const filteredAgents = agents.filter(agent =>
    agent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.channel.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Group agents by channel
  const agentsByChannel = CHANNELS.reduce((acc, channel) => {
    acc[channel.id] = filteredAgents.filter(a => a.channel === channel.id);
    return acc;
  }, {} as Record<string, Agent[]>);

  const getAgentIcon = (channel: string, platform: string) => {
    const PlatformIcon = platform === 'instagram' ? Instagram : Youtube;
    return <PlatformIcon className={`w-5 h-5 ${PLATFORM_COLORS[platform as keyof typeof PLATFORM_COLORS] || ''}`} />;
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-amber-500';

  const isRunning = (agentId: string) => {
    return executionStatus[agentId]?.isRunning ?? false;
  };

  const getRunningCount = (channelId: string) => {
    const channelAgents = filteredAgents.filter(a => a.channel === channelId);
    return channelAgents.filter(a => isRunning(a.id)).length;
  };

  // Execute agent via API with actual execution
  const executeAgent = async (agentId: string, overrideParams?: any) => {
    try {
      const response = await fetch(`/api/agent-reach/agents?agentId=${encodeURIComponent(agentId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(operatorKey ? { Authorization: `Bearer ${operatorKey}` } : {})
        },
        body: JSON.stringify({ action: 'execute', parameters: overrideParams || {} })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('Agent execution started:', data.data);
        return data.data;
      } else if (response.status === 401) {
        console.error('Operator key missing or invalid (HTTP 401).');
        return { unauthorized: true } as any;
      } else {
        console.error('Failed to execute agent:', data.error);
        return null;
      }
    } catch (error) {
      console.error(`Failed to execute agent ${agentId}:`, error);
      return null;
    }
  };

  // Pause/stop agent execution
  const pauseAgent = async (agentId: string) => {
    try {
      const response = await fetch(`/api/agent-reach/agents?agentId=${encodeURIComponent(agentId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(operatorKey ? { Authorization: `Bearer ${operatorKey}` } : {})
        },
        body: JSON.stringify({ action: 'pause' })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('Agent paused:', data.data);
        return true;
      }
      if (response.status === 401) console.error('Operator key missing or invalid (HTTP 401).');
      return false;
    } catch (error) {
      console.error(`Failed to pause agent ${agentId}:`, error);
      return false;
    }
  };

  // Bulk actions
  const executeBulk = async () => {
    if (selectedAgentIds.length === 0) return;
    for (const id of selectedAgentIds) {
      await executeAgent(id);
    }
    setSelectedAgentIds([]);
  };

  const pauseBulk = async () => {
    if (selectedAgentIds.length === 0) return;
    for (const id of selectedAgentIds) {
      await pauseAgent(id);
    }
    setSelectedAgentIds([]);
  };

  const handleQuickAction = async (agent: Agent, action: string) => {
    setActionFeedback(null);
    try {
      if (action === 'run') {
        const result = await executeAgent(agent.id);
        if (result?.unauthorized) {
          setOperatorKeyAttention(true);
          setActionFeedback({ kind: 'error', message: 'Add a valid operator key below before running agents.' });
          operatorKeyInput.current?.focus();
          document.getElementById('operator-key-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        if (!result) {
          setActionFeedback({ kind: 'error', message: `Could not start ${agent.name}. Check the runtime and try again.` });
          return;
        }
        setActionFeedback({ kind: 'success', message: `${agent.name} run was queued.` });
      } else if (action === 'pause') {
        const paused = await pauseAgent(agent.id);
        if (!paused) {
          setOperatorKeyAttention(!operatorKey);
          setActionFeedback({ kind: 'error', message: operatorKey ? `Could not pause ${agent.name}. Verify the key and runtime.` : 'Add a valid operator key below before pausing agents.' });
          if (!operatorKey) {
            operatorKeyInput.current?.focus();
            document.getElementById('operator-key-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          return;
        }
        setActionFeedback({ kind: 'success', message: `${agent.name} was paused.` });
      } else if (action === 'metrics') {
        window.open('/analytics', '_blank', 'noopener,noreferrer');
      } else if (action === 'chat' || action === 'settings') {
        window.open(`/agents/${agent.id}`, '_blank', 'noopener,noreferrer');
      }
    } catch (error) {
      console.error(`Failed to ${action} agent ${agent.name}:`, error);
      setActionFeedback({ kind: 'error', message: `Could not ${action} ${agent.name}. Please try again.` });
    }
  };

  const toggleAgentSelection = (agentId: string) => {
    setSelectedAgentIds(prev =>
      prev.includes(agentId)
        ? prev.filter(id => id !== agentId)
        : [...prev, agentId]
    );
  };

  const selectAllChannel = (channelId: string) => {
    const channelAgents = filteredAgents.filter(a => a.channel === channelId);
    const allSelected = channelAgents.every(a => selectedAgentIds.includes(a.id));
    if (allSelected) {
      setSelectedAgentIds(prev => prev.filter(id => !channelAgents.some(a => a.id === id)));
    } else {
      const newIds = channelAgents.map(a => a.id);
      setSelectedAgentIds(prev => Array.from(new Set([...prev, ...newIds])));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header with Back Button */}
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="page-header-row">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-8 h-8 shrink-0 text-amber-600 dark:text-amber-400" />
              Agent Dashboard
            </h1>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <button type="button"
                onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                title={viewMode === 'grid' ? 'Switch to List View' : 'Switch to Grid View'}
              >
                {viewMode === 'grid' ? <List className="w-5 h-5" /> : <Grid className="w-5 h-5" />}
              </button>
            </div>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            Manage and monitor automation agents by type and channel
          </p>
        </div>
      </header>
      <DashboardNav active="/agents" />

      {/* Bulk Actions Bar */}
      {showBulkActions && selectedAgentIds.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-4 py-3 mb-4 flex items-center gap-3">
          <span className="text-amber-800 dark:text-amber-200 text-sm font-medium">
            {selectedAgentIds.length} agent(s) selected
          </span>
          <button type="button"
            onClick={executeBulk}
            className="flex items-center gap-2 px-3 py-1 text-sm rounded-lg bg-green-500 hover:bg-green-600 text-white"
          >
            <Play className="w-4 h-4" />
            Run Selected
          </button>
          <button type="button"
            onClick={pauseBulk}
            className="flex items-center gap-2 px-3 py-1 text-sm rounded-lg bg-amber-500 hover:bg-amber-600 text-white"
          >
            <Pause className="w-4 h-4" />
            Pause Selected
          </button>
          <button type="button"
            onClick={() => { setSelectedAgentIds([]); setShowBulkActions(false); }}
            className="ml-auto p-1 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6 dashboard-content">
        <OperatorKeyPanel
          value={operatorKeyDraft}
          saved={Boolean(operatorKey)}
          highlighted={operatorKeyAttention}
          inputRef={operatorKeyInput}
          onChange={value => { setOperatorKeyDraft(value); setOperatorKeyAttention(false); }}
          onSave={() => {
            const value = operatorKeyDraft.trim();
            setOperatorKey(value);
            if (value) window.sessionStorage.setItem('agentOperatorKey', value);
            else window.sessionStorage.removeItem('agentOperatorKey');
            setOperatorKeyAttention(false);
            setActionFeedback({ kind: 'success', message: value ? 'Operator key saved for this browser session.' : 'Operator key cleared.' });
          }}
        />
        {actionFeedback && <div role={actionFeedback.kind === 'error' ? 'alert' : 'status'} className={`mt-3 rounded-lg border px-4 py-3 text-sm ${actionFeedback.kind === 'error' ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200' : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'}`}>{actionFeedback.message}</div>}
        {/* Search and Filters */}
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search agents..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button type="button"
              onClick={() => setShowBulkActions(!showBulkActions)}
              className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-sm"
            >
              Bulk Actions
            </button>
          </div>

          {/* Channel Filters */}
          <div className="mb-4">
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Users className="w-4 h-4" />
              Channel
            </h3>
            <div className="filter-scroll"><div className="filter-scroll-inner">
              <button type="button"
                aria-pressed={selectedChannel === 'all'}
                onClick={() => setSelectedChannel('all')}
                className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                  selectedChannel === 'all'
                    ? 'bg-blue-500 text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                All Channels
              </button>
              {CHANNELS.map(channel => (
                <button type="button"
                  key={channel.id}
                  aria-pressed={selectedChannel === channel.id}
                  onClick={() => setSelectedChannel(channel.id)}
                  className={`px-3 py-2 text-sm rounded-lg transition-colors flex items-center gap-2 ${
                    selectedChannel === channel.id
                      ? 'bg-slate-800 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <div className={`w-2 h-2 rounded-full ${
                    channel.color === 'red' ? 'bg-red-500' :
                    channel.color === 'blue' ? 'bg-blue-500' :
                    channel.color === 'indigo' ? 'bg-indigo-500' :
                    'bg-pink-500'
                  }`} />
                  {channel.name}
                </button>
              ))}
            </div></div>
          </div>

          {/* Agent Type Filters */}
          <div className="mb-4">
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Agent Type
            </h3>
            <div className="filter-scroll"><div className="filter-scroll-inner">
              {AGENT_TYPES.map(type => {
                const Icon = type.icon;
                return (
                  <button type="button"
                    key={type.id}
                    aria-pressed={selectedType === type.id}
                    onClick={() => setSelectedType(type.id)}
                    className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                      selectedType === type.id
                        ? 'bg-blue-500 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {type.name}
                  </button>
                );
              })}
            </div></div>
          </div>

          {/* Platform Filters */}
          <div>
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Platform
            </h3>
            <div className="filter-scroll"><div className="filter-scroll-inner">
              {PLATFORM_FILTERS.map(platform => {
                const Icon = platform.icon;
                return (
                  <button type="button"
                    key={platform.id}
                    aria-pressed={selectedPlatform === platform.id}
                    onClick={() => setSelectedPlatform(platform.id)}
                    className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                      selectedPlatform === platform.id
                        ? 'bg-purple-500 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {platform.name}
                  </button>
                );
              })}
            </div></div>
          </div>
        </div>

        {/* Agents Grid with Channel Grouping */}
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-blue-500" />
          Active Agents ({filteredAgents.length})
        </h2>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="animate-pulse bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <div className="w-3/4 h-4 bg-slate-300 dark:bg-slate-600 rounded" />
                  </div>
                  <div className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600" />
                </div>
                <div className="h-3 w-full bg-slate-300 dark:bg-slate-600 rounded mb-2" />
                <div className="flex justify-between">
                  <div className="w-1/3 h-3 bg-slate-300 dark:bg-slate-600 rounded" />
                  <div className="w-1/3 h-3 bg-slate-300 dark:bg-slate-600 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-slate-500 dark:text-slate-400">No agents found matching your criteria.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {CHANNELS.map(channel => {
              const channelAgents = agentsByChannel[channel.id] || [];
              if (channelAgents.length === 0) return null;

              return (
                <div
                  key={channel.id}
                  className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
                >
                  <div
                    className="p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700"
                    onClick={() => {
                      setExpandedChannels(prev => ({
                        ...prev,
                        [channel.id]: !prev[channel.id]
                      }));
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${
                        channel.color === 'red' ? 'bg-red-500' :
                        channel.color === 'blue' ? 'bg-blue-500' :
                        channel.color === 'indigo' ? 'bg-indigo-500' :
                        'bg-pink-500'
                      }`} />
                      <h3 className="font-medium text-slate-900 dark:text-slate-100">{channel.name}</h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400">({channelAgents.length} agents)</span>
                      {getRunningCount(channel.id) > 0 && (
                        <span className="text-xs text-emerald-600 dark:text-emerald-400">
                          {getRunningCount(channel.id)} running
                        </span>
                      )}
                      {expandedChannels[channel.id] ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {channelAgents.some(a => selectedAgentIds.includes(a.id)) && (
                        <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                          <CheckCircle className="w-3 h-3 text-blue-600" />
                        </div>
                      )}
                    </div>
                  </div>

                  {expandedChannels[channel.id] !== false && channelAgents.length > 0 && (
                    <div className="px-4 pb-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {channelAgents.map(agent => (
                          <AgentDetailCard
                            key={agent.id}
                            agent={agent}
                            getIcon={getAgentIcon}
                            getStatusColor={getStatusColor}
                            isRunning={isRunning(agent.id)}
                            onQuickAction={handleQuickAction}
                            executionStatus={executionStatus[agent.id]}
                            isSelected={selectedAgentIds.includes(agent.id)}
                            onSelectionChange={toggleAgentSelection}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function AgentDetailCard({
  agent,
  getIcon,
  getStatusColor,
  isRunning,
  onQuickAction,
  executionStatus,
  isSelected,
  onSelectionChange
}: {
  agent: Agent;
  getIcon: (channel: string, platform: string) => React.ReactNode;
  getStatusColor: (status: string) => string;
  isRunning: boolean;
  onQuickAction: (agent: Agent, action: string) => void;
  executionStatus: ExecutionStatus | undefined;
  isSelected?: boolean;
  onSelectionChange?: (agentId: string) => void;
}) {
  const getExecutionStatusBadge = () => {
    if (isRunning) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Running
        </span>
      );
    }

    if (executionStatus?.lastRun) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium">
          <RefreshCw className="w-3 h-3" />
          Last run: {new Date(executionStatus.lastRun).toLocaleTimeString()}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-medium">
        <Clock className="w-3 h-3" />
        Idle
      </span>
    );
  };

  const quickActions = [
    { label: isRunning ? 'Pause' : 'Run', icon: isRunning ? Pause : Play, action: isRunning ? 'pause' : 'run', className: isRunning ? 'bg-amber-500 hover:bg-amber-600' : 'bg-green-500 hover:bg-green-600' },
    { label: 'Metrics', icon: BarChart2, action: 'metrics', className: 'bg-blue-500 hover:bg-blue-600' },
    { label: 'Chat', icon: MessageCircle, action: 'chat', className: 'bg-indigo-500 hover:bg-indigo-600' },
    { label: 'Settings', icon: Settings, action: 'settings', className: 'bg-gray-500 hover:bg-gray-600' }
  ];

  return (
    <div
      className={`bg-white dark:bg-slate-800 rounded-lg p-4 border transition-all duration-200 cursor-pointer ${
        isSelected
          ? 'ring-2 ring-blue-500 border-blue-500'
          : 'border-slate-200 dark:border-slate-700 hover:shadow-md'
      }`}
      onClick={(e) => {
        if (onSelectionChange) {
          e.stopPropagation();
          onSelectionChange(agent.id);
        }
      }}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={isSelected || false}
            onChange={() => onSelectionChange?.(agent.id)}
            onClick={e => e.stopPropagation()}
            className="w-4 h-4 rounded border-slate-300 text-blue-500 focus:ring-blue-500"
          />
          {getIcon(agent.channel, agent.platform)}
          <h3 className="agent-detail-title">{agent.name}</h3>
        </div>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${getStatusColor(agent.status)}`} />
          {getExecutionStatusBadge()}
        </div>
      </div>

      {executionStatus?.currentTask && isRunning && (
        <div className="mb-3 p-2 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg border border-emerald-100 dark:border-emerald-800">
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <RefreshCw className="w-3 h-3 animate-spin" />
            <span className="font-medium">Current:</span>
            <span className="truncate">{executionStatus.currentTask}</span>
          </div>
        </div>
      )}

      <div className="text-sm text-slate-500 dark:text-slate-400 mb-3">{agent.description || agent.channel}</div>

      <div className="flex items-center justify-between text-xs mb-3">
        <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300">
          {agent.type}
        </span>
        <div className="text-right">
          <span className="text-slate-600">Tasks: {agent.tasks}</span>
          <div className="text-green-600 font-medium">Success: {Math.round(agent.successRate * 100)}%</div>
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
        {quickActions.map((action, index) => (
          <button type="button"
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              onQuickAction(agent, action.action);
            }}
            className={`flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors ${action.className}`}
            title={action.label}
          >
            <action.icon className="w-3 h-3" />
            {action.label}
          </button>
        ))}
      </div>

      <Link href={`/agents/${agent.id}`} className="block mt-3 text-center text-xs text-blue-500 hover:text-blue-600 dark:text-blue-400 dark:hover:text-blue-300 font-medium">
        View Details →
      </Link>
    </div>
  );
}