import { useState, useEffect } from 'react';
import Link from 'next/link';
import { DashboardNav } from '../../components/dashboard-ui';
import {
  Instagram,
  ChevronLeft,
  Brain,
  Youtube,
  TrendingUp,
  BarChart3,
  Clock,
  CheckCircle,
  Activity,
  FileText,
  Search,
  Filter,
  Send,
  Scissors,
  UserCheck,
  Shield,
  FileVideo,
  Zap,
  Lightbulb,
  BarChart2,
  RefreshCw,
  MessageCircle,
  Settings,
  Play
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';

interface InstagramSkill {
  id: string;
  name: string;
  description: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle';
  category: 'content' | 'analysis' | 'automation' | 'humanizer';
  platform: 'instagram' | 'youtube';
  successRate: number;
  improvementScore: number;
  lastActivity?: string;
  metrics?: {
    hooksScored?: number;
    contentCreated?: number;
    errors?: number;
    improvementsMade?: number;
  };
}

const INSTAGRAM_SKILLS: InstagramSkill[] = [
  {
    id: 'ig-reel',
    name: 'Reel Writer AI',
    description: 'Write Reels with scored hooks from 26 formulas and a timed beat sheet',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.94,
    improvementScore: 0.88,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-caption',
    name: 'Caption Linter',
    description: 'Create and lint captions against Instagram feed truncation',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.97,
    improvementScore: 0.92,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-human',
    name: 'Humanizer',
    description: 'Strip AI fingerprints and score content for human quality',
    status: 'online',
    category: 'humanizer',
    platform: 'instagram',
    successRate: 0.96,
    improvementScore: 0.91,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-viral',
    name: 'Viral Detective',
    description: 'Find viral content in your niche and rank by outlier multiple',
    status: 'online',
    category: 'analysis',
    platform: 'instagram',
    successRate: 0.93,
    improvementScore: 0.85,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-story',
    name: 'Story Composer',
    description: 'Create daily story sequences with sticker placement and DM funnels',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.90,
    improvementScore: 0.87,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-comment',
    name: 'Comment Pilot',
    description: 'Write targeted comments on other posts - 9 types identified',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.88,
    improvementScore: 0.85,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-reply',
    name: 'Reply Manager',
    description: 'Organize and reply to comments under your own posts',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.91,
    improvementScore: 0.89,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-dm',
    name: 'DM Funnel',
    description: 'Keyword delivery messages with follow-up sequences',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.89,
    improvementScore: 0.86,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-repurpose',
    name: 'Repurposer',
    description: 'Turn one video/podcast into a week of reels and carousels',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.92,
    improvementScore: 0.88,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-profile',
    name: 'Profile Optimizer',
    description: 'Score profile out of 100 and rewrite losing elements',
    status: 'online',
    category: 'analysis',
    platform: 'instagram',
    successRate: 0.95,
    improvementScore: 0.93,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-plan',
    name: 'Weekly Planner',
    description: 'Plan the week - what to post, when, and accounts to engage',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.87,
    improvementScore: 0.84,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-carousel',
    name: 'Carousel Builder',
    description: 'Create swipe posts with cover design and 1080x1350 files',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.90,
    improvementScore: 0.87,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  },
  {
    id: 'ig-audit',
    name: 'Post Audit AI',
    description: 'Audit posted content with outlier multiple ranking',
    status: 'online',
    category: 'analysis',
    platform: 'instagram',
    successRate: 0.94,
    improvementScore: 0.90,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 }
  }
];

const CATEGORIES = [
  { id: 'all', name: 'All Skills', icon: Lightbulb, color: 'blue' },
  { id: 'content', name: 'Content Creation', icon: FileText, color: 'cyan' },
  { id: 'analysis', name: 'Analysis', icon: BarChart3, color: 'purple' },
  { id: 'automation', name: 'Automation', icon: Settings, color: 'amber' },
  { id: 'humanizer', name: 'Humanizer', icon: Shield, color: 'green' }
];

const PLATFORM_FILTERS = [
  { id: 'all', name: 'All Platforms' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'youtube', name: 'YouTube' }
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
  green: 'bg-green-500',
  rose: 'bg-rose-500'
};

