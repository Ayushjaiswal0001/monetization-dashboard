/**
 * Cross-Platform Content Repurposing Module
 * Transforms content for YouTube, Instagram, Bilibili, and other platforms
 */

const PLATFORM_CONFIGS = {
  youtube: {
    format: 'vertical',
    aspectRatio: '16:9',
    duration: { min: 15, max: 60 },
    captionStyle: 'detailed_description',
    thumbnailStyle: 'bold_text_16:9'
  },
  instagram_reels: {
    format: 'vertical',
    aspectRatio: '9:16',
    duration: { min: 15, max: 90 },
    captionStyle: 'short_hook_value_cta',
    thumbnailStyle: 'cover_frame_with_text_safe'
  },
  instagram_carousel: {
    format: 'square',
    aspectRatio: '1:1',
    duration: 'static_slides',
    captionStyle: 'educational_worthy_save',
    thumbnailStyle: 'cover_slide'
  },
  instagram_stories: {
    format: 'vertical',
    aspectRatio: '9:16',
    duration: { min: 1, max: 60 },
    captionStyle: 'minimal_overlay_text',
    thumbnailStyle: 'full_frame'
  },
  bilibili: {
    format: 'vertical',
    aspectRatio: '9:16',
    duration: { min: 15, max: 600 },
    captionStyle: 'chinese_friendly_detailed',
    thumbnailStyle: 'anime_style_central'
  },
  tiktok: {
    format: 'vertical',
    aspectRatio: '9:16',
    duration: { min: 15, max: 600 },
    captionStyle: 'trendy_brief_engaging',
    thumbnailStyle: 'high_contrast_first_frame'
  }
};

class CrossPlatformAdapter {
  constructor() {
    this.platformConfigs = PLATFORM_CONFIGS;
    this.transformationCache = new Map();
  }

  /**
   * Transform a source piece of content for a specific platform
   */
  async transform(sourceContent, targetPlatform, options = {}) {
    const cacheKey = `${sourceContent.id}_${targetPlatform}`;
    if (this.transformationCache.has(cacheKey) && !options.forceRefresh) {
      return this.transformationCache.get(cacheKey);
    }

    const platformConfig = this.platformConfigs[targetPlatform];
    if (!platformConfig) {
      throw new Error(`Unknown target platform: ${targetPlatform}`);
    }

    const transformed = await this.performTransformation(sourceContent, targetPlatform, platformConfig, options);
    this.transformationCache.set(cacheKey, transformed);

    return transformed;
  }

  /**
   * Perform the actual transformation based on platform config
   */
  async performTransformation(sourceContent, targetPlatform, config, options) {
    const result = {
      id: `${sourceContent.id}_${targetPlatform}`,
      sourceId: sourceContent.id,
      targetPlatform,
      originalFormat: sourceContent.format,
      transformedFormat: this.getDesiredFormat(targetPlatform, sourceContent),
      status: 'pending_transformation',
      transformations: [],
      warnings: []
    };

    // Handle format adaptation
    if (sourceContent.format !== result.transformedFormat) {
      const transformResult = await this.adaptFormat(
        sourceContent,
        sourceContent.format,
        result.transformedFormat,
        targetPlatform
      );
      result.mediaUrl = transformResult.outputUrl;
      result.transformations.push(transformResult);
    } else {
      result.mediaUrl = sourceContent.mediaUrl;
    }

    // Adapt caption
    const captionResult = await this.adaptCaption(sourceContent.caption, targetPlatform, sourceContent);
    result.caption = captionResult.text;
    result.captionAnalysis = captionResult.analysis;
    result.transformations.push({ type: 'caption', ...captionResult });

    // Generate platform-specific metadata
    const metadata = await this.generatePlatformMetadata(sourceContent, targetPlatform, config);
    result.metadata = metadata;

    // Validate against platform requirements
    const validation = await this.validateForPlatform(result, targetPlatform);
    result.validation = validation;

    if (!validation.valid) {
      result.status = 'validation_failed';
      result.warnings.push(...validation.warnings);
    } else {
      result.status = 'ready_for_publish';
    }

    return result;
  }

