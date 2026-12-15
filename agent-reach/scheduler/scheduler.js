/**
 * Content Scheduling Module
 * Cron-style job definitions for automated posting
 */

const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MONTH_DAY_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

class Scheduler {
  constructor() {
    this.jobs = new Map();
    this.activeJobs = [];
    this.scheduleCache = new Map();
    this.timezone = 'UTC';
  }

  /**
   * Create a cron-style schedule definition
   */
  createSchedule(expression, options = {}) {
    const schedule = {
      id: options.id || `schedule_${Date.now()}`,
      expression,
      timezone: options.timezone || this.timezone,
      nextRun: null,
      enabled: options.enabled !== false,
      description: options.description || '',
      timezoneOffset: options.timezoneOffset || 0,
      lastRun: null,
      runCount: 0
    };

    schedule.nextRun = this.parseCron(expression);

    return schedule;
  }

  /**
   * Parse cron expression and return next run time
   * Supports: minute hour day month weekday
   * Special chars: * , - /
   */
  parseCron(expression) {
    const parts = expression.trim().split(/\s+/);
    if (parts.length !== 5) {
      throw new Error(`Invalid cron expression: ${expression}`);
    }

    const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;
    const now = new Date();

    // Start with current time
    let nextRun = new Date(now);

    // Parse minute (0-59)
    if (!this.isWildcard(minute) && !isNaN(parseInt(minute))) {
      const mins = this.parseField(minute, 0, 59);
      if (mins.includes(now.getMinutes())) {
        // Do nothing, use current
      } else {
        const nextMinute = mins.find(m => m > now.getMinutes());
        if (nextMinute !== undefined) {
          nextRun.setMinutes(nextMinute);
          nextRun.setHours(now.getHours());
        } else {
          nextRun.setMinutes(mins[0]);
          nextRun.setHours(now.getHours() + 1);
        }
      }
    }

    // Parse hour (0-23)
    if (!this.isWildcard(hour) && !isNaN(parseInt(hour))) {
      const hours = this.parseField(hour, 0, 23);
      if (hours.includes(nextRun.getHours())) {
        // Use already calculated hour
      } else {
        const nextHour = hours.find(h => h > nextRun.getHours());
        if (nextHour !== undefined) {
          nextRun.setHours(nextHour);
        } else {
          nextRun.setHours(hours[0]);
          nextRun.setDate(nextRun.getDate() + 1);
        }
      }
    }

    // Reset minutes for hour-based schedule
    nextRun.setMinutes(0);
    nextRun.setSeconds(0);
    nextRun.setMilliseconds(0);

    return nextRun;
  }

  /**
   * Parse a cron field value
   */
  parseField(field, min, max) {
    if (this.isWildcard(field)) {
      return [...Array(max - min + 1).keys()].map(i => i + min);
    }

    if (field.startsWith('*/')) {
      // Step value
      const step = parseInt(field.substring(2));
      const values = [];
      for (let i = min; i <= max; i += step) {
        values.push(i);
      }
      return values;
    }

    if (field.includes('-')) {
      // Range
      const [start, end] = field.split('-').map(parseInt);
      return [...Array(end - start + 1).keys()].map(i => i + start);
    }

    if (field.includes(',')) {
      // List of values
      return field.split(',').map(v => parseInt(v.trim()));
    }

    return [parseInt(field)];
  }

  isWildcard(field) {
    return field === '*' || field === '?';
  }

  /**
   * Add a job to the scheduler
   */
  addJob(name, job) {
    const jobDefinition = {
      name,
      id: job.id || `${name}_${Date.now()}`,
      schedule: job.schedule || '0 9 * * 1-5', // Default: 9 AM weekdays
      task: job.task,
      handler: job.handler,
      options: job.options || {},
      enabled: job.enabled !== false,
      lastRun: null,
      nextRun: null,
      runCount: 0,
      errorCount: 0,
      timezone: job.timezone || this.timezone,
      retryCount: job.retryCount || 0,
      maxRetries: job.maxRetries || 3,
      overlap: job.overlap || false,
      concurrency: job.concurrency || 1,
      conditions: job.conditions || [],
      onSuccess: job.onSuccess || null,
      onError: job.onError || null,
      description: job.description || ''
    };

    jobDefinition.nextRun = this.calculateNextRun(jobDefinition);
    this.jobs.set(name, jobDefinition);

    if (jobDefinition.enabled) {
      this.activeJobs.push(jobDefinition);
    }

    return jobDefinition;
  }

