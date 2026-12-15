import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  ChevronLeft,
  TrendingUp,
  Users,
  Globe,
  Activity,
  RefreshCw,
} from 'lucide-react';
import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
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
  followers: number | null;
  growth: number | null;
  engagement: number | null;
  views: number | null;
  videoCount: number | null;
  revenue: number | null;
  dataSource: 'youtube-data-api' | 'unavailable';
  updatedAt: string | null;
}

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'channels' | 'content' | 'roi'>('overview');
  const [data, setData] = useState<{
    overview: AnalyticsData[];
    channels: ChannelAnalytics[];
  }>({ overview: [], channels: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  async function fetchAnalytics() {
    setLoading(true);
    try {
      const response = await fetch('/api/analytics-dashboard');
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
              Current YouTube totals refresh every 5 minutes. Historical, engagement, and revenue data need analytics account access.
            </p>
            <div className="flex items-center gap-2">
              <button onClick={fetchAnalytics} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Refresh analytics">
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
                <Activity className="w-5 h-5 text-blue-500" />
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
                  <p className="px-6 text-center text-slate-500 dark:text-slate-400">
                    {loading ? 'Loading current channel totals…' : 'Historical views and engagement are not connected. Current lifetime channel totals are shown below.'}
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <StatCard title="Lifetime YouTube views" value={formatTotal(channelData, 'views')} note="Public channel total" />
              <StatCard title="Engagement" value="Unavailable" note="YouTube Analytics access required" />
              <StatCard title="Subscriber growth" value="Unavailable" note="Historical snapshots not stored" />
              <StatCard title="Revenue" value="Unavailable" note="Monetization data is private" />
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
              <p className="py-16 text-center text-slate-500 dark:text-slate-400">No publishing history is connected, so platform distribution is unavailable.</p>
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
              <p className="py-16 text-center text-slate-500 dark:text-slate-400">ROI is unavailable until real costs and YouTube monetization revenue are connected.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, note }: { title: string; value: string; note: string }) {
  return (
    <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{title}</p>
      <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{value}</p>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{note}</p>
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
        <span className="px-2 py-1 text-xs rounded-full bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
          {channel.dataSource === 'youtube-data-api' ? 'Live public stats' : 'Unavailable'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-center">
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.followers?.toLocaleString() ?? '—'}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{channel.platform === 'youtube' ? 'Subscribers' : 'Followers'}</p>
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.views?.toLocaleString() ?? '—'}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Lifetime views</p>
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">{channel.videoCount?.toLocaleString() ?? '—'}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Videos</p>
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">Unavailable</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Growth / revenue</p>
        </div>
      </div>
    </div>
  );
}

function formatTotal(channels: ChannelAnalytics[], field: 'views'): string {
  const values = channels.map(channel => channel[field]).filter((value): value is number => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0).toLocaleString() : 'Unavailable';
}