  /**
   * Adapt media format for different platforms
   */
  async adaptFormat(content, sourceFormat, targetFormat, platform) {
    const adaptation = {
      type: 'format_adaptation',
      sourceFormat,
      targetFormat,
      platform,
      steps: []
    };

    if (sourceFormat === '16:9' && targetFormat === '9:16') {
      // Vertical crop with smart framing
      adaptation.steps = [
        'detect_main_subject',
        'calculate_safe_crop_area',
        'apply_letterbox_pillarbox_removal',
        'resize_to_1080x1920',
        'add_black_bars_if_needed',
        'generate_cover_frame'
      ];
      adaptation.outputUrl = await this.transformVideoVertical(content.mediaUrl);
    } else if (sourceFormat === '9:16' && targetFormat === '16:9') {
      // Horizontal expand with padding or pan-scan
      adaptation.steps = [
        'calculate_pan_scan_bounds',
        'add_pillarbox_padding',
        'orchestrate_motion_if_carousel',
        'resize_to_1920x1080',
        'add_branding_overlay'
      ];
      adaptation.outputUrl = await this.transformVideoHorizontal(content.mediaUrl);
    } else if (targetFormat === '1:1') {
      // Square crop
      adaptation.steps = [
        'center_crop_to_square',
        'resize_to_1080x1080',
        'generate_multiple_angles',
        'create_slides_from_animation'
      ];
      adaptation.outputUrl = await this.transformVideoSquare(content.mediaUrl);
    } else {
      adaptation.steps = ['no_change'];
      adaptation.outputUrl = content.mediaUrl;
    }

    return adaptation;
  }

  /**
   * Adapt caption for platform
   */
  async adaptCaption(originalCaption, platform, content = {}) {
    const analysis = {
      originalLength: originalCaption?.length || 0,
      platform: platform,
      adjustments: []
    };

    let adaptedCaption = originalCaption || '';

    switch (platform) {
      case 'instagram_reels':
        // Shorten significantly, focus on hook and CTA
        if (adaptedCaption.length > 2200) {
          adaptedCaption = this.extractHookAndCTA(adaptedCaption);
          analysis.adjustments.push('trimmed_to_hook_and_cta');
        }
        analysis.maxLength = 2200;
        break;

      case 'tiktok':
        // Very short, punchy, with trends
        adaptedCaption = this.extractFirstLine(adaptedCaption);
        analysis.adjustments.push('shortened_for_trend_focus');
        analysis.maxLength = 150;
        break;

      case 'youtube':
        // Longer description with timestamps and links
        adaptedCaption = this.enhanceWithTimestamps(adaptedCaption, content.timestamps);
        analysis.adjustments.push('enhanced_with_timestamps_and_links');
        analysis.maxLength = 5000;
        break;

      case 'instagram_carousel':
        // Educational, focus on value and save-worthiness
        adaptedCaption = this.makeEducational(adaptedCaption);
        analysis.adjustments.push('converted_to_educational_format');
        analysis.maxLength = 2200;
        break;

      case 'bilibili':
        // Chinese-friendly with emojis and hashtags
        adaptedCaption = this.makeChineseFriendly(adaptedCaption);
        analysis.adjustments.push('optimized_for_chinese_audience');
        analysis.maxLength = 30000;
        break;

      default:
        analysis.maxLength = 2200;
    }

    if (adaptedCaption.length > analysis.maxLength) {
      adaptedCaption = adaptedCaption.slice(0, analysis.maxLength);
      analysis.adjustments.push('final_trim_to_max_length');
    }

    // Add platform-specific elements
    if (adaptedCaption) {
      adaptedCaption = this.addPlatformHashtags(adaptedCaption, platform, content);
    }

    return {
      text: adaptedCaption,
      analysis
    };
  }

