import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Activity,
  Users,
  TrendingUp,
  Brain,
  Video,
  Instagram,
  Youtube,
  BarChart3,
  Clock,
  CheckCircle,
  Zap,
  Target,
  LayoutDashboard,
  Filter,
  RefreshCw,
  ChevronDown
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  RadialBarChart,
  RadialBar,
  Legend as ChartLegend
} from 'recharts';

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
  metrics?: {
    retention: number;
    hookScore: number;
    quality: number;
    viralMultiplier: number;
  };
}

interface ChannelAnalytics {
  watchTime?: number;
  avgViewDuration?: number;
  ctr?: number;
  engagementRate?: number;
  totalViews?: number;
  reach?: number;
  impressions?: number;
  engagement?: number;
  saves?: number;
  totalPosts?: number;
}

interface Channel {
  id: string;
  name: string;
  platform: string;
  url: string;
  followers: number;
  growth: number;
  revenue: number;
  lastAudit: string;
  contentQuality: number;
  analytics?: ChannelAnalytics;
}

interface Metrics {
  totalTasks: number;
  completedTasks: number;
  successRate: number;
  avgResponseTime: number;
  hnswSearchLatency: number;
  memoryUsage: number;
  cpuUsage: number;
  rufloVersion?: string;
  swarmTopology?: string;
}

interface SwarmState {
  agents: Agent[];
  channels: Channel[];
  metrics: Metrics;
}

const PLATFORM_COLORS = {
  youtube: '#ef4444',
  instagram: '#ec4899',
  tiktok: '#181717',
  bilibili: '#00a1ff',
  cross: '#3b82f6'
};

const STATUS_COLORS = {
  online: 'bg-green-500',
  running: 'bg-emerald-500',
  working: 'bg-amber-500',
  idle: 'bg-blue-500',
  stopped: 'bg-gray-500',
  paused: 'bg-slate-500',
  offline: 'bg-slate-400'
};

