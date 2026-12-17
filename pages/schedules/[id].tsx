import { useState, useEffect } from 'react';
import Link from 'next/link';
import { DashboardNav } from '../../components/dashboard-ui';
import {
  Clock,
  ChevronLeft,
  Calendar,
  Video,
  Instagram,
  Youtube,
  TrendingUp,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  Filter,
  Edit,
  Trash2,
  Copy,
  Share2,
  MoreVertical as MoreVerticalIcon
} from 'lucide-react';

interface ScheduleItem {
  id: string;
  day: string;
  time: string;
  platform: 'youtube' | 'instagram' | 'tiktok' | 'cross';
  type: 'short' | 'main-video' | 'reel' | 'post' | 'community';
  title?: string;
  status: 'pending' | 'scheduled' | 'processing' | 'posted' | 'failed' | 'completed';
  agent?: string;
  channel: string;
  viralScore?: number;
  hook?: string;
  createdAt?: string;
}

const PLATFORM_CONFIGS = {
  youtube: { icon: Youtube, color: 'text-red-500', bg: 'bg-red-500' },
  instagram: { icon: Instagram, color: 'text-pink-500', bg: 'bg-pink-500' },
  tiktok: { icon: Video, color: 'text-black', bg: 'bg-black' },
  cross: { icon: Video, color: 'text-blue-500', bg: 'bg-blue-500' }
};

const CONTENT_TYPE_LABELS = {
  'short': 'Short Form Content',
  'main-video': 'Main Video',
  'reel': 'Instagram Reel',
  'post': 'Instagram Post',
  'community': 'Community Post'
};

const STATUS_CONFIG = {
  pending: { label: 'Pending', color: 'bg-slate-500', description: 'Waiting to be scheduled' },
  scheduled: { label: 'Scheduled', color: 'bg-blue-500', description: 'Ready for publication' },
  processing: { label: 'Publishing', color: 'bg-amber-500', description: 'Meta is processing this Reel' },
  posted: { label: 'Posted', color: 'bg-green-500', description: 'Successfully published' },
  completed: { label: 'Completed', color: 'bg-emerald-500', description: 'Post was published and completed' },
  failed: { label: 'Failed', color: 'bg-red-500', description: 'Post failed during publishing' }
};

