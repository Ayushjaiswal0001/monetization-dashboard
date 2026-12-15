import { useState, useEffect } from 'react';
import React from 'react';
import Link from 'next/link';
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
  MoreVertical
} from 'lucide-react';
import { io } from 'socket.io-client';

interface ScheduleItem {
  id: string;
  day: string;
  time: string;
  platform: 'youtube' | 'instagram' | 'tiktok' | 'cross';
  type: 'short' | 'main-video' | 'reel' | 'post' | 'community';
  title?: string;
  status: 'pending' | 'scheduled' | 'posted' | 'failed' | 'completed';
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
  posted: { label: 'Posted', color: 'bg-green-500' },
  completed: { label: 'Done', color: 'bg-emerald-500' },
  failed: { label: 'Failed', color: 'bg-red-500' }
};

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<'all' | 'youtube' | 'instagram' | 'tiktok' | 'cross'>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'scheduled' | 'posted' | 'completed' | 'failed'>('all');
  const [selectedDay, setSelectedDay] = useState<string>('all');

  useEffect(() => {
    fetchSchedules();
  }, [selectedPlatform, selectedStatus, selectedDay]);

  async function fetchSchedules() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedPlatform !== 'all') params.append('platform', selectedPlatform);
      if (selectedStatus !== 'all') params.append('status', selectedStatus);
      if (selectedDay !== 'all') params.append('day', selectedDay);

      const response = await fetch(`/api/agent-reach/schedule?${params}`);
      const data = await response.json();
      setSchedules(data.data || []);
    } catch (error) {
      console.error('Failed to fetch schedules:', error);
    } finally {
      setLoading(false);
    }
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
      <header className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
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
              Manage content publishing schedules across all channels
            </p>
            <div className="flex items-center gap-2">
              <button className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                <RefreshCw className="w-4 h-4 text-slate-600" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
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
                    <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 dark:text-slate-400 uppercase">Time</th>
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
                          <td className="px-4 py-2">{item.time}</td>
                          <td className="px-4 py-2">
                            <PlatformBadge platform={item.platform} />
                          </td>
                          <td className="px-4 py-2">
                            <TypeBadge type={item.type} />
                          </td>
                          <td className="px-4 py-2">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="px-4 py-2">
                            <Link
                              href={`/schedules/${item.id}`}
                              className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                            >
                              View
                            </Link>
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
          <button className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 text-sm">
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