  /**
   * Calculate next run based on cron expression
   */
  calculateNextRun(job) {
    const now = new Date();
    const cronResult = this.parseCron(job.schedule);

    // Adjust for timezone
    const localTime = new Date(cronResult.getTime() + job.timezoneOffset * 60 * 1000);

    // If already passed, advance to next occurrence
    if (localTime <= now) {
      return this.incrementSchedule(job.schedule, localTime);
    }

    return localTime;
  }

  /**
   * Increment schedule to next occurrence
   */
  incrementSchedule(schedule, current) {
    const parts = schedule.trim().split(/\s+/);
    let [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

    // Try different increment strategies
    let next = new Date(current);

    // Increment by minute
    next.setMinutes(next.getMinutes() + 1);

    // Check if valid in cron terms
    const nextSchedule = `${minute} ${next.getHours()} ${next.getDate()} ${next.getMonth() + 1} ${next.getDay()}`;

    return this.parseCron(nextSchedule);
  }

  /**
   * Remove a job from scheduler
   */
  removeJob(name) {
    const job = this.jobs.get(name);
    if (job) {
      this.jobs.delete(name);
      this.activeJobs = this.activeJobs.filter(j => j.name !== name);
      return true;
    }
    return false;
  }

  /**
   * Enable a job
   */
  enableJob(name) {
    const job = this.jobs.get(name);
    if (job) {
      job.enabled = true;
      job.nextRun = this.calculateNextRun(job);
      if (!this.activeJobs.includes(job)) {
        this.activeJobs.push(job);
      }
      return true;
    }
    return false;
  }

  /**
   * Disable a job
   */
  disableJob(name) {
    const job = this.jobs.get(name);
    if (job) {
      job.enabled = false;
      this.activeJobs = this.activeJobs.filter(j => j.name !== name);
      return true;
    }
    return false;
  }

  /**
   * Get all scheduled jobs due for execution
   */
  getDueJobs(now = new Date()) {
    return this.activeJobs.filter(job => {
      if (!job.nextRun) return false;
      return job.nextRun <= now && job.enabled;
    });
  }

  /**
   * Execute a job
   */
  async executeJob(name, params = {}) {
    const job = this.jobs.get(name);
    if (!job) {
      throw new Error(`Job not found: ${name}`);
    }

    if (!job.enabled) {
      return { status: 'skipped', reason: 'Job disabled' };
    }

    // Check conditions
    const conditionResult = await this.checkConditions(job.conditions, params);
    if (!conditionResult.passed) {
      return { status: 'skipped', reason: conditionResult.reason };
    }

    // Check concurrency
    if (await this.isOverloaded(job)) {
      return { status: 'skipped', reason: 'Concurrency limit reached' };
    }

    try {
      job.runCount++;
      job.lastRun = new Date().toISOString();

      const result = await job.handler(params);

      // Update next run
      job.nextRun = this.calculateNextRun(job);

      // Call success callback
      if (job.onSuccess) {
        await job.onSuccess(result);
      }

      // Reset error count on success
      job.errorCount = 0;

      return { status: 'success', result, jobId: job.id };
    } catch (error) {
      job.errorCount++;
      job.lastRun = new Date().toISOString();

      // Retry logic
      if (job.errorCount <= job.maxRetries && job.retryCount < job.maxRetries) {
        job.retryCount++;
        const retryDelay = job.retryCount * 5 * 60 * 1000; // 5min, 10min, 15min...
        job.nextRun = new Date(Date.now() + retryDelay);

        // Call error callback
        if (job.onError) {
          await job.onError(error);
        }

        return { status: 'retry', error: error.message, retryCount: job.retryCount };
      }

      // Call error callback
      if (job.onError) {
        await job.onError(error);
      }

      return { status: 'failed', error: error.message, jobId: job.id };
    }
  }

  /**
   * Check job conditions
   */
  async checkConditions(conditions, params) {
    if (!conditions || conditions.length === 0) {
      return { passed: true };
    }

    for (const condition of conditions) {
      const result = await this.evaluateCondition(condition, params);
      if (!result.passed) {
        return result;
      }
    }

    return { passed: true };
  }

  /**
   * Evaluate a single condition
   */
  async evaluateCondition(condition, params) {
    const { type, field, operator, value, timeframe } = condition;

    switch (type) {
      case 'time_range':
        return this.checkTimeRange(field, operator, value, params);

      case 'content_type':
        return this.checkContentType(field, operator, value, params);

      case 'channel_status':
        return this.checkChannelStatus(field, operator, value, params);

      case 'analytics_threshold':
        return this.checkAnalyticsThreshold(field, operator, value, timeframe, params);

      case 'custom':
        return this.checkCustomCondition(condition, params);

      default:
        return { passed: true, reason: `Unknown condition type: ${type}` };
    }
  }

  checkTimeRange(field, operator, value, params) {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    switch (operator) {
      case 'within':
        const [start, end] = value.split('-').map(Number);
        if (start <= hour && hour < end) {
          return { passed: true };
        }
        return { passed: false, reason: `Outside time range ${value}` };

      case 'not_within':
        const [nStart, nEnd] = value.split('-').map(Number);
        if (hour >= nStart && hour < nEnd) {
          return { passed: false, reason: `Within excluded time range ${value}` };
        }
        return { passed: true };

      default:
        return { passed: true };
    }
  }

  checkContentType(field, operator, value, params) {
    const contentType = params[field] || 'general';
    const valueArr = Array.isArray(value) ? value : [value];

    switch (operator) {
      case 'equals':
        return valueArr.includes(contentType)
          ? { passed: true }
          : { passed: false, reason: `Content type ${contentType} not in ${valueArr}` };

      case 'not_equals':
        return !valueArr.includes(contentType)
          ? { passed: true }
          : { passed: false, reason: `Content type ${contentType} matches excluded value` };

      case 'includes':
        return valueArr.some(v => contentType.includes(v))
          ? { passed: true }
          : { passed: false, reason: `Content type ${contentType} does not match ${valueArr}` };

      default:
        return { passed: true };
    }
  }

  checkChannelStatus(field, operator, value, params) {
    // Would integrate with channel status API
    const status = params[field] || 'active';

    switch (operator) {
      case 'equals':
        return status === value
          ? { passed: true }
          : { passed: false, reason: `Channel status ${status} !== ${value}` };

      case 'in':
        const valueArr = Array.isArray(value) ? value : [value];
        return valueArr.includes(status)
          ? { passed: true }
          : { passed: false, reason: `Channel status ${status} not in ${valueArr}` };

      default:
        return { passed: true };
    }
  }

  checkAnalyticsThreshold(field, operator, value, timeframe, params) {
    // Would integrate with analytics API
    const metricValue = params[field] || 0;

    switch (operator) {
      case '>=':
        return metricValue >= value
          ? { passed: true }
          : { passed: false, reason: `${field} ${metricValue} < ${value}` };

      case '>':
        return metricValue > value
          ? { passed: true }
          : { passed: false, reason: `${field} ${metricValue} <= ${value}` };

      case '<=':
        return metricValue <= value
          ? { passed: true }
          : { passed: false, reason: `${field} ${metricValue} > ${value}` };

      case '<':
        return metricValue < value
          ? { passed: true }
          : { passed: false, reason: `${field} ${metricValue} >= ${value}` };

      default:
        return { passed: true };
    }
  }

  async checkCustomCondition(condition, params) {
    if (typeof condition.check === 'function') {
      try {
        const result = await condition.check(params);
        return result;
      } catch (error) {
        return { passed: false, reason: `Custom condition error: ${error.message}` };
      }
    }

    return { passed: true };
  }

  async isOverloaded(job) {
    const activeExecutions = job.runCount - job.errorCount;
    const timeWindow = job.concurrency === 'unlimited' ? Infinity : job.concurrency;

    return activeExecutions >= timeWindow;
  }

  /**
   * Create predefined schedule templates
   */
  createTemplate(name, template) {
    const templates = {
      daily_9am: '0 9 * * *',
      daily_12pm: '0 12 * * *',
      daily_3pm: '0 15 * * *',
      daily_6pm: '0 18 * * *',
      weekdays_9am: '0 9 * * 1-5',
      weekdays_12pm: '0 12 * * 1-5',
      weekdays_5pm: '0 17 * * 1-5',
      evenings: '0 19 * * *',
      weekend_morning: '0 10 * * 6,0',
      multiple_daily: '0 9,13,17 * * *',
      every_2_hours: '0 */2 * * *',
      hourly: '0 * * * *',
      daily_videos: '0 12 * * 1-5',
      'weekly monday': '0 10 * * 1',
      'weekly friday': '0 12 * * 5',
      monthly_1st: '0 10 1 * *',
      quarterly: '0 10 1 1,4,7,10 *',
      hourly_with_break: '15,45 * * * *'
    };

    if (templates[name]) {
      return {
        name,
        schedule: templates[name],
        type: 'template',
        templateName: name
      };
    }

    throw new Error(`Unknown schedule template: ${name}`);
  }

  /**
   * Get job statistics
   */
  getStats(name) {
    const job = this.jobs.get(name);
    if (!job) return null;

    const past24h = this.jobs.get(`${name}_history_24h`) || [];

    return {
      jobId: job.id,
      name: job.name,
      enabled: job.enabled,
      nextRun: job.nextRun,
      lastRun: job.lastRun,
      runCount: job.runCount,
      errorCount: job.errorCount,
      successRate: job.runCount > 0 ? ((job.runCount - job.errorCount) / job.runCount * 100) : 0,
      timezone: job.timezone
    };
  }

  /**
   * Pause execution for testing
   */
  pause(durationMs, reason = 'testing') {
    this.paused = true;
    this.pauseReason = reason;
    this.pauseEndsAt = Date.now() + durationMs;

    setTimeout(() => {
      this.paused = false;
      this.pauseReason = null;
      this.pauseEndsAt = null;
    }, durationMs);

    return { paused: true, durationMs, reason };
  }

  /**
   * Resume execution
   */
  resume() {
    this.paused = false;
    this.pauseReason = null;
    this.pauseEndsAt = null;
    return { paused: false };
  }

  /**
   * Get all jobs
   */
  listJobs(options = {}) {
    const jobs = Array.from(this.jobs.values());

    if (options.enabled !== undefined) {
      return jobs.filter(j => j.enabled === options.enabled);
    }

    if (options.status) {
      return jobs.filter(j => j.status === options.status);
    }

    return jobs;
  }

  /**
   * Stop all running jobs
   */
  stopAll() {
    this.activeJobs.forEach(job => {
      job.enabled = false;
    });
    return { stopped: this.activeJobs.length };
  }
}

/**
 * Content Scheduling Manager
 * Higher-level interface for content distribution scheduling
 */
class ContentScheduler extends Scheduler {
  constructor() {
    super();
    this.contentCatalog = new Map();
    this.schedulingRules = new Map();
  }