export default function ScheduleDetailPage() {
  const [router, setRouter] = useState<{ query: { id: string } }>({ query: { id: '' } });
  const [schedule, setSchedule] = useState<ScheduleItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [showActions, setShowActions] = useState(false);

  // Get ID from URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const pathParts = window.location.pathname.split('/');
      const id = pathParts[2]; // /schedules/[id]
      setRouter({ query: { id } });
      fetchSchedule(id);
    }
  }, []);

  const scheduleId = router.query.id;

  useEffect(() => {
    if (scheduleId) {
      fetchSchedule(scheduleId);
    }
  }, [scheduleId]);

  async function fetchSchedule(id: string) {
    setLoading(true);
    try {
      const response = await fetch(`/api/agent-reach/schedule?id=${id}`);
      const data = await response.json();
      setSchedule(data.data || data);
    } catch (error) {
      console.error('Failed to fetch schedule:', error);
    } finally {
      setLoading(false);
    }
  }

  const getStatusColor = (status: string) => STATUS_CONFIG[status as keyof typeof STATUS_CONFIG]?.color || 'bg-slate-500';
  const getStatusLabel = (status: string) => STATUS_CONFIG[status as keyof typeof STATUS_CONFIG]?.label || 'Unknown';
  const getStatusDescription = (status: string) => STATUS_CONFIG[status as keyof typeof STATUS_CONFIG]?.description || '';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-slate-600 dark:text-slate-400">Loading schedule details...</p>
        </div>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
        <div className="text-center p-6">
          <p className="text-slate-500 dark:text-slate-400 mb-4">Schedule not found</p>
          <Link href="/schedules" className="inline-flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600">
            <ChevronLeft className="w-4 h-4" />
            Back to Schedules
          </Link>
        </div>
      </div>
    );
  }

  const PlatformIcon = PLATFORM_CONFIGS[schedule.platform]?.icon || Video;
  const platformConfig = PLATFORM_CONFIGS[schedule.platform];
  const statusConfig = STATUS_CONFIG[schedule.status];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <Link href="/schedules" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {schedule.title || `${schedule.day} Schedule`}
            </h1>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-slate-600 dark:text-slate-400 text-sm">
              <span className="font-medium">{schedule.day}</span> • {schedule.time}
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-3 py-1 text-xs font-medium rounded-full text-white ${statusConfig.color}`}>
                {statusConfig.label}
              </span>
              <button
                type="button"
                aria-expanded={showActions}
                onClick={() => setShowActions(!showActions)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                <MoreVerticalIcon className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>
        </div>
      </header>
      <DashboardNav active="/schedules" />

      {/* Actions Menu */}
      {showActions && (
        <div className="fixed right-4 top-16 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-50 p-2">
          {[
            { icon: Edit, label: 'Edit Schedule', action: 'edit' },
            { icon: Copy, label: 'Duplicate', action: 'duplicate' },
            { icon: Share2, label: 'Share', action: 'share' },
            { icon: Trash2, label: 'Delete', action: 'delete', warning: true }
          ].map(item => (
            <button
              type="button"
              key={item.action}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded transition-colors ${
                item.warning
                  ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Schedule Details */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-blue-500" />
                Schedule Details
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <DetailItem
                  label="Platform"
                  value={schedule.platform}
                  icon={<PlatformIcon className="w-4 h-4" style={{ color: PLATFORM_CONFIGS[schedule.platform].color }} />}
                  badgeColor={platformConfig.bg}
                />
                <DetailItem
                  label="Content Type"
                  value={CONTENT_TYPE_LABELS[schedule.type] || schedule.type}
                />
                <DetailItem
                  label="Channel"
                  value={schedule.channel}
                />
                <DetailItem
                  label="Scheduled Time"
                  value={`${schedule.day}, ${schedule.time}`}
                  icon={<Clock className="w-4 h-4 text-slate-500" />}
                />
                {schedule.viralScore && (
                  <DetailItem
                    label="Viral Score"
                    value={schedule.viralScore.toFixed(1)}
                    icon={<TrendingUp className="w-4 h-4 text-purple-500" />}
                  />
                )}
                <DetailItem
                  label="Created"
                  value={schedule.createdAt ? new Date(schedule.createdAt).toLocaleString() : 'Unknown'}
                  icon={<Calendar className="w-4 h-4 text-slate-500" />}
                />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-blue-500" />
                Status Information
              </h2>
              <div className="rounded-lg p-4 bg-slate-50 dark:bg-slate-900">
                <p className="text-slate-600 dark:text-slate-400 mb-2">{statusConfig.description}</p>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${statusConfig.color}`} />
                  <span className="text-slate-700 dark:text-slate-300 text-sm">
                    Updated: {schedule.createdAt ? new Date(schedule.createdAt).toLocaleString() : 'Unknown'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Actions Panel */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-blue-500" />
                Actions
              </h2>
              <div className="space-y-3">
                <button type="button"
                  disabled={schedule.status === 'scheduled'}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckCircle className="w-4 h-4" />
                  Mark as Posted
                </button>
                <button type="button" className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600">
                  <Edit className="w-4 h-4" />
                  Edit Schedule
                </button>
                <button type="button" className="w-full flex items-center justify-center gap-2 px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                  <RefreshCw className="w-4 h-4" />
                  Refresh Status
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">Quick Stats</h2>
              <div className="grid grid-cols-2 gap-4">
                <StatCard title="Success Rate" value="92%" change="+2.1%" />
                <StatCard title="Avg Engagement" value="4.2%" change="+0.3%" />
                <StatCard title="Views" value="12.5K" change="+15%" />
                <StatCard title="Shares" value="890" change="+8%" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


function DetailItem({ label, value, icon, badgeColor }: {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  badgeColor?: string;
}) {
  return (
    <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
          {icon && <div className="text-slate-400">{icon}</div>}
        </div>
        {badgeColor ? (
          <span className={`px-2 py-1 text-xs font-medium rounded-full text-white ${badgeColor}`}>
            {value}
          </span>
        ) : (
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">{value}</span>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, change }: { title: string; value: string; change: string }) {
  return (
    <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{title}</p>
      <div className="flex items-baseline gap-1">
        <span className="text-lg font-semibold text-slate-900 dark:text-slate-100">{value}</span>
        <TrendingUp className="w-3 h-3 text-green-500" />
        <span className="text-xs text-green-600">{change}</span>
      </div>
    </div>
  );
}
