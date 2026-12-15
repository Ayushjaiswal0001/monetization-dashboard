/**
 * Analytics Collector
 * Webhooks and metrics aggregation for multi-platform content
 */

export interface AnalyticsEvent {
  id: string;
  platform: 'youtube' | 'instagram' | 'tiktok';
  eventType: 'view' | 'like' | 'comment' | 'share' | 'save' | 'follow' | 'upload' | 'delete';
  timestamp: Date;
  data: any;
  processed: boolean;
  signature?: string;
}

export interface WebhookConfig {
  platform: string;
  url: string;
  secret: string;
  active: boolean;
  lastSync?: Date;
}

export interface MetricsSummary {
  platform: string;
  period: string;
  views: number;
  engagements: number;
  followers: number;
  engagementRate: number;
  growth: number;
}

export interface AlertConfig {
  metric: 'views' | 'engagement' | 'growth' | 'demographics';
  thresholds: {
    warning: number;
    critical: number;
  };
  channels: string[];
  active: boolean;
}

export const ALERT_CONFIGS: Record<string, AlertConfig> = {
  views: {
    metric: 'views',
    thresholds: { warning: 100, critical: 10 },
    channels: ['all'],
    active: true
  },
  engagement: {
    metric: 'engagement',
    thresholds: { warning: 0.05, critical: 0.01 },
    channels: ['all'],
    active: true
  },
  growth: {
    metric: 'growth',
    thresholds: { warning: 0.1, critical: 0.01 },
    channels: ['all'],
    active: true
  }
};

export interface AnalyticsConfig {
  batchSize: number;
  flushInterval: number;
  retentionDays: number;
  webhookSecret?: string;
}

export class AnalyticsCollector {
  private events: AnalyticsEvent[] = [];
  public webhooks: Map<string, WebhookConfig> = new Map();
  private config: AnalyticsConfig;

  constructor(config: AnalyticsConfig) {
    this.config = config;
    this.loadWebhooks();
  }

  private loadWebhooks() {
    // Initialize with configured webhooks
    const secret = this.config.webhookSecret;
    if (secret) {
      // In production, load from environment or database
      this.webhooks.set('youtube', {
        platform: 'youtube',
        url: process.env.YOUTUBE_WEBHOOK_URL || '',
        secret,
        active: true
      });
    }
  }

  async processWebhookEvent(
    platform: string,
    eventType: string,
    data: any,
    options?: { signature?: string; secret?: string }
  ): Promise<{ id: string; processed: boolean }> {
    const eventId = `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const event: AnalyticsEvent = {
      id: eventId,
      platform: platform as any,
      eventType: eventType as any,
      timestamp: new Date(),
      data,
      processed: true,
      signature: options?.signature
    };

    this.events.push(event);

    // Batch flush check
    if (this.events.length >= this.config.batchSize) {
      await this.flushEvents();
    }

    return { id: eventId, processed: true };
  }

  async flushEvents(): Promise<void> {
    // In production, batch write to database
    console.log(`Flushing ${this.events.length} events`);
    this.events = [];
  }

  getMetricsSummary(platform: string, days: number = 30): Promise<MetricsSummary> {
    // Return mock metrics - in production, aggregate from database
    return Promise.resolve({
      platform,
      period: `${days} days`,
      views: Math.floor(Math.random() * 1000000),
      engagements: Math.floor(Math.random() * 100000),
      followers: Math.floor(Math.random() * 10000),
      engagementRate: 0.03 + Math.random() * 0.07,
      growth: 0.05 + Math.random() * 0.15
    });
  }

  async getRetentionCurve(platform: string, contentType: string): Promise<any> {
    // Create mock retention curve data
    const points = 100;
    const curve = [];

    for (let i = 0; i <= points; i++) {
      const x = i / points;
      // Simulated retention curve
      curve.push({
        x,
        y: Math.max(0, 1 - 0.3 * x - 0.2 * Math.pow(x - 0.5, 2))
      });
    }

    return { platform, contentType, curve };
  }

  async getViralPredictions(): Promise<any[]> {
    // Return mock viral predictions
    return [
      { videoId: 'vid1', score: 0.85, predictedViews: 50000, factors: ['hook', 'tags'] },
      { videoId: 'vid2', score: 0.72, predictedViews: 30000, factors: ['trending', 'hashtag'] },
      { videoId: 'vid3', score: 0.65, predictedViews: 20000, factors: ['audience', 'time'] }
    ];
  }

  async generateReport(options?: { platforms?: string[]; days?: number }): Promise<any> {
    const days = options?.days || 30;
    const platforms = options?.platforms || ['youtube', 'instagram'];

    const summaries = [];
    for (const platform of platforms) {
      const summary = await this.getMetricsSummary(platform, days);
      summaries.push(summary);
    }

    return {
      period: `${days} days`,
      platforms: summaries.length,
      totalViews: summaries.reduce((sum, s) => sum + s.views, 0),
      totalEngagements: summaries.reduce((sum, s) => sum + s.engagements, 0),
      overallEngagementRate: summaries.reduce((sum, s) => sum + s.engagementRate, 0) / summaries.length,
      summaries
    };
  }

  registerWebhook(platform: string, url: string, options: any = {}): WebhookConfig {
    const config: WebhookConfig = {
      platform,
      url,
      secret: options.secret || this.config.webhookSecret || '',
      active: true
    };

    this.webhooks.set(platform, config);
    return config;
  }

  getWebhook(platform: string): WebhookConfig | undefined {
    return this.webhooks.get(platform);
  }
}