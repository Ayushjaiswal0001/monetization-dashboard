/**
 * Instagram Channel Distribution Logic
 * Handles @clipnest7876 specific distribution rules
 */

const INSTAGRAM_CHANNEL_CONFIG = {
  channelId: "clipnest7876",
  channelHandle: "@clipnest7876",
  businessAccountId: "${INSTAGRAM_BUSINESS_ACCOUNT_ID}",

  // Content categories for this channel
  contentCategories: [
    "animation_reels",
    "art_process",
    "character_design",
    "animation_tips",
    "behind_scenes",
    "fan_art_features",
    "collaborations",
    "educational_carousels"
  ],

  // Target audience
  targetAudience: {
    ageRange: "13-30",
    primaryLanguage: "en",
    regions: ["US", "IN", "BR", "MX", "ID"],
    interests: ["animation", "digital_art", "character_design", "drawing_tutorials", "art_process", "reels"]
  },

  // Brand guidelines
  brandGuidelines: {
    tone: "inspiring, educational, community-focused",
    colorPalette: ["#E1306C", "#F77737", "#FCAF45", "#833AB4", "#FD1D1D"],
    logoUsage: "subtle_watermark_bottom_right",
    coverStyle: "consistent_branded_templates",
    captionStyle: "storytelling_with_value_then_cta",
    hashtagStrategy: "mix_niche_broad_branded",
    storyAesthetic: "clean_minimal_with_brand_colors"
  },

  // Distribution strategies per content type
  strategies: {
    reels: {
      frequency: "daily",
      bestTimes: ["11:00", "14:00", "17:00", "19:00", "21:00"],
      contentPillars: [
        "animation_showcase",
        "process_timelapse",
        "character_reveal",
        "tips_and_tricks",
        "before_after",
        "trend_adaptation",
        "qa_session"
      ],
      hooks: {
        visual: [
          "Empty canvas → Masterpiece in 30s",
          "POV: Drawing your OC",
          "Animation secret nobody tells you",
          "Watch this character come alive",
          "The tool that changed my art"
        ],
        audio: [
          "Trending sound + original animation",
          "ASMR drawing sounds",
          "Voiceover: 'Here's how I...'",
          "Music sync to animation beats",
          "Tutorial narration"
        ]
      },
      ctaVariations: [
        "Save for later! 💾",
        "Follow for daily animation tips! ✨",
        "Comment 'DRAW' for a tutorial! 🎨",
        "Share with an artist friend! 🤝",
        "Turn on post notifications! 🔔",
        "Which character next? Vote below! 🗳️"
      ],
      hashtagSets: {
        animation_showcase: ["#animation", "#animator", "#2danimation", "#framebyframe", "#animationprocess", "#indieanimation", "#animationart", "#artoftheday"],
        process_timelapse: ["#artprocess", "#timelapse", "#speeddrawing", "#drawingprocess", "#artistsoninstagram", "#digitalart", "#illustration", "#conceptart"],
        character_reveal: ["#characterdesign", "#originalcharacter", "#oc", "#characterart", "#conceptart", "#characterconcept", "#designprocess", "#illustration"],
        tips_and_tricks: ["#animationtips", "#arttips", "#drawingtips", "#arttutorial", "#learntodraw", "#animationhack", "#procreate", "#digitalarttips"],
        before_after: ["#beforeafter", "#arttransformation", "#drawingprogress", "#artjourney", "#improvement", "#practice", "#consistency", "#growth"],
        trend_adaptation: ["#reelstrending", "#trendingreels", "#viralreels", "#instagramreels", "#explorepage", "#fyp", "#trend", "#reels"],
        qa_session: ["#askmeanything", "#artistqa", "#animationqa", "#artquestions", "#community", "#engagement", "#interactive", "#yourquestions"]
      },
      coverTemplates: {
        animation_showcase: "Character close-up with play button",
        process_timelapse: "Split screen: start vs end",
        character_reveal: "Silhouette → Reveal",
        tips_and_tricks: "Text overlay: 'Pro Tip #'",
        before_after: "Side by side comparison",
        trend_adaptation: "Trend name + brand logo",
        qa_session: "Question bubble + brand colors"
      }
    },

    stories: {
      frequency: "3x/daily",
      bestTimes: ["09:00", "12:00", "15:00", "18:00", "21:00"],
      contentPillars: [
        "daily_progress",
        "wip_sneak_peek",
        "poll_engagement",
        "qa_stickers",
        "tool_recommendations",
        "motivation_mindset",
        "community_shoutout",
        "link_to_reel"
      ],
      interactiveElements: {
        poll: [
          "Which color palette? A vs B",
          "What should I animate next?",
          "Digital vs Traditional?",
          "Procreate vs Clip Studio?"
        ],
        quiz: [
          "Guess the frame count!",
          "Which principle of animation?",
          "Identify the software!",
          "How many layers?"
        ],
        question: [
          "Ask me anything about animation!",
          "What's your biggest art struggle?",
          "Request a tutorial topic!",
          "Favorite animated movie?"
        ],
        slider: [
          "How satisfied with this WIP?",
          "Difficulty level: 1-10",
          "How likely to try this?"
        ],
        countdown: [
          "New reel dropping in...",
          "Tutorial release countdown",
          "Collab announcement soon!"
        ],
        link: [
          "Watch full tutorial →",
          "Get the brush pack →",
          "Join the Discord →",
          "Support on Patreon →"
        ]
      },
      storySequences: {
        daily_progress: ["WIP start", "Progress 1", "Progress 2", "Final reveal", "Link to reel"],
        tutorial_tease: ["Problem", "Solution preview", "Step 1", "Step 2", "Full tutorial link"],
        community_love: ["Fan art 1", "Fan art 2", "Fan art 3", "Thank you!", "Tag to be featured"]
      }
    },

    carousel: {
      frequency: "2x/week",
      bestTimes: ["10:00", "14:00", "18:00"],
      contentPillars: [
        "step_by_step_tutorial",
        "character_design_process",
        "animation_principles",
        "tool_breakdown",
        "progress_comparison",
        "tips_cheatsheet",
        "resource_roundup",
        "myth_busting"
      ],
      slideStructures: {
        step_by_step_tutorial: [
          "Cover: Title + Final Result",
          "Materials/Tools Needed",
          "Step 1: Sketch",
          "Step 2: Lineart",
          "Step 3: Base Colors",
          "Step 4: Shading",
          "Step 5: Highlights",
          "Final Result + Variations",
          "Pro Tips",
          "CTA: Save & Follow"
        ],
        character_design_process: [
          "Cover: Character Name",
          "Brief & References",
          "Silhouettes/Thumbnails",
          "Rough Sketches",
          "Refined Design",
          "Color Exploration",
          "Final Turnaround",
          "Expression Sheet",
          "Pose Sheet",
          "CTA: Save for Reference"
        ],
        animation_principles: [
          "Cover: Principle Name",
          "Definition",
          "Bad Example",
          "Good Example",
          "Frame Breakdown",
          "Common Mistakes",
          "Pro Application",
          "Practice Exercise",
          "Resources",
          "CTA: Save & Practice"
        ]
      },
      designTemplates: {
        cover: "Bold title, brand colors, slide counter",
        content: "Clean layout, consistent typography, brand accent color",
        cta: "Brand gradient background, clear action, handle"
      }
    },

    dm_campaign: {
      frequency: "weekly",
      bestTimes: ["10:00", "14:00", "16:00"],
      campaigns: {
        welcome: {
          trigger: "new_follower",
          delayMinutes: 30,
          template: "Hey {firstName}! 👋 Thanks for following @clipnest7876! I share daily animation tips & process videos. What's your biggest animation challenge right now? Reply 'TIPS' for my top 3 resources! 🎨✨",
          personalization: ["firstName", "username"],
          followUp: [
            { delayDays: 1, template: "Did you see my latest reel on {topic}? 🎬" },
            { delayDays: 3, template: "Here's a free brush pack I promised! 🎁 {link}" }
          ]
        },
        content_alert: {
          trigger: "new_reel",
          delayMinutes: 60,
          segment: "engaged_followers",
          template: "Just posted a new reel on {topic}! 🎬 Thought you'd like it since you engaged with my {previous_topic} content. Check it out: {link} 💫",
          personalization: ["firstName", "topic", "previous_topic", "link"],
          maxRecipients: 50
        },
        collaboration: {
          trigger: "manual",
          template: "Hey {firstName}! Love your work on {their_content} 🎨 I'm @clipnest7876 - would love to collab on a {collab_type}! Think our styles would blend perfectly. Interested? 💫",
          personalization: ["firstName", "their_content", "collab_type"],
          followUp: [
            { delayDays: 2, template: "No pressure at all! Just putting it out there 😊" },
            { delayDays: 7, template: "Saw your latest {new_content} - amazing as always! 🔥" }
          ]
        },
        feedback: {
          trigger: "post_purchase_or_download",
          delayDays: 1,
          template: "Hope you're enjoying {product}! 🎨 Would mean the world if you could share a quick thought - helps me make better resources. Reply with 1-5 stars! ⭐",
          personalization: ["firstName", "product"],
          followUp: [
            { delayDays: 3, template: "Thanks for the feedback! Here's a bonus tip: {tip} 💡" }
          ]
        },
        promotional: {
          trigger: "product_launch",
          template: "🚀 NEW: {product_name} is live! Since you're into {interest}, thought you'd want first access. {benefit} + {discount} for early birds! {link} ✨",
          personalization: ["firstName", "product_name", "interest", "benefit", "discount", "link"],
          maxRecipients: 30,
          cooldownDays: 14
        }
      },
      optOutHandling: {
        keywords: ["stop", "unsubscribe", "no thanks", "remove me"],
        autoOptOut: true,
        confirmationMessage: "You've been unsubscribed from DM updates. You can still follow @clipnest7876 for public content! 🎨"
      }
    }
  },

  // Cross-posting rules
  crossPosting: {
    toReels: {
      enabled: true,
      sourceFormats: ["carousel", "story_highlight"],
      adaptation: "animate_slides_to_video",
      scheduleDelay: "48h"
    },
    fromYouTube: {
      enabled: true,
      sourceFormats: ["shorts", "regular"],
      adaptation: "crop_9_16_add_captions_cta",
      scheduleDelay: "24h",
      watermarkRemoval: true
    },
    toStories: {
      enabled: true,
      sourceFormats: ["reels", "carousel"],
      adaptation: "teaser_sequence",
      autoLink: true
    }
  },

  // Distribution rules
  distributionRules: {
    autoPublish: true,
    crossPostToReels: { enabled: true, delayHours: 24 },
    storyHighlightCreation: true,
    analyticsCallback: '/api/agent-reach/analytics/instagram'
  },

  // Instagram channel URL
  channelUrl: 'https://instagram.com/clipnest7876',

  // Monetization settings
  monetization: {
    brandedContent: true,
    affiliateLinks: true,
    linkInBio: "linktr.ee/clipnest7876",
    shopIntegration: false,
    badges: true,
    gifts: true,
    bonuses: true
  },

  // Analytics focus areas
  analyticsFocus: {
    primaryMetrics: ["reach", "engagement", "follower_growth", "saves", "shares"],
    secondaryMetrics: ["impressions", "profile_visits", "website_clicks", "reels_plays", "story_exits", "story_replies"],
    retentionBenchmarks: {
      reels: { "1s": 80, "3s": 60, "7s": 40, "15s": 25, "30s": 15 },
      stories: { "frame_1": 100, "frame_3": 70, "frame_5": 50, "completion": 30 },
      carousel: { "slide_1": 100, "slide_3": 75, "slide_5": 55, "slide_10": 35 }
    },
    viralThreshold: {
      reels: 50000, // plays in 24h
      carousel: 5000, // likes in 24h
      story: 1000 // reaches in 24h
    }
  }
};

