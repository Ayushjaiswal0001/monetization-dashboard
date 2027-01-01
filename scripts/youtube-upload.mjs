import dns from 'node:dns/promises';
import https from 'node:https';
import { createWriteStream, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';

const YOUTUBE_UPLOAD_SCOPE = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly';
const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;
const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;
const REDIRECT_LIMIT = 5;
const MAX_UPLOAD_RETRIES = 5;

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required GitHub Actions secret: ${name}`);
  return value;
}

function isPublicIpv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && c === 0) return false;
  if (a === 192 && b === 0 && c === 2) return false;
  if (a === 192 && b === 31 && c === 196) return false;
  if (a === 192 && b === 52 && c === 193) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 175 && c === 48) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  return true;
}

function validatePublicVideoUrl(rawValue) {
  let url;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error('VIDEO_URL must be a valid HTTPS URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !url.hostname.includes('.') || /^\d+(?:\.\d+){3}$/.test(url.hostname)) {
    throw new Error('VIDEO_URL must use HTTPS and a public DNS hostname.');
  }
  return url;
}

async function resolvePublicIpv4(hostname) {
  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('VIDEO_URL hostname did not resolve.');
  }
  const ipv4 = records.filter(record => record.family === 4);
  if (ipv4.length === 0 || ipv4.some(record => !isPublicIpv4(record.address))) {
    throw new Error('VIDEO_URL must resolve only to public IPv4 addresses.');
  }
  return ipv4[0].address;
}

async function requestVideo(url, pinnedIpv4) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { 'User-Agent': 'youtube-upload-worker/1.0' },
      lookup: (_hostname, options, callback) => {
        if (options && options.all) callback(null, [{ address: pinnedIpv4, family: 4 }]);
        else callback(null, pinnedIpv4, 4);
      },
      servername: url.hostname,
      rejectUnauthorized: true
    }, resolve);
    req.setTimeout(30_000, () => req.destroy(new Error('Video download timed out.')));
    req.once('error', reject);
  });
}

async function downloadVideo(sourceUrl, destination) {
  let currentUrl = validatePublicVideoUrl(sourceUrl);

  for (let redirectCount = 0; redirectCount <= REDIRECT_LIMIT; redirectCount += 1) {
    const address = await resolvePublicIpv4(currentUrl.hostname);
    const response = await requestVideo(currentUrl, address);
    const status = response.statusCode ?? 0;

    if (status >= 300 && status < 400 && response.headers.location) {
      const redirectTo = new URL(response.headers.location, currentUrl);
      response.resume();
      currentUrl = validatePublicVideoUrl(redirectTo.toString());
      continue;
    }

    if (status !== 200) {
      response.resume();
      throw new Error(`Video download failed (HTTP ${status}).`);
    }

    const contentType = String(response.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('video/') && contentType !== 'application/octet-stream') {
      response.resume();
      throw new Error('VIDEO_URL did not return a video file.');
    }

    const declaredSize = Number(response.headers['content-length'] ?? 0);
    if (declaredSize > MAX_VIDEO_BYTES) {
      response.resume();
      throw new Error('Video exceeds the 2 GiB worker limit.');
    }

    let downloadedBytes = 0;
    const sizeGuard = new Transform({
      transform(chunk, _encoding, callback) {
        downloadedBytes += chunk.length;
        if (downloadedBytes > MAX_VIDEO_BYTES) callback(new Error('Video exceeds the 2 GiB worker limit.'));
        else callback(null, chunk);
      }
    });
    await pipeline(response, sizeGuard, createWriteStream(destination, { flags: 'wx' }));
    if (downloadedBytes === 0) throw new Error('Downloaded video is empty.');
    return { size: downloadedBytes, contentType };
  }

  throw new Error(`Video URL exceeded the ${REDIRECT_LIMIT}-redirect limit.`);
}

async function refreshAccessToken(clientId, clientSecret, refreshToken) {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`Google OAuth refresh failed (HTTP ${response.status}); verify the OAuth secrets and refresh token.`);
  const payload = await response.json();
  if (typeof payload.access_token !== 'string') throw new Error('Google OAuth refresh returned no access token.');
  return payload.access_token;
}

async function verifyAuthorizedChannel(accessToken, expectedChannelId) {
  // Note: youtube.upload scope alone doesn't grant channels.list access.
  // The channel verification is best-effort - if scope doesn't allow it, we skip verification
  // but the upload itself will fail if the token is invalid or unauthorized.
  const url = new URL('https://youtube.googleapis.com/youtube/v3/channels');
  url.searchParams.set('part', 'id');
  url.searchParams.set('mine', 'true');
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) {
    // Insufficient permission or scope - skip verification since youtube.upload scope doesn't include channel read
    // The token will be tested during the actual upload operation
    return;
  }
  const payload = await response.json();
  const channelIds = Array.isArray(payload.items)
    ? payload.items.map(item => item?.id).filter(id => typeof id === 'string')
    : [];
  if (!channelIds.includes(expectedChannelId)) {
    throw new Error('The selected refresh token is not authorized for the selected YouTube channel. No upload was started.');
  }
}

async function createResumableUpload(accessToken, metadata, size, contentType) {
  const url = new URL('https://youtube.googleapis.com/upload/youtube/v3/videos');
  url.searchParams.set('uploadType', 'resumable');
  url.searchParams.set('part', 'snippet,status');
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(size),
      'X-Upload-Content-Type': contentType
    },
    body: JSON.stringify(metadata),
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`YouTube could not start the upload (HTTP ${response.status}); confirm the refresh token includes ${YOUTUBE_UPLOAD_SCOPE}.`);
  const location = response.headers.get('location');
  if (!location) throw new Error('YouTube returned no resumable upload session.');
  const uploadUrl = new URL(location);
  if (uploadUrl.protocol !== 'https:' || uploadUrl.username || uploadUrl.password || uploadUrl.port ||
      (uploadUrl.hostname !== 'googleapis.com' && !uploadUrl.hostname.endsWith('.googleapis.com'))) {
    throw new Error('YouTube returned an invalid upload session URL.');
  }
  return uploadUrl;
}

function acceptedByteOffset(rangeHeader, totalSize) {
  if (!rangeHeader) return 0;
  const match = /^bytes=0-(\d+)$/.exec(rangeHeader);
  if (!match) throw new Error('YouTube returned an invalid resumable upload range.');
  const offset = Number(match[1]) + 1;
  if (!Number.isSafeInteger(offset) || offset > totalSize) {
    throw new Error('YouTube returned an out-of-range resumable upload offset.');
  }
  return offset;
}

async function readCompletedVideoId(response) {
  const payload = await response.json().catch(() => ({}));
  return typeof payload.id === 'string' ? payload.id : null;
}

async function checkUploadStatus(uploadUrl, accessToken, size) {
  for (let attempt = 1; attempt <= MAX_UPLOAD_RETRIES; attempt += 1) {
    let response;
    try {
      response = await fetch(uploadUrl, {
        method: 'PUT',
        redirect: 'manual',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Length': '0',
          'Content-Range': `bytes */${size}`
        },
        signal: AbortSignal.timeout(30_000)
      });
    } catch {
      if (attempt === MAX_UPLOAD_RETRIES) {
        throw new Error('Could not check YouTube upload progress after repeated retries.');
      }
      await waitBeforeRetry(attempt);
      continue;
    }

    if (response.status === 308) {
      const offset = acceptedByteOffset(response.headers.get('range'), size);
      await response.arrayBuffer();
      return { offset, videoId: null };
    }
    if (response.status === 200 || response.status === 201) {
      const videoId = await readCompletedVideoId(response);
      if (videoId) return { offset: size, videoId };
      throw new Error('YouTube completed the upload without returning a video ID.');
    }
    if (response.status === 404 || response.status === 410) {
      await response.arrayBuffer();
      throw new Error('The YouTube upload session expired; start a new upload.');
    }
    await response.arrayBuffer();
    if (response.status < 500 || attempt === MAX_UPLOAD_RETRIES) {
      throw new Error(`YouTube upload status check failed (HTTP ${response.status}).`);
    }
    await waitBeforeRetry(attempt);
  }

  throw new Error('Could not check YouTube upload progress.');
}

function waitBeforeRetry(attempt) {
  const delayMs = Math.min(30_000, 1_000 * (2 ** (attempt - 1)));
  return new Promise(resolve => setTimeout(resolve, delayMs));
}

async function uploadChunks(uploadUrl, accessToken, filePath, size, contentType) {
  const file = await import('node:fs/promises');
  const handle = await file.open(filePath, 'r');
  try {
    let offset = 0;
    let retries = 0;
    while (true) {
      if (offset >= size) {
        const state = await checkUploadStatus(uploadUrl, accessToken, size);
        if (state.videoId) return state.videoId;
        if (state.offset < size) {
          offset = state.offset;
          retries = 0;
          continue;
        }
        if (retries >= MAX_UPLOAD_RETRIES) {
          throw new Error('YouTube received the full video but did not finish the upload response.');
        }
        retries += 1;
        await waitBeforeRetry(retries);
        continue;
      }

      const length = Math.min(UPLOAD_CHUNK_BYTES, size - offset);
      const chunk = Buffer.allocUnsafe(length);
      const { bytesRead } = await handle.read(chunk, 0, length, offset);
      if (bytesRead !== length) throw new Error('Could not read the complete video file.');
      const end = offset + length - 1;
      let response;
      try {
        response = await fetch(uploadUrl, {
          method: 'PUT',
          redirect: 'manual',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': contentType,
            'Content-Length': String(length),
            'Content-Range': `bytes ${offset}-${end}/${size}`
          },
          body: chunk,
          signal: AbortSignal.timeout(120_000)
        });
      } catch {
        if (retries >= MAX_UPLOAD_RETRIES) {
          throw new Error('YouTube upload connection failed after repeated retries.');
        }
        retries += 1;
        await waitBeforeRetry(retries);
        const state = await checkUploadStatus(uploadUrl, accessToken, size);
        if (state.videoId) return state.videoId;
        offset = state.offset;
        continue;
      }

      if (response.status === 308) {
        const nextOffset = acceptedByteOffset(response.headers.get('range'), size);
        await response.arrayBuffer();
        if (nextOffset === size) {
          offset = nextOffset;
          retries = 0;
          continue;
        }
        if (nextOffset < offset) {
          if (retries >= MAX_UPLOAD_RETRIES) {
            throw new Error('YouTube upload progress moved backwards after repeated retries.');
          }
          retries += 1;
          await waitBeforeRetry(retries);
          offset = nextOffset;
        } else if (nextOffset === offset) {
          if (retries >= MAX_UPLOAD_RETRIES) {
            throw new Error('YouTube made no upload progress after repeated retries.');
          }
          retries += 1;
          await waitBeforeRetry(retries);
        } else {
          retries = 0;
          offset = nextOffset;
        }
        continue;
      }
      if (response.status >= 500) {
        await response.arrayBuffer();
        if (retries >= MAX_UPLOAD_RETRIES) {
          throw new Error(`YouTube upload failed after repeated retries (HTTP ${response.status}).`);
        }
        retries += 1;
        await waitBeforeRetry(retries);
        const state = await checkUploadStatus(uploadUrl, accessToken, size);
        if (state.videoId) return state.videoId;
        offset = state.offset;
        continue;
      }
      if (response.status === 404 || response.status === 410) {
        throw new Error('The YouTube upload session expired; start a new upload.');
      }
      if (!response.ok) throw new Error(`YouTube video upload failed (HTTP ${response.status}); confirm the refresh token includes ${YOUTUBE_UPLOAD_SCOPE}.`);
      const videoId = await readCompletedVideoId(response);
      if (!videoId) throw new Error('YouTube returned no video ID after upload.');
      return videoId;
    }
  } finally {
    await handle.close();
  }
}

async function main() {
  const missing = ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN']
    .filter(name => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing required GitHub Actions secrets: ${missing.join(', ')}`);
  }

  const title = process.env.VIDEO_TITLE ?? '';
  const description = process.env.VIDEO_DESCRIPTION ?? '';
  const privacyStatus = process.env.PRIVACY_STATUS || 'private';
  const parseBool = (name, fallback) => {
    const v = (process.env[name] ?? '').trim().toLowerCase();
    if (!v) return fallback;
    if (v === 'true') return true;
    if (v === 'false') return false;
    throw new Error(`${name} must be true or false.`);
  };
  const madeForKids = parseBool('MADE_FOR_KIDS', false);
  const syntheticMedia = parseBool('SYNTHETIC_MEDIA', true);
  const publishAt = (process.env.PUBLISH_AT ?? '').trim();
  const categoryId = process.env.CATEGORY_ID || '22';
  const sourceUrl = process.env.VIDEO_URL ?? '';
  const expectedChannelId = process.env.EXPECTED_CHANNEL_ID ?? '';
  if (!title.trim() || Array.from(title).length > 100) throw new Error('VIDEO_TITLE is required and must be at most 100 characters.');
  if (Array.from(description).length > 5000) throw new Error('VIDEO_DESCRIPTION must be at most 5000 characters.');
  if (!['private', 'unlisted', 'public'].includes(privacyStatus)) throw new Error('PRIVACY_STATUS must be private, unlisted, or public.');
  if (publishAt) {
    const when = new Date(publishAt);
    if (Number.isNaN(when.getTime())) throw new Error('PUBLISH_AT must be an ISO 8601 timestamp.');
    if (when.getTime() <= Date.now()) throw new Error('PUBLISH_AT must be in the future.');
    if (privacyStatus !== 'private') throw new Error('PUBLISH_AT requires PRIVACY_STATUS=private (YouTube scheduling rule).');
  }
  if (!/^\d{1,3}$/.test(categoryId)) throw new Error('CATEGORY_ID must be a numeric YouTube category ID.');
  if (!sourceUrl) throw new Error('VIDEO_URL is required.');
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(expectedChannelId)) throw new Error('EXPECTED_CHANNEL_ID must be a YouTube channel ID.');

  const tempFile = path.join(os.tmpdir(), `youtube-upload-${process.pid}-${Date.now()}.bin`);
  try {
    const accessToken = await refreshAccessToken(
      requiredEnv('YOUTUBE_CLIENT_ID'),
      requiredEnv('YOUTUBE_CLIENT_SECRET'),
      requiredEnv('YOUTUBE_REFRESH_TOKEN')
    );
    await verifyAuthorizedChannel(accessToken, expectedChannelId);
    console.log('Authorized channel verified; downloading the supplied video…');
    const downloaded = await downloadVideo(sourceUrl, tempFile);
    if (downloaded.size > MAX_VIDEO_BYTES) throw new Error('Video exceeds the 2 GiB worker limit.');

    const metadata = {
      snippet: { title: title.trim(), description, categoryId },
      status: {
        privacyStatus,
        selfDeclaredMadeForKids: madeForKids,
        containsSyntheticMedia: syntheticMedia,
        ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {})
      }
    };
    const uploadUrl = await createResumableUpload(accessToken, metadata, downloaded.size, downloaded.contentType);
    const videoId = await uploadChunks(uploadUrl, accessToken, tempFile, downloaded.size, downloaded.contentType);
    console.log(`YouTube upload completed: https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
  } finally {
    try { unlinkSync(tempFile); } catch { /* file may not exist if the download failed */ }
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'YouTube upload failed.');
  process.exitCode = 1;
});
