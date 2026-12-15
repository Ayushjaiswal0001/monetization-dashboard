/**
 * Agent-Reach Analytics API Routes
 * Webhook integration and metrics aggregation
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { AnalyticsCollector, ALERT_CONFIGS } from '../../../agent-reach/analytics/analytics_collector';

let collector: AnalyticsCollector | null = null;

function getCollector(): AnalyticsCollector {
  if (!collector) {
    collector = new AnalyticsCollector({
      batchSize: parseInt(process.env.ANALYTICS_BATCH_SIZE || '100'),
      flushInterval: parseInt(process.env.ANALYTICS_FLUSH_INTERVAL || '60000'),
      retentionDays: parseInt(process.env.ANALYTICS_RETENTION_DAYS || '90'),
      webhookSecret: process.env.WEBHOOK_SECRET
    });
  }
  return collector;
}

async function authenticate(req: NextApiRequest): Promise<boolean> {
  const authHeader = req.headers.authorization;
  const apiKey = process.env.AGENT_REACH_API_KEY;

  if (!apiKey) {
    return true; // Allow in dev
  }

  return authHeader === `Bearer ${apiKey}`;
}

export default async function analyticsHandler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const auth = await authenticate(req);
    if (!auth) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { method } = req;

    switch (method) {
      case 'POST':
        return handlePost(req, res);
      case 'GET':
        return handleGet(req, res);
      case 'PUT':
        return handlePut(req, res);
      default:
        res.setHeader('Allow', ['GET', 'POST', 'PUT']);
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Analytics API error:', error);
    return res.status(500).json({ error: 'Internal Server Error', details: error instanceof Error ? error.message : String(error) });
  }
}

async function handlePost(req: NextApiRequest, res: NextApiResponse) {
  const { platform, eventType, data, signature } = req.body;

  if (!platform || !eventType) {
    return res.status(400).json({ error: 'Missing required fields', required: ['platform', 'eventType'] });
  }

  const collectorInstance = getCollector();
  const webhook = collectorInstance.webhooks.get(platform);

  const result = await collectorInstance.processWebhookEvent(
    platform,
    eventType,
    data,
    {
      signature: signature || req.headers['x-signature'],
      secret: webhook?.secret
    }
  );

  return res.status(200).json({
    success: true,
    eventId: result.id,
    processed: result.processed
  });
}

async function handleGet(req: NextApiRequest, res: NextApiResponse) {
  const { platform, days = 30, type = 'summary' } = req.query;

  const collectorInstance = getCollector();

  let response: any;

  switch (type) {
    case 'summary':
      const summary = await collectorInstance.getMetricsSummary(
        platform as string || 'all',
        parseInt(days as string)
      );
      response = { success: true, data: summary };
      break;

    case 'retention':
      const retention = await collectorInstance.getRetentionCurve(
        platform as string || 'youtube',
        'video'
      );
      response = { success: true, data: retention };
      break;

    case 'predictions':
      const predictions = await collectorInstance.getViralPredictions();
      response = { success: true, data: predictions };
      break;

    case 'report':
      const report = await collectorInstance.generateReport({
        platforms: platform ? [platform as string] : undefined,
        days: parseInt(days as string)
      });
      response = { success: true, data: report };
      break;

    default:
      response = { success: true, alertConfigs: ALERT_CONFIGS };
  }

  return res.status(200).json(response);
}

async function handlePut(req: NextApiRequest, res: NextApiResponse) {
  const { action, platform, config } = req.body;

  const collectorInstance = getCollector();

  switch (action) {
    case 'register_webhook':
      if (!platform) {
        return res.status(400).json({ error: 'Platform required for webhook registration' });
      }
      const webhook = collectorInstance.registerWebhook(platform, config.url, config.options || {});
      return res.status(200).json({ success: true, webhook });

    case 'set_threshold':
      if (!platform || !config) {
        return res.status(400).json({ error: 'Platform and config required' });
      }
      // Update alert thresholds (would need to persist)
      const alertConfig = ALERT_CONFIGS[config.metric];
      if (alertConfig) {
        Object.assign(alertConfig.thresholds, config.thresholds);
      }
      return res.status(200).json({ success: true, message: 'Threshold updated' });

    case 'flush':
      await collectorInstance.flushEvents();
      return res.status(200).json({ success: true, message: 'Events flushed' });

    default:
      return res.status(400).json({ error: `Unknown action: ${action}` });
  }
}

// Export collector for use in other modules
export { getCollector };