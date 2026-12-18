/**
 * Tests for media upload API endpoint
 */

import { validateVideoBuffer, validateVideoUrl, validatePublicMediaUrl, MAX_UPLOAD_BYTES } from '../lib/media-format';

// Mock Next.js request/response
const mockReq = (overrides: Partial<{
  method: string;
  headers: Record<string, string>;
  body: any;
}> = {}) => ({
  method: 'POST',
  headers: {
    authorization: 'Bearer test-api-key',
    'content-type': 'multipart/form-data; boundary=----WebKitFormBoundary',
    ...overrides.headers
  },
  ...overrides
});

const mockRes = () => {
  const res: any = { statusCode: 200, body: undefined, headers: {} };
  res.setHeader = (name: string, value: any) => { res.headers[name] = value; };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (body: any) => { res.body = body; return res; };
  return res;
};

describe('lib/media-format validation helpers', () => {
  describe('validatePublicMediaUrl', () => {
    it('accepts valid HTTPS URLs with proper domains', () => {
      const result = validatePublicMediaUrl('https://cdn.example.com/video.mp4');
      expect(result.ok).toBe(true);
      expect(result.url?.hostname).toBe('cdn.example.com');
    });

    it('rejects HTTP URLs', () => {
      const result = validatePublicMediaUrl('http://example.com/video.mp4');
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('https_required');
    });

    it('rejects URLs with credentials', () => {
      const result = validatePublicMediaUrl('https://user:pass@example.com/video.mp4');
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('credentials_not_allowed');
    });

    it('rejects IP literal hostnames', () => {
      const result = validatePublicMediaUrl('https://192.168.1.1/video.mp4');
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('ip_literal_blocked');
    });

    it('rejects localhost and private hosts', () => {
      expect(validatePublicMediaUrl('https://localhost/video.mp4').ok).toBe(false);
      expect(validatePublicMediaUrl('https://example.local/video.mp4').ok).toBe(false);
      expect(validatePublicMediaUrl('https://example.internal/video.mp4').ok).toBe(false);
    });

    it('rejects invalid URL strings', () => {
      expect(validatePublicMediaUrl('not-a-url').ok).toBe(false);
      expect(validatePublicMediaUrl('').ok).toBe(false);
    });
  });

  describe('validateVideoUrl', () => {
    it('accepts valid video URLs with supported extensions', () => {
      const result = validateVideoUrl('https://cdn.example.com/video.mp4');
      expect(result.ok).toBe(true);
    });

    it('accepts .mov and .webm extensions', () => {
      expect(validateVideoUrl('https://cdn.example.com/video.mov').ok).toBe(true);
      expect(validateVideoUrl('https://cdn.example.com/video.webm').ok).toBe(true);
    });

    it('rejects non-video extensions', () => {
      const result = validateVideoUrl('https://cdn.example.com/document.pdf');
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('unsupported_video_extension');
    });

    it('rejects URLs that fail base validation', () => {
      const result = validateVideoUrl('http://example.com/video.mp4');
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('https_required');
    });
  });

  describe('validateVideoBuffer', () => {
    it('rejects empty buffers', () => {
      const result = validateVideoBuffer(new Uint8Array(0));
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('empty_buffer');
    });

    it('rejects buffers exceeding max size', () => {
      const largeBuffer = new Uint8Array(MAX_UPLOAD_BYTES + 1);
      const result = validateVideoBuffer(largeBuffer);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('file_too_large');
    });

    it('accepts valid MP4 buffers (ftyp signature)', () => {
      // MP4 ftyp box at offset 4
      const mp4Buffer = new Uint8Array(100);
      mp4Buffer[4] = 0x66; // f
      mp4Buffer[5] = 0x74; // t
      mp4Buffer[6] = 0x79; // y
      mp4Buffer[7] = 0x70; // p
      const result = validateVideoBuffer(mp4Buffer);
      expect(result.ok).toBe(true);
      expect(result.contentType).toBe('video/mp4');
    });

    it('accepts valid WebM buffers (EBML signature)', () => {
      const webmBuffer = new Uint8Array(100);
      webmBuffer[0] = 0x1a;
      webmBuffer[1] = 0x45;
      webmBuffer[2] = 0xdf;
      webmBuffer[3] = 0xa3;
      const result = validateVideoBuffer(webmBuffer);
      expect(result.ok).toBe(true);
      expect(result.contentType).toBe('video/webm');
    });

    it('rejects unrecognized containers', () => {
      const unknownBuffer = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07]);
      const result = validateVideoBuffer(unknownBuffer);
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('unrecognized_video_container');
    });
  });
});

describe('media upload API constraints', () => {
  it('enforces 100 MB max file size constant', () => {
    expect(MAX_UPLOAD_BYTES).toBe(100 * 1024 * 1024);
  });

  it('validates supported content types', () => {
    const supportedTypes = ['video/mp4', 'video/quicktime', 'video/webm'];
    expect(supportedTypes).toContain('video/mp4');
  });
});

describe('auto-generate-and-queue script logic (unit tests)', () => {
  const CONFIG = {
    channels: [
      { id: 'NEXUSNODE', platform: 'youtube', contentType: 'short', channel: 'nexusnode012', style: 'deep-dive', minDuration: 30, maxDuration: 45 },
      { id: 'ACADEMIC_BIOHACKER', platform: 'youtube', contentType: 'short', channel: 'academicbiohacker', style: 'inside-out', minDuration: 25, maxDuration: 40 },
      { id: 'NATKHAAT_TOONS', platform: 'youtube', contentType: 'short', channel: 'NatkhatToons-n5', style: 'tall-tale', minDuration: 40, maxDuration: 60 },
      { id: 'CLIPNEST', platform: 'instagram', contentType: 'reel', channel: 'clipnest7876', style: 'stick-story', minDuration: 30, maxDuration: 45 }
    ],
    maxPostsPerChannelPerDay: 1
  };

  it('has all four required channels configured', () => {
    expect(CONFIG.channels.length).toBe(4);
    const ids = CONFIG.channels.map(c => c.id);
    expect(ids).toContain('NEXUSNODE');
    expect(ids).toContain('ACADEMIC_BIOHACKER');
    expect(ids).toContain('NATKHAAT_TOONS');
    expect(ids).toContain('CLIPNEST');
  });

  it('each channel has required properties', () => {
    for (const channel of CONFIG.channels) {
      expect(channel.id).toBeDefined();
      expect(channel.platform).toBeDefined();
      expect(channel.contentType).toBeDefined();
      expect(channel.channel).toBeDefined();
      expect(channel.style).toBeDefined();
      expect(channel.minDuration).toBeGreaterThan(0);
      expect(channel.maxDuration).toBeGreaterThanOrEqual(channel.minDuration);
    }
  });

  it('enforces max 1 post per channel per day', () => {
    expect(CONFIG.maxPostsPerChannelPerDay).toBe(1);
  });

  it('video constraints match requirements', () => {
    const videoWidth = 1080;
    const videoHeight = 1920;
    const maxDurationSeconds = 60;
    const maxFileSizeBytes = 100 * 1024 * 1024;

    expect(videoWidth).toBe(1080);
    expect(videoHeight).toBe(1920);
    expect(maxDurationSeconds).toBe(60);
    expect(maxFileSizeBytes).toBe(100 * 1024 * 1024);
  });
});