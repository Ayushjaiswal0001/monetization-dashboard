import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ChevronLeft,
  TrendingUp,
  Users,
  Globe,
  Clock,
  CheckCircle,
  Activity,
  Filter,
  RefreshCw,
  Download,
  Share2
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area
} from 'recharts';

interface AnalyticsData {
  timeframe: string;
  platform: string;
  posts: number;
  views: number;
  engagement: number;
  reach: number;
}

interface ChannelAnalytics {
  channel: string;
  platform: string;
  followers: number;
  growth: number;
  engagement: number;
  views: number;
  revenue: number;
}

const PLATFORM_COLORS = {
  youtube: '#ef4444',
  instagram: '#ec4899',
  tiktok: '#181717',
  cross: '#3b82f6'
};

export default function AnalyticsPage() {
  const [timeframe, setTimeframe] = useState<'day' | 'week' | 'month'>('week');
  const [activeTab, setActiveTab] = useState<'overview' | 'channels' | 'content' | 'roi'>('overview');
  const [data, setData] = useState<{
    overview: AnalyticsData[];
    channels: ChannelAnalytics[];
  }>({ overview: [], channels: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, [timeframe]);

  async function fetchAnalytics() {
    setLoading(true);
    try {
      const response = await fetch(`/api/analytics-dashboard?timeframe=${timeframe}&type=overview`);
      const result = await response.json();
      setData({ overview: result.overview || [], channels: result.channels || [] });
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
    }
  }

  const overviewData = data.overview;
  const channelData = data.channels;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-8 h-8 text-blue-500" />
              Analytics Dashboard
            </h1>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-slate-600 dark:text-slate-400 text-sm">
              Detailed analytics and performance metrics
            </p>
            <div className="flex items-center gap-2">
              <select
                value={timeframe}
                onChange={e => setTimeframe(e.target.value as any)}
                className="px-3 py-1 text-sm border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="day">Last Day</option>
                <option value="week">Last Week</option>
                <option value="month">Last Month</option>
              </select>
              <button className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                <RefreshCw className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="max-w-7xl mx-auto px-4">
        <div className="border-b border-slate-200 dark:border-slate-700 mb-6">
          <nav className="flex space-x-1">
            {[
              { id: 'overview', name: 'Overview', icon: Globe },
              { id: 'channels', name: 'Channels', icon: Users },
              { id: 'content', name: 'Content', icon: Activity },
              { id: 'roi', name: 'ROI', icon: TrendingUp }
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-4 py-2 text-sm border-b-2 transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <LineChart className="w-5 h-5 text-blue-500" />
                Performance Over Time
              </h2>
              {overviewData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={overviewData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="platform" stroke="#6b7280" />
                    <YAxis stroke="#6b7280" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="views"
                      stackId="1"
                      stroke="#ef4444"
                      fill="rgba(239, 68, 68, 0.3)"
                    />
                    <Area
                      type="monotone"
                      dataKey="engagement"
                      stackId="1"
                      stroke="#ec4899"
                      fill="rgba(236, 72, 153, 0.3)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-64 flex items-center justify-center">
                  <p className="text-slate-500 dark:text-slate-400">Loading chart data...</p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <StatCard
                title="Total Views"
                value={channelData.reduce((sum, c) => sum + c.views, 0).toLocaleString()}
                change="+12.5%"
              />
              <StatCard
                title="Engagement"
                value={channelData.reduce((sum, c) => sum + c.engagement, 0).toLocaleString()}
                change="+8.3%"
              />
              <StatCard
                title="Growth"
                value={`${Math.round(channelData.reduce((sum, c) => sum + c.growth, 0) / channelData.length * 100) / 100}%`}
                change={channelData.some(c => c.growth > 0) ? 'Positive' : 'Negative'}
              />
              <StatCard
                title="Revenue"
                value={`$${channelData.reduce((sum, c) => sum + c.revenue, 0).toFixed(2)}`}
                change="+5.2%"
              />
            </div>
          </div>
        )}

        {activeTab === 'channels' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-500" />
                Channel Performance
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {channelData.map(channel => (
                  <ChannelPerformanceCard key={channel.channel} channel={channel} />
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'content' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-500" />
                Content Distribution
              </h2>
              <div className="h-64 flex items-center justify-center mb-4">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={[{ name: 'YouTube', value: 65 }, { name: 'Instagram', value: 35 }]}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      dataKey="value"
                    >
                      {['#ef4444', '#ec4899', '#181717', '#3b82f6'].map((color, index) => (
                        <Cell key={`cell-${index}`} fill={color} />
                      ))}
                    </Pie>
                    <Legend />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'roi' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-green-500" />
                ROI Analysis
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={[
                      { name: 'YouTube', roi: 4.2 },
                      { name: 'Instagram', roi: 2.8 },
                      { name: 'TikTok', roi: 1.5 }
                    ]}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="name" stroke="#6b7280" />
                      <YAxis stroke="#6b7280" />
                      <Tooltip />
                      <Bar dataKey="roi" fill="#22c55e" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">Total Investment</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">$12,500</p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">Return on Ad Spend</p>
                    <p className="text-2xl font-bold text-green-600">3.2x</p>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
                    <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">Net Profit</p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">$37,500</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, change }: { title: string; value: string; change: string }) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{title}</p>
      <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      <div className="flex items-center gap-1 mt-2">
        <TrendingUp className="w-3 h-3 text-green-500" />
        <span className="text-xs text-green-600">{change}</span>
      </div>
    </div>
  );
}

function ChannelPerformanceCard({ channel }: { channel: ChannelAnalytics }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="font-medium text-slate-900 dark:text-slate-100">{channel.channel}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">{channel.platform}</p>
        </div>
        <span className={`px-2 py-1 text-xs rounded-full text-white ${
          channel.growth >= 0 ? 'bg-green-500' : 'bg-red-500'
        }`}>
          {channel.growth > 0 ? '+' : ''}{channel.growth}%
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.followers.toLocaleString()}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Followers</p>
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.engagement.toLocaleString()}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Engagements</p>
        </div>
      </div>
    </div>
  );
}