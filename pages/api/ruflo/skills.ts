/**
 * Ruflo Skills API
 * Maps dashboard agent types to ruflo skills and invokes them
 * 24 available skills: yt-plan, yt-script, yt-viral, yt-shorts, yt-package, yt-seo, yt-audit, yt-chapters,
 * yt-retention, yt-edit, yt-comment, ig-plan, ig-reel, ig-caption, ig-carousel, ig-story, ig-audit,
 * ig-viral, ig-profile, ig-repurpose, ig-comment, ig-dm, ig-reply
 */

import { NextApiRequest, NextApiResponse } from 'next';

// Ruflo skill definitions
interface RufloSkill {
  id: string;
  name: string;
  platform: 'youtube' | 'instagram';
  category: string;
  description: string;
  parameters: Record<string, any>;
}

// Map of 25 ruflo skills (added script-writer)
const RUFLO_SKILLS: RufloSkill[] = [
  // YouTube Skills (11)
  { id: 'yt-plan', name: 'YouTube Content Planner', platform: 'youtube', category: 'planning', description: 'Plan a week or month of YouTube uploads', parameters: { topic: 'string', frequency: 'string', capacity: 'number' } },
  { id: 'yt-script', name: 'YouTube Script Writer', platform: 'youtube', category: 'scripting', description: 'Write a YouTube video script from a raw idea', parameters: { idea: 'string', duration: 'number', style: 'string' } },
  { id: 'yt-viral', name: 'YouTube Viral Finder', platform: 'youtube', category: 'research', description: 'Find what is working in your niche on YouTube', parameters: { niche: 'string', limit: 'number' } },
  { id: 'yt-shorts', name: 'YouTube Shorts Extractor', platform: 'youtube', category: 'repurposing', description: 'Find Shorts hiding inside a long video', parameters: { videoUrl: 'string', transcript: 'string' } },
  { id: 'yt-package', name: 'YouTube Title & Thumbnail', platform: 'youtube', category: 'packaging', description: 'Write and lint the title and thumbnail for a YouTube video', parameters: { topic: 'string', script: 'string' } },
  { id: 'yt-seo', name: 'YouTube SEO Optimizer', platform: 'youtube', category: 'seo', description: 'Write description, tags and search-facing text', parameters: { topic: 'string', script: 'string', targetQuery: 'string' } },
  { id: 'yt-audit', name: 'YouTube Channel Auditor', platform: 'youtube', category: 'audit', description: 'Audit a YouTube channel end to end', parameters: { channelUrl: 'string' } },
  { id: 'yt-chapters', name: 'YouTube Chapters Writer', platform: 'youtube', category: 'editing', description: 'Write YouTube chapters from a transcript', parameters: { transcript: 'string' } },
  { id: 'yt-retention', name: 'YouTube Retention Analyzer', platform: 'youtube', category: 'analytics', description: 'Read audience retention and find where viewers leave', parameters: { retentionData: 'string', videoDuration: 'number' } },
  { id: 'yt-edit', name: 'YouTube Edit Decision List', platform: 'youtube', category: 'editing', description: 'Turn transcript into edit decision list', parameters: { transcript: 'string' } },
  { id: 'yt-comment', name: 'YouTube Comment Responder', platform: 'youtube', category: 'engagement', description: 'Draft replies to YouTube comments', parameters: { comments: 'string[]', channelVoice: 'string' } },

  // Instagram Skills (13)
  { id: 'ig-plan', name: 'Instagram Content Planner', platform: 'instagram', category: 'planning', description: 'Build the week on Instagram - what to post, when, format', parameters: { niche: 'string', goals: 'string[]', capacity: 'number' } },
  { id: 'ig-reel', name: 'Instagram Reel Writer', platform: 'instagram', category: 'scripting', description: 'Write an Instagram Reel from a raw idea', parameters: { idea: 'string', format: 'string', hookStyle: 'string' } },
  { id: 'ig-caption', name: 'Instagram Caption Writer', platform: 'instagram', category: 'copywriting', description: 'Write the Instagram caption that survives the "... more" cut', parameters: { content: 'string', goal: 'string', cta: 'string' } },
  { id: 'ig-carousel', name: 'Instagram Carousel Builder', platform: 'instagram', category: 'design', description: 'Build an Instagram carousel - cover, slides, files', parameters: { topic: 'string', slides: 'number', style: 'string' } },
  { id: 'ig-story', name: 'Instagram Story Sequencer', platform: 'instagram', category: 'storytelling', description: 'Write the day\'s Instagram Stories with stickers and DM movers', parameters: { goal: 'string', duration: 'number', hasLink: 'boolean' } },
  { id: 'ig-audit', name: 'Instagram Channel Auditor', platform: 'instagram', category: 'audit', description: 'Post-mortem on what reels actually worked', parameters: { insights: 'string', posts: 'string[]' } },
  { id: 'ig-viral', name: 'Instagram Viral Finder', platform: 'instagram', category: 'research', description: 'Find reels working right now in your niche', parameters: { niche: 'string', accountUrl: 'string' } },
  { id: 'ig-profile', name: 'Instagram Profile Optimizer', platform: 'instagram', category: 'optimization', description: 'Score profile out of 100 against 12-part rubric', parameters: { profileUrl: 'string', bio: 'string' } },
  { id: 'ig-repurpose', name: 'Instagram Repurposer', platform: 'instagram', category: 'repurposing', description: 'Turn one long asset into a week of reels and carousels', parameters: { sourceUrl: 'string', sourceType: 'string', platforms: 'string[]' } },
  { id: 'ig-comment', name: 'Instagram Comment Engager', platform: 'instagram', category: 'engagement', description: 'Write comments on other people\'s posts that read as a person', parameters: { postUrl: 'string', context: 'string', tone: 'string' } },
  { id: 'ig-dm', name: 'Instagram DM Writer', platform: 'instagram', category: 'outreach', description: 'Write Instagram DMs that get replies', parameters: { target: 'string', goal: 'string', relationship: 'string' } },
  { id: 'ig-reply', name: 'Instagram Reply Handler', platform: 'instagram', category: 'engagement', description: 'Handle comments under your own reels and posts', parameters: { comments: 'string[]', brandVoice: 'string' } },

  // Additional universal skill
  { id: 'script-writer', name: 'Script Writer', platform: 'youtube', category: 'scripting', description: 'Write a script from a raw idea', parameters: { idea: 'string', duration: 'number', style: 'string' } },
];

