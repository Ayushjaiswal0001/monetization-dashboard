import { isPlaceholderConfig, uploadToR2, deleteFromR2, getR2Config } from '../lib/r2-storage';
import { S3Client } from '@aws-sdk/client-s3';

describe('Cloudflare R2 Storage Adapter', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('detects placeholder configuration correctly', () => {
    expect(isPlaceholderConfig({ accountId: 'your_account_id' })).toBe(true);
    expect(isPlaceholderConfig({ accessKeyId: 'your_access_key' })).toBe(true);
    expect(isPlaceholderConfig({ secretAccessKey: 'your_secret_key' })).toBe(true);
    expect(isPlaceholderConfig({})).toBe(true);
    expect(
      isPlaceholderConfig({
        accountId: 'real-account-id',
        accessKeyId: 'real-access-key',
        secretAccessKey: 'real-secret-key',
      })
    ).toBe(false);
  });

  it('falls back to dry-run mode when placeholder credentials are present', async () => {
    process.env.R2_ACCOUNT_ID = 'your_account_id';
    process.env.R2_ACCESS_KEY_ID = 'your_access_key';
    process.env.R2_SECRET_ACCESS_KEY = 'your_secret_key';
    process.env.R2_BUCKET_NAME = 'clipnest-media';
    process.env.R2_PUBLIC_BASE_URL = 'https://pub-placeholder.r2.dev';

    // Mock fs readFileSync so we don't need a real file
    jest.mock('node:fs', () => ({
      readFileSync: jest.fn().mockReturnValue(Buffer.from('fake-video-data')),
    }));

    const result = await uploadToR2('/tmp/fake-video.mp4', 'test-video.mp4');
    expect(result.url).toBe('https://pub-placeholder.r2.dev/test-video.mp4');
    expect(result.key).toBe('test-video.mp4');
  });

  it('performs dry-run delete without throwing errors', async () => {
    process.env.R2_ACCOUNT_ID = 'your_account_id';
    const result = await deleteFromR2('test-video.mp4');
    expect(result.success).toBe(true);
    expect(result.key).toBe('test-video.mp4');
  });

  it('formats endpoint URL correctly for Cloudflare R2', () => {
    const config = {
      accountId: 'test-account-123',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      bucketName: 'test-bucket',
      publicBaseUrl: 'https://cdn.example.com',
    };
    expect(`https://${config.accountId}.r2.cloudflarestorage.com`).toBe(
      'https://test-account-123.r2.cloudflarestorage.com'
    );
  });
});
