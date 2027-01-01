// Set custom thumbnails via YouTube Data API v3 using per-channel refresh
// tokens already stored as GitHub Actions secrets. No Studio login needed.
//
// Modes:
//  - Manifest mode (default): reads assets/thumbnails/manifest.json and sets
//    every entry. Used on push.
//  - Single mode: CHANNEL + VIDEO_ID + EXPECTED_CHANNEL_ID + THUMBNAIL_B64_PATH
//    env vars set (workflow_dispatch inputs).
//
// For each video: videos.list (snippet,status) BEFORE -> verify channelId,
// log privacy/publishAt -> thumbnails.set -> videos.list AFTER -> verify
// channelId and publishAt/privacy unchanged. Aborts that entry on mismatch.
// Never logs secret values.
import { readFileSync } from 'node:fs';

const TOKENS = {
  nexusnode: process.env.YOUTUBE_REFRESH_TOKEN_NEXUSNODE,
  'academic-biohacker': process.env.YOUTUBE_REFRESH_TOKEN_ACADEMIC_BIOHACKER,
  'natkhat-toons': process.env.YOUTUBE_REFRESH_TOKEN_NATKHAAT_TOONS,
};

function required(name, value) {
  if (!value) throw new Error(`Missing required env/secret: ${name}`);
  return value;
}

async function refreshAccessToken(refreshToken) {
  const body = new URLSearchParams({
    client_id: required('YOUTUBE_CLIENT_ID', process.env.YOUTUBE_CLIENT_ID),
    client_secret: required('YOUTUBE_CLIENT_SECRET', process.env.YOUTUBE_CLIENT_SECRET),
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`OAuth refresh failed HTTP ${res.status}`);
  const payload = await res.json();
  if (typeof payload.access_token !== 'string') throw new Error('OAuth refresh returned no access token');
  return payload.access_token;
}

async function getVideo(accessToken, videoId) {
  const url = new URL('https://youtube.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'snippet,status');
  url.searchParams.set('id', videoId);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`videos.list failed HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const payload = await res.json();
  const item = payload.items?.[0];
  if (!item) throw new Error(`videos.list returned no item for ${videoId} (token may not own it)`);
  return item;
}

function summarize(item) {
  return {
    channelId: item.snippet?.channelId,
    title: item.snippet?.title,
    privacyStatus: item.status?.privacyStatus,
    publishAt: item.status?.publishAt ?? null,
    thumbnailHigh: item.snippet?.thumbnails?.high?.url ?? null,
  };
}

async function setOne(entry) {
  const { channel, videoId, expectedChannelId, thumbnailB64Path } = entry;
  const refreshToken = required(`refresh token for ${channel}`, TOKENS[channel]);
  const jpeg = Buffer.from(readFileSync(thumbnailB64Path, 'utf8').replace(/\s/g, ''), 'base64');
  if (jpeg.length < 1000 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    throw new Error(`${thumbnailB64Path} did not decode to a JPEG (${jpeg.length} bytes)`);
  }
  console.log(`\n=== ${channel} video ${videoId} thumbnail ${thumbnailB64Path} (${jpeg.length} bytes JPEG) ===`);
  const accessToken = await refreshAccessToken(refreshToken);

  const before = summarize(await getVideo(accessToken, videoId));
  console.log('BEFORE', JSON.stringify(before));
  if (before.channelId !== expectedChannelId) {
    throw new Error(`channelId mismatch: got ${before.channelId}, expected ${expectedChannelId}. Aborting, nothing changed.`);
  }

  const url = new URL('https://www.googleapis.com/upload/youtube/v3/thumbnails/set');
  url.searchParams.set('videoId', videoId);
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'image/jpeg' },
    body: jpeg,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  console.log(`thumbnails.set HTTP ${res.status}`);
  if (!res.ok) throw new Error(`thumbnails.set failed HTTP ${res.status}: ${text.slice(0, 500)}`);
  const payload = JSON.parse(text);
  const sizes = payload.items?.[0]?.thumbnails ?? {};
  for (const [size, t] of Object.entries(sizes)) console.log(`  returned ${size}: ${t.url} ${t.width}x${t.height}`);

  const after = summarize(await getVideo(accessToken, videoId));
  console.log('AFTER ', JSON.stringify(after));
  if (after.channelId !== before.channelId || after.publishAt !== before.publishAt || after.privacyStatus !== before.privacyStatus) {
    throw new Error('Post-set state changed unexpectedly (channel/publishAt/privacy). Investigate immediately.');
  }
  console.log(`OK ${channel} ${videoId}: thumbnail set, schedule/status unchanged (privacy=${after.privacyStatus}, publishAt=${after.publishAt})`);
}

const single = process.env.VIDEO_ID
  ? [{
      channel: required('CHANNEL', process.env.CHANNEL),
      videoId: process.env.VIDEO_ID,
      expectedChannelId: required('EXPECTED_CHANNEL_ID', process.env.EXPECTED_CHANNEL_ID),
      thumbnailB64Path: required('THUMBNAIL_B64_PATH', process.env.THUMBNAIL_B64_PATH),
    }]
  : JSON.parse(readFileSync('assets/thumbnails/manifest.json', 'utf8'));

let failures = 0;
for (const entry of single) {
  try {
    await setOne(entry);
  } catch (err) {
    failures += 1;
    console.error(`FAILED ${entry.channel} ${entry.videoId}: ${err.message}`);
  }
}
if (failures > 0) {
  console.error(`\n${failures}/${single.length} thumbnail(s) FAILED`);
  process.exit(1);
}
console.log(`\nAll ${single.length} thumbnail(s) set and verified.`);
