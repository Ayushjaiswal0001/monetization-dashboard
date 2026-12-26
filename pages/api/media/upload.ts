/**
 * Media upload endpoint for video files
 * Accepts .mp4 files up to 100MB and uploads to Vercel Blob storage
 * Returns the public HTTPS URL for scheduling
 */

import { NextApiRequest, NextApiResponse } from 'next';
import { put } from '@vercel/blob';
import { getR2Config, isPlaceholderConfig, uploadBufferToR2 } from '../../../lib/r2-storage';

export const config = {
  api: {
    bodyParser: false,
  },
};

interface UploadResponse {
  success: boolean;
  url?: string;
  error?: string;
  details?: string;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse<UploadResponse>) {
  // Only allow POST
  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  // Check API key authentication
  const apiKey = process.env.AGENT_REACH_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ success: false, error: 'Media upload is disabled (no AGENT_REACH_API_KEY)' });
  }
  if (req.headers.authorization !== `Bearer ${apiKey}`) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const storageProvider = (process.env.STORAGE_PROVIDER || 'blob').toLowerCase();
  if (storageProvider === 'r2' && isPlaceholderConfig(getR2Config())) {
    return res.status(503).json({ success: false, error: 'R2 storage is not configured' });
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (storageProvider !== 'r2' && !blobToken) {
    return res.status(503).json({ success: false, error: 'Vercel Blob storage not configured' });
  }

  try {
    // Parse multipart form data
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      return res.status(400).json({ success: false, error: 'Content-Type must be multipart/form-data' });
    }

    // Use a simple multipart parser
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);

    // Parse boundary
    const boundaryMatch = contentType.match(/boundary=(.+)$/);
    if (!boundaryMatch) {
      return res.status(400).json({ success: false, error: 'Missing boundary in Content-Type' });
    }
    const boundary = boundaryMatch[1];
    const parts = body.toString('binary').split(`--${boundary}`);

    let fileBuffer: Buffer | null = null;
    let fileName = '';
    let contentTypeHeader = '';

    for (const part of parts) {
      if (part.includes('name="file"') || part.includes("name='file'")) {
        // Extract filename
        const filenameMatch = part.match(/filename="([^"]+)"/) || part.match(/filename='([^']+)'/);
        if (filenameMatch) {
          fileName = filenameMatch[1];
        }

        // Extract content type
        const ctMatch = part.match(/Content-Type:\s*([^\r\n]+)/i);
        if (ctMatch) {
          contentTypeHeader = ctMatch[1].trim();
        }

        // Extract file data (after headers)
        const headerEnd = part.indexOf('\r\n\r\n');
        if (headerEnd !== -1) {
          const dataStart = headerEnd + 4;
          const dataEnd = part.lastIndexOf('\r\n');
          if (dataEnd > dataStart) {
            const fileData = part.slice(dataStart, dataEnd);
            fileBuffer = Buffer.from(fileData, 'binary');
          }
        }
      }
    }

    if (!fileBuffer) {
      return res.status(400).json({ success: false, error: 'No file provided in form field "file"' });
    }

    // Validate file type
    if (!fileName.toLowerCase().endsWith('.mp4') && !contentTypeHeader.includes('mp4')) {
      return res.status(400).json({ success: false, error: 'Only .mp4 files are accepted' });
    }

    // Validate file size (100 MB max)
    const MAX_SIZE = 100 * 1024 * 1024; // 100 MB
    if (fileBuffer.length > MAX_SIZE) {
      return res.status(400).json({ success: false, error: 'File size exceeds 100 MB limit' });
    }

    if (fileBuffer.length === 0) {
      return res.status(400).json({ success: false, error: 'Empty file provided' });
    }

    // Generate unique filename
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(2, 8);
    const blobFileName = `uploads/${timestamp}-${randomSuffix}-${fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

    // Respect STORAGE_PROVIDER=r2 so uploads match the publisher's R2 presign
    // and cleanup path. Otherwise fall back to Vercel Blob.
    if (storageProvider === 'r2') {
      const uploadedToR2 = await uploadBufferToR2(fileBuffer, blobFileName, {
        contentType: contentTypeHeader || 'video/mp4',
      });
      return res.status(200).json({
        success: true,
        url: uploadedToR2.url,
      });
    }

    // Upload to Vercel Blob
    const blob = await put(blobFileName, fileBuffer, {
      access: 'public',
      token: blobToken,
      addRandomSuffix: false,
    });

    return res.status(200).json({
      success: true,
      url: blob.url,
    });
  } catch (error) {
    console.error('Media upload error:', error);
    return res.status(500).json({
      success: false,
      error: 'Upload failed',
      details: error instanceof Error ? error.message : String(error),
    });
  }
}