class InstagramDistributionEngine {
  constructor(config = INSTAGRAM_CHANNEL_CONFIG) {
    this.config = config;
    this.contentQueue = [];
    this.publishedHistory = new Map();
    this.analyticsCache = new Map();
    this.dmCampaignState = new Map();
  }

  /**
   * Determine optimal posting time based on content type and analytics
   */
  getOptimalPostTime(contentType, customDate = null) {
    const strategy = this.config.strategies[contentType];
    if (!strategy || !strategy.bestTimes) {
      return new Date();
    }

    const baseDate = customDate || new Date();
    const times = strategy.bestTimes;

    // For stories, distribute throughout the day
    if (contentType === 'stories') {
      const postsToday = this.getTodaysPostsCount('stories');
      const timeIndex = postsToday % times.length;
      const [hours, minutes] = times[timeIndex].split(':').map(Number);

      const postTime = new Date(baseDate);
      postTime.setHours(hours, minutes, 0, 0);

      if (postTime <= new Date()) {
        postTime.setDate(postTime.getDate() + 1);
        postTime.setHours(times[0].split(':')[0], times[0].split(':')[1], 0, 0);
      }

      return postTime;
    }

    // For other types, use round-robin
    const dayIndex = baseDate.getDate() % times.length;
    const [hours, minutes] = times[dayIndex].split(':').map(Number);

    const postTime = new Date(baseDate);
    postTime.setHours(hours, minutes, 0, 0);

    if (postTime <= new Date()) {
      postTime.setDate(postTime.getDate() + 1);
    }

    return postTime;
  }