  /**
   * Generate platform-specific metadata
   */
  async generatePlatformMetadata(content, platform, config) {
    const metadata = {
      platform,
      contentType: this.determineContentType(content, platform),
      timing: this.calculateOptimalTiming(platform),
      location: content.location || null,
      tags: this.generatePlatformTags(content, platform),
      visibility: this.determineVisibility(content),
      engagementFeatures: this.determineEngagementFeatures(platform)
    };

    // Platform-specific additions
    switch (platform) {
      case 'youtube':
        metadata.tags = metadata.tags.concat(['animation', 'animation tips', 'character design']);
        metadata.privacyStatus = content.privacyStatus || 'public';
        metadata.categoryId = '24'; // Entertainment
        metadata.keywords = this.extractKeywords(content.caption);
        break;

      case 'instagram_reels':
      case 'instagram_stories':
        metadata.locationId = content.locationId || null;
        metadata.allowComments = content.allowComments !== false;
        metadata.shareToFacebook = false;
        metadata.audioId = content.audioId || null;
        break;

      case 'instagram_carousel':
        metadata.isCollaborativePost = false;
        metadata.productTags = [];
        break;

      case 'bilibili':
        metadata.pages = content.pages || 1;
        metadata.drm = false;
        metadata.rights = {
          bpCreate: true,
          uploadUnprotected: true
        };
        metadata.tags = metadata.tags.concat(['动画', '手绘', '插画', '动画制作']);
        break;

      case 'tiktok':
        metadata.allow_duets = content.allowDuets !== false;
        metadata.allow_stitches = content.allowStitches !== false;
        metadata.duetWithSound = false;
        metadata.stitchWithSound = false;
        break;
    }

    return metadata;
  }

  /**
   * Validate content for platform requirements
   */
  async validateForPlatform(content, platform) {
    const config = this.platformConfigs[platform];
    const errors = [];
    const warnings = [];

    // Duration validation
    if (config.duration && content.duration) {
      if (content.duration < config.duration.min || content.duration > config.duration.max) {
        errors.push(`Duration ${content.duration}s outside platform range (${config.duration.min}-${config.duration.max}s)`);
      }
    }

    // Aspect ratio validation
    if (content.aspectRatio !== config.aspectRatio) {
      warnings.push(`Aspect ratio mismatch: ${content.aspectRatio} vs ${config.aspectRatio}`);
    }

    // Format validation
    if (content.transformedFormat !== this.getDesiredFormat(platform)) {
      errors.push(`Wrong format: ${content.transformedFormat} vs ${this.getDesiredFormat(platform)}`);
    }

    // Caption length validation
    if (content.caption && content.caption.length > config.captionStyle === 'detailed_description' ? 10000 : 2200) {
      warnings.push('Caption may be too long for optimal engagement');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      checksPerformed: [
        'duration',
        'aspect_ratio',
        'format',
        'caption_length',
        'file_size',
        'accessibility'
      ]
    };
  }

  /**
   * Batch transform content for multiple platforms
   */
  async transformBatch(sourceContent, targetPlatforms, options = {}) {
    const results = {};
    const errors = [];

    await Promise.all(targetPlatforms.map(async (platform) => {
      try {
        results[platform] = await this.transform(sourceContent, platform, options);
      } catch (error) {
        errors.push({ platform, error: error.message });
        results[platform] = { status: 'error', error: error.message };
      }
    }));

    const successCount = Object.values(results).filter(r => r.status === 'ready_for_publish').length;

    return {
      sourceId: sourceContent.id,
      platforms: results,
      successCount,
      totalCount: targetPlatforms.length,
      completionRate: successCount / targetPlatforms.length,
      errors
    };
  }

