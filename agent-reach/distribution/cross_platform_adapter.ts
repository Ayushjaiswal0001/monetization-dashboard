/**
 * Cross-Platform Content Adapter
 * Transforms content for different platforms
 */

export interface ContentTransformation {
  sourcePlatform: 'youtube' | 'instagram' | 'tiktok';
  targetPlatform: 'youtube' | 'instagram' | 'tiktok';
  transformedContent: any;
  format: string;
  duration: number;
  size: number;
  qualityScore: number;
}

export interface TransformOptions {
  resize?: boolean;
  compress?: boolean;
  addCaptions?: boolean;
  style?: 'vertical' | 'horizontal' | 'square';
  quality?: 'low' | 'medium' | 'high';
}

export class CrossPlatformAdapter {
  private platformRules: Record<string, {
    aspectRatio: string;
    duration: number;
    format: string;
  }> = {
    youtube: { aspectRatio: '16:9', duration: 3600, format: 'mp4' },
    instagram: { aspectRatio: '9:16', duration: 60, format: 'mp4' },
    tiktok: { aspectRatio: '9:16', duration: 60, format: 'mp4' }
  };

  async transform(content: any, targetPlatform: string): Promise<ContentTransformation> {
    const sourcePlatform = (content.platform || 'youtube') as 'youtube' | 'instagram' | 'tiktok';
    const rules = this.platformRules[targetPlatform] || this.platformRules.youtube;

    const transformed: any = {
      ...content,
      format: rules.format,
      duration: Math.min(content.duration || rules.duration, rules.duration),
      quality: content.quality || 70,
      size: content.size || 0
    };

    // Platform-specific transformations
    switch (targetPlatform) {
      case 'instagram':
        transformed.aspectRatio = '9:16';
        transformed.hashtags = content.hashtags || [];
        break;
      case 'youtube':
        transformed.aspectRatio = '16:9';
        transformed.tags = content.tags || [];
        break;
      case 'tiktok':
        transformed.aspectRatio = '9:16';
        transformed.soundtrack = content.soundtrack || 'default';
        break;
    }

    return {
      sourcePlatform,
      targetPlatform: targetPlatform as 'youtube' | 'instagram' | 'tiktok',
      transformedContent: transformed,
      format: rules.format,
      duration: transformed.duration,
      size: transformed.size || 0,
      qualityScore: this.calculateQualityScore(transformed, targetPlatform)
    };
  }

  async generateCrossPlatformBatch(content: any, platforms: string[]): Promise<ContentTransformation[]> {
    const results: ContentTransformation[] = [];

    for (const platform of platforms) {
      const transformed = await this.transform(content, platform);
      results.push(transformed);
    }

    return results;
  }

  private calculateQualityScore(content: any, platform: string): number {
    let score = 50;

    // Check duration compliance
    const rules = this.platformRules[platform];
    if (content.duration <= rules.duration) {
      score += 20;
    }

    // Check format
    if (content.format === rules.format) {
      score += 10;
    }

    // Platform-specific checks
    if (platform === 'instagram') {
      if (content.hashtags?.length >= 3) score += 10;
      if (content.aspectRatio === '9:16') score += 10;
    }

    if (platform === 'youtube') {
      if (content.tags?.length >= 5) score += 10;
    }

    return Math.min(score, 100);
  }
}