  /**
   * Generate content metadata for Instagram upload
   */
  generateMetadata(content, contentType) {
    const strategy = this.config.strategies[contentType];
    const brand = this.config.brandGuidelines;

    const metadata = {
      caption: this.generateCaption(content, contentType),
      hashtags: this.generateHashtags(content, contentType),
      locationId: content.locationId || null,
      userTags: content.userTags || [],
      productTags: content.productTags || [],
      brandedContentTag: content.brandedContentTag || false,
      shareToFacebook: false,
      shareToThread: false,
      allowComments: true,
      allowLikes: true
    };

    // Add format-specific metadata
    switch (contentType) {
      case 'reels':
        metadata.coverImage = content.coverImage || this.generateCoverPrompt(content);
        metadata.allowRemix = true;
        metadata.allowDuet = true;
        metadata.audioId = content.audioId || null;
        metadata.clips = content.clips || null;
        break;

      case 'stories':
        metadata.mediaType = content.mediaType || 'VIDEO'; // IMAGE or VIDEO
        metadata.interactiveElements = content.interactiveElements || this.generateStoryInteractives(content);
        metadata.linkUrl = content.linkUrl || null;
        metadata.linkText = content.linkText || null;
        break;

      case 'carousel':
        metadata.children = content.children || []; // Array of {media_url, caption, alt_text}
        metadata.altText = content.altText || this.generateAltText(content);
        break;

      case 'dm_campaign':
        metadata.recipients = content.recipients || [];
        metadata.templateId = content.templateId;
        metadata.personalization = content.personalization || {};
        metadata.followUpSequence = content.followUpSequence || [];
        break;
    }

    return metadata;
  }

