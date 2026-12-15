/**
 * YouTube Channel Distribution Logic
 * Handles @NatkhatToons-n5 specific distribution rules
 */

const YOUTUBE_CHANNEL_CONFIG = {
  channelId: "NatkhatToons-n5",
  channelHandle: "@NatkhatToons-n5",

  // Content categories for this channel
  contentCategories: [
    "animation",
    "kids_entertainment",
    "educational",
    "comedy",
    "storytelling"
  ],

  // Target audience
  targetAudience: {
    ageRange: "4-12",
    primaryLanguage: "en",
    regions: ["US", "IN", "GB", "CA", "AU"],
    interests: ["cartoons", "animation", "funny_videos", "kids_shows", "educational_content"]
  },

  // Brand guidelines
  brandGuidelines: {
    tone: "friendly, energetic, educational",
    colorPalette: ["#FF6B6B", "#4ECDC4", "#FFD93D", "#6BCB77", "#FF8E72"],
    logoUsage: "required_on_thumbnails",
    introOutro: "use_standard_bumpers",
    musicStyle: "upbeat, royalty_free",
    captionStyle: "simple, emoji_friendly, bilingual_hi_en"
  },

  // Distribution strategies per content type
  strategies: {
    shorts: {
      frequency: "daily",
      bestTimes: ["12:00", "15:00", "18:00", "20:00"],
      contentPillars: [
        "quick_laughs",
        "animation_tips",
        "character_spotlight",
        "behind_scenes",
        "fan_interaction"
      ],
      hooks: [
        "Wait for the ending... 😂",
        "POV: You're an animator",
        "This took 50 hours to make...",
        "Kids vs Adults reaction",
        "Animation hack you need to know"
      ],
      ctaVariations: [
        "Subscribe for daily animations! 🎨",
        "Like if you enjoyed! ❤️",
        "Comment your favorite character! 👇",
        "Share with a friend who needs a laugh! 🤣",
        "Turn on notifications! 🔔"
      ],
      hashtagSets: {
        default: ["#shorts", "#animation", "#kidscontent", "#funny", "#viral"],
        educational: ["#shorts", "#animation", "#learnontiktok", "#arttips", "#drawing"],
        comedy: ["#shorts", "#funny", "#comedy", "#relatable", "#humor"],
        behind_scenes: ["#shorts", "#animation", "#behindthescenes", "#process", "#artist"]
      }
    },

    regular: {
      frequency: "weekly",
      bestTimes: ["14:00", "16:00", "18:00", "20:00"],
      contentPillars: [
        "full_stories",
        "educational_series",
        "character_adventures",
        "collaboration",
        "special_events"
      ],
      structure: {
        intro: "0-15s: Hook + brand intro",
        setup: "15-60s: Establish premise",
        conflict: "60-180s: Main content",
        resolution: "180-300s: Payoff",
        outro: "300-330s: CTA + end screen"
      },
      seoStrategy: {
        titleFormula: "[Hook] | [Topic] | @NatkhatToons-n5",
        descriptionTemplate: `
{hook}
{summary}

🎬 WATCH NEXT: {related_video}
🔔 SUBSCRIBE: {channel_url}
📱 FOLLOW: {social_links}

#animation #kids #cartoon #funny #family
        `.trim(),
        tagsStrategy: "mix_branded_generic_trending",
        chaptersEnabled: true,
        chaptersFromScript: true
      }
    },

    community: {
      frequency: "3x/week",
      bestTimes: ["10:00", "14:00", "19:00"],
      postTypes: [
        { type: "poll", weight: 0.3, template: "Which {topic} should we animate next? 🎨" },
        { type: "image", weight: 0.25, template: "Behind the scenes of {video_title} 👀" },
        { type: "text", weight: 0.2, template: "Quick question for our animators! 🤔" },
        { type: "video_clip", weight: 0.15, template: "Sneak peek: {upcoming_content} 🎬" },
        { type: "quiz", weight: 0.1, template: "Guess the character! 🎭" }
      ],
      engagementTactics: [
        "reply_to_first_100_comments",
        "pin_best_fan_comment",
        "feature_fan_art_friday",
        "answer_questions_in_next_video"
      ]
    }
  },

  // Cross-posting rules
  crossPosting: {
    toShorts: {
      enabled: true,
      sourceVideos: "regular",
      selectionCriteria: "high_retention_segments",
      maxShortsPerVideo: 3,
      minSegmentDuration: 15,
      maxSegmentDuration: 60,
      addWatermark: true,
      watermarkText: "@NatkhatToons-n5",
      customCTA: "Watch the full video! 👆"
    },
    fromInstagram: {
      enabled: true,
      sourceFormats: ["reels"],
      adaptation: "remove_watermark_add_youtube_cta",
      scheduleDelay: "24h" // Wait 24h after IG post
    }
  },

  // Monetization settings
  monetization: {
    adFormats: ["pre_roll", "mid_roll", "post_roll", "overlay", "sponsored"],
    midRollInterval: 8, // minutes
    sponsoredContentDisclosure: true,
    affiliateLinks: true,
    merchandiseShelf: true,
    superChat: true,
    channelMemberships: true
  },

  // Distribution rules
  distributionRules: {
    autoPublish: true,
    crossPostToShorts: true,
    generateShortsFromLong: true,
    communityPostFrequency: "3x_weekly",
    analyticsCallback: '/api/agent-reach/analytics/youtube'
  },

  // YouTube channel URL
  channelUrl: 'https://youtube.com/@NatkhatToons-n5',

  // Analytics focus areas
  analyticsFocus: {
    primaryMetrics: ["views", "watch_time", "subscriber_growth", "revenue"],
    secondaryMetrics: ["ctr", "avg_view_duration", "engagement_rate", "share_rate"],
    retentionBenchmarks: {
      shorts: { "0s": 100, "15s": 70, "30s": 50, "60s": 35 },
      regular: { "0s": 100, "30s": 60, "60s": 45, "50%": 35, "100%": 15 }
    },
    viralThreshold: {
      shorts: 100000, // views in 24h
      regular: 50000 // views in 24h
    }
  }
};