  /**
   * Schedule content distribution across platforms
   */
  addContent(content) {
    const contentId = content.id || `content_${Date.now()}`;

    const contentEntry = {
      id: contentId,
      ...content,
      scheduledAt: null,
      distributionPlan: [],
      status: 'pending'
    };

    this.contentCatalog.set(contentId, contentEntry);

    return contentEntry;
  }

  /**
   * Schedule distribution based on rules
   */
  async scheduleDistribution(contentId, rules = {}) {
    const content = this.contentCatalog.get(contentId);
    if (!content) {
      throw new Error(`Content not found: ${contentId}`);
    }

    const distributionPlan = [];

    // Platform-specific scheduling
    const platforms = rules.platforms || ['youtube', 'instagram_reels'];
    const baseTime = rules.baseTime || new Date(Date.now() + 60 * 60 * 1000); // 1 hour from now

    for (const platform of platforms) {
      const delayHours = rules.delays?.[platform] || 0;
      const scheduledTime = new Date(baseTime.getTime() + delayHours * 60 * 60 * 1000);

      const distributionTask = {
        id: `dist_${contentId}_${platform}`,
        contentId,
        platform,
        scheduledTime,
        status: 'scheduled',
        priority: rules.priority || 'normal',
        conditions: rules.conditions || [],
        onPublish: rules.onPublish || null,
        onSuccess: rules.onSuccess || null,
        onError: rules.onError || null
      };

      distributionPlan.push(distributionTask);

      // Add job to scheduler
      this.addJob(distributionTask.id, {
        id: distributionTask.id,
        schedule: this.dateToCron(scheduledTime),
        task: async () => {
          return await this.executeDistribution(contentId, platform);
        },
        options: {
          contentId,
          platform,
          priority: distributionTask.priority
        },
        enabled: true,
        description: `Distribute ${content.title || contentId} to ${platform}`,
        conditions: distributionTask.conditions,
        onSuccess: distributionTask.onSuccess,
        onError: distributionTask.onError
      });
    }

    content.distributionPlan = distributionPlan;
    content.scheduledAt = new Date().toISOString();
    content.status = 'scheduled';

    return { content, distributionPlan };
  }