  /**
   * Generate caption with storytelling approach
   */
  generateCaption(content, contentType) {
    const maxLength = 2200;

    if (contentType === 'reels') {
      return this.generateReelsCaption(content);
    }

    if (contentType === 'carousel') {
      return this.generateCarouselCaption(content);
    }

    if (contentType === 'stories') {
      return content.caption || ''; // Stories don't have traditional captions
    }

    return content.caption || '';
  }

  /**
   * Generate Reels caption (hook + value + CTA)
   */
  generateReelsCaption(content) {
    const hook = content.hook || this.getReelsHook(content.contentPillar);
    const value = content.value || content.description || content.tips || '';
    const cta = content.cta || this.getRandomCTA('reels');
    const hashtags = this.generateHashtags(content, 'reels').join(' ');
    const credits = content.credits ? `\n\n${content.credits}` : '';

    const caption = `${hook}\n\n${value}\n\n${cta}\n\n${hashtags}${credits}`;

    return caption.slice(0, 2200);
  }

  /**
   * Generate Carousel caption (educational + saveable)
   */
  generateCarouselCaption(content) {
    const title = content.title || '🎨 Animation Guide';
    const intro = content.intro || `Swipe through for ${content.topic || 'animation tips'}! 👇`;
    const value = content.keyTakeaway || 'Save this for your next animation session! 💾';
    const cta = content.cta || 'Save & Follow for more! ✨';
    const hashtags = this.generateHashtags(content, 'carousel').join(' ');
    const credits = content.credits ? `\n\n${content.credits}` : '';

    const caption = `${title}\n\n${intro}\n\n${value}\n\n${cta}\n\n${hashtags}${credits}`;

    return caption.slice(0, 2200);
  }