export default function Home({ initialData }: { initialData: SwarmState }) {
  const [swarmState, setSwarmState] = useState<SwarmState>(initialData);
  const [loading, setLoading] = useState(!initialData?.agents?.length);
  const [selectedPlatform, setSelectedPlatform] = useState<'all' | 'youtube' | 'instagram' | 'cross'>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsError, setWsError] = useState(false);

  useEffect(() => {
    // Fetch initial state with enhanced data
    const fetchSwarmState = async () => {
      try {
        const response = await fetch('/api/swarm', {
          headers: {
            Authorization: `Bearer ${process.env.NEXT_PUBLIC_AGENT_REACH_API_KEY || ''}`
          }
        });
        const data = await response.json();
        setSwarmState(data);
        setLoading(false);
      } catch (error) {
        console.error('Failed to fetch swarm state:', error);
        setLoading(false);
      }
    };

    fetchSwarmState();

    // WebSocket connection for real-time updates (connects to Express server on port 3001)
    const ws = new WebSocket('ws://localhost:3001/ws');

    ws.onopen = () => {
      console.log('Connected to swarm dashboard WebSocket');
      setWsConnected(true);
      setWsError(false);
    };

    ws.onerror = (error: Event) => {
      console.log('WebSocket connection error (falling back to polling):', error);
      setWsConnected(false);
      setWsError(true);
    };

    ws.onclose = () => {
      setWsConnected(false);
      // WebSocket disconnected - rely on polling
    };

    ws.onmessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case 'connected':
            // Initial state from server includes agentState as object with agent IDs as keys
            console.log('WebSocket connected, initial state received');
            if (data.agents) {
              const agentList = Object.entries(data.agents).map(([id, agent]: [string, any]) => ({
                id,
                ...agent
              }));
              setSwarmState(prev => ({
                ...prev,
                agents: agentList
              }));
            }
            if (data.queue) {
              setSwarmState(prev => ({
                ...prev,
                metrics: {
                  ...prev.metrics,
                  totalTasks: data.queue.pending + data.queue.completed,
                  completedTasks: data.queue.completed
                }
              }));
            }
            break;

          case 'agentStatus':
            // Server sends agentStatus with agentId, status, and metrics
            setSwarmState(prev => ({
              ...prev,
              agents: prev.agents.map(a => a.id === data.agent ? { ...a, status: data.status, metrics: data.metrics } : a)
            }));
            break;

          case 'metricsSnapshot':
            // Server sends nested metrics object with metrics and taskQueue
            setSwarmState(prev => ({
              ...prev,
              metrics: {
                ...prev.metrics,
                ...data.metrics,
                totalTasks: (data.taskQueue?.pending || 0) + (data.taskQueue?.completed || 0),
                completedTasks: data.taskQueue?.completed || 0
              }
            }));
            break;

          case 'taskQueueUpdate':
            setSwarmState(prev => ({
              ...prev,
              metrics: {
                ...prev.metrics,
                totalTasks: data.pending + data.completed,
                completedTasks: data.completed
              }
            }));
            break;

          case 'skillExecutionStarted':
          case 'agentExecutionStarted':
          case 'skillExecutionComplete':
          case 'agentExecutionComplete':
          case 'skillExecutionRunning':
            console.log(`Skill execution event:`, data.type, data);
            break;

          default:
            console.log('WebSocket message received:', data.type, data);
            break;
        }
      } catch (e) {
        console.error('Error processing WebSocket message:', e);
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  // Auto-refresh polling for backup
  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      fetch('/api/swarm')
        .then(res => res.json())
        .then(data => setSwarmState(data))
        .catch(err => console.error('Polling error:', err));
    }, 5000);

    return () => clearInterval(interval);
  }, [autoRefresh]);

  const filteredAgents = selectedPlatform === 'all'
    ? swarmState.agents
    : swarmState.agents.filter(a => a.platform === selectedPlatform || a.channel === 'both');

  const getSwarmState = () => {
    return swarmState;
  };

  const getAgentIcon = (channel: string, platform: string) => {
    if (platform === 'youtube' || channel === 'NatkhatToons-n5' || channel === 'academicbiohacker' || channel === 'nexusnode012') return <Youtube className="w-5 h-5 text-red-500" />;
    if (platform === 'instagram' || channel === 'clipnest7876') return <Instagram className="w-5 h-5 text-pink-500" />;
    if (platform === 'cross' || channel === 'both') return <Video className="w-5 h-5 text-blue-500" />;
    return <Brain className="w-5 h-5" />;
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-blue-500';

  const platformLabels = {
    all: 'All Platforms',
    youtube: 'YouTube',
    instagram: 'Instagram',
    cross: 'Cross-Platform'
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Brain className="w-8 h-8 text-blue-500" />
            The Swarm Dashboard
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            Real-time monitoring of YouTube/Instagram automation agents
          </p>
          <div className="flex items-center gap-3 mt-2 text-xs">
            <div className="flex items-center gap-1">
              <span className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : wsError ? 'bg-red-500' : 'bg-yellow-500'}`}></span>
              <span className="text-slate-500">
                {wsConnected ? 'Live (WebSocket)' : wsError ? 'Offline (WebSocket error)' : 'Polling'}
              </span>
            </div>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">{swarmState.agents.length} agents active</span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">{loading ? 'Loading...' : 'Ready'}</span>
          </div>
        </div>
      </header>

      {/* Page Navigation */}
        <nav className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 mb-4">
          <div className="max-w-7xl mx-auto px-4 py-3">
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium text-sm"
              >
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </Link>
              <div className="flex items-center gap-2">
                <Link
                  href="/agents"
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm"
                >
                  Agents
                </Link>
                <Link
                  href="/agents/plugins"
                  className="text-slate-600 dark:text-slate-400 hover:text-yellow-600 dark:hover:text-yellow-400 text-sm"
                >
                  Plugins
                </Link>
                <Link
                  href="/agents/instagram-skills"
                  className="text-slate-600 dark:text-slate-400 hover:text-pink-600 dark:hover:text-pink-400 text-sm"
                >
                  Instagram AI
                </Link>
                <Link
                  href="/schedules"
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm"
                >
                  Schedules
                </Link>
                <Link
                  href="/analytics"
                  className="text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 text-sm"
                >
                  Analytics
                </Link>
              </div>
            </div>
          </div>
        </nav>

        {/* Metrics Overview */}
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <MetricCard
            title="Total Tasks"
            value={swarmState.metrics.totalTasks.toString()}
            icon={<Activity className="w-5 h-5" />}
            color="blue"
          />
          <MetricCard
            title="Success Rate"
            value={`${Math.round(swarmState.metrics.successRate * 100)}%`}
            icon={<CheckCircle className="w-5 h-5" />}
            color="green"
          />
          <MetricCard
            title="Avg Response"
            value={`${swarmState.metrics.avgResponseTime}ms`}
            icon={<Clock className="w-5 h-5" />}
            color="purple"
          />
          <MetricCard
            title="HNSW Latency"
            value={`${swarmState.metrics.hnswSearchLatency}ms`}
            icon={<BarChart3 className="w-5 h-5" />}
            color="indigo"
          />
        </div>

        {/* Resource Usage */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          <ResourceCard
            title="CPU Usage"
            value={swarmState.metrics.cpuUsage * 100}
            max={100}
            color="orange"
          />
          <ResourceCard
            title="Memory Usage"
            value={swarmState.metrics.memoryUsage * 100}
            max={100}
            color="cyan"
          />
        </div>

        {/* Platform Filter */}
        <div className="flex items-center gap-2 mb-4">
          <Filter className="w-4 h-4 text-slate-500" />
          <span className="text-sm text-slate-600 dark:text-slate-400">Filter:</span>
          {Object.entries(platformLabels).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSelectedPlatform(key as any)}
              className={`px-3 py-1 text-xs rounded-full transition-colors ${
                selectedPlatform === key
                  ? 'bg-blue-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Agents Grid */}
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" />
            Active Agents ({filteredAgents.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAgents.map(agent => (
              <AgentCard key={agent.id} agent={agent} getIcon={getAgentIcon} getStatusColor={getStatusColor} />
            ))}
          </div>
        </div>

        {/* Channels Grid */}
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-green-500" />
            Content Channels
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {swarmState.channels.map(channel => (
              <ChannelCard key={channel.id} channel={channel} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Server-side data fetching for enhanced initial render
export async function getServerSideProps() {
  // Fetch real data from API or use fallback
  let initialData: SwarmState;
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002'}/api/swarm`, {
      headers: {
        // Pass API key for authentication in production
        ...(process.env.AGENT_REACH_API_KEY && {
          Authorization: `Bearer ${process.env.AGENT_REACH_API_KEY}`
        })
      }
    });
    if (res.ok) {
      initialData = await res.json();
    } else {
      throw new Error(`API returned ${res.status}`);
    }
  } catch (error) {
    console.warn('Using fallback data for swarm dashboard:', error);
    // Fallback data with accurate metrics
    initialData = {
      agents: [
        { id: 'yt-plan', name: 'YouTube Planner', type: 'planner', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Content planning and scheduling', tasks: 3, successRate: 0.92 },
        { id: 'yt-script', name: 'YouTube Script Writer', type: 'script', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Script writing with viral hooks', tasks: 0, successRate: 0.89 },
        { id: 'yt-viral', name: 'YouTube Viral Detector', type: 'viral', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Viral content identification', tasks: 0, successRate: 0.91 },
        { id: 'yt-shorts', name: 'YouTube Shorts Generator', type: 'shorts', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Shorts content generation', tasks: 0, successRate: 0.86 },
        { id: 'yt-audit', name: 'YouTube Channel Auditor', type: 'audit', status: 'online', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Channel performance audit', tasks: 4, successRate: 0.89 },
        { id: 'yt-package', name: 'YouTube Thumbnail Designer', type: 'package', status: 'working', channel: 'NatkhatToons-n5', platform: 'youtube', description: 'Title/thumbnail optimization', tasks: 0, successRate: 0.88 },
        { id: 'ig-audit', name: 'Instagram Channel Auditor', type: 'audit', status: 'running', channel: 'clipnest7876', platform: 'instagram', description: 'Instagram performance audit', tasks: 2, successRate: 0.91 },
        { id: 'ig-reel', name: 'Instagram Reel Writer', type: 'reel', status: 'working', channel: 'clipnest7876', platform: 'instagram', description: 'Reel script generation', tasks: 1, successRate: 0.87 },
        { id: 'ig-caption', name: 'Instagram Caption Writer', type: 'caption', status: 'working', channel: 'clipnest7876', platform: 'instagram', description: 'Caption creation', tasks: 2, successRate: 0.92 },
        { id: 'faceless-shorts', name: 'Faceless Shorts Generator', type: 'video', status: 'running', channel: 'both', platform: 'cross', description: 'Narrated faceless video generation', tasks: 1, successRate: 0.94 },
        { id: 'biohacker-plan', name: 'Biohacker Content Planner', type: 'planner', status: 'online', channel: 'academicbiohacker', platform: 'youtube', description: 'Scientific content planning and research-based scheduling', tasks: 0, successRate: 0.75 },
        { id: 'biohacker-script', name: 'Biohacker Script Writer', type: 'script', status: 'idle', channel: 'academicbiohacker', platform: 'youtube', description: 'Research-based script writing with scientific accuracy', tasks: 0, successRate: 0.85 },
        { id: 'nexus-plan', name: 'Nexus Node Content Planner', type: 'planner', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Tech content planning and development-focused scheduling', tasks: 0, successRate: 0.78 },
        { id: 'nexus-script', name: 'Nexus Node Script Writer', type: 'script', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Development and tech tutorial script writing', tasks: 0, successRate: 0.82 },
        { id: 'nexus-viral', name: 'Nexus Viral Detector', type: 'viral', status: 'online', channel: 'nexusnode012', platform: 'youtube', description: 'Tech trend and viral content identification', tasks: 0, successRate: 0.77 },
        { id: 'nexus-shorts', name: 'Nexus Shorts Generator', type: 'shorts', status: 'working', channel: 'nexusnode012', platform: 'youtube', description: 'Short-form tech content generation for YouTube Shorts', tasks: 0, successRate: 0.80 }
      ],
      channels: [
        { id: 'youtube-n5', name: 'NatkhatToons-n5', platform: 'youtube', url: 'https://www.youtube.com/@NatkhatToons-n5', followers: 8500000, growth: -12.5, revenue: 0, lastAudit: '2026-12-12', contentQuality: 3.5 },
        { id: 'instagram-clipnest', name: 'clipnest7876', platform: 'instagram', url: 'https://www.instagram.com/clipnest7876', followers: 3200000, growth: -15.0, revenue: 0, lastAudit: '2026-12-12', contentQuality: 2.8 },
        { id: 'youtube-academicbiohacker', name: 'Academic Biohacker', platform: 'youtube', url: 'https://www.youtube.com/@academicbiohacker', followers: 850000, growth: 0, revenue: 0, lastAudit: '2026-12-12', contentQuality: 2.5 },
        { id: 'youtube-nexusnode012', name: 'Nexus Node 012', platform: 'youtube', url: 'https://www.youtube.com/@nexusnode012', followers: 520000, growth: 0, revenue: 0, lastAudit: '2026-12-12', contentQuality: 2.5 }
      ],
      metrics: {
        totalTasks: 45,
        completedTasks: 22,
        successRate: 0.52,
        avgResponseTime: 340,
        hnswSearchLatency: 88,
        memoryUsage: 0.58,
        cpuUsage: 0.37,
        rufloVersion: '3.31.0',
        swarmTopology: 'adaptive'
      }
    };
  }

  return {
    props: {
      initialData
    }
  };
}

function MetricCard({ title, value, icon, color }: { title: string; value: string; icon: React.ReactNode; color: string }) {
  const colors = {
    blue: 'text-blue-600 dark:text-blue-400',
    green: 'text-green-600 dark:text-green-400',
    purple: 'text-purple-600 dark:text-purple-400',
    indigo: 'text-indigo-600 dark:text-indigo-400',
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex items-center gap-3">
        <div className={`p-2 rounded-full ${colors[color as keyof typeof colors]}`}>
          {icon}
        </div>
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400">{title}</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">{value}</p>
        </div>
      </div>
    </div>
  );
}

function ResourceCard({ title, value, max, color }: { title: string; value: number; max: number; color: string }) {
  const colors = {
    orange: 'bg-orange-500',
    cyan: 'bg-cyan-500',
  };

  const percentage = Math.min((value / max) * 100, 100);

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex items-center gap-3 mb-2">
        <div className={`p-2 rounded-full ${colors[color as keyof typeof colors]}`}>
          <BarChart3 className="w-5 h-5 text-white" />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400">{title}</p>
      </div>
      <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${colors[color as keyof typeof colors]} transition-all duration-300`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="text-right text-sm text-slate-500 dark:text-slate-400 mt-1">{Math.round(percentage)}%</p>
    </div>
  );
}

function AgentCard({ agent, getIcon, getStatusColor }: {
  agent: Agent;
  getIcon: (channel: string, platform: string) => React.ReactNode;
  getStatusColor: (status: string) => string;
}) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {getIcon(agent.channel, agent.platform)}
          <h3 className="font-medium text-slate-900 dark:text-slate-100">{agent.name}</h3>
        </div>
        <span className={`w-2 h-2 rounded-full ${getStatusColor(agent.status)}`} />
      </div>
      <div className="text-sm text-slate-500 dark:text-slate-400 mb-2">{agent.description || agent.channel}</div>
      <div className="flex items-center justify-between text-xs">
        <span>Tasks: {agent.tasks}</span>
        <span className="text-slate-600">Success: {Math.round(agent.successRate * 100)}%</span>
      </div>
    </div>
  );
}

function ChannelCard({ channel }: { channel: Channel }) {
  const platformColors = {
    youtube: 'text-red-500',
    instagram: 'text-pink-500',
    tiktok: 'text-black',
    bilibili: 'text-blue-600',
  };

  const iconColors = {
    youtube: 'bg-red-500',
    instagram: 'bg-pink-500',
    tiktok: 'bg-black',
    bilibili: 'bg-blue-600',
  };

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 shadow-sm">
      <div className="flex items-center gap-3 mb-3">
        <div className={`p-2 rounded-full ${iconColors[channel.platform as keyof typeof iconColors]}`}>
          {channel.platform === 'youtube' && <Youtube className="w-5 h-5 text-white" />}
          {channel.platform === 'instagram' && <Instagram className="w-5 h-5 text-white" />}
          {channel.platform === 'tiktok' && <Video className="w-5 h-5 text-white" />}
          {channel.platform === 'bilibili' && <Video className="w-5 h-5 text-white" />}
        </div>
        <div>
          <h3 className="font-medium text-slate-900 dark:text-slate-100">{channel.name}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 capitalize">{channel.platform}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-4 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.followers.toLocaleString()}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Followers</p>
        </div>
        <div>
          <p className={`text-lg font-semibold ${channel.growth >= 0 ? 'text-green-500' : 'text-red-500'}`}>
            {channel.growth > 0 ? '+' : ''}{channel.growth}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Growth</p>
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">${channel.revenue}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Revenue</p>
        </div>
      </div>
    </div>
  );
}