class YouTubeDistributionEngine {
  constructor(config = YOUTUBE_CHANNEL_CONFIG) {
    this.config = config;
    this.contentQueue = [];
    this.publishedHistory = new Map();
    this.analyticsCache = new Map();
  }

  /**
   * Determine optimal posting time based on content type and analytics
   */
  getOptimalPostTime(contentType, customDate = null) {
    const strategy = this.config.strategies[contentType];
    if (!strategy || !strategy.bestTimes) {
      return new Date(); // fallback to now
    }

    const baseDate = customDate || new Date();
    const times = strategy.bestTimes;

    // Simple round-robin for now; could be enhanced with ML
    const dayIndex = baseDate.getDate() % times.length;
    const [hours, minutes] = times[dayIndex].split(':').map(Number);

    const postTime = new Date(baseDate);
    postTime.setHours(hours, minutes, 0, 0);

    // If time has passed today, schedule for tomorrow
    if (postTime <= new Date()) {
      postTime.setDate(postTime.getDate() + 1);
    }

    return postTime;
  }

  /**
   * Generate content metadata for YouTube upload
   */
  generateMetadata(content, contentType) {
    const strategy = this.config.strategies[contentType];
    const brand = this.config.brandGuidelines;

    const metadata = {
      title: this.generateTitle(content, contentType),
      description: this.generateDescription(content, contentType),
      tags: this.generateTags(content, contentType),
      categoryId: "24", // Entertainment
      defaultLanguage: "en",
      defaultAudioLanguage: "en",
      madeForKids: true,
      selfDeclaredMadeForKids: true,
      privacyStatus: "public",
      license: "youtube",
      embeddingAllowed: true,
      publicStatsViewable: true,
      notifySubscribers: true,
      thumbnail: content.thumbnail || this.generateThumbnailPrompt(content, contentType),
      playlistId: this.getPlaylistId(contentType),
      endScreen: this.generateEndScreen(contentType),
      cards: this.generateCards(content, contentType),
      chapters: contentType === 'regular' && content.chapters ? content.chapters : null,
      recordingDetails: {
        locationDescription: "Studio",
        recordingDate: new Date().toISOString().split('T')[0]
      }
    };

    // Add Shorts-specific metadata
    if (contentType === 'shorts') {
      metadata.shortFormVideoDetails = {
        isShorts: true
      };
    }

    return metadata;
  }