// Dashboard agent to ruflo skill mapping
const AGENT_TO_RUFLO_MAP: Record<string, string[]> = {
  'planner': ['yt-plan', 'ig-plan'],
  'script': ['yt-script', 'ig-reel'],
  'viral': ['yt-viral', 'ig-viral'],
  'shorts': ['yt-shorts'],
  'package': ['yt-package'],
  'seo': ['yt-seo'],
  'audit': ['yt-audit', 'ig-audit'],
  'edit': ['yt-edit', 'yt-chapters'],
  'retention': ['yt-retention'],
  'comment': ['yt-comment', 'ig-comment', 'ig-reply'],
  'caption': ['ig-caption'],
  'carousel': ['ig-carousel'],
  'story': ['ig-story'],
  'profile': ['ig-profile'],
  'repurpose': ['ig-repurpose', 'yt-shorts'],
  'dm': ['ig-dm'],
};

// Execution status storage
interface RufloExecution {
  id: string;
  skillId: string;
  agentId: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  input: any;
  output?: any;
  error?: string;
  startTime: string;
  endTime?: string;
  progress: number;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

const executions: Record<string, RufloExecution> = {};

// Helper to get skill by ID
function getSkill(skillId: string): RufloSkill | undefined {
  return RUFLO_SKILLS.find(s => s.id === skillId);
}

// Helper to get skills for agent type
function getSkillsForAgent(agentType: string, platform: string): RufloSkill[] {
  const skillIds = AGENT_TO_RUFLO_MAP[agentType] || [];
  return skillIds.map(id => getSkill(id)).filter(Boolean) as RufloSkill[];
}

// Simulate ruflo skill execution
async function executeRufloSkill(skillId: string, input: any): Promise<{ output: any; logs: string[] }> {
  const skill = getSkill(skillId);
  if (!skill) {
    throw new Error(`Skill ${skillId} not found`);
  }

  // Simulate execution with logs
  const logs: string[] = [
    `[${new Date().toISOString()}] Starting ${skill.name}...`,
    `[${new Date().toISOString()}] Validating input parameters...`,
    `[${new Date().toISOString()}] Loading skill context...`,
  ];

  // Simulate processing time
  await new Promise(resolve => setTimeout(resolve, 1000));

  logs.push(`[${new Date().toISOString()}] Processing with ${skill.category} logic...`);

  await new Promise(resolve => setTimeout(resolve, 1500));

  logs.push(`[${new Date().toISOString()}] Generating output...`);

  await new Promise(resolve => setTimeout(resolve, 500));

  // Generate mock output based on skill
  let output: any = {};
  switch (skillId) {
    case 'yt-plan':
    case 'ig-plan':
      output = {
        schedule: [
          { day: 'Monday', content: 'Educational content', format: 'video', time: '10:00' },
          { day: 'Wednesday', content: 'Tutorial', format: 'reel', time: '14:00' },
          { day: 'Friday', content: 'Q&A', format: 'shorts', time: '16:00' },
          { day: 'Sunday', content: 'Behind the scenes', format: 'story', time: '18:00' },
        ],
        totalPosts: 4,
        estimatedReach: '10K-50K'
      };
      break;
    case 'yt-script':
    case 'ig-reel':
      output = {
        hook: 'What if I told you this one trick changes everything?',
        script: 'Full script with retention beats marked...',
        duration: input.duration || 60,
        retentionBeats: ['0:00 Hook', '0:15 Value', '0:30 Proof', '0:45 CTA']
      };
      break;
    case 'yt-viral':
    case 'ig-viral':
      output = {
        viralContent: [
          { title: 'Trending Topic 1', views: '1.2M', formula: 'Curiosity Gap' },
          { title: 'Trending Topic 2', views: '890K', formula: 'Contrarian View' },
          { title: 'Trending Topic 3', views: '650K', formula: 'Story Loop' },
        ],
        recommendedHooks: ['What nobody tells you...', 'The truth about...', 'Stop doing this...']
      };
      break;
    case 'yt-package':
      output = {
        title: 'This Changed My Life (And It Will Change Yours Too)',
        thumbnailText: 'LIFE CHANGING',
        ctrPrediction: '8.5%',
        alternatives: ['The Secret They Don\'t Want You To Know', 'Why Everyone Is Wrong About This']
      };
      break;
    case 'ig-caption':
      output = {
        caption: 'The one thing that changed my approach 👇\n\nMost people miss this...\n\nSave this for later!',
        hashtags: ['#growth', '#tips', '#mindset', '#productivity'],
        cta: 'Comment "READY" for the guide'
      };
      break;
    case 'ig-carousel':
      output = {
        cover: 'Slide 1: Hook - The Problem',
        slides: [
          { slide: 1, text: 'The Problem Most People Face' },
          { slide: 2, text: 'Why Common Solutions Fail' },
          { slide: 3, text: 'The Better Approach' },
          { slide: 4, text: 'Step-by-Step Implementation' },
          { slide: 5, text: 'Results & Proof' },
          { slide: 6, text: 'Your Next Action (CTA)' }
        ],
        dimensions: '1080x1350'
      };
      break;
    case 'ig-story':
      output = {
        frames: [
          { frame: 1, type: 'poll', text: 'Which do you prefer?', sticker: 'Poll: A vs B' },
          { frame: 2, type: 'value', text: 'Here is the answer...', sticker: 'None' },
          { frame: 3, type: 'dm_mover', text: 'Want the template? DM me "TEMPLATE"', sticker: 'Link/DM' }
        ],
        dmMover: 'DM me "TEMPLATE" for the free guide'
      };
      break;
    case 'ig-audit':
    case 'yt-audit':
      output = {
        score: 78,
        strengths: ['Consistent posting', 'Good hook variety', 'Strong community'],
        weaknesses: ['Low retention on longer videos', 'Thumbnail CTR below average'],
        recommendations: ['Shorten intros to <3 seconds', 'A/B test thumbnails', 'Add chapters']
      };
      break;
    case 'ig-profile':
      output = {
        score: 82,
        bio: 'Optimized bio with keywords and clear value prop',
        highlights: ['Featured reels', 'Testimonials', 'Free resources'],
        pinnedPosts: ['Best performing reel', 'Educational carousel', 'Personal story']
      };
      break;
    case 'ig-repurpose':
    case 'yt-shorts':
      output = {
        clips: [
          { start: '0:45', end: '1:15', topic: 'Key insight 1', format: 'reel' },
          { start: '3:20', end: '3:50', topic: 'Key insight 2', format: 'shorts' },
          { start: '7:10', end: '7:40', topic: 'Key insight 3', format: 'carousel' }
        ],
        estimatedPosts: 7
      };
      break;
    case 'ig-comment':
      output = {
        comment: 'This is exactly what I needed to hear! The part about [specific point] resonated so much. Thanks for sharing 🙌'
      };
      break;
    case 'ig-dm':
      output = {
        dm1: 'Hey! Loved your recent post about [topic]. The insight about [specific] was spot on.',
        dm2: 'I\'m working on something similar and would love your take on [question]',
        dm3: 'No pressure either way - just genuinely appreciate your content!'
      };
      break;
    case 'ig-reply':
      output = {
        replies: [
          { comment: 'Great content!', reply: 'Thank you! What part resonated most?' },
          { comment: 'How do I start?', reply: 'Start with step 1 in the carousel above! DM me if stuck 🙌' }
        ]
      };
      break;
    case 'yt-seo':
      output = {
        description: 'Optimized description with keywords, timestamps, and links...',
        tags: ['keyword1', 'keyword2', 'keyword3', 'long tail keyword'],
        targetQuery: input.targetQuery || 'how to grow on youtube'
      };
      break;
    case 'yt-chapters':
      output = {
        chapters: [
          { time: '0:00', title: 'Introduction' },
          { time: '0:45', title: 'The Problem' },
          { time: '2:30', title: 'Solution Overview' },
          { time: '5:15', title: 'Step-by-Step' },
          { time: '10:00', title: 'Results' },
          { time: '12:30', title: 'Conclusion' }
        ]
      };
      break;
    case 'yt-retention':
      output = {
        dropOffPoints: [
          { time: '0:15', drop: '23%', reason: 'Weak hook' },
          { time: '3:45', drop: '15%', reason: 'Pacing issue' }
        ],
        recommendations: ['Strengthen first 3 seconds', 'Add pattern interrupt at 3:30']
      };
      break;
    case 'yt-edit':
      output = {
        edits: [
          { start: '0:12', end: '0:15', type: 'dead_air', action: 'cut' },
          { start: '2:45', end: '2:52', type: 'filler', action: 'remove' },
          { start: '5:30', end: '5:35', type: 'retake', action: 'use_latest' }
        ],
        estimatedSavings: '45 seconds'
      };
      break;
    default:
      output = { message: `${skill.name} executed successfully`, processed: true };
  }

  logs.push(`[${new Date().toISOString()}] ${skill.name} completed successfully`);

  return { output, logs };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { method } = req;
  const { skillId, agentId } = req.query;

  try {
    switch (method) {
      case 'GET':
        // List all skills or get skills for specific agent
        if (agentId) {
          // Get agent info to determine type/platform
          // For now, return all skills for the platform
          const platform = (req.query.platform as string) || 'youtube';
          const skills = RUFLO_SKILLS.filter(s => s.platform === platform);
          return res.status(200).json({ success: true, data: skills });
        }
        if (skillId) {
          const skill = getSkill(skillId as string);
          if (!skill) {
            return res.status(404).json({ error: 'Skill not found' });
          }
          return res.status(200).json({ success: true, data: skill });
        }
        return res.status(200).json({ success: true, data: RUFLO_SKILLS });

      case 'POST':
        // Execute a skill
        const { skillId: bodySkillId, input, agentId: bodyAgentId } = req.body;

        if (!bodySkillId) {
          return res.status(400).json({ error: 'skillId required' });
        }

        const skill = getSkill(bodySkillId);
        if (!skill) {
          return res.status(404).json({ error: 'Skill not found' });
        }

        const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        const execution: RufloExecution = {
          id: executionId,
          skillId: bodySkillId,
          agentId: bodyAgentId || 'unknown',
          status: 'queued',
          input,
          startTime: new Date().toISOString(),
          progress: 0,
          logs: []
        };

        executions[executionId] = execution;

        // Start async execution
        executeRufloSkill(bodySkillId, input)
          .then(({ output, logs }) => {
            execution.status = 'completed';
            execution.output = output;
            execution.endTime = new Date().toISOString();
            execution.progress = 100;
            execution.logs = logs.map((message, i) => ({
              timestamp: new Date(Date.now() + i * 500).toISOString(),
              level: 'info',
              message
            }));
          })
          .catch(error => {
            execution.status = 'failed';
            execution.error = error.message;
            execution.endTime = new Date().toISOString();
            execution.logs.push({
              timestamp: new Date().toISOString(),
              level: 'error',
              message: error.message
            });
          });

        return res.status(200).json({
          success: true,
          data: {
            executionId,
            skillId: bodySkillId,
            skillName: skill.name,
            status: 'queued',
            message: 'Execution started'
          }
        });

      default:
        res.setHeader('Allow', ['GET', 'POST']);
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
  } catch (error) {
    console.error('Ruflo Skills API error:', error);
    return res.status(500).json({ error: 'Internal Server Error', details: error instanceof Error ? error.message : String(error) });
  }
}

// Export for polling execution status
export async function getExecutionStatus(executionId: string) {
  return executions[executionId];
}

export { RUFLO_SKILLS, AGENT_TO_RUFLO_MAP, getSkillsForAgent };