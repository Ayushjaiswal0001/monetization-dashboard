import {
  MAX_UPLOAD_BYTES,
  sniffVideoContainer,
  validatePublicMediaUrl,
  validateVideoBuffer,
  validateVideoResponseHeaders,
  validateVideoUrl
} from '../lib/media-format';

describe('validatePublicMediaUrl (SSRF guard)', () => {
  it('accepts public HTTPS URLs', () => {
    expect(validatePublicMediaUrl('https://cdw1jcouendluli5.public.blob.vercel-storage.com/videos/a.mp4').ok).toBe(true);
    expect(validatePublicMediaUrl('https://example.com/media/clip.mp4').ok).toBe(true);
  });

  it('rejects non-HTTPS schemes', () => {
    expect(validatePublicMediaUrl('http://example.com/a.mp4')).toMatchObject({ ok: false, reason: 'https_required' });
    expect(validatePublicMediaUrl('file:///etc/passwd').ok).toBe(false);
    expect(validatePublicMediaUrl('ftp://example.com/a.mp4').ok).toBe(false);
  });

  it('rejects localhost and private hosts', () => {
    expect(validatePublicMediaUrl('https://localhost/a.mp4')).toMatchObject({ ok: false, reason: 'public_host_required' });
    expect(validatePublicMediaUrl('https://foo.localhost/a.mp4')).toMatchObject({ ok: false, reason: 'private_host_blocked' });
    expect(validatePublicMediaUrl('https://service.internal/a.mp4')).toMatchObject({ ok: false, reason: 'private_host_blocked' });
    expect(validatePublicMediaUrl('https://127.0.0.1/a.mp4')).toMatchObject({ ok: false, reason: 'ip_literal_blocked' });
    expect(validatePublicMediaUrl('https://10.0.0.5/a.mp4')).toMatchObject({ ok: false, reason: 'ip_literal_blocked' });
    expect(validatePublicMediaUrl('https://169.254.169.254/latest/meta-data')).toMatchObject({ ok: false, reason: 'ip_literal_blocked' });
    expect(validatePublicMediaUrl('https://192.168.1.2/a.mp4')).toMatchObject({ ok: false, reason: 'ip_literal_blocked' });
    expect(validatePublicMediaUrl('https://[::1]/a.mp4')).toMatchObject({ ok: false, reason: 'ip_literal_blocked' });
  });

  it('rejects embedded credentials', () => {
    expect(validatePublicMediaUrl('https://user:pass@example.com/a.mp4')).toMatchObject({ ok: false, reason: 'credentials_not_allowed' });
  });

  it('rejects malformed or oversized URLs', () => {
    expect(validatePublicMediaUrl('not a url').ok).toBe(false);
    expect(validatePublicMediaUrl('').ok).toBe(false);
    expect(validatePublicMediaUrl(null).ok).toBe(false);
    expect(validatePublicMediaUrl('https://example.com/' + 'a'.repeat(2100)).ok).toBe(false);
  });
});

describe('validateVideoUrl', () => {
  it('accepts mp4/mov/webm paths and /videos/ paths', () => {
    expect(validateVideoUrl('https://example.com/reel.mp4').ok).toBe(true);
    expect(validateVideoUrl('https://example.com/clip.mov').ok).toBe(true);
    expect(validateVideoUrl('https://example.com/videos/abc').ok).toBe(true);
  });

  it('rejects non-video paths', () => {
    expect(validateVideoUrl('https://example.com/image.png')).toMatchObject({ ok: false, reason: 'unsupported_video_extension' });
    expect(validateVideoUrl('https://example.com/')).toMatchObject({ ok: false, reason: 'unsupported_video_extension' });
  });
});

describe('validateVideoResponseHeaders', () => {
  it('accepts a video/mp4 response within the size limit', () => {
    expect(validateVideoResponseHeaders({ contentType: 'video/mp4', contentLength: 3_455_242 })).toMatchObject({ ok: true });
  });

  it('rejects missing or non-video content types', () => {
    expect(validateVideoResponseHeaders({ contentType: null }).ok).toBe(false);
    expect(validateVideoResponseHeaders({ contentType: 'text/html' }).ok).toBe(false);
    // Explicit requireMp4 object: only video/mp4 passes.
    expect(validateVideoResponseHeaders({ contentType: 'video/mp4' }, { requireMp4: true }).ok).toBe(true);
    expect(validateVideoResponseHeaders({ contentType: 'video/webm' }, { requireMp4: true }).ok).toBe(false);
  });

  it('rejects files over the limit or with invalid lengths', () => {
    expect(validateVideoResponseHeaders({ contentType: 'video/mp4', contentLength: MAX_UPLOAD_BYTES + 1 }))
      .toMatchObject({ ok: false, reason: 'file_too_large' });
    expect(validateVideoResponseHeaders({ contentType: 'video/mp4', contentLength: 0 }).ok).toBe(false);
  });
});

describe('sniffVideoContainer / validateVideoBuffer', () => {
  const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0]);
  const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0]);

  it('detects mp4 and webm magic bytes', () => {
    expect(sniffVideoContainer(mp4)).toBe('mp4');
    expect(sniffVideoContainer(webm)).toBe('webm');
    expect(sniffVideoContainer(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toBe('unknown');
  });

  it('rejects empty, unknown, and oversized buffers', () => {
    expect(validateVideoBuffer(new Uint8Array())).toMatchObject({ ok: false, reason: 'empty_buffer' });
    expect(validateVideoBuffer(new TextEncoder().encode('this is not a video file at all'))).toMatchObject({ ok: false, reason: 'unrecognized_video_container' });
    expect(validateVideoBuffer(mp4)).toMatchObject({ ok: true, contentType: 'video/mp4' });
    expect(validateVideoBuffer(webm)).toMatchObject({ ok: true, contentType: 'video/webm' });
  });
});
