/**
 * Analytics Webhook Endpoint
 * Receives real-time notifications from content platforms
 *
 * Usage: Configure your platforms to POST to this endpoint
 * For local dev: Use ngrok or similar to expose localhost
 */

import { NextApiRequest, NextApiResponse } from 'next';

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'secret';
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface WebhookPayload {
  event: string;
  platform: 'youtube' | 'instagram' | 'tiktok' | 'all';
  channel: string;
  data: any;
  timestamp: string;
  signature?: string;
}

export default async function webhookHandler(req: NextApiRequest, res: NextApiResponse) {
  // Only allow POST
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const payload: WebhookPayload = req.body;

  // Require a valid HMAC signature. Unsigned or mismatched requests are rejected
  // so anonymous callers cannot inject analytics events or trigger alerts.
  if (!process.env.WEBHOOK_SECRET) {
    return res.status(503).json({ error: 'Webhook secret is not configured' });
  }

  const crypto = await import('crypto');
  const { signature, ...unsignedPayload } = req.body || {};
  const expectedSignature = crypto
    .createHmac('sha256', WEBHOOK_SECRET)
    .update(JSON.stringify(unsignedPayload))
    .digest('hex');

  if (typeof signature !== 'string' || signature !== expectedSignature) {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  // Process webhook
  try {
    console.log(`[Webhook] Received ${payload.event} from ${payload.platform} for ${payload.channel}`);

    // Store event
    const eventRecord = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...payload,
      receivedAt: new Date().toISOString()
    };

    // Forward to analytics collector
    await fetchAnalyticsData(payload);

    // Trigger alerts if needed
    await checkThresholds(payload);

    return res.status(200).json({
      success: true,
      eventId: eventRecord.id,
      message: 'Webhook processed successfully'
    });
  } catch (error) {
    console.error('[Webhook] Error processing:', error);
    return res.status(500).json({
      error: 'Processing failed',
      details: error instanceof Error ? error.message : String(error)
    });
  }
}

async function fetchAnalyticsData(payload: WebhookPayload) {
  // Fetch detailed analytics from the platform API
  // This would typically call YouTube/Instagram APIs
  console.log(`[Analytics] Fetching data for ${payload.channel}`);

  // In production, this would make actual API calls
  // For now, just log the event
}

async function checkThresholds(payload: WebhookPayload) {
  // Check if metrics cross alert thresholds
  const { platform, channel, data } = payload;

  // Example: Check subscriber/follower thresholds
  if (platform === 'youtube' && data.subscribers) {
    if (data.subscribers >= 100) {
      console.log(`[Alert] 🎉 ${channel} reached 100 subscribers!`);
      // Send notification (email, Slack, etc.)
      await sendNotification('success', `${channel} has reached 100+ subscribers!`);
    }
  }

  if (platform === 'instagram' && data.followers) {
    if (data.followers >= 100) {
      console.log(`[Alert] 🎉 ${channel} reached 100+ followers!`);
      await sendNotification('success', `${channel} has reached 100+ followers!`);
    }
  }
}

async function sendNotification(type: 'success' | 'warning' | 'error', message: string) {
  // In production, connect to Slack/Discord/email
  console.log(`[${type.toUpperCase()}] ${message}`);

  // Example Slack webhook:
  // await fetch(process.env.SLACK_WEBHOOK_URL, {
  //   method: 'POST',
  //   body: JSON.stringify({ text: message })
  // });
}