  /**
   * Generate optimized title
   */
  generateTitle(content, contentType) {
    const maxLength = contentType === 'shorts' ? 100 : 100;
    let title = content.title || content.topic || 'Amazing Animation!';

    // Add channel branding for regular videos
    if (contentType === 'regular') {
      const suffix = ' | @NatkhatToons-n5';
      if (title.length + suffix.length <= maxLength) {
        title += suffix;
      }
    }

    // Add emoji for Shorts
    if (contentType === 'shorts' && !title.match(/[\u{1F300}-\u{1F9FF}]/u)) {
      const emojis = ['😂', '🎨', '✨', '🤣', '😱', '🔥'];
      title += ` ${emojis[Math.floor(Math.random() * emojis.length)]}`;
    }

    return title.slice(0, maxLength);
  }

  /**
   * Generate description with SEO optimization
   */
  generateDescription(content, contentType) {
    const strategy = this.config.strategies[contentType];

    if (contentType === 'shorts') {
      return this.generateShortsDescription(content);
    }

    const template = strategy.seoStrategy?.descriptionTemplate || '';
    const relatedVideo = this.getRelatedVideo(content.topic);
    const channelUrl = this.config.channelUrl;
    const socialLinks = this.getSocialLinks();

    return template
      .replace('{hook}', content.hook || `Watch this amazing ${content.topic}!`)
      .replace('{summary}', content.summary || content.description || '')
      .replace('{related_video}', relatedVideo)
      .replace('{channel_url}', channelUrl)
      .replace('{social_links}', socialLinks)
      .slice(0, 5000);
  }

  /**
   * Generate Shorts-specific description
   */
  generateShortsDescription(content) {
    const hashtags = this.config.strategies.shorts.hashtagSets.default.join(' ');
    const cta = this.getRandomCTA('shorts');

    return `${content.hook || content.title}\n\n${cta}\n\n${hashtags}`.slice(0, 5000);
  }

  /**
   * Generate tags for SEO
   */
  generateTags(content, contentType) {
    const baseTags = [
      'animation',
      'kids',
      'cartoon',
      'funny',
      'family',
      'entertainment',
      'NatkhatToons',
      content.topic?.toLowerCase().replace(/\s+/g, '_') || 'animation'
    ];

    const contentTags = content.tags || [];
    const pillarTags = this.getPillarTags(content.contentPillar);

    const allTags = [...new Set([...baseTags, ...contentTags, ...pillarTags])];
    return allTags.slice(0, 15); // YouTube limit
  }

  /**
   * Get playlist ID for content type
   */
  getPlaylistId(contentType) {
    const playlists = {
      shorts: 'PL_Shorts_NatkhatToons',
      regular: 'PL_Main_Content_NatkhatToons',
      educational: 'PL_Educational_NatkhatToons',
      comedy: 'PL_Comedy_NatkhatToons'
    };
    return playlists[contentType] || playlists.regular;
  }

  /**
   * Generate end screen elements
   */
  generateEndScreen(contentType) {
    return {
      elements: [
        { type: 'video', content: 'latest', position: 'top_left' },
        { type: 'subscribe', channelId: this.config.channelId, position: 'bottom_right' },
        { type: 'playlist', playlistId: this.getPlaylistId(contentType), position: 'top_right' },
        { type: 'link', url: 'https://linktr.ee/natkhattoons', position: 'bottom_left' }
      ]
    };
  }