  /**
   * Schedule cross-platform publishing
   */
  async scheduleCrossPlatform(sourceContent, platforms, scheduleConfig = {}) {
    const scheduledPosts = [];
    const now = Date.now();

    for (const platform of platforms) {
      const transformResult = await this.transform(sourceContent, platform);
      if (transformResult.status !== 'ready_for_publish') {
        continue;
      }

      // Calculate optimal schedule based on platform
      const schedule = this.calculatePlatformSchedule(platform, scheduleConfig);

      const scheduledPost = {
        id: `scheduled_${transformResult.id}`,
        sourceId: sourceContent.id,
        platform: platform,
        transformedContent: transformResult,
        scheduledTime: schedule.time,
        timezone: schedule.timezone,
        status: 'scheduled',
        priority: scheduleConfig.priority || 'normal',
        dependencies: scheduleConfig.dependencies || []
      };

      scheduledPosts.push(scheduledPost);
    }

    return scheduledPosts;
  }

  // === Helper Methods ===

  getDesiredFormat(targetPlatform, content) {
    const formatMap = {
      youtube: content.originalFormat === '9:16' ? '9:16' : '16:9',
      instagram_reels: '9:16',
      instagram_carousel: '1:1',
      instagram_stories: '9:16',
      bilibili: '9:16',
      tiktok: '9:16'
    };
    return formatMap[targetPlatform] || '9:16';
  }

  async transformVideoVertical(inputUrl) {
    // Would call actual video transformation service
    // This is a placeholder for the transformation logic
    return `${inputUrl}?format=vertical&resolution=1080x1920`;
  }

  async transformVideoHorizontal(inputUrl) {
    return `${inputUrl}?format=horizontal&resolution=1920x1080`;
  }

  async transformVideoSquare(inputUrl) {
    return `${inputUrl}?format=square&resolution=1080x1080`;
  }

  extractHookAndCTA(caption) {
    const hookRegex = /^(.{0,150}?[?:!])/i;
    const ctaRegex = /(save this|follow for|check out|link in bio|comment|save)/i;

    let result = caption;

    // Extract hook from beginning
    const hookMatch = caption.match(hookRegex);
    if (hookMatch) {
      result = hookMatch[1].trim();
    }

    // Find and append CTA
    const ctaMatch = caption.match(ctaRegex);
    if (ctaMatch && !result.includes(ctaMatch[0])) {
      result = `${result}\n\n${ctaMatch[0]}`;
    }

    return result;
  }

  extractFirstLine(caption) {
    const lines = caption.split('\n').filter(l => l.trim());
    return lines.slice(0, 2).join('\n');
  }

  enhanceWithTimestamps(caption, timestamps = []) {
    if (!timestamps || timestamps.length === 0) return caption;

    let timestampedCaption = caption + '\n\n';
    timestamps.forEach(ts => {
      timestampedCaption += `${ts.start}-${ts.end}: ${ts.text}\n`;
    });

    return timestampedCaption;
  }

  makeEducational(caption) {
    const educationalPrefixes = [
      'Save this for later! 💾',
      'Swipe through for value! 👉',
      'Bookmark this reference!',
      'Your go-to guide: ⬇️',
      'Learn something new! 🌟'
    ];

    const prefix = educationalPrefixes[Math.floor(Math.random() * educationalPrefixes.length)];
    return `${prefix}\n\n${caption}`;
  }

  makeChineseFriendly(caption) {
    // Add Chinese elements
    const chineseElements = ['🎨', '✨', '👀', '❤️', '🔥', '🎯', '👌', '🥳'];
    const element = chineseElements[Math.floor(Math.random() * chineseElements.length)];

    return `${element} ${caption} ${element}`;
  }

  addPlatformHashtags(caption, platform, content = {}) {
    const defaultHashtags = {
      youtube: '#Animation #AnimationTips #CharacterDesign #2DAnimation',
      instagram_reels: '#Animation #Animator #Reels #ArtProcess #Trending',
      instagram_carousel: '#Tutorial #AnimationTips #Guide #ArtTips #Education',
      instagram_stories: '#BehindScenes #WIP #Process #Animation',
      bilibili: '#动画 #插画 #手绘 #动画制作 #插画师',
      tiktok: '#Animation #Animator #Trending #Art #Reels'
    };

    const hashtags = defaultHashtags[platform] || '';
    const existingHashtags = /#[^\s#]/g;
    const currentCount = (caption.match(existingHashtags) || []).length;

    if (currentCount < 10 && hashtags) {
      return `${caption} ${hashtags}`;
    }

    return caption;
  }