  /**
   * Generate hashtags based on content pillar
   */
  generateHashtags(content, contentType) {
    const strategy = this.config.strategies[contentType];
    const pillar = content.contentPillar || 'animation_showcase';

    const pillarTags = strategy.hashtagSets?.[pillar] || strategy.hashtagSets?.animation_showcase || [];
    const brandedTags = ['#clipnest7876', '#animationcommunity', '#artistoninstagram'];
    const broadTags = ['#reels', '#explore', '#viral', '#fyp', '#trending'];
    const nicheTags = content.customHashtags || [];

    // Mix: 50% pillar, 20% branded, 20% broad, 10% niche
    const mixed = [
      ...pillarTags.slice(0, 15),
      ...brandedTags,
      ...broadTags.slice(0, 6),
      ...nicheTags.slice(0, 3)
    ];

    // Remove duplicates and limit to 30
    return [...new Set(mixed)].slice(0, 30);
  }

  /**
   * Generate Reels cover prompt
   */
  generateCoverPrompt(content) {
    const brand = this.config.brandGuidelines;
    const template = this.config.strategies.reels.coverTemplates[content.contentPillar] ||
                     this.config.strategies.reels.coverTemplates.animation_showcase;

    return {
      prompt: `Instagram Reels cover for @clipnest7876. ${template}. Brand colors: ${brand.colorPalette.join(', ')}. Style: ${brand.tone}. High contrast, mobile optimized. Text safe zone respected.`,
      dimensions: "1080x1920",
      format: "jpg",
      safeZones: {
        top: 250,    // Profile info
        bottom: 350, // Caption + actions
        sides: 100   // Safe margin
      }
    };
  }

  /**
   * Generate story interactive elements
   */
  generateStoryInteractives(content) {
    const pillar = content.contentPillar || 'daily_progress';
    const templates = this.config.strategies.stories.interactiveElements;

    const interactives = [];

    // Always add a poll for engagement
    if (templates.poll) {
      interactives.push({
        type: 'poll',
        question: templates.poll[Math.floor(Math.random() * templates.poll.length)],
        options: ['Option A', 'Option B']
      });
    }

    // Add question sticker for pillars that benefit from it
    if (['qa_stickers', 'community_shoutout', 'daily_progress'].includes(pillar) && templates.question) {
      interactives.push({
        type: 'question',
        question: templates.question[Math.floor(Math.random() * templates.question.length)]
      });
    }

    // Add link if available
    if (content.linkUrl) {
      interactives.push({
        type: 'link',
        url: content.linkUrl,
        text: content.linkText || 'Learn more →'
      });
    }

    return interactives;
  }

  /**
   * Generate alt text for accessibility
   */
  generateAltText(content) {
    const pillar = content.contentPillar || 'animation';
    const topic = content.topic || 'animation content';

    const templates = {
      step_by_step_tutorial: `Step-by-step tutorial showing how to ${topic}. ${content.slides?.length || 10} slides with visual examples.`,
      character_design_process: `Character design process for ${topic}. From thumbnails to final turnaround with expressions and poses.`,
      animation_principles: `Animation principle: ${topic}. Visual comparison of correct vs incorrect application with frame breakdown.`,
      tool_breakdown: `Tool breakdown for ${topic}. Settings, shortcuts, and workflow tips for animators.`,
      progress_comparison: `Progress comparison showing ${topic} improvement over time. Side-by-side examples.`,
      tips_cheatsheet: `Quick reference cheatsheet for ${topic}. ${content.tipsCount || 10} actionable tips for animators.`,
      resource_roundup: `Curated resources for ${topic}. Tools, brushes, references, and learning materials.`,
      myth_busting: `Myth busting: ${topic}. Common misconceptions debunked with visual proof.`
    };

    return templates[pillar] || `Animation content about ${topic} from @clipnest7876.`;
  }

