import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardNav } from '../components/dashboard-ui';
import { AlertCircle, ChevronLeft, ExternalLink, RefreshCw, TrendingUp, Youtube } from 'lucide-react';

interface Discovery {
  targetChannelId: string;
  targetChannelName: string;
  videoId: string;
  title: string;
  creatorChannelTitle: string;
  publishedAt: string;
  thumbnailUrl: string | null;
  viewCount: number;
  viewsPerHour: number;
  engagementRate: number | null;
  viralScore: number;
  videoUrl: string;
}

interface DiscoveriesResponse {
  success: boolean;
  count: number;
  discoveries: Discovery[];
  error?: string;
}

const CHANNELS = [
  { id: 'youtube-n5', name: 'Natkhat Toons' },
  { id: 'youtube-academicbiohacker', name: 'Academic Biohacker' },
  { id: 'youtube-nexusnode012', name: 'Nexus Node 012' }
];

export default function TrendsPage() {
  const [channelId, setChannelId] = useState('all');
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const loadDiscoveries = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams({ days: '7', limit: '30' });
      if (channelId !== 'all') params.set('targetChannelId', channelId);
      const response = await fetch(`/api/viral-discoveries?${params.toString()}`, { cache: 'no-store' });
      const result = await response.json() as DiscoveriesResponse;
      if (!response.ok || !result.success) throw new Error(result.error || 'Trend data is unavailable.');
      setDiscoveries(result.discoveries || []);
      setLastUpdated(new Date().toISOString());
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Trend data is unavailable.');
      setDiscoveries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [channelId]);

  useEffect(() => {
    void loadDiscoveries();
    const timer = window.setInterval(() => void loadDiscoveries(true), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadDiscoveries]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Back to dashboard">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <TrendingUp className="w-7 h-7 text-blue-500" />
              YouTube Trends
            </h1>
          </div>
          <p className="mt-2 ml-12 text-sm text-slate-600 dark:text-slate-400">
            Recent public videos ranked by view velocity and engagement. The collector scans every two hours.
          </p>
        </div>
      </header>
      <DashboardNav active="/trends" />

      <main className="max-w-7xl mx-auto px-4 py-6">
        <section className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Channel
            <select
              value={channelId}
              onChange={event => setChannelId(event.target.value)}
              className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="all">All channels</option>
              {CHANNELS.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-3">
            {lastUpdated && <span className="text-xs text-slate-500">Updated {new Date(lastUpdated).toLocaleTimeString()}</span>}
            <button
              type="button"
              onClick={() => void loadDiscoveries(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </section>

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            Loading trend discoveries…
          </div>
        ) : discoveries.length === 0 && !error ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">
            <Youtube className="mx-auto mb-3 h-8 w-8 text-red-500" />
            <p className="font-medium text-slate-800 dark:text-slate-100">No recent discoveries yet</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">New results appear after the next successful two-hour scan.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {discoveries.map(item => (
              <article key={`${item.targetChannelId}-${item.videoId}`} className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
                {item.thumbnailUrl && (
                  <a href={item.videoUrl} target="_blank" rel="noreferrer" aria-label={`Watch ${item.title}`}>
                    <img src={item.thumbnailUrl} alt="" className="aspect-video w-full object-cover" loading="lazy" />
                  </a>
                )}
                <div className="p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">{item.targetChannelName}</span>
                    <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">Score {item.viralScore}</span>
                  </div>
                  <h2 className="line-clamp-2 min-h-12 font-semibold text-slate-900 dark:text-slate-100">{item.title}</h2>
                  <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">by {item.creatorChannelTitle}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span>{item.viewCount.toLocaleString()} views</span>
                    <span>{Math.round(item.viewsPerHour).toLocaleString()} views/hour</span>
                    <span>{item.engagementRate == null ? 'Engagement unavailable' : `${item.engagementRate.toFixed(2)}% engagement`}</span>
                    <span>{new Date(item.publishedAt).toLocaleDateString()}</span>
                  </div>
                  <a href={item.videoUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400">
                    Watch on YouTube <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
