import { useState, useEffect } from 'react';
import Link from 'next/link';
import { DashboardNav } from '../../components/dashboard-ui';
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
  Zap,
  Lightbulb,
  Users
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

interface PluginAgent {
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
  type: string;
}

const PLUGIN_AGENTS: PluginAgent[] = [
  // OpenShorts - Content clipping and repurposing
  {
    id: 'openshorts-youtube',
    name: 'YouTube to Shorts Converter',
    description: 'Convert YouTube videos to vertical Shorts format for TikTok, Reels, and Shorts',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    clipLength: 60,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.92,
    type: 'openshorts'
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
    type: 'openshorts'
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
    type: 'openshorts'
  },
  // OpenMotion - Motion graphics and video editing
  {
    id: 'openmotion-transitions',
    name: 'AI Transitions Generator',
    description: 'Generate smooth motion transitions for video editing',
    status: 'online',
    channel: 'All Platforms',
    platform: 'all',
    taskCount: 0,
    successRate: 0.94,
    type: 'openmotion'
  },
  {
    id: 'openmotion-effects',
    name: 'Motion Effects Factory',
    description: 'Generate custom motion graphics effects',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    taskCount: 0,
    successRate: 0.91,
    type: 'openmotion'
  },
  {
    id: 'openmotion-text',
    name: 'Animated Text Studio',
    description: 'Create animated text overlays and captions',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    taskCount: 0,
    successRate: 0.89,
    type: 'openmotion'
  },
  // Postiz - Social media scheduling and automation
  {
    id: 'postiz-scheduler',
    name: 'Social Scheduler Pro',
    description: 'Schedule posts for all social media platforms',
    status: 'online',
    channel: 'All Platforms',
    platform: 'all',
    taskCount: 0,
    successRate: 0.98,
    type: 'postiz'
  },
  {
    id: 'postiz-repurposer',
    name: 'Content Repurposer',
    description: 'Turn one post into multiple platform-specific posts',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    taskCount: 0,
    successRate: 0.95,
    type: 'postiz'
  },
  {
    id: 'postiz-autoresponder',
    name: 'Auto Responder Bot',
    description: 'Automated community engagement responses',
    status: 'online',
    channel: 'TikTok',
    platform: 'tiktok',
    clipLength: 30,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.88,
    type: 'postiz'
  },
  // Buzz - Team workspace
  {
    id: 'buzz-collab',
    name: 'Collaboration Hub',
    description: 'Team workspace for humans and AI agents collaboration',
    status: 'online',
    channel: 'All Platforms',
    platform: 'all',
    taskCount: 0,
    successRate: 0.96,
    type: 'buzz'
  },
  {
    id: 'buzz-security',
    name: 'Brand Security Monitor',
    description: 'Monitor brand mentions and content security across platforms',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 60,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.97,
    type: 'buzz'
  },
  // JumpCutter - Automatic video editing
  {
    id: 'jumpcutter-auto',
    name: 'Auto Editor Pro',
    description: 'Automatic video editing with AI-powered scene detection',
    status: 'online',
    channel: 'All Platforms',
    platform: 'all',
    taskCount: 0,
    successRate: 0.88,
    type: 'jumpcutter'
  },
  {
    id: 'jumpcutter-highlights',
    name: 'Highlights Extractor',
    description: 'Extract best moments from long videos automatically',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    clipLength: 60,
    outputFormat: 'shorts',
    taskCount: 0,
    successRate: 0.92,
    type: 'jumpcutter'
  },
  // Instagram Agent Skills - Self-improving AI automation
  {
    id: 'instagram-reel',
    name: 'Reel Writer AI',
    description: 'Write Reels with scored hooks from 26 formulas and a timed beat sheet',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 30,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.94,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-viral',
    name: 'Viral Detective',
    description: 'Find viral content in your niche and rank by outlier multiple',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    taskCount: 0,
    successRate: 0.93,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-human',
    name: 'Humanizer',
    description: 'Strip AI fingerprints and score content for human quality',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    taskCount: 0,
    successRate: 0.96,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-caption',
    name: 'Caption Linter',
    description: 'Create and lint captions against Instagram feed truncation',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 2000,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.97,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-story',
    name: 'Story Composer',
    description: 'Create daily story sequences with sticker placement and DM funnels',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 15,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.90,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-plan',
    name: 'Weekly Planner',
    description: 'Plan the week - what to post, when, and accounts to engage',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    taskCount: 0,
    successRate: 0.87,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-repurpose',
    name: 'Content Repurposer',
    description: 'Turn one video/podcast into a week of reels and carousels',
    status: 'online',
    channel: 'YouTube',
    platform: 'youtube',
    clipLength: 60,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.92,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-audit',
    name: 'Post Audit AI',
    description: 'Audit posted content with outlier multiple ranking',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    taskCount: 0,
    successRate: 0.94,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-comment',
    name: 'Comment Pilot',
    description: 'Write targeted comments on other posts - 9 types identified',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 30,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.88,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-reply',
    name: 'Reply Manager',
    description: 'Organize and reply to comments under your own posts',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 60,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.91,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-dm',
    name: 'DM Funnel',
    description: 'Keyword delivery messages with follow-up sequences',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 30,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.89,
    type: 'instagram-skills'
  },
  {
    id: 'instagram-carousel',
    name: 'Carousel Builder',
    description: 'Create swipe posts with cover design and 1080x1350 files',
    status: 'online',
    channel: 'Instagram',
    platform: 'instagram',
    clipLength: 60,
    outputFormat: 'reels',
    taskCount: 0,
    successRate: 0.90,
    type: 'instagram-skills'
  }
];

