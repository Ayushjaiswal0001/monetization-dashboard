/**
 * Analytics Collection Module
 * Webhook integration and metrics aggregation
 */

const crypto = require('crypto');

class AnalyticsCollector {
  constructor(options = {}) {
    this.webhooks = new Map();
    this.metricsBuffer = new Map();
    this.eventQueue = [];
    this.batchSize = options.batchSize || 100;
    this.flushInterval = options.flushInterval || 60000; // 1 minute
    this.webhookSecret = options.webhookSecret || process.env.WEBHOOK_SECRET;
    this.retentionDays = options.retentionDays || 90;
    this.alertThresholds = options.alertThresholds || {};
    this.webhookEndpoint = options.webhookEndpoint || '/webhook/analytics';

    // Start auto-flush
    if (this.flushInterval > 0) {
      this.startAutoFlush();
    }
  }

  /**
   * Register a webhook endpoint for a platform
   */
  registerWebhook(platform, webhookUrl, options = {}) {
    const webhook = {
      id: `${platform}_${Date.now()}`,
      platform,
      url: webhookUrl,
      secret: options.secret || this.generateSecret(),
      events: options.events || ['publish', 'engagement', 'insights'],
      active: true,
      createdAt: new Date().toISOString(),
      lastSync: null,
      syncStatus: 'pending'
    };

    this.webhooks.set(platform, webhook);
    return webhook;
  }

