/**
 * Agent-Reach Job Scheduler
 * Manages content scheduling across YouTube and Instagram platforms
 */

export interface ScheduledJob {
  id: string;
  name: string;
  cron: string;
  nextRun: Date;
  lastRun: Date | null;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  platform: 'youtube' | 'instagram' | 'tiktok' | 'all';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  maxRetries: number;
  retryCount: number;
  metadata: Record<string, any>;
}

export interface JobParams {
  contentType?: 'video' | 'reel' | 'short' | 'post' | 'story' | 'carousel';
  options?: Record<string, any>;
  content?: any;
  platform?: 'youtube' | 'instagram' | 'tiktok';
}

export class Scheduler {
  private jobs: Map<string, ScheduledJob> = new Map();
  private intervals: Map<string, NodeJS.Timeout> = new Map();
  private listeners: Map<string, ((job: ScheduledJob) => void)[]> = new Map();
  onExecuteJob?: (job: ScheduledJob) => Promise<any>;

  constructor() {
    // Initialize with some default jobs for demo
    this.initializeDefaultJobs();
  }

  private initializeDefaultJobs() {
    // Default content schedule
    this.addJob('daily-youtube-short', '0 9 * * 1-5', {
      name: 'Daily YouTube Shorts',
      platform: 'youtube',
      priority: 'normal',
      maxRetries: 3,
      metadata: { contentType: 'short' }
    });

    this.addJob('daily-instagram-reel', '0 10 * * 1-5', {
      name: 'Daily Instagram Reel',
      platform: 'instagram',
      priority: 'normal',
      maxRetries: 3,
      metadata: { contentType: 'reel' }
    });

    this.addJob('weekly-youtube-video', '0 8 * * 1', {
      name: 'Weekly YouTube Video',
      platform: 'youtube',
      priority: 'high',
      maxRetries: 5,
      metadata: { contentType: 'video' }
    });
  }

  addJob(name: string, cron: string, config: Partial<ScheduledJob> & { contentType?: any }): ScheduledJob {
    const id = `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const job: ScheduledJob & { contentType?: any } = {
      id,
      name,
      cron,
      nextRun: new Date(), // Next run time - simplified cron parsing
      lastRun: null,
      status: 'pending',
      platform: config.platform || 'youtube',
      priority: config.priority || 'normal',
      maxRetries: config.maxRetries || 3,
      retryCount: 0,
      metadata: config.metadata || {},
      contentType: config.contentType
    } as any;

    this.jobs.set(id, job);

    // Schedule the job
    const interval = setInterval(() => this.executeJob(id), this.cronToInterval(cron));
    this.intervals.set(id, interval);

    return job;
  }

  removeJob(name: string): boolean {
    const jobId = Array.from(this.jobs.keys()).find(k => this.jobs.get(k)?.name === name);
    if (jobId) {
      const interval = this.intervals.get(jobId);
      if (interval) {
        clearInterval(interval);
        this.intervals.delete(jobId);
      }
      this.jobs.delete(jobId);
      return true;
    }
    return false;
  }

  listJobs(): ScheduledJob[] {
    return Array.from(this.jobs.values());
  }

  getDueJobs(): ScheduledJob[] {
    const now = new Date();
    return Array.from(this.jobs.values())
      .filter(job => job.status !== 'processing' && job.nextRun <= now);
  }

  async executeJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'processing';
    this.notifyListeners(jobId, job);

    try {
      // Emit event for external execution
      await this.onExecuteJob?.(job);
      job.lastRun = new Date();
      job.status = 'completed';
      job.retryCount = 0;
    } catch (error) {
      job.retryCount++;
      if (job.retryCount < job.maxRetries) {
        job.status = 'pending';
      } else {
        job.status = 'failed';
      }
    }

    this.notifyListeners(jobId, job);
  }

  private cronToInterval(cron: string): number {
    // Simplified - for production use a proper cron parser
    return 60000; // Check every minute
  }

  private notifyListeners(jobId: string, job: ScheduledJob) {
    const listeners = this.listeners.get(jobId) || [];
    listeners.forEach(listener => listener(job));
  }

  subscribe(jobId: string, listener: (job: ScheduledJob) => void) {
    if (!this.listeners.has(jobId)) {
      this.listeners.set(jobId, []);
    }
    this.listeners.get(jobId)!.push(listener);
  }
}