  /**
   * Generate info cards
   */
  generateCards(content, contentType) {
    return [
      {
        type: 'video',
        videoId: this.getRelatedVideoId(content.topic),
        startTime: '00:30',
        teaserText: 'Watch next!'
      },
      {
        type: 'playlist',
        playlistId: this.getPlaylistId(contentType),
        startTime: '01:00',
        teaserText: 'More videos'
      }
    ];
  }

  /**
   * Generate thumbnail prompt for AI generation
   */
  generateThumbnailPrompt(content, contentType) {
    const brand = this.config.brandGuidelines;
    const style = contentType === 'shorts' ? 'vertical, mobile-optimized' : '16:9, high contrast';

    return {
      prompt: `YouTube thumbnail for kids animation channel "${content.title}". ${style}. Bright colors: ${brand.colorPalette.join(', ')}. Include channel logo. Expressive character faces. Text: "${content.title.slice(0, 30)}". Style: ${brand.tone}.`,
      dimensions: contentType === 'shorts' ? '1080x1920' : '1280x720',
      format: 'png',
      brandElements: ['logo', 'color_palette', 'character_style']
    };
  }

  /**
   * Validate content against quality gates
   */
  validateContent(content, contentType) {
    const gates = {
      minResolution: contentType === 'shorts' ? '1080x1920' : '1920x1080',
      minDuration: contentType === 'shorts' ? 15 : 60,
      maxDuration: contentType === 'shorts' ? 60 : 43200,
      hasAudio: true,
      hasThumbnail: true,
      metadataComplete: true
    };

    const errors = [];
    const warnings = [];

    if (content.duration < gates.minDuration) {
      errors.push(`Duration too short: ${content.duration}s (min: ${gates.minDuration}s)`);
    }

    if (content.duration > gates.maxDuration) {
      errors.push(`Duration too long: ${content.duration}s (max: ${gates.maxDuration}s)`);
    }

    if (!content.thumbnail) {
      warnings.push('No thumbnail provided - will auto-generate');
    }

    if (!content.title || content.title.length < 5) {
      errors.push('Title too short or missing');
    }

    if (contentType === 'regular' && (!content.description || content.description.length < 50)) {
      warnings.push('Description very short - SEO may be impacted');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      gates
    };
  }

