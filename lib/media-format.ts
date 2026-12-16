/**
 * Media validation and format helpers shared by the publishers and admin UI.
 *
 * Kept dependency-free so it can be unit tested without a database or network.
 * No SSRF-sensitive request is ever made from this module: validation is purely
 * about the URL shape and (when a buffer is supplied) the container header.
 */

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB (Instagram Reels / YouTube Shorts)
export const PUBLIC_VIDEO_CONTENT_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

export interface MediaUrlCheck {
  ok: boolean;
  reason?: string;
  url?: URL;
}

const BLOCKED_HOSTS = ['localhost', '0.0.0.0'];
const BLOCKED_SUFFIXES = ['.local', '.localhost', '.internal', '.localdomain'];

/**
 * Validates that a media URL is a publicly reachable HTTPS URL that is safe to
 * hand to a third-party platform. Rejects credentials, private hosts, IP
 * literals that are loopback/link-local, and non-HTTPS schemes (SSRF guard).
 */
export function validatePublicMediaUrl(value: unknown): MediaUrlCheck {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) {
    return { ok: false, reason: 'invalid_url' };
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'https_required' };
  if (url.username || url.password) return { ok: false, reason: 'credentials_not_allowed' };
  // Any IP literal (IPv4 or IPv6), valid or not, is not an acceptable media host.
  if (/^\[.*\]$/.test(url.hostname) || url.hostname.startsWith('[')) return { ok: false, reason: 'ip_literal_blocked' };
  const ipv4 = url.hostname.match(/^\d{1,3}(\.\d{1,3}){3}$/);
  if (ipv4) {
    const octets = url.hostname.split('.').map(Number);
    if (octets.some(o => o > 255)) return { ok: false, reason: 'invalid_url' };
    return { ok: false, reason: 'ip_literal_blocked' };
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname.includes('.')) return { ok: false, reason: 'public_host_required' };
  if (BLOCKED_HOSTS.includes(hostname) || BLOCKED_SUFFIXES.some(s => hostname.endsWith(s))) {
    return { ok: false, reason: 'private_host_blocked' };
  }
  return { ok: true, url };
}

/** True when the URL path looks like a supported video container. */
export function validateVideoUrl(value: unknown): MediaUrlCheck {
  const base = validatePublicMediaUrl(value);
  if (!base.ok) return base;
  const pathname = base.url!.pathname.toLowerCase();
  const isVideo = /\.(mp4|mov|m4v|webm)$/.test(pathname) || pathname.includes('/videos/');
  if (!isVideo) return { ok: false, reason: 'unsupported_video_extension' };
  return base;
}

export interface MediaHeaderCheck {
  ok: boolean;
  reason?: string;
  contentType?: string;
  contentLength?: number;
}

/**
 * Verifies an HTTP response is an acceptable video payload: correct content
 * type and within the platform size limit. When `requireMp4` is true the
 * content type must be video/mp4 (required by Instagram Reels).
 */
export function validateVideoResponseHeaders(
  headers: { contentType?: string | null; contentLength?: number | null },
  options: { maxBytes?: number; requireMp4?: boolean } = {}
): MediaHeaderCheck {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  const contentType = (headers.contentType || '').split(';')[0].trim().toLowerCase();
  const contentLength = headers.contentLength ?? undefined;

  if (!contentType) return { ok: false, reason: 'missing_content_type', contentType };
  const requireMp4 = options.requireMp4 === true;
  if (requireMp4 && contentType !== 'video/mp4') {
    return { ok: false, reason: 'content_type_must_be_video_mp4', contentType };
  }
  if (!requireMp4 && !['video/mp4', 'video/quicktime', 'video/webm'].includes(contentType)) {
    return { ok: false, reason: 'unsupported_content_type', contentType };
  }
  if (contentLength !== undefined) {
    if (!Number.isFinite(contentLength) || contentLength <= 0) {
      return { ok: false, reason: 'invalid_content_length', contentType, contentLength };
    }
    if (contentLength > maxBytes) {
      return { ok: false, reason: 'file_too_large', contentType, contentLength };
    }
  }
  return { ok: true, contentType, contentLength };
}

/** Detects the most common video container magic bytes. */
export function sniffVideoContainer(buffer: Uint8Array): 'mp4' | 'webm' | 'unknown' {
  if (buffer.length >= 12) {
    const ftyp = String.fromCharCode(buffer[4], buffer[5], buffer[6], buffer[7]);
    if (ftyp === 'ftyp') return 'mp4';
    if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'webm';
  }
  return 'unknown';
}

/** Convenience wrapper used before uploading a local buffer to a publisher. */
export function validateVideoBuffer(buffer: Uint8Array): MediaHeaderCheck {
  if (!buffer || buffer.length === 0) return { ok: false, reason: 'empty_buffer' };
  if (buffer.length > MAX_UPLOAD_BYTES) return { ok: false, reason: 'file_too_large', contentLength: buffer.length };
  const container = sniffVideoContainer(buffer);
  if (container === 'unknown') return { ok: false, reason: 'unrecognized_video_container' };
  return { ok: true, contentType: container === 'mp4' ? 'video/mp4' : 'video/webm', contentLength: buffer.length };
}

/** Returns the next UTC midnight in ISO form, used for daily token refresh checks. */
export function nextUtcDayBoundary(now = new Date()): Date {
  const next = new Date(now);
  next.setUTCHours(24, 0, 0, 0);
  return next;
}
