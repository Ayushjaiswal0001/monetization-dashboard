/**
 * Content Scheduling API
 * Manages content publishing schedules for YouTube/Instagram/TikTok
 */

import { NextApiRequest, NextApiResponse } from 'next';

interface ScheduledContent {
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

// In-memory store - in production, use a database
const schedules: ScheduledContent[] = [
  // Monday content for NatkhatToons
  ...Array(7).fill(null).map((_, i): ScheduledContent => ({
    id: `mon-${i}-yt`,
    day: 'Monday',
    time: `${10 + i * 2}:00`,
    platform: 'youtube',
    type: i === 0 ? 'main-video' : 'short',
    title: i === 0 ? 'Main Video Monday' : `Quick Tip ${i}`,
    status: 'scheduled',
    channel: 'NatkhatToons-n5',
    viralScore: 75 + i * 3,
    createdAt: new Date().toISOString()
  })),
  // Tuesday content
  ...Array(7).fill(null).map((_, i): ScheduledContent => ({
    id: `tue-${i}-yt`,
    day: 'Tuesday',
    time: `${11 + i * 2}:00`,
    platform: 'youtube',
    type: 'short',
    title: `Tuesday Tip ${i + 1}`,
    status: 'pending',
    channel: 'NatkhatToons-n5',
    viralScore: 70 + i * 2,
    createdAt: new Date().toISOString()
  })),
  // Wednesday content
  ...Array(7).fill(null).map((_, i): ScheduledContent => ({
    id: `wed-${i}-yt`,
    day: 'Wednesday',
    time: `${12 + i * 2}:00`,
    platform: 'youtube',
    type: i === 0 ? 'main-video' : 'short',
    title: i === 0 ? 'Midweek Deep Dive' : `Wednesday Wrap ${i}`,
    status: 'scheduled',
    channel: 'NatkhatToons-n5',
    viralScore: 80 + i * 2,
    createdAt: new Date().toISOString()
  })),
  // Instagram content for clipnest7876
  ...Array(5).fill(null).map((_, i): ScheduledContent => ({
    id: `inst-${i}`,
    day: i === 0 ? 'Monday' : i < 2 ? 'Wednesday' : i < 4 ? 'Friday' : 'Saturday',
    time: `${14 + i}:00`,
    platform: 'instagram',
    type: i % 2 === 0 ? 'reel' : 'post',
    title: `IG Content ${i + 1}`,
    status: 'scheduled',
    channel: 'clipnest7876',
    viralScore: 65 + i * 4,
    createdAt: new Date().toISOString()
  }))
];

// Weekdays for scheduling
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Generate content for a specific day
function generateDaySchedule(day: string, platform: string): ScheduledContent[] {
  const dayIndex = WEEKDAYS.indexOf(day);
  if (dayIndex === -1) return [];

  const times = ['09:00', '12:00', '15:00', '18:00', '21:00'];
  const types: Array<'short' | 'main-video' | 'reel' | 'post' | 'community'> =
    day === 'Sunday' ? ['community', 'short', 'short'] :
    day === 'Wednesday' ? ['short', 'main-video', 'short'] :
    ['short', 'short', 'short'];

  return times.map((time, i) => ({
    id: `${day.toLowerCase()}-${i}-${platform}`,
    day,
    time,
    platform: platform as 'youtube' | 'instagram' | 'tiktok' | 'cross',
    type: types[i],
    title: `${day} ${time} ${types[i]}`,
    status: 'pending',
    channel: platform === 'youtube' ? 'NatkhatToons-n5' : 'clipnest7876',
    viralScore: 70 + Math.random() * 30,
    createdAt: new Date().toISOString()
  }));
}

export default async function scheduleHandler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const authHeader = req.headers.authorization;
    const apiKey = process.env.AGENT_REACH_API_KEY;

    // Schedule data is read-only here; require auth for every mutation.
    if (req.method !== 'GET' && apiKey && authHeader !== `Bearer ${apiKey}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { method } = req;

    switch (method) {
      case 'GET':
        return handleGet(req, res);
      case 'POST':
        return handlePost(req, res);
      case 'PUT':
        return handlePut(req, res);
      case 'DELETE':
        return handleDelete(req, res);
      default:
        res.setHeader('Allow', ['GET', 'POST', 'PUT', 'DELETE']);
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Schedule API error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      details: error instanceof Error ? error.message : String(error)
    });
  }
}

async function handleGet(req: NextApiRequest, res: NextApiResponse) {
  const { id, day, platform, status, type } = req.query;

  // Filter by ID
  if (id && typeof id === 'string') {
    const schedule = schedules.find(s => s.id === id);
    if (!schedule) {
      return res.status(404).json({ error: 'Schedule not found' });
    }
    return res.status(200).json({ success: true, data: schedule });
  }

  // Filter schedules
  let filtered = [...schedules];

  if (day && typeof day === 'string') {
    filtered = filtered.filter(s => s.day === day);
  }

  if (platform && typeof platform === 'string') {
    filtered = filtered.filter(s => s.platform === platform);
  }

  if (status && typeof status === 'string') {
    filtered = filtered.filter(s => s.status === status);
  }

  if (type && typeof type === 'string') {
    filtered = filtered.filter(s => s.type === type);
  }

  return res.status(200).json({
    success: true,
    data: filtered,
    count: filtered.length
  });
}

async function handlePost(req: NextApiRequest, res: NextApiResponse) {
  const { day, time, platform, type, title, channel } = req.body;

  if (!day || !time || !platform || !type) {
    return res.status(400).json({
      error: 'Missing required fields',
      required: ['day', 'time', 'platform', 'type']
    });
  }

  const newSchedule: ScheduledContent = {
    id: `schedule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    day,
    time,
    platform,
    type,
    title: title || `${day} ${time}`,
    status: 'pending',
    channel: channel || 'default',
    viralScore: 70 + Math.random() * 30,
    createdAt: new Date().toISOString()
  };

  schedules.push(newSchedule);

  return res.status(201).json({
    success: true,
    data: newSchedule
  });
}

async function handlePut(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Schedule ID required' });
  }

  const scheduleIndex = schedules.findIndex(s => s.id === id);
  if (scheduleIndex < 0) {
    return res.status(404).json({ error: 'Schedule not found' });
  }

  const { status, title, time, type } = req.body;
  const existingSchedule = schedules[scheduleIndex];

  if (status) existingSchedule.status = status;
  if (title) existingSchedule.title = title;
  if (time) existingSchedule.time = time;
  if (type) existingSchedule.type = type;

  return res.status(200).json({
    success: true,
    data: existingSchedule
  });
}

async function handleDelete(req: NextApiRequest, res: NextApiResponse) {
  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    return res.status(400).json({ error: 'Schedule ID required' });
  }

  const scheduleIndex = schedules.findIndex(s => s.id === id);
  if (scheduleIndex < 0) {
    return res.status(404).json({ error: 'Schedule not found' });
  }

  const removedSchedule = schedules.splice(scheduleIndex, 1)[0];

  return res.status(200).json({
    success: true,
    message: `Schedule ${id} removed`,
    data: removedSchedule
  });
}
