import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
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
  Edit,
  RotateCcw,
  Send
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
  scheduledAt?: string;
  mediaUrl?: string;
  caption?: string;
  lastError?: string;
  publishAttempts?: number;
  claimedAt?: string;
  publishedAt?: string;
  publishedMediaId?: string;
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
  processing: { label: 'Publishing', color: 'bg-amber-500', description: 'The publisher is processing this item' },
  posted: { label: 'Posted', color: 'bg-green-500', description: 'Successfully published' },
  completed: { label: 'Completed', color: 'bg-emerald-500', description: 'Post was published and completed' },
  failed: { label: 'Failed', color: 'bg-red-500', description: 'Post failed during publishing' }
};

const EDITABLE_STATUSES = ['pending', 'scheduled', 'failed'];
const STALE_PROCESSING_MS = 15 * 60 * 1000;

function toLocalDateTimeInput(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function ScheduleDetailPage() {
  const router = useRouter();
  const routeId = router.query.id;
  const scheduleId = Array.isArray(routeId) ? routeId[0] : routeId || '';

  const [schedule, setSchedule] = useState<ScheduleItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [adminKey, setAdminKey] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState({ title: '', caption: '', mediaUrl: '', scheduledAt: '' });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAdminKey(window.sessionStorage.getItem('scheduleAdminKey') || '');
    }
  }, []);

  const fetchSchedule = useCallback(async (id: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/agent-reach/schedule?id=${encodeURIComponent(id)}`, {
        headers: adminKey ? { Authorization: `Bearer ${adminKey}` } : undefined
      });
      const data = await response.json();
      const record = data.data || data;
      setSchedule(record);
    } catch (error) {
      console.error('Failed to fetch schedule:', error);
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    if (router.isReady && scheduleId) {
      void fetchSchedule(scheduleId);
    }
  }, [router.isReady, scheduleId, fetchSchedule]);

  function startEditing() {
    if (!schedule) return;
    setActionError('');
    setActionMessage('');
    setEditDraft({
      title: schedule.title || '',
      caption: schedule.caption || '',
      mediaUrl: schedule.mediaUrl || '',
      scheduledAt: toLocalDateTimeInput(schedule.scheduledAt)
    });
    setEditing(true);
  }

  async function runOperatorAction(action: 'retry' | 'publish_now') {
    if (!schedule) return;
    if (!adminKey) {
      setActionError('Enter the schedule admin key on the Schedules page first.');
      return;
    }
    setBusyAction(action);
    setActionError('');
    setActionMessage('');
    try {
      const response = await fetch(
        `/api/agent-reach/schedule/${encodeURIComponent(schedule.id)}?action=${action}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${adminKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({})
        }
      );
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Action failed.');
      setSchedule(result.data);
      setActionMessage(
        action === 'retry'
          ? 'Retry queued. The next publisher run will pick this item up.'
          : 'Publish Now applied. The next publisher run will pick this item up.'
      );
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Action failed.');
    } finally {
      setBusyAction(null);
    }
  }

  async function saveEdits(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!schedule) return;
    if (!adminKey) {
      setActionError('Enter the schedule admin key on the Schedules page first.');
      return;
    }
    const payload: Record<string, string> = {};
    if (editDraft.title !== (schedule.title || '')) payload.title = editDraft.title;
    if (editDraft.caption && editDraft.caption !== (schedule.caption || '')) payload.caption = editDraft.caption;
    if (editDraft.mediaUrl && editDraft.mediaUrl !== (schedule.mediaUrl || '')) payload.mediaUrl = editDraft.mediaUrl;
    if (editDraft.scheduledAt) {
      const nextScheduledAt = new Date(editDraft.scheduledAt).toISOString();
      if (nextScheduledAt !== schedule.scheduledAt) payload.scheduledAt = nextScheduledAt;
    }
    if (Object.keys(payload).length === 0) {
      setActionError('No changes to save.');
      return;
    }

    setBusyAction('edit');
    setActionError('');
    setActionMessage('');
    try {
      const response = await fetch(`/api/agent-reach/schedule/${encodeURIComponent(schedule.id)}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${adminKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save changes.');
      setSchedule(result.data);
      setEditing(false);
      setActionMessage('Schedule updated.');
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not save changes.');
    } finally {
      setBusyAction(null);
    }
  }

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

  const claimedAtMs = schedule.claimedAt ? new Date(schedule.claimedAt).getTime() : null;
  const isStaleProcessing = schedule.status === 'processing' &&
    claimedAtMs !== null && Number.isFinite(claimedAtMs) &&
    Date.now() - claimedAtMs > STALE_PROCESSING_MS;
  const canRetry = schedule.status === 'failed' || isStaleProcessing;
  const canPublishNow = ['pending', 'scheduled', 'failed'].includes(schedule.status);
  const canEdit = EDITABLE_STATUSES.includes(schedule.status);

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
            </div>
          </div>
        </div>
      </header>
      <DashboardNav active="/schedules" />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {actionError && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {actionError}
          </div>
        )}
        {actionMessage && (
          <div role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            {actionMessage}
          </div>
        )}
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
                  icon={<PlatformIcon className="w-4 h-4" style={{ color: platformConfig.color }} />}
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
                  value={schedule.scheduledAt ? new Date(schedule.scheduledAt).toLocaleString() : `${schedule.day}, ${schedule.time}`}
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
              <div className="rounded-lg p-4 bg-slate-50 dark:bg-slate-900 space-y-3">
                <p className="text-slate-600 dark:text-slate-400">{statusConfig.description}</p>
                {schedule.lastError && (
                  <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 break-words dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                    <span className="font-medium">Last error: </span>
                    {schedule.lastError}
                  </div>
                )}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Publish attempts</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">{schedule.publishAttempts ?? 0}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Claimed at</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {schedule.claimedAt ? new Date(schedule.claimedAt).toLocaleString() : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Published at</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {schedule.publishedAt ? new Date(schedule.publishedAt).toLocaleString() : 'Not yet'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Published media ID</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100 break-all">
                      {schedule.publishedMediaId || '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500 dark:text-slate-400">Created</dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {schedule.createdAt ? new Date(schedule.createdAt).toLocaleString() : 'Unknown'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {editing && (
              <form onSubmit={saveEdits} className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700 space-y-4">
                <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Edit Schedule</h2>
                <label className="block text-sm text-slate-700 dark:text-slate-300">Title
                  <input
                    value={editDraft.title}
                    onChange={event => setEditDraft({ ...editDraft, title: event.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                    maxLength={200}
                  />
                </label>
                <label className="block text-sm text-slate-700 dark:text-slate-300">Public HTTPS video URL
                  <input
                    value={editDraft.mediaUrl}
                    onChange={event => setEditDraft({ ...editDraft, mediaUrl: event.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                    placeholder="https://cdn.example.com/video.mp4"
                  />
                </label>
                <label className="block text-sm text-slate-700 dark:text-slate-300">Caption
                  <textarea
                    value={editDraft.caption}
                    onChange={event => setEditDraft({ ...editDraft, caption: event.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                    rows={4}
                    maxLength={2200}
                  />
                </label>
                <label className="block text-sm text-slate-700 dark:text-slate-300">Publish time (browser timezone)
                  <input
                    type="datetime-local"
                    value={editDraft.scheduledAt}
                    onChange={event => setEditDraft({ ...editDraft, scheduledAt: event.target.value })}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900"
                  />
                </label>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 dark:border-slate-600 dark:text-slate-300">
                    Cancel
                  </button>
                  <button type="submit" disabled={busyAction === 'edit'} className="px-4 py-2 rounded-lg bg-blue-600 text-sm text-white disabled:opacity-60">
                    {busyAction === 'edit' ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Actions Panel */}
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-blue-500" />
                Actions
              </h2>
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void runOperatorAction('retry')}
                  disabled={!canRetry || Boolean(busyAction)}
                  title={canRetry
                    ? 'Return this item to the queue so the publisher tries again'
                    : 'Retry is available for failed items or items stuck in Publishing for over 15 minutes'}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-4 h-4" />
                  {busyAction === 'retry' ? 'Queuing retry…' : 'Retry / Republish'}
                </button>
                <button
                  type="button"
                  onClick={() => void runOperatorAction('publish_now')}
                  disabled={!canPublishNow || Boolean(busyAction)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {busyAction === 'publish_now' ? 'Scheduling…' : 'Publish Now'}
                </button>
                <button
                  type="button"
                  onClick={startEditing}
                  disabled={!canEdit}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Edit className="w-4 h-4" />
                  Edit Schedule
                </button>
                <button
                  type="button"
                  onClick={() => void fetchSchedule(schedule.id)}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700"
                >
                  <RefreshCw className="w-4 h-4" />
                  Refresh Status
                </button>
                {!adminKey && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Operator actions need the schedule admin key. Set it on the Schedules page.
                  </p>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 rounded-lg p-6 border border-slate-200 dark:border-slate-700">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 mb-4">Publish Details</h2>
              <div className="grid grid-cols-2 gap-4">
                <StatCard title="Attempts" value={String(schedule.publishAttempts ?? 0)} />
                <StatCard
                  title="Published"
                  value={schedule.publishedAt ? new Date(schedule.publishedAt).toLocaleDateString() : 'Not yet'}
                />
                <StatCard title="Claimed" value={schedule.claimedAt ? new Date(schedule.claimedAt).toLocaleTimeString() : '—'} />
                <StatCard title="Media ID" value={schedule.publishedMediaId ? `${schedule.publishedMediaId.slice(0, 12)}…` : '—'} />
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

function StatCard({ title, value }: { title: string; value: string }) {
  return (
    <div className="p-4 bg-slate-50 dark:bg-slate-900 rounded-lg">
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{title}</p>
      <span className="text-base font-semibold text-slate-900 dark:text-slate-100 break-all">{value}</span>
    </div>
  );
}