  /**
   * Validate content against quality gates
   */
  validateContent(content, contentType) {
    const gates = {
      reels: {
        minResolution: "1080x1920",
        minDuration: 3,
        maxDuration: 90,
        maxFileSize: "4GB",
        hasAudio: true,
        hasCover: true,
        aspectRatio: "9:16",
        captionLength: 2200
      },
      stories: {
        minResolution: "1080x1920",
        minDuration: 1,
        maxDuration: 60,
        maxFileSize: "4GB",
        aspectRatio: "9:16"
      },
      carousel: {
        minItems: 2,
        maxItems: 10,
        minResolution: "1080x1080",
        maxFileSizePerItem: "30MB",
        aspectRatio: "1:1",
        altTextRequired: true
      },
      dm_campaign: {
        maxCharacters: 1000,
        maxRecipients: 50,
        optOutCompliance: true
      }
    };

    const contentGates = gates[contentType];
    if (!contentGates) return { valid: true, errors: [], warnings: [] };

    const errors = [];
    const warnings = [];

    if (contentType === 'reels') {
      if (content.duration < contentGates.minDuration) {
        errors.push(`Reel too short: ${content.duration}s (min: ${contentGates.minDuration}s)`);
      }
      if (content.duration > contentGates.maxDuration) {
        errors.push(`Reel too long: ${content.duration}s (max: ${contentGates.maxDuration}s)`);
      }
      if (!content.coverImage) {
        warnings.push('No cover image - will auto-generate from first frame');
      }
      if (!content.caption || content.caption.length < 20) {
        warnings.push('Caption very short - engagement may be lower');
      }
    }

    if (contentType === 'carousel') {
      if (!content.children || content.children.length < contentGates.minItems) {
        errors.push(`Carousel needs at least ${contentGates.minItems} slides`);
      }
      if (content.children && content.children.length > contentGates.maxItems) {
        errors.push(`Carousel exceeds max ${contentGates.maxItems} slides`);
      }
      if (contentGates.altTextRequired && !content.altText) {
        warnings.push('Alt text missing - accessibility impact');
      }
    }

    if (contentType === 'dm_campaign') {
      if (!content.recipients || content.recipients.length === 0) {
        errors.push('No recipients specified');
      }
      if (content.recipients && content.recipients.length > contentGates.maxRecipients) {
        errors.push(`Exceeds max ${contentGates.maxRecipients} recipients per batch`);
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      gates: contentGates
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
      id: `ig_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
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
        crossPostToReels: this.config.distributionRules.crossPostToReels,
        shareToStory: contentType !== 'stories',
        addToHighlight: contentType === 'reels' && this.config.distributionRules.storyHighlightCreation,
        ...options
      },
      createdAt: new Date().toISOString()
    };

    this.contentQueue.push(scheduledItem);
    this.contentQueue.sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));

    return scheduledItem;
  }

  /**
   * Schedule DM campaign
   */
  scheduleDMCampaign(campaignType, options = {}) {
    const campaign = this.config.strategies.dm_campaign.campaigns[campaignType];
    if (!campaign) {
      throw new Error(`Unknown campaign type: ${campaignType}`);
    }

    const recipients = options.recipients || this.getCampaignRecipients(campaignType, campaign);
    const personalizedMessages = this.personalizeMessages(campaign.template, recipients, campaign.personalization, options);

    const scheduledItems = personalizedMessages.map((msg, index) => {
      const sendTime = new Date();
      sendTime.setMinutes(sendTime.getMinutes() + index * 2); // Stagger sends

      if (options.scheduledTime) {
        sendTime.setTime(new Date(options.scheduledTime).getTime() + index * 2 * 60 * 1000);
      }

      return {
        id: `ig_dm_${Date.now()}_${index}`,
        channelId: this.config.channelId,
        contentType: 'dm_campaign',
        campaignType,
        recipient: msg.recipient,
        message: msg.message,
        scheduledTime: sendTime.toISOString(),
        status: 'scheduled',
        followUpSequence: campaign.followUpSequence || [],
        followUpIndex: 0,
        personalization: msg.personalization,
        createdAt: new Date().toISOString()
      };
    });

    this.contentQueue.push(...scheduledItems);
    this.contentQueue.sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));

    // Track campaign state
    this.dmCampaignState.set(campaignType, {
      lastRun: new Date().toISOString(),
      recipientsCount: recipients.length,
      status: 'scheduled'
    });

    return scheduledItems;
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
  async processDueContent(instagramApi) {
    const now = new Date();
    const due = this.contentQueue.filter(item =>
      item.status === 'scheduled' && new Date(item.scheduledTime) <= now
    );

    const results = [];
    for (const item of due) {
      try {
        item.status = 'publishing';
        let result;

        switch (item.contentType) {
          case 'reels':
            result = await this.publishReel(item, instagramApi);
            break;
          case 'stories':
            result = await this.publishStory(item, instagramApi);
            break;
          case 'carousel':
            result = await this.publishCarousel(item, instagramApi);
            break;
          case 'dm_campaign':
            result = await this.sendDM(item, instagramApi);
            break;
          default:
            throw new Error(`Unknown content type: ${item.contentType}`);
        }

        item.status = 'published';
        item.publishedAt = new Date().toISOString();
        item.result = result;
        this.publishedHistory.set(item.id, item);
        results.push({ id: item.id, success: true, result });

        // Handle cross-posting
        if (item.options.shareToStory && item.contentType === 'reels') {
          await this.createStoryTeaser(item, instagramApi);
        }

      } catch (error) {
        item.status = 'failed';
        item.error = error.message;
        results.push({ id: item.id, success: false, error: error.message });
      }
    }

    return results;
  }

  /**
   * Publish Reel to Instagram
   */
  async publishReel(item, instagramApi) {
    const { content, metadata } = item;

    // Step 1: Create media container
    const containerResponse = await instagramApi.media.create({
      media_type: 'REELS',
      video_url: content.videoUrl,
      caption: metadata.caption,
      cover_url: metadata.coverImage?.url || content.coverUrl,
      share_to_feed: true,
      allow_remix: metadata.allowRemix,
      allow_duet: metadata.allowDuet,
      audio_id: metadata.audioId,
      clips: metadata.clips,
      location_id: metadata.locationId,
      user_tags: metadata.userTags,
      product_tags: metadata.productTags
    });

    const creationId = containerResponse.id;

    // Step 2: Publish the container
    const publishResponse = await instagramApi.media.publish({
      creation_id: creationId
    });

    const mediaId = publishResponse.id;

    // Step 3: Add to highlight if enabled
    if (item.options.addToHighlight) {
      await this.addToHighlight(mediaId, 'Reels', instagramApi);
    }

    return { mediaId, url: `https://instagram.com/reel/${mediaId}` };
  }

  /**
   * Publish Story to Instagram
   */
  async publishStory(item, instagramApi) {
    const { content, metadata } = item;

    const storyResponse = await instagramApi.media.create({
      media_type: metadata.mediaType || 'VIDEO',
      video_url: content.videoUrl,
      image_url: content.imageUrl,
      story_sticker_ids: metadata.interactiveElements?.map(el => el.stickerId) || [],
      link_url: metadata.linkUrl,
      link_text: metadata.linkText
    });

    // Stories publish immediately
    const publishResponse = await instagramApi.media.publish({
      creation_id: storyResponse.id
    });

    return { mediaId: publishResponse.id, url: `https://instagram.com/stories/${this.config.channelHandle}/${publishResponse.id}` };
  }

  /**
   * Publish Carousel to Instagram
   */
  async publishCarousel(item, instagramApi) {
    const { content, metadata } = item;

    // Step 1: Create child media containers
    const childIds = [];
    for (const child of metadata.children) {
      const childResponse = await instagramApi.media.create({
        media_type: child.mediaType || 'IMAGE',
        image_url: child.mediaUrl,
        video_url: child.videoUrl,
        caption: child.caption,
        alt_text: child.altText || metadata.altText
      });
      childIds.push(childResponse.id);
    }

    // Step 2: Create carousel container
    const carouselResponse = await instagramApi.media.create({
      media_type: 'CAROUSEL',
      children: childIds,
      caption: metadata.caption,
      location_id: metadata.locationId,
      user_tags: metadata.userTags,
      product_tags: metadata.productTags
    });

    // Step 3: Publish
    const publishResponse = await instagramApi.media.publish({
      creation_id: carouselResponse.id
    });

    return { mediaId: publishResponse.id, url: `https://instagram.com/p/${publishResponse.id}` };
  }

  /**
   * Send DM
   */
  async sendDM(item, instagramApi) {
    const { recipient, message } = item;

    const response = await instagramApi.directMessages.send({
      recipient_id: recipient.id,
      message: message
    });

    return { messageId: response.id, recipientId: recipient.id };
  }

  /**
   * Create story teaser for Reel
   */
  async createStoryTeaser(reelItem, instagramApi) {
    const teaserContent = {
      mediaType: 'VIDEO',
      videoUrl: reelItem.content.teaserUrl || reelItem.content.videoUrl,
      contentPillar: 'link_to_reel',
      linkUrl: `https://instagram.com/reel/${reelItem.result.mediaId}`,
      linkText: 'Watch full Reel →',
      interactiveElements: [
        { type: 'link', url: `https://instagram.com/reel/${reelItem.result.mediaId}`, text: 'Watch full Reel →' },
        { type: 'poll', question: 'Rate this animation!', options: ['🔥 Amazing', '😊 Good'] }
      ]
    };

    const teaserItem = {
      ...reelItem,
      id: `ig_story_teaser_${reelItem.id}`,
      contentType: 'stories',
      content: teaserContent,
      scheduledTime: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 min after reel
    };

    return this.publishStory(teaserItem, instagramApi);
  }

  /**
   * Add Reel to Highlight
   */
  async addToHighlight(mediaId, highlightTitle, instagramApi) {
    // Check if highlight exists, create if not
    // Then add media to highlight
    // This requires Instagram Graph API highlight endpoints
    console.log(`Adding media ${mediaId} to highlight "${highlightTitle}"`);
  }

  // Helper methods
  getTodaysPostsCount(contentType) {
    const today = new Date().toDateString();
    return this.contentQueue.filter(item =>
      item.contentType === contentType &&
      new Date(item.createdAt).toDateString() === today
    ).length;
  }

  getReelsHook(pillar) {
    const hooks = this.config.strategies.reels.hooks;
    const visualHooks = hooks.visual[pillar] || hooks.visual.animation_showcase;
    const audioHooks = hooks.audio[pillar] || hooks.audio[0];

    return `${visualHooks[Math.floor(Math.random() * visualHooks.length)]}\n\n${audioHooks[Math.floor(Math.random() * audioHooks.length)]}`;
  }

  getRandomCTA(contentType) {
    const ctas = this.config.strategies[contentType]?.ctaVariations ||
                 this.config.strategies.reels.ctaVariations;
    return ctas[Math.floor(Math.random() * ctas.length)];
  }

  getCampaignRecipients(campaignType, campaign) {
    // Would query database for segmented recipients
    // Return mock data for now
    const maxRecipients = campaign.maxRecipients || 50;
    return Array.from({ length: Math.min(maxRecipients, 10) }, (_, i) => ({
      id: `user_${i}`,
      username: `user${i}`,
      firstName: `User${i}`
    }));
  }

  personalizeMessages(template, recipients, personalizationFields, options) {
    return recipients.map(recipient => {
      let message = template;
      const personalization = {};

      for (const field of personalizationFields) {
        const value = recipient[field] || options[field] || `{${field}}`;
        message = message.replace(new RegExp(`\\{${field}\\}`, 'g'), value);
        personalization[field] = value;
      }

      return { recipient, message, personalization };
    });
  }
}

module.exports = { INSTAGRAM_CHANNEL_CONFIG, InstagramDistributionEngine };