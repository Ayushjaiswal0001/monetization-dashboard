import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Video,
  ChevronLeft,
  Brain,
  Youtube,
  Instagram,
  TrendingUp,
  BarChart3,
  Clock,
  CheckCircle,
  Activity,
  FileText,
  Search,
  Filter,
  Play,
  RefreshCw,
  BarChart2,
  MessageCircle,
  Settings,
  Zap,
  Sparkles
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

interface OpenShortsAgent {
  id: string;
  name: string;
  description: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle';
  channel: string;
  platform: 'youtube' | 'instagram' | 'tiktok' | 'all';
  inputUrl?: string;
  clipLength?: number;
  outputFormat?: 'shorts' | 'reels' | 'tiktok';
  taskCount: number;
  successRate: number;
  lastActivity?: string;
}

const OPEN_SHORTS_AGENTS: OpenShortsAgent[] = [
  {
    id: 'openshorts-youtube',
    name: 'YouTube to Shorts Converter',
    description: 'Convert YouTube videos to vertical Shorts format',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    clipLength: 60,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.92,
    lastActivity: new Date().toISOString()
  },
  {
    id: 'openshorts-instagram',
    name: 'Instagram Reels Creator',
    description: 'Generate vertical Reels from long-form content',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 30,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.88,
    lastActivity: new Date().toISOString()
  },
  {
    id: 'openshorts-tiktok',
    name: 'TikTok Clip Generator',
    description: 'Auto-generate TikTok clips from any video URL',
    status: 'online',
    channel: 'TikTok',
    platform: 'tiktok',
    clipLength: 15,
    outputFormat: 'tiktok',
    taskCount: 0,
    successRate: 0.95,
    lastActivity: new Date().toISOString()
  },
  {
    id: 'openshorts-multi',
    name: 'Multi-Platform Shorts',
    description: 'Create shorts for all platforms simultaneously',
    status: 'online',
    channel: 'All Platforms',
    platform: 'all',
    clipLength: 45,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.90,
    lastActivity: new Date().toISOString()
  }
];

const STATUS_LABELS = {
  online: 'Online',
  running: 'Running',
  working: 'Working',
  idle: 'Idle',
  offline: 'Offline'
};

const STATUS_COLORS = {
  online: 'bg-green-500',
  running: 'bg-emerald-500',
  working: 'bg-amber-500',
  idle: 'bg-blue-500',
  offline: 'bg-slate-400'
};

export default function OpenShortsAgentPage() {
  const [agents, setAgents] = useState<OpenShortsAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    fetchAgents();

    const socketInstance = io('/', {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketInstance.on('connect', () => {
      console.log('Connected to real-time status stream');
    });

    socketInstance.on('disconnect', () => {
      console.log('Disconnected from status stream');
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  async function fetchAgents() {
    setLoading(true);
    try {
      const response = await fetch('/api/agent-reach/agents');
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
    agent.channel.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.description?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getAgentIcon = (platform: string) => {
    switch (platform) {
      case 'youtube': return <Youtube className="w-5 h-5 text-red-500" />;
      case 'instagram': return <Instagram className="w-5 h-5 text-pink-500" />;
      case 'tiktok': return <Video className="w-5 h-5 textCyan-500" />;
      default: return <Brain className="w-5 h-5" />;
    }
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-blue-500';

  const executeAgent = async (agentId: string, overrideParams?: any) => {
    try {
      const response = await fetch(`/api/agent-reach/agents?agentId=${agentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'execute', parameters: overrideParams || {} })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('Agent execution started:', data.data);
        return data.data;
      } else {
        console.error('Failed to execute agent:', data.error);
        return null;
      }
    } catch (error) {
      console.error(`Failed to execute agent ${agentId}:`, error);
      return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header with Back Button */}
      <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Video className="w-8 h-8 text-cyan-500" />
              OpenShorts Agents
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            Convert long videos to Shorts, Reels & TikTok clips
          </p>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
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
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          </div>

          {/* Platform Filters */}
          <div>
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Platform
            </h3>
            <div className="flex flex-wrap gap-2">
              {[{ id: 'all', name: 'All Platforms' }, { id: 'youtube', name: 'YouTube' }, { id: 'instagram', name: 'Instagram' }, { id: 'tiktok', name: 'TikTok' }].map(platform => (
                <button type="button"
                  key={platform.id}
                  onClick={() => setSelectedPlatform(platform.id)}
                  className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                    selectedPlatform === platform.id
                      ? 'bg-cyan-500 text-white'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {platform.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Agents Grid */}
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-cyan-500" />
          OpenShorts Agents ({filteredAgents.length})
        </h2>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="animate-pulse bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-slate-300 dark:bg-slate-600" />
                    <div className="w-3/4 h-4 bg-slate-300 dark:bg-slate-600 rounded" />
                  </div>
                </div>
                <div className="h-3 w-full bg-slate-300 dark:bg-slate-600 rounded mb-2" />
                <div className="h-3 w-2/3 bg-slate-300 dark:bg-slate-600 rounded" />
              </div>
            ))}
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-slate-500 dark:text-slate-400">No agents found matching your criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAgents.map(agent => (
              <div key={agent.id} className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 hover:shadow-md transition-all duration-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {getAgentIcon(agent.platform)}
                    <h3 className="font-medium text-slate-900 dark:text-slate-100 truncate">{agent.name}</h3>
                  </div>
                  <span className={`w-2 h-2 rounded-full ${getStatusColor(agent.status)}`} />
                </div>

                <div className="text-sm text-slate-500 dark:text-slate-400 mb-3">{agent.description}</div>

                <div className="flex items-center justify-between text-xs mb-3">
                  <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300">
                    {agent.outputFormat}
                  </span>
                  <div className="text-right">
                    <span className="text-slate-600">Tasks: {agent.taskCount}</span>
                    <div className="text-green-600 font-medium">Success: {Math.round(agent.successRate * 100)}%</div>
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <button type="button"
                    onClick={() => executeAgent(agent.id, { platform: agent.platform })}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-cyan-500 hover:bg-cyan-600"
                  >
                    <Play className="w-3 h-3" />
                    Convert
                  </button>
                  <button type="button"
                    onClick={() => window.open(`/agents/${agent.id}`, '_blank')}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-indigo-500 hover:bg-indigo-600"
                  >
                    <MessageCircle className="w-3 h-3" />
                    Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}