export default function InstagramSkillsPage() {
  const [skills, setSkills] = useState<InstagramSkill[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    fetchSkills();

    const socketInstance = io('/', {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketInstance.on('connect', () => {
      console.log('Connected to Instagram skills stream');
    });

    socketInstance.on('disconnect', () => {
      console.log('Disconnected from skills stream');
    });

    socketInstance.on('skills_update', (data: InstagramSkill[]) => {
      setSkills(data);
    });

    socketInstance.on('skill_improvement', (improvement: { skillId: string, improvement: number }) => {
      setSkills(prev => prev.map(skill =>
        skill.id === improvement.skillId
          ? { ...skill, improvementScore: Math.min(1, skill.improvementScore + improvement.improvement) }
          : skill
      ));
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  async function fetchSkills() {
    setLoading(true);
    try {
      const response = await fetch('/api/agent-reach/agents');
      const data = await response.json();
      setSkills(data.data || INSTAGRAM_SKILLS);
    } catch (error) {
      console.error('Failed to fetch skills:', error);
      setSkills(INSTAGRAM_SKILLS); // Use default data
    } finally {
      setLoading(false);
    }
  }

  const filteredSkills = skills.filter(skill =>
    skill.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    skill.description?.toLowerCase().includes(searchTerm.toLowerCase()) &&
    (selectedCategory === 'all' || skill.category === selectedCategory) &&
    (selectedPlatform === 'all' || skill.platform === selectedPlatform)
  );

  const getSkillIcon = (category: string, platform: string) => {
    if (category === 'content') return <FileText className="w-5 h-5 text-cyan-500" />;
    if (category === 'analysis') return <BarChart3 className="w-5 h-5 text-purple-500" />;
    if (category === 'automation') return <Settings className="w-5 h-5 text-amber-500" />;
    if (category === 'humanizer') return <Shield className="w-5 h-5 text-green-500" />;
    if (platform === 'youtube') return <Youtube className="w-5 h-5 text-red-500" />;
    return <Instagram className="w-5 h-5 text-pink-500" />;
  };

  const getStatusColor = (status: string) => STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-blue-500';

  const executeSkill = async (skillId: string, params?: any) => {
    try {
      const response = await fetch(`/api/agent-reach/agents?agentId=${skillId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'execute',
          parameters: params || {},
          timestamp: new Date().toISOString()
        })
      });
      const data = await response.json();
      if (response.ok) {
        console.log('Skill execution started:', data.data);
        return data.data;
      } else {
        console.error('Failed to execute skill:', data.error);
        return null;
      }
    } catch (error) {
      console.error(`Failed to execute skill ${skillId}:`, error);
      return null;
    }
  };

  const triggerSelfImprovement = async (skillId: string) => {
    console.log(`Triggering self-improvement for ${skillId}`);
    // This would call the skill's self-improvement mechanism
    return executeSkill(skillId, { action: 'self-improve' });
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
              <Instagram className="w-8 h-8 text-pink-500" />
              Instagram Skills
            </h1>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm mt-1">
            13 AI-powered skills for Instagram excellence - Self-improving content creation
          </p>
        </div>
      </header>
      <DashboardNav active="/agents/instagram-skills" />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Search and Filters */}
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search Instagram skills..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-pink-500"
              />
            </div>
          </div>

          {/* Category Filters */}
          <div className="mb-4">
            <h3 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
              <Filter className="w-4 h-4" />
              Skill Category
            </h3>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(cat => {
                const Icon = cat.icon;
                return (
                  <button
                    type="button"
                    aria-pressed={selectedCategory === cat.id}
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                      selectedCategory === cat.id
                        ? `${COLOR_MAP[cat.color as keyof typeof COLOR_MAP]} text-white`
                        : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {cat.name}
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

        {/* Skills Grid */}
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-pink-500" />
          Instagram Skills ({filteredSkills.length}) - Self-Improving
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
        ) : filteredSkills.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <p className="text-slate-500 dark:text-slate-400">No skills found matching your criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSkills.map(skill => (
              <div key={skill.id} className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 hover:shadow-md transition-all duration-200">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    {getSkillIcon(skill.category, skill.platform)}
                    <h3 className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">{skill.name}</h3>
                  </div>
                  <span className={`w-2 h-2 rounded-full ${getStatusColor(skill.status)}`} />
                </div>

                <div className="text-sm text-slate-500 dark:text-slate-400 mb-3">{skill.description}</div>

                <div className="flex items-center justify-between text-xs mb-3">
                  <div className="flex flex-wrap gap-1">
                    <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300 text-xs">
                      {skill.category}
                    </span>
                    <span className="bg-slate-100 dark:bg-slate-700 px-2 py-1 rounded text-slate-600 dark:text-slate-300 text-xs">
                      Improvement: {(skill.improvementScore * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-600">Tasks: {skill.metrics?.contentCreated || 0}</span>
                    <div className="text-green-600 font-medium">Success: {Math.round(skill.successRate * 100)}%</div>
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => executeSkill(skill.id)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-pink-500 hover:bg-pink-600"
                  >
                    <Play className="w-3 h-3" />
                    Run
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerSelfImprovement(skill.id)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-indigo-500 hover:bg-indigo-600"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Improve
                  </button>
                  <Link
                    href={`/agents/${skill.id}`}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white rounded-lg bg-slate-500 hover:bg-slate-600"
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