  /**
   * Execute distribution to a platform
   */
  async executeDistribution(contentId, platform) {
    const content = this.contentCatalog.get(contentId);
    if (!content) {
      throw new Error(`Content not found: ${contentId}`);
    }

    // This would integrate with the distribution engines
    console.log(`Distribution: ${contentId} -> ${platform}`);

    return {
      status: 'distributed',
      contentId,
      platform,
      publishedAt: new Date().toISOString()
    };
  }

  /**
   * Convert date to cron expression
   */
  dateToCron(date) {
    const minute = date.getMinutes();
    const hour = date.getHours();
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const dayOfWeek = date.getDay();

    return `${minute} ${hour} ${day} ${month} ${dayOfWeek}`;
  }

  /**
   * Get distribution history
   */
  getDistributionHistory(contentId, days = 30) {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const content = this.contentCatalog.get(contentId);
    if (!content) return [];

    return content.distributionPlan.filter(d => {
      return d.scheduledTime && new Date(d.scheduledTime) >= cutoffDate;
    }).sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));
  }
}

// Export schedule patterns for easy use
const SCHEDULE_PATTERNS = {
  IMMEDIATE: '0 * * * *', // Every minute
  HOURLY: '0 * * * *',
  EVERY_2_HOURS: '0 */2 * * *',
  EVERY_6_HOURS: '0 */6 * * *',
  DAILY_00: '0 0 * * *',
  DAILY_06: '0 6 * * *',
  DAILY_12: '0 12 * * *',
  DAILY_18: '0 18 * * *',
  DAILY_22: '0 22 * * *',
  WEEKDAYS_09: '0 9 * * 1-5',
  WEEKDAYS_17: '0 17 * * 1-5',
  WEEKENDS: '0 10 * * 6,0',
  MONDAYS_10: '0 10 * * 1',
  FRIDAYS_15: '0 15 * * 5',
  MONTHLY_1ST: '0 8 1 * *',
  QUARTERLY: '0 8 1 1,4,7,10 *'
};

module.exports = {
  Scheduler,
  ContentScheduler,
  SCHEDULE_PATTERNS,
  WEEKDAY_NAMES,
  MONTH_DAY_NAMES
};