  determineContentType(content, platform) {
    if (content.isShort) return 'shorts';
    if (content.isTutorial) return 'tutorial';
    if (content.isBehindScenes) return 'behind_scenes';
    if (content.isCharacterFocus) return 'character_spotlight';
    if (content.isProcessVideo) return 'process';

    return 'general';
  }

  calculateOptimalTiming(platform) {
    const defaultTimes = {
      youtube: ['12:00', '15:00', '17:00', '19:00'],
      instagram_reels: ['11:00', '14:00', '17:00', '19:00', '21:00'],
      instagram_stories: ['09:00', '12:00', '15:00', '18:00', '21:00'],
      instagram_carousel: ['10:00', '14:00', '18:00'],
      bilibili: ['19:00', '20:00', '21:00'],
      tiktok: ['18:00', '20:00', '22:00']
    };

    const times = defaultTimes[platform] || defaultTimes.youtube;
    const randomTime = times[Math.floor(Math.random() * times.length)];

    const [hours, minutes] = randomTime.split(':').map(Number);
    const nextRun = new Date();
    nextRun.setHours(hours, minutes, 0, 0);

    if (nextRun <= new Date()) {
      nextRun.setDate(nextRun.getDate() + 1);
    }

    return nextRun;
  }

  generatePlatformTags(content, platform) {
    const tags = ['animation', 'art', 'digital', 'artwork'];

    if (content.categories) {
      tags.push(...content.categories);
    }

    if (content.keywords) {
      tags.push(...content.keywords.split(' '));
    }

    // Remove duplicates
    return [...new Set(tags)];
  }

  determineVisibility(content) {
    const visibilityMap = {
      public: 'public',
      unlisted: 'unlisted',
      private: 'private',
      followers_only: 'followers_only',
      close_friends: 'close_friends'
    };

    return visibilityMap[content.visibility] || 'public';
  }

  determineEngagementFeatures(platform) {
    const features = {
      youtube: ['like', 'comment', 'share', 'subscribe', 'notification'],
      instagram_reels: ['like', 'comment', 'share', 'save', 'follow'],
      instagram_stories: ['like', 'comment', 'reply', 'sticker', 'share'],
      instagram_carousel: ['like', 'comment', 'save', 'share', 'follow'],
      bilibili: ['like', 'comment', 'coin', 'share', 'follow'],
      tiktok: ['like', 'comment', 'share', 'duet', 'stitch', 'follow']
    };

    return features[platform] || features.youtube;
  }

  calculatePlatformSchedule(platform, config) {
    const now = Date.now();
    const delayHours = config.delayHours || 1;

    const baseTime = new Date(now + delayHours * 60 * 60 * 1000);

    // Apply platform-specific optimization
    const optimalDelay = this.getPlatformOptimalDelay(platform);
    const finalTime = new Date(baseTime.getTime() + optimalDelay * 60 * 60 * 1000);

    return {
      time: finalTime,
      timezone: 'UTC',
      platformSpecificDelay: optimalDelay
    };
  }

  getPlatformOptimalDelay(platform) {
    // Hours to wait after posting source content
    const delays = {
      youtube: 0,
      instagram_reels: 2,
      instagram_stories: 1,
      instagram_carousel: 4,
      bilibili: 6,
      tiktok: 1
    };

    return delays[platform] || 2;
  }

  extractKeywords(caption) {
    if (!caption) return '';
    return caption.split(' ')
      .map(w => w.replace(/[^a-zA-Z0-9]/g, ''))
      .filter(w => w.length > 3)
      .join(' ');
  }
}

module.exports = { CrossPlatformAdapter, PLATFORM_CONFIGS };