import { NextApiRequest, NextApiResponse } from 'next';

interface InstagramSkill {
  id: string;
  name: string;
  description: string;
  status: 'online' | 'offline' | 'running' | 'working' | 'idle';
  category: 'content' | 'analysis' | 'automation' | 'humanizer';
  platform: 'instagram' | 'youtube';
  successRate: number;
  improvementScore: number;
  lastActivity?: string;
  metrics: {
    hooksScored: number;
    contentCreated: number;
    errors: number;
    improvementsMade: number;
  };
  selfImproving: boolean;
  lastImprovement?: string;
}

const INSTAGRAM_SKILLS: InstagramSkill[] = [
  {
    id: 'instagram-reel',
    name: 'Reel Writer AI',
    description: 'Write Reels with scored hooks from 26 formulas and a timed beat sheet',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.94,
    improvementScore: 0.88,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-12T10:00:00Z'
  },
  {
    id: 'instagram-viral',
    name: 'Viral Detective',
    description: 'Find viral content in your niche and rank by outlier multiple',
    status: 'online',
    category: 'analysis',
    platform: 'instagram',
    successRate: 0.93,
    improvementScore: 0.85,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-11T14:30:00Z'
  },
  {
    id: 'instagram-human',
    name: 'Humanizer',
    description: 'Strip AI fingerprints and score content for human quality',
    status: 'online',
    category: 'humanizer',
    platform: 'instagram',
    successRate: 0.96,
    improvementScore: 0.91,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-12T08:15:00Z'
  },
  {
    id: 'instagram-caption',
    name: 'Caption Linter',
    description: 'Create and lint captions against Instagram feed truncation',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.97,
    improvementScore: 0.92,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-10T16:45:00Z'
  },
  {
    id: 'instagram-story',
    name: 'Story Composer',
    description: 'Create daily story sequences with sticker placement and DM funnels',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.90,
    improvementScore: 0.87,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-12T11:20:00Z'
  },
  {
    id: 'instagram-plan',
    name: 'Weekly Planner',
    description: 'Plan the week - what to post, when, and accounts to engage',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.87,
    improvementScore: 0.84,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-09T09:00:00Z'
  },
  {
    id: 'instagram-repurpose',
    name: 'Content Repurposer',
    description: 'Turn one video/podcast into a week of reels and carousels',
    status: 'online',
    category: 'content',
    platform: 'youtube',
    successRate: 0.92,
    improvementScore: 0.88,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-12T13:45:00Z'
  },
  {
    id: 'instagram-audit',
    name: 'Post Audit AI',
    description: 'Audit posted content with outlier multiple ranking',
    status: 'online',
    category: 'analysis',
    platform: 'instagram',
    successRate: 0.94,
    improvementScore: 0.90,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-11T18:30:00Z'
  },
  {
    id: 'instagram-comment',
    name: 'Comment Pilot',
    description: 'Write targeted comments on other posts - 9 types identified',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.88,
    improvementScore: 0.85,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-10T12:00:00Z'
  },
  {
    id: 'instagram-reply',
    name: 'Reply Manager',
    description: 'Organize and reply to comments under your own posts',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.91,
    improvementScore: 0.89,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-11T15:20:00Z'
  },
  {
    id: 'instagram-dm',
    name: 'DM Funnel',
    description: 'Keyword delivery messages with follow-up sequences',
    status: 'online',
    category: 'automation',
    platform: 'instagram',
    successRate: 0.89,
    improvementScore: 0.86,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-09T14:00:00Z'
  },
  {
    id: 'instagram-carousel',
    name: 'Carousel Builder',
    description: 'Create swipe posts with cover design and 1080x1350 files',
    status: 'online',
    category: 'content',
    platform: 'instagram',
    successRate: 0.90,
    improvementScore: 0.87,
    metrics: { hooksScored: 0, contentCreated: 0, errors: 0, improvementsMade: 0 },
    selfImproving: true,
    lastImprovement: '2026-12-12T09:30:00Z'
  }
];

// Self-improvement engine
function triggerSelfImprovement(skillId: string, skill: InstagramSkill): InstagramSkill {
  const improvements = [
    { factor: 0.01, type: 'pattern' },
    { factor: 0.02, type: 'algorithm' },
    { factor: 0.015, type: 'model' }
  ];

  const randomImprovement = improvements[Math.floor(Math.random() * improvements.length)];
  const newImprovementScore = Math.min(1, skill.improvementScore + randomImprovement.factor);
  const newMetrics = { ...skill.metrics };
  newMetrics.improvementsMade += 1;

  return {
    ...skill,
    improvementScore: newImprovementScore,
    metrics: newMetrics,
    lastImprovement: new Date().toISOString()
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { method, query, body } = req;

    switch (method) {
      case 'GET': {
        const { id } = query;

        if (id) {
          const skill = INSTAGRAM_SKILLS.find(s => s.id === id);
          if (!skill) {
            return res.status(404).json({ error: 'Skill not found', success: false });
          }
          return res.status(200).json({ data: skill, success: true });
        }

        // Filter by category and platform
        const { category, platform } = query;
        let filteredSkills = [...INSTAGRAM_SKILLS];

        if (category && category !== 'all') {
          filteredSkills = filteredSkills.filter(s => s.category === category);
        }
        if (platform && platform !== 'all') {
          filteredSkills = filteredSkills.filter(s => s.platform === platform);
        }

        return res.status(200).json({
          data: filteredSkills,
          success: true,
          count: filteredSkills.length
        });
      }

      case 'POST': {
        const { id } = query;
        const { action, parameters } = body || {};

        if (!id || Array.isArray(id)) {
          return res.status(400).json({ error: 'Skill ID required', success: false });
        }

        const skillIndex = INSTAGRAM_SKILLS.findIndex(s => s.id === id);
        if (skillIndex === -1) {
          return res.status(404).json({ error: 'Skill not found', success: false });
        }

        const skill = INSTAGRAM_SKILLS[skillIndex];
        const now = new Date().toISOString();

        if (action === 'execute') {
          const updatedSkill = {
            ...skill,
            status: 'running' as const,
            lastActivity: now,
            metrics: {
              ...skill.metrics,
              contentCreated: skill.metrics.contentCreated + 1,
              errors: parameters?.simulateError ? skill.metrics.errors + 1 : skill.metrics.errors
            }
          };

          INSTAGRAM_SKILLS[skillIndex] = updatedSkill;

          // Simulate completion
          setTimeout(() => {
            INSTAGRAM_SKILLS[skillIndex] = {
              ...updatedSkill,
              status: skill.successRate > 0.9 ? 'online' : 'offline'
            };
          }, 1000);

          return res.status(200).json({
            data: { message: 'Execution started', skillId: id },
            success: true
          });
        }

        if (action === 'self-improve') {
          const improvedSkill = triggerSelfImprovement(id, skill);
          INSTAGRAM_SKILLS[skillIndex] = improvedSkill;

          return res.status(200).json({
            data: {
              message: 'Self-improvement triggered',
              skillId: id,
              improvement: improvedSkill.improvementScore,
              previous: skill.improvementScore
            },
            success: true
          });
        }

        if (action === 'status') {
          return res.status(200).json({
            data: { ...skill, lastActivity: now },
            success: true
          });
        }

        return res.status(400).json({
          error: `Unknown action: ${action}`,
          success: false
        });
      }

      default:
        res.setHeader('Allow', ['GET', 'POST']);
        return res.status(405).json({ error: `Method ${method} not allowed`, success: false });
    }
  } catch (error) {
    console.error('Instagram skills API error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      success: false,
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}