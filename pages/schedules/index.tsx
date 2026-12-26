import { useState, useEffect, useRef } from 'react';
import React from 'react';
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
  MoreVertical,
  Upload,
  Send,
  FileVideo,
  X
} from 'lucide-react';
import { io } from 'socket.io-client';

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

const CONTENT_TYPES = [
  { id: 'short', name: 'Shorts', icon: Video },
  { id: 'main-video', name: 'Main Video', icon: Youtube },
  { id: 'reel', name: 'Reel', icon: Instagram },
  { id: 'post', name: 'Post', icon: Instagram },
  { id: 'community', name: 'Community', icon: Calendar }
];

const STATUS_CONFIG = {
  pending: { label: 'Pending', color: 'bg-slate-500' },
  scheduled: { label: 'Scheduled', color: 'bg-blue-500' },
  processing: { label: 'Publishing', color: 'bg-amber-500' },
  posted: { label: 'Posted', color: 'bg-green-500' },
  completed: { label: 'Done', color: 'bg-emerald-500' },
  failed: { label: 'Failed', color: 'bg-red-500' }
};

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<'all' | 'youtube' | 'instagram' | 'tiktok' | 'cross'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'scheduled' | 'processing' | 'posted' | 'completed' | 'failed'>('all');
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [adminKey, setAdminKey] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const [draft, setDraft] = useState({
    title: '',
    platform: 'instagram' as ScheduleItem['platform'],
    type: 'reel' as ScheduleItem['type'],
    scheduledAt: '',
    mediaUrl: '',
    caption: '',
    channel: 'clipnest7876'
  });
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [publishingNow, setPublishingNow] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchSchedules();
  }, [selectedPlatform, selectedStatus, selectedDay, adminKey]);

  useEffect(() => {
    setAdminKey(window.sessionStorage.getItem('scheduleAdminKey') || '');
  }, []);

  async function fetchSchedules() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedPlatform !== 'all') params.append('platform', selectedPlatform);
      if (selectedStatus !== 'all') params.append('status', selectedStatus);
      if (selectedDay !== 'all') params.append('day', selectedDay);

      const response = await fetch(`/api/agent-reach/schedule?${params}`, {
        headers: adminKey ? { Authorization: `Bearer ${adminKey}` } : undefined
      });
      const data = await response.json();
      setSchedules(data.data || []);
    } catch (error) {
      console.error('Failed to fetch schedules:', error);
    } finally {
      setLoading(false);
    }
  }

  function setOperatorKey(value: string) {
    setAdminKey(value);
    if (value) window.sessionStorage.setItem('scheduleAdminKey', value);
    else window.sessionStorage.removeItem('scheduleAdminKey');
  }

  async function uploadVideoFile(file: File): Promise<string | null> {
    setUploading(true);
    setUploadProgress(0);
    setSaveError('');
    setSaveMessage('');

    if (!adminKey) {
      setSaveError('Enter the schedule admin key to upload a video. The key is kept only for this browser tab.');
      setUploading(false);
      return null;
    }

    try {
      // Validate file type
      if (!file.type.startsWith('video/mp4') && !file.name.toLowerCase().endsWith('.mp4')) {
        setSaveError('Only MP4 video files are allowed.');
        setUploading(false);
        return null;
      }

      // Validate file size (100 MB)
      const maxSize = 100 * 1024 * 1024;
      if (file.size > maxSize) {
        setSaveError(`File too large. Maximum size is ${maxSize / (1024 * 1024)} MB.`);
        setUploading(false);
        return null;
      }

      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/media/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminKey}`
        },
        body: formData
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Upload failed');
      }

      setSaveMessage('Video uploaded successfully!');
      setUploadProgress(100);
      return result.url;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Upload failed');
      return null;
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 2000);
    }
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      const url = await uploadVideoFile(file);
      if (url) {
        setDraft(prev => ({ ...prev, mediaUrl: url }));
      }
    }
    // Reset the input so the same file can be selected again
    if (event.target) event.target.value = '';
  }

  async function createSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError('');
    setSaveMessage('');
    if (!adminKey) {
      setSaveError('Enter the schedule admin key to create a post. The key is kept only for this browser tab.');
      return;
    }
    if (!draft.scheduledAt || !draft.mediaUrl || !draft.caption.trim()) {
      setSaveError('Choose a time, public video URL, and caption.');
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch('/api/agent-reach/schedule', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title: draft.title,
          platform: draft.platform,
          type: draft.type,
          channel: draft.channel,
          scheduledAt: new Date(draft.scheduledAt).toISOString(),
          mediaUrl: draft.mediaUrl,
          caption: draft.caption
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save this schedule.');
      setSaveMessage(`Scheduled for ${new Date(result.data.scheduledAt).toLocaleString()}.`);
      setDraft(previous => ({ ...previous, title: '', mediaUrl: '', caption: '' }));
      await fetchSchedules();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save this schedule.');
    } finally {
      setIsSaving(false);
    }
  }

  async function runScheduleAction(scheduleId: string, action: 'publish_now' | 'retry') {
    if (!adminKey) {
      setSaveError('Admin key required to use schedule actions.');
      return;
    }

    if (action === 'publish_now') setPublishingNow(scheduleId);
    else setRetrying(scheduleId);
    setSaveError('');
    setSaveMessage('');
    try {
      const response = await fetch(`/api/agent-reach/schedule/${scheduleId}?action=${action}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${adminKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Schedule action failed.');
      setSaveMessage(action === 'retry'
        ? 'Retry queued. The next publisher run will pick this item up.'
        : 'Publish Now applied. The next publisher run will pick this item up.');
      await fetchSchedules();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Schedule action failed.');
    } finally {
      setPublishingNow(null);
      setRetrying(null);
    }
  }

  async function publishNow(scheduleId: string) {
    await runScheduleAction(scheduleId, 'publish_now');
  }

  async function retrySchedule(scheduleId: string) {
    await runScheduleAction(scheduleId, 'retry');
  }

  function isStaleProcessing(item: ScheduleItem): boolean {
    if (item.status !== 'processing' || !item.claimedAt) return false;
    const claimedAt = new Date(item.claimedAt).getTime();
    return Number.isFinite(claimedAt) && Date.now() - claimedAt > 15 * 60 * 1000;
  }

  const filteredSchedules = schedules;

  const getDayOrder = (day: string) => {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    return days.indexOf(day);
  };

  const scheduleByDay: Record<string, ScheduleItem[]> = {};
  filteredSchedules.forEach(schedule => {
    if (!scheduleByDay[schedule.day]) {
      scheduleByDay[schedule.day] = [];
    }
    scheduleByDay[schedule.day].push(schedule);
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <header className="dashboard-header">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center gap-3 mb-3">
            <Link href="/" className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Calendar className="w-8 h-8 text-blue-500" />
              Content Schedule
            </h1>
          </div>
          <div className="flex items-center justify-between">
            <p className="text-slate-600 dark:text-slate-400 text-sm">
              Schedule ready videos; only Instagram Reels are currently auto-published
            </p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void fetchSchedules()} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" aria-label="Refresh schedules">
                <RefreshCw className="w-4 h-4 text-slate-600" />
              </button>
              <button type="button" onClick={() => setShowComposer(value => !value)} className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
                {showComposer ? 'Close' : 'Schedule post'}
              </button>
            </div>
          </div>
        </div>
      </header>
      <DashboardNav active="/schedules" />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        {showComposer && (
          <form onSubmit={createSchedule} className="mb-6 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Schedule a ready video</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Times are entered in your browser timezone and stored as UTC. The video URL must be publicly fetchable by Meta. Other platforms remain queued until their publisher is connected.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="text-sm text-slate-700 dark:text-slate-300">Admin key
                <input type="password" autoComplete="current-password" value={adminKey} onChange={event => setOperatorKey(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" required />
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300">Publish time
                <input type="datetime-local" value={draft.scheduledAt} onChange={event => setDraft({ ...draft, scheduledAt: event.target.value })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" required />
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300">Platform
                <select value={draft.platform} onChange={event => setDraft({ ...draft, platform: event.target.value as ScheduleItem['platform'] })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                  <option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option><option value="cross">Cross-platform</option>
                </select>
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300">Content type
                <select value={draft.type} onChange={event => setDraft({ ...draft, type: event.target.value as ScheduleItem['type'] })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900">
                  {CONTENT_TYPES.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300">Channel
                <input value={draft.channel} onChange={event => setDraft({ ...draft, channel: event.target.value })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" maxLength={120} required />
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300">Title (optional)
                <input value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" maxLength={200} />
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300 md:col-span-2">Public HTTPS video URL
                <input type="url" value={draft.mediaUrl} onChange={event => setDraft({ ...draft, mediaUrl: event.target.value })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" placeholder="https://cdn.example.com/video.mp4" required />
              </label>
              <label className="text-sm text-slate-700 dark:text-slate-300 md:col-span-2">Caption
                <textarea value={draft.caption} onChange={event => setDraft({ ...draft, caption: event.target.value })} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-900" rows={4} maxLength={2200} required />
              </label>
            </div>
            {saveError && <p role="alert" className="mt-3 text-sm text-red-600">{saveError}</p>}
            {saveMessage && <p role="status" className="mt-3 text-sm text-green-600">{saveMessage}</p>}
            {uploading && (
              <div className="mt-3">
                <div className="flex items-center gap-2 text-sm text-blue-600">
                  <Upload className="w-4 h-4 animate-spin" />
                  <span>Uploading video... {uploadProgress}%</span>
                </div>
                <div className="mt-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading || isSaving}
                className="rounded-lg bg-slate-100 dark:bg-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50"
              >
                <Upload className="w-4 h-4 inline mr-1" />
                Upload MP4
              </button>
              <button type="submit" disabled={isSaving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{isSaving ? 'Saving…' : 'Save schedule'}</button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4"
              onChange={handleFileSelect}
              className="hidden"
              id="video-upload-input"
            />
          </form>
        )}

        {/* Filters */}
        <div className="mb-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <span className="text-sm text-slate-600 dark:text-slate-400">Filters:</span>
            </div>

            <select
              value={selectedPlatform}
              onChange={e => setSelectedPlatform(e.target.value as any)}
              className="px-3 py-1 text-sm border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Platforms</option>
              <option value="youtube">YouTube</option>
              <option value="instagram">Instagram</option>
              <option value="tiktok">TikTok</option>
              <option value="cross">Cross-Platform</option>
            </select>

            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value as any)}
              className="px-3 py-1 text-sm border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Status</option>
              <option value="scheduled">Scheduled</option>
              <option value="processing">Publishing</option>
              <option value="pending">Pending</option>
              <option value="posted">Posted</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>

            <select
              value={selectedDay}
              onChange={e => setSelectedDay(e.target.value)}
              className="px-3 py-1 text-sm border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Days</option>
              <option value="Monday">Monday</option>
              <option value="Tuesday">Tuesday</option>
              <option value="Wednesday">Wednesday</option>
              <option value="Thursday">Thursday</option>
              <option value="Friday">Friday</option>
              <option value="Saturday">Saturday</option>
              <option value="Sunday">Sunday</option>
            </select>
          </div>
        </div>

        {/* Weekly Schedule View */}
        <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
          <div className="p-6 border-b border-slate-200 dark:border-slate-700">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-blue-500" />
              Weekly Schedule
            </h2>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="p-6">
                <div className="animate-pulse space-y-4">
                  {[...Array(7)].map((_, i) => (
                    <div key={i} className="h-12 bg-slate-200 dark:bg-slate-700 rounded"></div>
                  ))}
                </div>
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Day</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Time (local for dated posts)</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Platform</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Type</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Status</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(scheduleByDay)
                    .sort((a, b) => getDayOrder(a[0]) - getDayOrder(b[0]))
                    .map(([day, items]) => (
                    <React.Fragment key={day}>
                      <tr className="bg-slate-50 dark:bg-slate-900">
                        <td colSpan={6} className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
                          {day}
                        </td>
                      </tr>
                      {items.map(item => (
                        <tr key={item.id} className="border-b border-slate-200 dark:border-slate-700 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-900">
                          <td className="px-4 py-2 text-sm text-slate-900 dark:text-slate-100"></td>
                          <td className="px-4 py-2">{item.scheduledAt ? new Date(item.scheduledAt).toLocaleString() : `${item.time} UTC`}</td>
                          <td className="px-4 py-2">
                            <PlatformBadge platform={item.platform} />
                          </td>
                          <td className="px-4 py-2">
                            <TypeBadge type={item.type} />
                          </td>
                          <td className="px-4 py-2">
                            <StatusBadge status={item.status} />
                            {item.status === 'failed' && item.lastError && (
                              <p className="mt-1 max-w-[240px] truncate text-xs text-red-600 dark:text-red-400" title={item.lastError}>
                                {item.lastError}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-2">
                              <Link
                                href={`/schedules/${item.id}`}
                                className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                              >
                                View
                              </Link>
                              {(['scheduled', 'pending'].includes(item.status)) && (
                                <button
                                  type="button"
                                  onClick={() => publishNow(item.id)}
                                  disabled={publishingNow === item.id}
                                  className="px-2 py-1 text-xs font-medium text-white bg-green-600 hover:bg-green-700 rounded disabled:opacity-60"
                                >
                                  {publishingNow === item.id ? 'Publishing…' : 'Publish Now'}
                                </button>
                              )}
                              {(item.status === 'failed' || isStaleProcessing(item)) && (
                                <button
                                  type="button"
                                  onClick={() => retrySchedule(item.id)}
                                  disabled={retrying === item.id}
                                  className="px-2 py-1 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded disabled:opacity-60"
                                >
                                  {retrying === item.id ? 'Retrying…' : 'Retry'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Day View Toggle */}
        <div className="mt-6">
          <button type="button" className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm">
            Switch to Day View
          </button>
        </div>
      </div>
    </div>
  );
}

function PlatformBadge({ platform }: { platform: string }) {
  const config = PLATFORM_CONFIGS[platform as keyof typeof PLATFORM_CONFIGS] || PLATFORM_CONFIGS.cross;
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full text-white ${config.bg}`}>
      <Icon className="w-3 h-3" />
      {platform}
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  return (
    <span className="px-2 py-1 text-xs font-medium rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
      {CONTENT_TYPES.find(t => t.id === type)?.name || type}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const config = STATUS_CONFIG[status as keyof typeof STATUS_CONFIG] || STATUS_CONFIG.pending;

  return (
    <span className={`px-2 py-1 text-xs font-medium rounded-full text-white ${config.color}`}>
      {config.label}
    </span>
  );
}