const PLUGIN_TYPES = [
  { id: 'all', name: 'All Plugins', icon: Lightbulb, color: 'blue' },
  { id: 'openshorts', name: 'OpenShorts', icon: Play, color: 'cyan' },
  { id: 'openmotion', name: 'OpenMotion', icon: Scissors, color: 'purple' },
  { id: 'postiz', name: 'Postiz', icon: Send, color: 'blue' },
  { id: 'buzz', name: 'Buzz', icon: Users, color: 'amber' },
  { id: 'jumpcutter', name: 'JumpCutter', icon: FileVideo, color: 'rose' },
  { id: 'instagram-skills', name: 'Instagram AI', icon: Instagram, color: 'pink' }
];

const PLATFORM_FILTERS = [
  { id: 'all', name: 'All Platforms' },
  { id: 'youtube', name: 'YouTube' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'tiktok', name: 'TikTok' }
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

const COLOR_MAP = {
  blue: 'bg-blue-500',
  cyan: 'bg-cyan-500',
  purple: 'bg-purple-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  green: 'bg-green-500'
};

export default function PluginsPage() {
  const [agents, setAgents] = useState<PluginAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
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
      setAgents(data.data || PLUGIN_AGENTS);
    } catch (error) {
      console.error('Failed to fetch agents:', error);
      setAgents(PLUGIN_AGENTS); // Use default data
    } finally {
      setLoading(false);
    }
  }

  const filteredAgents = agents.filter(agent =>
    agent.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.channel.toLowerCase().includes(searchTerm.toLowerCase()) ||
    agent.description?.toLowerCase().includes(searchTerm.toLowerCase()) &&
    (selectedType === 'all' || agent.type === selectedType) &&
    (selectedPlatform === 'all' || agent.platform === selectedPlatform)
  );

  const getAgentIcon = (type: string, platform: string) => {
    if (type === 'openshorts' || type === 'shorts')
      return <Play className="w-5 h-5 text-cyan-500" />;
    if (type === 'openmotion')
      return <Scissors className="w-5 h-5 text-purple-500" />;
    if (type === 'postiz')
      return <Send className="w-5 h-5 text-blue-500" />;
    if (type === 'buzz')
      return <Users className="w-5 h-5 text-amber-500" />;
    if (type === 'jumpcutter')
      return <FileVideo className="w-5 h-5 text-rose-500" />;
    if (type === 'instagram-skills')
      return <Instagram className="w-5 h-5 text-pink-500" />;
    if (platform === 'youtube')
      return <Youtube className="w-5 h-5 text-red-500" />;
    if (platform === 'instagram')
      return <Instagram className="w-5 h-5 text-pink-500" />;
    if (platform === 'tiktok')
      return <Video className="w-5 h-5 text-cyan-500" />;
    return <Brain className="w-5 h-5" />;
  };

  const getColorFromType = (type: string, color: string) => {
    if (type === 'instagram-skills') return 'bg-pink-500';
    if (color === 'pink') return 'bg-pink-500';
    return COLOR_MAP[color as keyof typeof COLOR_MAP] || 'bg-blue-500';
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

  const triggerSelfImprovement = async (agentId: string) => {
    console.log(`Triggering self-improvement for ${agentId}`);
    return executeAgent(agentId, { action: 'self-improve' });
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header with Back Button */}
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Lightbulb className="w-8 h-8 text-yellow-500" />
              Plugin Agents
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            AI-powered content creation tools for monetization
          </p>
        </div>
      </header>
      <DashboardNav active="/agents/plugins" />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Search and Filters */}
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search plugins..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-yellow-500"
              />
            </div>
          </div>

          {/* Plugin Type Filters */}
          <div className="mb-4">
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Plugin Type
            </h3>
            <div className="flex flex-wrap gap-2">
              {PLUGIN_TYPES.map(type => {
                const Icon = type.icon;
                return (
                  <button
                    type="button"
                    aria-pressed={selectedType === type.id}
                    key={type.id}
                    onClick={() => setSelectedType(type.id)}
                    className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                      selectedType === type.id
                        ? `${COLOR_MAP[type.color as keyof typeof COLOR_MAP]} text-white`
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {type.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Platform Filters */}
          <div>
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Platform
            </h3>
            <div className="flex flex-wrap gap-2">
              {PLATFORM_FILTERS.map(platform => (
                <button
                  type="button"
                  aria-pressed={selectedPlatform === platform.id}
                  key={platform.id}
                  onClick={() => setSelectedPlatform(platform.id)}
                  className={`px-3 py-2 text-sm rounded-lg transition-colors ${
                    selectedPlatform === platform.id
                      ? 'bg-purple-500 text-white'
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
          <Activity className="w-5 h-5 text-yellow-500" />
          Plugin Agents ({filteredAgents.length})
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
                </div>
                <div className="h-3 w-full bg-slate-300 dark:bg-slate-600 rounded mb-2" />
                <div className="h-3 w-2/3 bg-slate-300 dark:bg-slate-600 rounded" />
              </div>
            ))}
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-slate-500 dark:text-slate-400">No plugins found matching your criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredAgents.map(agent => (
              <div key={agent.id} className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 hover:shadow-md transition-all duration-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {getAgentIcon(agent.type, agent.platform)}
                    <h3 className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">{agent.name}</h3>
                  </div>
                  <span className={`w-2 h-2 rounded-full ${getStatusColor(agent.status)}`} />
                </div>

                <div className="text-sm text-slate-500 dark:text-slate-400 mb-3">{agent.description}</div>

                <div className="flex items-center justify-between text-xs mb-3">
                  <div className="flex flex-wrap gap-1">
                    <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300 text-xs">
                      {agent.type}
                    </span>
                    {agent.outputFormat && (
                      <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300 text-xs">
                        {agent.outputFormat}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600">Tasks: {agent.taskCount}</span>
                    <div className="text-green-600 font-medium">Success: {Math.round(agent.successRate * 100)}%</div>
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => executeAgent(agent.id, { platform: agent.platform })}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-green-500 hover:bg-green-600"
                  >
                    <Play className="w-3 h-3" />
                    Run
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSelfImprovement(agent.id)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-pink-500 hover:bg-pink-600"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Improve
                  </button>
                  <Link
                    href={`/agents/${agent.id}`}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-indigo-500 hover:bg-indigo-600"
                  >
                    <MessageCircle className="w-3 h-3" />
                    Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}