  /**
   * Schedule content for publishing
   */
  scheduleContent(content, contentType, options = {}) {
    const postTime = options.scheduledTime || this.getOptimalPostTime(contentType, options.date);
    const metadata = this.generateMetadata(content, contentType);
    const validation = this.validateContent(content, contentType);

    if (!validation.valid) {
      throw new Error(`Content validation failed: ${validation.errors.join(', ')}`);
    }

    const scheduledItem = {
      id: `yt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      channelId: this.config.channelId,
      contentType,
      content,
      metadata,
      scheduledTime: postTime.toISOString(),
      timezone: 'UTC',
      status: 'scheduled',
      validation,
      options: {
        autoPublish: this.config.distributionRules.autoPublish,
        crossPostToShorts: contentType === 'regular' && this.config.distributionRules.crossPostToShorts,
        generateShorts: contentType === 'regular' && this.config.distributionRules.generateShortsFromLong,
        ...options
      },
      createdAt: new Date().toISOString()
    };

    this.contentQueue.push(scheduledItem);
    this.contentQueue.sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));

    return scheduledItem;
  }

  /**
   * Get content queue
   */
  getQueue(status = null) {
    if (status) {
      return this.contentQueue.filter(item => item.status === status);
    }
    return [...this.contentQueue];
  }

  /**
   * Process due content
   */
  async processDueContent(youtubeApi) {
    const now = new Date();
    const due = this.contentQueue.filter(item =>
      item.status === 'scheduled' && new Date(item.scheduledTime) <= now
    );

    const results = [];
    for (const item of due) {
      try {
        item.status = 'publishing';
        const result = await this.publishContent(item, youtubeApi);
        item.status = 'published';
        item.publishedAt = new Date().toISOString();
        item.result = result;
        this.publishedHistory.set(item.id, item);
        results.push({ id: item.id, success: true, result });
      } catch (error) {
        item.status = 'failed';
        item.error = error.message;
        results.push({ id: item.id, success: false, error: error.message });
      }
    }

    return results;
  }

  /**
   * Publish content to YouTube
   */
  async publishContent(item, youtubeApi) {
    // This would use the YouTube Data API v3
    // Implementation depends on youtubeApi client
    const { content, metadata, contentType } = item;

    const uploadParams = {
      part: ['snippet', 'status', 'contentDetails'],
      requestBody: {
        snippet: {
          title: metadata.title,
          description: metadata.description,
          tags: metadata.tags,
          categoryId: metadata.categoryId,
          defaultLanguage: metadata.defaultLanguage,
          defaultAudioLanguage: metadata.defaultAudioLanguage
        },
        status: {
          privacyStatus: metadata.privacyStatus,
          license: metadata.license,
          embeddingAllowed: metadata.embeddingAllowed,
          publicStatsViewable: metadata.publicStatsViewable,
          notifySubscribers: metadata.notifySubscribers,
          madeForKids: metadata.madeForKids,
          selfDeclaredMadeForKids: metadata.selfDeclaredMadeForKids
        }
      },
      media: {
        body: content.videoFile // Readable stream
      }
    };

    const response = await youtubeApi.videos.insert(uploadParams);
    const videoId = response.data.id;

    // Add to playlist
    if (metadata.playlistId) {
      await youtubeApi.playlistItems.insert({
        part: ['snippet'],
        requestBody: {
          snippet: {
            playlistId: metadata.playlistId,
            resourceId: { kind: 'youtube#video', videoId }
          }
        }
      });
    }

    // Set thumbnail
    if (metadata.thumbnail && content.thumbnailFile) {
      await youtubeApi.thumbnails.set({
        videoId,
        media: { body: content.thumbnailFile }
      });
    }

    // Set end screen and cards (requires additional API calls)

    return { videoId, url: `https://youtube.com/watch?v=${videoId}` };
  }

  // Helper methods
  getRandomCTA(contentType) {
    const ctas = this.config.strategies[contentType]?.ctaVariations ||
                 this.config.strategies.shorts.ctaVariations;
    return ctas[Math.floor(Math.random() * ctas.length)];
  }

  getPillarTags(pillar) {
    const pillarTagMap = {
      quick_laughs: ['funny', 'comedy', 'lol', 'humor'],
      animation_tips: ['tutorial', 'howto', 'animation_tips', 'learn'],
      character_spotlight: ['character', 'original_character', 'oc', 'design'],
      behind_scenes: ['behindthescenes', 'process', 'making_of', 'artist'],
      fan_interaction: ['community', 'fans', 'qa', 'questions'],
      full_stories: ['story', 'storytime', 'narrative', 'adventure'],
      educational_series: ['educational', 'learn', 'science', 'facts'],
      character_adventures: ['adventure', 'series', 'episodes', 'journey'],
      collaboration: ['collab', 'collaboration', 'guest', 'together'],
      special_events: ['special', 'event', 'holiday', 'celebration']
    };
    return pillarTagMap[pillar] || [];
  }

  getRelatedVideo(topic) {
    // Would query YouTube API for related videos
    return `https://youtube.com/@NatkhatToons-n5`;
  }

  getRelatedVideoId(topic) {
    // Would return actual video ID
    return 'latest';
  }

  getSocialLinks() {
    return 'Instagram: @clipnest7876 | TikTok: @natkhattoons';
  }
}

module.exports = { YOUTUBE_CHANNEL_CONFIG, YouTubeDistributionEngine };