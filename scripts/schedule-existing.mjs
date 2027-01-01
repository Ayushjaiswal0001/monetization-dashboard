// Schedule an already-uploaded PRIVATE video via YouTube Data API v3
// videos.update (status.publishAt + selfDeclaredMadeForKids +
// containsSyntheticMedia), using the per-channel refresh token resolved by
// the workflow into YOUTUBE_REFRESH_TOKEN. No Studio login needed.
// Same pattern as scripts/set-thumbnail.mjs: BEFORE -> verify channelId ->
// update -> AFTER -> verify. Aborts on channel mismatch. Never logs secrets.
//
// Env: VIDEO_ID, EXPECTED_CHANNEL_ID, PUBLISH_AT (ISO 8601, future),
// MADE_FOR_KIDS (true|false), SYNTHETIC_MEDIA (true|false, default true),
// YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN.
//
// Note: videos.update requires the youtube / youtube.force-ssl OAuth scope.
// If the stored refresh token only carries youtube.upload, the API returns
// 403 insufficientPermissions and the token must be re-consented once with
// the broader scope (one-time, not a daily login).

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env/secret: ${name}`);
  return value;
}

function parseBool(name, fallback) {
  const v = (process.env[name] ?? '').trim().toLowerCase();
  if (!v) return fallback;
  if (v === 'true') return true;
  if (v === 'false') return false;
  throw new Error(`${name} must be true or false.`);
}

async function refreshAccessToken() {
  const body = new URLSearchParams({
    client_id: required('YOUTUBE_CLIENT_ID'),
    client_secret: required('YOUTUBE_CLIENT_SECRET'),
    refresh_token: required('YOUTUBE_REFRESH_TOKEN'),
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
  const item = (await res.json()).items?.[0];
  if (!item) throw new Error(`videos.list returned no item for ${videoId} (token may not own it)`);
  return item;
}

function summarize(item) {
  return {
    channelId: item.snippet?.channelId,
    title: item.snippet?.title,
    privacyStatus: item.status?.privacyStatus,
    publishAt: item.status?.publishAt ?? null,
    selfDeclaredMadeForKids: item.status?.selfDeclaredMadeForKids ?? null,
    containsSyntheticMedia: item.status?.containsSyntheticMedia ?? null,
  };
}

const videoId = required('VIDEO_ID');
const expectedChannelId = required('EXPECTED_CHANNEL_ID');
const publishAtRaw = required('PUBLISH_AT');
const publishAtDate = new Date(publishAtRaw);
if (Number.isNaN(publishAtDate.getTime())) throw new Error('PUBLISH_AT must be an ISO 8601 timestamp.');
if (publishAtDate.getTime() <= Date.now()) throw new Error('PUBLISH_AT must be in the future.');
const publishAt = publishAtDate.toISOString();
const madeForKids = parseBool('MADE_FOR_KIDS', false);
const syntheticMedia = parseBool('SYNTHETIC_MEDIA', true);

const accessToken = await refreshAccessToken();

const before = summarize(await getVideo(accessToken, videoId));
console.log('BEFORE', JSON.stringify(before));
if (before.channelId !== expectedChannelId) {
  throw new Error(`channelId mismatch: got ${before.channelId}, expected ${expectedChannelId}. Aborting, nothing changed.`);
}
if (before.privacyStatus !== 'private') {
  throw new Error(`Video is ${before.privacyStatus}, not private; publishAt scheduling requires private. Aborting.`);
}

const url = new URL('https://youtube.googleapis.com/youtube/v3/videos');
url.searchParams.set('part', 'status');
const res = await fetch(url, {
  method: 'PUT',
  headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    id: videoId,
    status: {
      privacyStatus: 'private',
      publishAt,
      selfDeclaredMadeForKids: madeForKids,
      containsSyntheticMedia: syntheticMedia,
    },
  }),
  signal: AbortSignal.timeout(30_000),
});
const text = await res.text();
console.log(`videos.update HTTP ${res.status}`);
if (!res.ok) {
  throw new Error(
    `videos.update failed HTTP ${res.status}: ${text.slice(0, 500)}` +
    (res.status === 403 ? ' (likely token scope: videos.update needs youtube/youtube.force-ssl, not just youtube.upload)' : '')
  );
}

const after = summarize(await getVideo(accessToken, videoId));
console.log('AFTER ', JSON.stringify(after));
if (after.channelId !== expectedChannelId) throw new Error('Post-update channelId changed unexpectedly. Investigate immediately.');
if (after.publishAt !== publishAt) throw new Error(`publishAt not set as requested: got ${after.publishAt}, expected ${publishAt}`);
if (after.selfDeclaredMadeForKids !== madeForKids) throw new Error(`selfDeclaredMadeForKids mismatch: got ${after.selfDeclaredMadeForKids}`);
if (after.containsSyntheticMedia !== syntheticMedia) throw new Error(`containsSyntheticMedia mismatch: got ${after.containsSyntheticMedia}`);
console.log(`OK ${videoId}: scheduled ${publishAt}, madeForKids=${madeForKids}, syntheticMedia=${syntheticMedia}, privacy=${after.privacyStatus}`);
