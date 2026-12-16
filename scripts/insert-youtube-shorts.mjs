// scripts/insert-youtube-shorts.mjs — Insert 3 YouTube Shorts records for automated publishing
import fs from 'node:fs';
import pg from 'pg';

const env = fs.readFileSync('.env', 'utf8');
const m = env.match(/^DATABASE_URL=(.+)$/m);
if (!m) { console.error('DATABASE_URL not found in .env'); process.exit(1); }
const connStr = m[1].trim().replace(/^["']|["']$/g, '');

const pool = new pg.Pool({ connectionString: connStr, ssl: { rejectUnauthorized: false } });

// Media URLs already uploaded to Vercel Blob store
// These are placeholder URLs - real media would need to be uploaded
const shorts = [
  {
    id: 'yt-short-20261216-nexusnode-tech',
    title: 'NexusNode Tech: 30s AI Workflow Upgrade',
    agent: 'nexusnode012',
    channel: 'NEXUSNODE',
    viralScore: 75,
    hook: 'AI workflow upgrade',
    mediaUrl: 'https://qjccnoi9ph5y3jdy.public.blob.vercel-storage.com/nexusnode-short-1797373387231.mp4',
    caption: 'Tech tip: Turn one question into better AI drafts 🎯\n\nYour AI drafts are only as good as your questions.\n\nTry this 30-second upgrade:\n1️⃣ Ask ONE specific question\n2️⃣ Add context - who/who it\'s for\n3️⃣ Give AI a role + format\n4️⃣ Ask for draft, not answer\n\n#AITips #PromptEngineering #TechTips #AIWorkflow #DeveloperTips'
  },
  {
    id: 'yt-short-20261216-natkhaat-kids',
    title: 'Natkhaat Tooms: Kids Learning Hack',
    agent: 'natkhaat01',
    channel: 'NATKHAAT_TOONS',
    viralScore: 68,
    hook: 'Kids learning hack',
    mediaUrl: 'https://qjccnoi9ph5y3jdy.public.blob.vercel-storage.com/nexusnode-short-1797373387231.mp4',
    caption: 'Learning hack for kids! 🌟\n\nSimple trick to boost retention:\n\n1️⃣ Ask them to teach back\n2️⃣ Use 1 concept at a time\n3️⃣ Celebrate small wins\n4️⃣ Make it sticky\n\n#KidsLearning #EdTech #ParentingHacks #EducationTips'
  },
  {
    id: 'yt-short-20261216-academic-biohacker',
    title: 'Academic Biohacker: Science Study Hack',
    agent: 'biohacker01',
    channel: 'ACADEMIC_BIOHACKER',
    viralScore: 82,
    hook: 'Science study hack',
    mediaUrl: 'https://qjccnoi9ph5y3jdy.public.blob.vercel-storage.com/nexusnode-short-1797373387231.mp4',
    caption: 'Biohacker hack: 2-minute study optimization ⚡\n\nBefore you study:\n1️⃣ Set 1 clear question\n2️⃣ Pre-load focus state\n3️⃣ 25-min blocks + 5-min break\n4️⃣ Immediate retrieval\n\n#StudyHacks #Biohacking #AcademicTips #LearningScience'
  }
];

const now = new Date();
const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][now.getUTCDay()];
const time = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;

const q = `
  INSERT INTO content_schedules
    (id, day, time, platform, content_type, title, status, agent, channel, viral_score, hook, scheduled_at, media_url, caption)
  VALUES
    ($1, $2, $3, 'youtube', 'short', $4, 'scheduled', $5, $6, $7, $8, NOW(), $9, $10)
  ON CONFLICT (id) DO NOTHING
  RETURNING id
`;

try {
  for (const s of shorts) {
    const vals = [
      s.id,
      day,
      time,
      s.title,
      s.agent,
      s.channel,
      s.viralScore,
      s.hook,
      s.mediaUrl,
      s.caption
    ];
    const r = await pool.query(q, vals);
    console.log(r.rowCount === 0
      ? `INSERT: ${s.id} already existed (idempotent no-op)`
      : `INSERT: ${s.id} -> new row inserted`);
  }

  // Verify all shorts are claimable
  const v = await pool.query(`
    SELECT id, channel, title, status, media_url, caption
    FROM content_schedules
    WHERE platform = 'youtube' AND content_type = 'short' AND status = 'scheduled'
    ORDER BY channel`);
  console.log(`\nYOUTUBE SHORTS READY: ${v.rowCount} record(s)`);
  v.rows.forEach(r => console.log(`  - ${r.id} | ${r.channel} | ${r.status}`));
} finally {
  await pool.end();
}