  /**
   * Generate a secure webhook secret
   */
  generateSecret(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Validate webhook signature
   */
  validateWebhook(payload, signature, secret) {
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Process incoming webhook event
   */
  async processWebhookEvent(platform, event, payload, options = {}) {
    const eventRecord = {
      id: crypto.randomUUID(),
      platform,
      event,
      payload,
      receivedAt: new Date().toISOString(),
      processed: false,
      processingErrors: []
    };

    try {
      // Validate signature if provided
      if (options.signature && options.secret) {
        const isValid = this.validateWebhook(
          JSON.stringify(payload),
          options.signature,
          options.secret
        );

        if (!isValid) {
          throw new Error('Invalid webhook signature');
        }
      }

      // Parse and normalize event
      const normalized = await this.normalizeEventData(platform, event, payload);
      eventRecord.normalized = normalized;

      // Check for alerts
      const alerts = await this.evaluateAlerts(platform, event, normalized);
      if (alerts.length > 0) {
        eventRecord.alerts = alerts;
        await this.sendAlerts(alerts);
      }

      // Buffer for batch processing
      this.eventQueue.push(eventRecord);

      if (this.eventQueue.length >= this.batchSize) {
        await this.flushEvents();
      }

      eventRecord.processed = true;
    } catch (error) {
      eventRecord.processingErrors.push({
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }

    return eventRecord;
  }

  /**
   * Normalize event data from different platforms
   */
  async normalizeEventData(platform, event, payload) {
    const normalizers = {
      youtube: (event, data) => {
        switch (event.type) {
          case 'publish':
            return {
              platform: 'youtube',
              contentType: event.data?.contentType || 'video',
              contentId: data.video_id || data.id,
              title: data.snippet?.title,
              publishedAt: data.snippet?.published_at || data.published_at,
              channelId: data.channel_id || data.author
            };

          case 'engagement':
            return {
              platform: 'youtube',
              contentType: event.data?.contentType || 'video',
              contentId: data.video_id || data.videoId,
              metrics: {
                views: data.views || data.stats?.view_count,
                likes: data.likes || data.stats?.like_count,
                comments: data.comments || data.stats?.comment_count,
                shares: data.shares || 0,
                watchTime: data.watch_time || 0,
                subscribersGained: data.subscribers_gained || 0
              },
              recordedAt: data.timestamp || data.recorded_at
            };

          case 'insights':
            return {
              platform: 'youtube',
              contentType: 'channel',
              metrics: {
                subscribers: data.subscribers || 0,
                totalViews: data.total_views || 0,
                totalVideos: data.total_videos || 0,
                monthlyViews: data.monthly_views || 0
              },
              recordedAt: data.timestamp || data.recorded_at
            };

          default:
            return { platform: 'youtube', eventType: event.type, data };
        }
      },

      instagram: (event, data) => {
        switch (event.type) {
          case 'publish':
            return {
              platform: 'instagram',
              contentType: event.data?.contentType || 'post',
              contentId: data.id || data.media_id,
              caption: data.caption,
              mediaType: data.media_type,
              publishedAt: data.timestamp,
             permalink: data.permalink,
              businessAccountId: data.business_account?.id
            };

          case 'engagement':
            return {
              platform: 'instagram',
              contentType: event.data?.contentType || 'post',
              contentId: data.id || data.media_id,
              metrics: {
                likes: data.likes || data.like_count || 0,
                comments: data.comments || data.comment_count || 0,
                saves: data.saves || 0,
                shares: data.shares || 0,
                impressions: data.impressions || 0,
                reach: data.reach || 0,
                profileVisits: data.profile_visits || 0,
                websiteClicks: data.website_clicks || 0,
                videoViews: data.video_views || 0,
                reelsPlays: data.reels_plays || data.video_views || 0
              },
              recordedAt: data.timestamp
            };

          case 'story':
            return {
              platform: 'instagram',
              contentType: 'story',
              contentId: data.id,
              metrics: {
                exits: data.exits || 0,
                forwards: data.forwards || 0,
                replies: data.replies || 0,
                closes: data.closes || 0,
                impressions: data.impressions || 0,
                reach: data.reach || 0
              },
              recordedAt: data.timestamp
            };

          default:
            return { platform: 'instagram', eventType: event.type, data };
        }
      },

      bilibili: (event, data) => {
        return {
          platform: 'bilibili',
          contentType: event.data?.contentType || 'video',
          contentId: data.aid || data.videoId,
          title: data.title,
          publishedAt: data.created_at,
          metrics: {
            views: data.view || 0,
            likes: data.like || 0,
            dislikes: data.dislike || 0,
            favorites: data.favorite || 0,
            coins: data.coin || 0,
            shares: data.share || 0,
            comments: data.reply || 0,
            danmaku: data.danmaku || 0
          },
          recordedAt: data.updated_at
        };
      },

      tiktok: (event, data) => {
        return {
          platform: 'tiktok',
          contentType: 'video',
          contentId: data.id || data.video_id,
          title: data.title,
          publishedAt: data.create_time,
          metrics: {
            plays: data.play || data.stats?.plays || 0,
            likes: data.like || data.stats?.likes || 0,
            shares: data.share || data.stats?.shares || 0,
            comments: data.comment || data.stats?.comments || 0,
            favorites: data.favorite || 0,
            followers: data.followers || 0
          },
          recordedAt: data.create_time
        };
      }
    };

    const normalizer = normalizers[platform];
    if (normalizer) {
      return await normalizer({ type: event }, payload);
    }

    return { platform, eventType: event, data: payload };
  }

  /**
   * Evaluate alerts based on thresholds
   */
  async evaluateAlerts(platform, event, normalizedData) {
    const alerts = [];

    // Check engagement thresholds
    if (normalizedData.metrics) {
      for (const [metric, threshold] of Object.entries(this.alertThresholds)) {
        if (normalizedData.metrics[metric] >= threshold) {
          alerts.push({
            type: 'engagement_spike',
            platform,
            metric,
            value: normalizedData.metrics[metric],
            threshold,
            contentId: normalizedData.contentId,
            timestamp: new Date().toISOString()
          });
        }
      }
    }

    // Check for error patterns
    if (event === 'error' || normalizedData.processingErrors?.length > 0) {
      alerts.push({
        type: 'publish_error',
        platform,
        error: normalizedData.processingErrors,
        timestamp: new Date().toISOString()
      });
    }

    return alerts;
  }

  /**
   * Send alerts to configured channels
   */
  async sendAlerts(alerts) {
    for (const alert of alerts) {
      // Send to monitoring dashboard
      this.emit('alert', alert);

      // Could send to Slack, Discord, email, etc.
      console.log(`ALERT: ${alert.type}`, alert);
    }
  }

  /**
   * Flush events to storage
   */
  async flushEvents() {
    if (this.eventQueue.length === 0) return;

    const events = [...this.eventQueue];
    this.eventQueue = [];

    try {
      await this.storeEvents(events);

      // Update webhook sync status
      for (const [platform, webhook] of this.webhooks) {
        webhook.lastSync = new Date().toISOString();
        webhook.syncStatus = 'success';
      }

      this.emit('flush_complete', { count: events.length });
    } catch (error) {
      console.error('Flush error:', error);
      this.eventQueue.unshift(...events); // Put events back

      for (const webhook of this.webhooks.values()) {
        webhook.syncStatus = 'error';
        webhook.lastError = error.message;
      }

      this.emit('flush_error', { error: error.message });
    }
  }

  /**
   * Store events (would integrate with database)
   */
  async storeEvents(events) {
    // In production, this would write to a database
    // For now, buffer in memory
    for (const event of events) {
      const key = `${event.platform}_${event.event}`;
      if (!this.metricsBuffer.has(key)) {
        this.metricsBuffer.set(key, []);
      }
      this.metricsBuffer.get(key).push(event);
    }
  }

  /**
   * Create webhook handler endpoint
   */
  createWebhookHandler(app) {
    const handler = async (req, res) => {
      try {
        const signature = req.headers['x-signature'] || req.headers['X-Signature'];
        const platform = req.headers['x-platform'] || req.body?.platform;

        if (!platform || !this.webhooks.has(platform)) {
          return res.status(400).json({ error: 'Unknown platform' });
        }

        const webhook = this.webhooks.get(platform);
        const payload = JSON.stringify(req.body || req.query);
        const event = req.body?.event || req.body?.type;

        const result = await this.processWebhookEvent(
          platform,
          event,
          req.body || req.query,
          { signature, secret: webhook.secret }
        );

        res.status(200).json({ success: true, eventId: result.id });
      } catch (error) {
        res.status(500).json({ error: error.message });
      }
    };

    // Register endpoint
    app.post(this.webhookEndpoint, handler);
    app.get(this.webhookEndpoint, handler);

    return handler;
  }

  /**
   * Get metrics summary
   */
  async getMetricsSummary(platform, days = 7) {
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    let metrics = {
      platform,
      period: `${days} days`,
      start: cutoffDate.toISOString(),
      end: new Date().toISOString(),
      totalPosts: 0,
      totalEngagement: 0,
      averageEngagement: 0,
      topPerforming: []
    };

    // Aggregate from buffer
    const events = [];
    for (const [key, bufferEvents] of this.metricsBuffer) {
      if (key.startsWith(platform)) {
        events.push(...bufferEvents);
      }
    }

    const filtered = events.filter(e =>
      new Date(e.receivedAt) >= cutoffDate
    );

    metrics.totalPosts = filtered.length;

    if (filtered.length > 0) {
      let totalEngagement = 0;

      for (const event of filtered) {
        if (event.normalized?.metrics) {
          const eventEngagement = Object.values(event.normalized.metrics)
            .reduce((sum, val) => sum + (Number(val) || 0), 0);
          totalEngagement += eventEngagement;
        }
      }

      metrics.totalEngagement = totalEngagement;
      metrics.averageEngagement = totalEngagement / filtered.length;

      // Calculate top performing
      const sorted = [...filtered].sort((a, b) => {
        const aEngagement = a.normalized?.metrics ? Object.values(a.normalized.metrics).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
        const bEngagement = b.normalized?.metrics ? Object.values(b.normalized.metrics).reduce((s, v) => s + (Number(v) || 0), 0) : 0;
        return bEngagement - aEngagement;
      });

      metrics.topPerforming = sorted.slice(0, 5).map(e => ({
        contentId: e.normalized?.contentId,
        engagement: Object.values(e.normalized?.metrics || {}).reduce((s, v) => s + (Number(v) || 0), 0),
        metrics: e.normalized?.metrics
      }));
    }

    return metrics;
  }

  /**
   * Get retention curve for content
   */
  async getRetentionCurve(contentType, platform) {
    // Would calculate based on watch time data
    return {
      contentType,
      platform,
      curve: [
        { time: '1s', retention: 80 },
        { time: '3s', retention: 65 },
        { time: '7s', retention: 50 },
        { time: '15s', retention: 35 },
        { time: '30s', retention: 25 },
        { time: '60s', retention: 20 },
        { time: 'end', retention: 15 }
      ],
      optimalLength: contentType === 'shorts' ? 45 : 180
    };
  }

  /**
   * Get viral content predictions
   */
  async getViralPredictions() {
    const predictions = [];

    // Simple heuristic-based prediction
    for (const [key, events] of this.metricsBuffer) {
      const recentEvents = events.filter(e => {
        const ageHours = (Date.now() - new Date(e.receivedAt).getTime()) / (1000 * 60 * 60);
        return ageHours < 24;
      });

      for (const event of recentEvents) {
        const metrics = event.normalized?.metrics;
        if (!metrics) continue;

        // Calculate viral score
        const totalEngagement = Object.values(metrics).reduce((s, v) => s + (Number(v) || 0), 0);
        const viralScore = Math.min(100, totalEngagement / 100);

        if (viralScore > 50) {
          predictions.push({
            contentId: event.normalized?.contentId,
            platform: event.platform,
            viralScore: Math.round(viralScore),
            metrics,
            confidence: viralScore > 70 ? 'high' : 'medium'
          });
        }
      }
    }

    return predictions.sort((a, b) => b.viralScore - a.viralScore);
  }

  /**
   * Generate analytics report
   */
  async generateReport(options = {}) {
    const {
      platforms = [],
      days = 30,
      type = 'summary'
    } = options;

    const report = {
      generatedAt: new Date().toISOString(),
      period: `${days} days`,
      platforms: {},
      insights: []
    };

    const targetPlatforms = platforms.length > 0 ? platforms : Array.from(this.webhooks.keys());

    for (const platform of targetPlatforms) {
      const summary = await this.getMetricsSummary(platform, days);
      report.platforms[platform] = summary;

      // Add insights
      const insights = this.generatePlatformInsights(summary);
      report.insights.push(...insights);
    }

    return report;
  }

  /**
   * Generate platform-specific insights
   */
  generatePlatformInsights(summary) {
    const insights = [];

    // Engagement insights
    if (summary.averageEngagement > 5000) {
      insights.push({
        type: 'high_engagement',
        message: `High average engagement of ${Math.round(summary.averageEngagement)} on ${summary.platform}`,
        recommendation: 'Continue current posting strategy'
      });
    } else if (summary.averageEngagement < 1000) {
      insights.push({
        type: 'low_engagement',
        message: `Low average engagement of ${Math.round(summary.averageEngagement)} on ${summary.platform}`,
        recommendation: 'Review content quality and posting times'
      });
    }

    // Top performer
    if (summary.topPerforming.length > 0) {
      const top = summary.topPerforming[0];
      insights.push({
        type: 'best_content',
        message: `Top performing content: ${top.contentId} with ${top.engagement} engagement`,
        recommendation: 'Create similar content focusing on these elements'
      });
    }

    return insights;
  }

  /**
   * Stop auto-flush
   */
  stopAutoFlush() {
    this.flushInterval = 0;
  }

  /**
   * Clear buffered data
   */
  clearBuffer() {
    this.metricsBuffer.clear();
    this.eventQueue = [];
  }

  /**
   * Event emitter
   */
  on(event, handler) {
    if (!this._listeners) this._listeners = {};
    if (!this._listeners[event]) this._listeners[event] = [];
    this._listeners[event].push(handler);
  }

  emit(event, data) {
    if (this._listeners && this._listeners[event]) {
      this._listeners[event].forEach(handler => handler(data));
    }
  }
}

/**
 * Webhook signature verification middleware
 */
function createSignatureMiddleware(secret) {
  return (req, res, next) => {
    const signature = req.headers['x-signature'] || req.headers['X-Signature'];

    if (!signature) {
      return res.status(401).json({ error: 'Missing signature' });
    }

    req.webhookSignature = signature;
    req.webhookSecret = secret;
    next();
  };
}

/**
 * Pre-defined alert configurations
 */
const ALERT_CONFIGS = {
  engagement_spike: {
    type: 'engagement_spike',
    thresholds: {
      views: 10000,
      likes: 1000,
      comments: 100,
      saves: 500,
      shares: 300
    },
    cooldown: 3600000 // 1 hour
  },

  follower_growth: {
    type: 'follower_growth',
    thresholds: {
      followers: 100
    },
    cooldown: 86400000 // 24 hours
  },

  publish_failure: {
    type: 'publish_failure',
    threshold: 1,
    cooldown: 60000 // 1 minute
  }
};

module.exports = {
  AnalyticsCollector,
  createSignatureMiddleware,
  ALERT_CONFIGS
};