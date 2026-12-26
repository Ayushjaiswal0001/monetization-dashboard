#!/usr/bin/env node
/**
 * Stage 1 - Director.
 *
 * Writes two files into the job folder:
 *   01_script.json   full dialogue/narration script (hook, speaker, emotion, pauseMs)
 *   02_shotlist.json per-shot camera grammar (shotType, cameraMove, cutType, sfxCue)
 *
 * Uses Groq first (rotating keys via studio/groq-client.mjs), then Gemini when
 * Groq is not available, then a deterministic local storyline so the pipeline
 * always produces a valid script even with no network keys.
 *
 * Usage: node studio/agents/director.mjs --job <job_dir> --channel nexusnode --format short [--topic "..."]
 */
import fs from 'node:fs';
import path from 'node:path';
import { completeJson, extractJsonObject, loadGroqKeys } from '../groq-client.mjs';
import { getChannelCast } from '../cast-svg.mjs';
import { detectTheme } from '../bgm.mjs';
import { ensureDir, writeJson } from '../media.mjs';

const CHANNELS = {
  nexusnode: {
    handle: '@nexusnode012',
    style: 'Practical AI coding and software engineering tips. Confident builder energy.',
    templateTypes: {
      hook: '{ "kicker": "...", "title": "...", "note": "short sub-line" }',
      code: '{ "kicker": "...", "title": "...", "code": ["code line 1", "code line 2", "OK ..."] }',
      diagram: '{ "kicker": "...", "title": "...", "nodes": ["Node 1", "Node 2", "Node 3"] }',
      bars: '{ "kicker": "...", "title": "...", "bars": [{ "label": "...", "value": 10, "suffix": "x", "pct": 80 }] }',
      steps: '{ "kicker": "...", "title": "...", "steps": ["Step 1", "Step 2", "Step 3"] }',
      outro: '{ "kicker": "...", "title": "..." }',
    },
  },
  academic_biohacker: {
    handle: '@academicbiohacker',
    style: 'Simple science explained with evidence. Calm, credible, curious.',
    templateTypes: {
      hook: '{ "kicker": "...", "title": "...", "note": "short sub-line" }',
      diagram: '{ "kicker": "...", "title": "...", "nodes": ["Node 1", "Node 2", "Node 3"] }',
      timeline: '{ "kicker": "...", "title": "...", "timeline": [{ "time": "0 min", "label": "..." }] }',
      callout: '{ "kicker": "...", "title": "...", "stat": { "value": 10, "suffix": " min", "label": "..." } }',
      steps: '{ "kicker": "...", "title": "...", "steps": ["Step 1", "Step 2", "Step 3"] }',
      outro: '{ "kicker": "...", "title": "..." }',
    },
  },
  natkhat_toons: {
    handle: '@natkhattoons',
    style: 'Funny, warm kids stories with two characters and a small lesson. Simple words.',
    templateTypes: {
      hook: '{ "kicker": "...", "title": "...", "note": "short sub-line" }',
      story: '{ "kicker": "...", "title": "...", "bubble": "short speech bubble", "character": "character id" }',
      play: '{ "kicker": "...", "title": "...", "play": "chase" }',
      outro: '{ "kicker": "...", "title": "..." }',
    },
  },
  clipnest7876: {
    handle: '@clipnest7876',
    style: 'Fast life hacks and clever tips. Bright, punchy, useful. Two characters banter.',
    templateTypes: {
      hook: '{ "kicker": "...", "title": "...", "note": "short sub-line", "icon": "jar" }',
      cards: '{ "kicker": "...", "title": "...", "cards": [{ "icon": "jar", "label": "..." }] }',
      steps: '{ "kicker": "...", "title": "...", "steps": ["Step 1", "Step 2", "Step 3"] }',
      bars: '{ "kicker": "...", "title": "...", "bars": [{ "label": "...", "value": 3, "suffix": "x", "percent": 80, "pct": 80 }] }',
      outro: '{ "kicker": "...", "title": "...", "icon": "star" }',
    },
  },
};

const SHOT_TYPES = ['wide', 'medium', 'closeup', 'over_shoulder', 'split_screen', 'dutch_tilt'];
const CAMERA_MOVES = ['static', 'slow_zoom_in', 'slow_zoom_out', 'pan_left', 'pan_right', 'shake'];
const CUT_TYPES = ['hard_cut', 'whip_pan', 'flash', 'zoom_cut'];
const SFX_CUES = ['whoosh', 'pop', 'ding', 'riser', 'boing', 'click', 'none'];
const EMOTIONS = ['neutral', 'excited', 'serious', 'whisper', 'shocked', 'angry'];
const THEMES = ['tech', 'science', 'kids', 'hacks', 'heroic'];
const ICONS = ['jar', 'bolt', 'check', 'star', 'heart', 'play', 'phone', 'battery', 'flame', 'sparkle'];

function parseArgs(argv) {
  const out = { job: process.env.STUDIO_JOB_DIR || null, channel: null, format: 'short', topic: '', help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--job') out.job = next();
    else if (a === '--channel' || a === '-c') out.channel = String(next() || '').toLowerCase();
    else if (a === '--format' || a === '-f') out.format = String(next() || 'short').toLowerCase();
    else if (a === '--topic') out.topic = String(next() || '');
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return out;
}

function normalizeChannel(input) {
  const key = String(input || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases = {
    nexusnode: 'nexusnode', nexus: 'nexusnode', nexus_node: 'nexusnode',
    academic_biohacker: 'academic_biohacker', biohacker: 'academic_biohacker', academic: 'academic_biohacker',
    natkhat_toons: 'natkhat_toons', natkhat: 'natkhat_toons', toons: 'natkhat_toons',
    clipnest7876: 'clipnest7876', clipnest: 'clipnest7876',
  };
  return aliases[key] || null;
}

function clampDuration(raw, format) {
  const min = format === 'long' ? 4.5 : 2.5;
  const max = format === 'long' ? 8 : 6;
  const n = Number(raw);
  const v = Number.isFinite(n) && n > 0 ? n : (format === 'long' ? 6 : 4);
  return Number(Math.max(min, Math.min(max, v)).toFixed(1));
}

function pickEnum(value, allowed, fallback) {
  const v = String(value || '').trim().toLowerCase();
  return allowed.includes(v) ? v : fallback;
}

function buildPrompt({ channel, format, topic, cast, theme }) {
  const meta = CHANNELS[channel];
  const chars = cast.characters.map((c) => `${c.id} (${c.name}, ${c.role})`).join('; ');
  const target = format === 'long' ? '8 shots, each 5 to 7 seconds, total about 48 seconds' : '6 shots, each 3.5 to 5 seconds, total about 24 seconds';
  return `You are the video director for a short-form 2D animated channel ${meta.handle}.
Channel style: ${meta.style}
Channel theme music: ${theme} (use theme "heroic" ONLY for epic, heroic, motivational, battle, legend or comeback topics).
Characters available: ${chars}. The narrator id is "narrator".
${topic ? `Topic: ${topic}` : 'Pick a fresh, useful topic for this channel.'}

Create a ${format} video plan with ${target}.
Rules:
- Shot 1 is a strong 2 second hook. Start with a bold claim or question.
- Use multi-character dialogue: mix the narrator and the character ids. Vary emotions.
- Every line must fit its shot: about 2.3 words per second of shot time. Keep lines short and punchy.
- Short format ends with a loopable call to action.
- On-screen text must be short (max 6 words for titles, max 40 chars for labels).

Allowed templateType values for ${channel} and the shape of onScreenText:
${Object.entries(meta.templateTypes).map(([k, v]) => `  ${k}: ${v}`).join('\n')}

Allowed shotType: ${SHOT_TYPES.join(' | ')}
Allowed cameraMove: ${CAMERA_MOVES.join(' | ')}
Allowed cutType: ${CUT_TYPES.join(' | ')}
Allowed sfxCue: ${SFX_CUES.join(' | ')}
Allowed emotion: ${EMOTIONS.join(' | ')}
Allowed theme: ${THEMES.join(' | ')}

Return ONE JSON object with exactly two keys: "script" and "shotlist".
"script": {
  "title": "video title", "caption": "one caption line", "hashtags": ["#tag1", "#tag2", "#tag3"],
  "theme": "${theme}",
  "lines": [ { "id": "l1", "shotId": "shot_01", "speaker": "narrator", "text": "spoken line", "emotion": "excited", "pauseMs": 120 } ]
}
"shotlist": {
  "theme": "${theme}",
  "shots": [ {
    "id": "shot_01", "duration": 4.0, "templateType": "hook",
    "onScreenText": { ...matches the templateType shape... },
    "shotType": "wide", "cameraMove": "slow_zoom_in", "cutType": "hard_cut", "sfxCue": "whoosh",
    "characters": [ { "id": "${cast.characters[0] ? cast.characters[0].id : 'narrator'}", "expression": "happy", "side": "left" } ]
  } ]
}
Every shot id must match shotId values in lines. Each shot must have at least one line. Each character id must be a valid character id. Return JSON only.`;
}

function normalizePlan(raw, { channel, format, topic, cast, fallbackTheme }) {
  const meta = CHANNELS[channel];
  const validCharIds = new Set(cast.characters.map((c) => c.id));
  const allowedTemplates = Object.keys(meta.templateTypes);
  const scriptIn = raw && raw.script ? raw.script : {};
  const shotIn = raw && raw.shotlist ? raw.shotlist : {};
  const rawShots = Array.isArray(shotIn.shots) ? shotIn.shots : [];

  const shots = rawShots.map((s, i) => {
    const id = String(s.id || `shot_${String(i + 1).padStart(2, '0')}`).replace(/[^a-zA-Z0-9_]/g, '_');
    const templateType = pickEnum(s.templateType, allowedTemplates, i === 0 ? allowedTemplates[0] : (allowedTemplates.includes('steps') ? 'steps' : allowedTemplates[0]));
    let ot = s.onScreenText;
    if (typeof ot === 'string') ot = { title: ot };
    if (!ot || typeof ot !== 'object' || Array.isArray(ot)) ot = {};
    ot = { ...ot, title: String(ot.title || scriptIn.title || 'Video').slice(0, 80) };
    const chars = Array.isArray(s.characters) ? s.characters.filter((c) => c && validCharIds.has(c.id)).map((c) => ({
      id: c.id,
      expression: pickEnum(c.expression, ['neutral', 'happy', 'shocked', 'thinking', 'angry'], 'neutral'),
      side: pickEnum(c.side, ['left', 'right', 'center'], 'left'),
    })) : [];
    return {
      id,
      duration: clampDuration(s.duration, format),
      templateType,
      onScreenText: ot,
      shotType: pickEnum(s.shotType, SHOT_TYPES, 'wide'),
      cameraMove: pickEnum(s.cameraMove, CAMERA_MOVES, 'slow_zoom_in'),
      cutType: pickEnum(s.cutType, CUT_TYPES, i === 0 ? 'hard_cut' : 'hard_cut'),
      sfxCue: pickEnum(s.sfxCue, SFX_CUES, i === 0 ? 'whoosh' : 'none'),
      characters: chars,
    };
  });

  if (shots.length === 0) throw new Error('LLM shotlist has no shots.');
  const shotIds = new Set(shots.map((s) => s.id));

  const linesIn = Array.isArray(scriptIn.lines) ? scriptIn.lines : [];
  const lines = linesIn.map((l, i) => {
    const speakerRaw = String(l.speaker || 'narrator').trim();
    const speaker = speakerRaw === 'narrator' || validCharIds.has(speakerRaw) ? speakerRaw : 'narrator';
    let shotId = String(l.shotId || '');
    if (!shotIds.has(shotId)) shotId = shots[Math.min(shots.length - 1, Math.floor((i / Math.max(1, linesIn.length)) * shots.length))].id;
    return {
      id: String(l.id || `l${i + 1}`),
      shotId,
      speaker,
      text: String(l.text || '').trim(),
      emotion: pickEnum(l.emotion, EMOTIONS, 'neutral'),
      pauseMs: Math.max(0, Math.min(1200, Math.round(Number(l.pauseMs) || 0))),
    };
  }).filter((l) => l.text);

  if (lines.length === 0) throw new Error('LLM script has no lines.');

  // Make sure every shot has at least one line and every shot character has a voice.
  for (const shot of shots) {
    const shotLines = lines.filter((l) => l.shotId === shot.id);
    if (shotLines.length === 0) {
      const first = lines.find((l) => l.shotId === shot.id) || lines[0];
      lines.push({
        id: `l${lines.length + 1}`, shotId: shot.id, speaker: shot.characters[0] ? shot.characters[0].id : 'narrator',
        text: String(shot.onScreenText.title || first.text).slice(0, 80), emotion: 'neutral', pauseMs: 100,
      });
    }
    if (shot.characters.length === 0) {
      const speakers = new Set(lines.filter((l) => l.shotId === shot.id).map((l) => l.speaker).filter((s) => s !== 'narrator'));
      shot.characters = Array.from(speakers).slice(0, 2).map((id, idx) => ({
        id,
        expression: 'neutral',
        side: idx === 0 ? 'left' : 'right',
      }));
    }
  }
  // Remove shots that ended up with no dialogue mapping? All shots now have lines.

  const totalDuration = Number(shots.reduce((s, x) => s + x.duration, 0).toFixed(2));
  const theme = pickEnum(shotIn.theme || scriptIn.theme, THEMES, fallbackTheme);
  const hashtags = Array.isArray(scriptIn.hashtags)
    ? scriptIn.hashtags.map((h) => String(h).startsWith('#') ? String(h) : `#${h}`).filter((h) => h.length > 1).slice(0, 8)
    : [];

  const script = {
    channel,
    format,
    topic: topic || '',
    title: String(scriptIn.title || shots[0].onScreenText.title || 'Untitled').slice(0, 100),
    caption: String(scriptIn.caption || '').slice(0, 300),
    hashtags,
    theme,
    targetDuration: totalDuration,
    characters: cast.characters.map((c) => ({ id: c.id, name: c.name })),
    lines,
  };
  const shotlist = {
    channel,
    format,
    topic: topic || '',
    title: script.title,
    theme,
    totalDuration,
    shots,
  };
  return { script, shotlist };
}

// ---------------------------------------------------------------------------
// Deterministic fallback (no LLM available)
// ---------------------------------------------------------------------------

const FALLBACK_SCENES = {
  nexusnode: [
    { templateType: 'hook', ot: { kicker: 'NEXUS NODE // AI CODING', title: 'Stop Writing Boilerplate', note: 'Let an AI agent build it' }, lines: ['Stop writing boilerplate code by hand.', 'This AI agent builds whole features in seconds.'] },
    { templateType: 'code', ot: { kicker: 'PROMPT TO CODE', title: 'Describe It. It Builds It.', code: ['// prompt', 'build feature: user login', 'const auth = await agent.build({', '  tests: true', '});', 'OK 14 files written'] }, lines: ['You describe the feature in plain words.', 'The agent writes clean code with tests.'] },
    { templateType: 'diagram', ot: { kicker: 'ARCHITECTURE', title: 'How The Agent Works', nodes: ['Prompt', 'Planner', 'Coder', 'Tests', 'Deploy'] }, lines: ['Your prompt flows through a planner.', 'The coder writes it and tests check it.'] },
    { templateType: 'bars', ot: { kicker: 'RESULTS', title: 'Ship Much Faster', bars: [{ label: 'Speed', value: 10, suffix: 'x', pct: 52 }, { label: 'Review time', value: 50, suffix: '% less', pct: 76 }, { label: 'Fewer bugs', value: 70, suffix: '% less', pct: 94 }] }, lines: ['Teams ship features about ten times faster.', 'Review time drops by half.'] },
    { templateType: 'steps', ot: { kicker: 'PLAYBOOK', title: '3 Rules To Use It Well', steps: ['Keep each prompt small', 'Review every diff', 'Keep tests strict'] }, lines: ['Keep each prompt small and focused.', 'Review every diff before you merge.'] },
    { templateType: 'outro', ot: { kicker: 'NEXUS NODE', title: 'Try It Free Today' }, lines: ['Try the tool free today.', 'Follow Nexus Node for more AI tips.'] },
  ],
  academic_biohacker: [
    { templateType: 'hook', ot: { kicker: 'NEUROSCIENCE', title: 'The 4 AM Routine That Rewires Your Brain', note: 'Morning light resets your clock' }, lines: ['Neuroscience shows why morning light resets your clock.', 'Ten bright minutes can change your focus for hours.'] },
    { templateType: 'diagram', ot: { kicker: 'CIRCADIAN RHYTHM', title: 'Morning Light Switch', nodes: ['Eyes', 'Brain Clock', 'Melatonin', 'Focus'] }, lines: ['Light hits the eyes in the morning.', 'It signals the brain clock in the hypothalamus.'] },
    { templateType: 'timeline', ot: { kicker: 'TIMELINE', title: '30 Minutes After Waking', timeline: [{ time: '0 min', label: 'Wake up' }, { time: '5 min', label: 'Open curtains' }, { time: '10 min', label: 'Step outside' }, { time: '30 min', label: 'Clock reset' }] }, lines: ['Open your curtains as soon as you wake.', 'Step outside within thirty minutes of waking.'] },
    { templateType: 'callout', ot: { kicker: 'THE NUMBER', title: 'Ten Minutes Outside', stat: { value: 10, suffix: ' min', label: 'Bright morning light' } }, lines: ['Just ten minutes outside is enough.', 'That boosts dopamine and focus all day.'] },
    { templateType: 'steps', ot: { kicker: 'PROTOCOL', title: '3 Simple Steps', steps: ['Open the curtains', 'Step outside early', 'Keep the time fixed'] }, lines: ['Open the curtains every morning.', 'Keep the same time every day.'] },
    { templateType: 'outro', ot: { kicker: 'ACADEMIC BIOHACKER', title: 'Follow For More Science' }, lines: ['Follow Academic Biohacker for simple science.', 'New studies, explained in under a minute.'] },
  ],
  natkhat_toons: [
    { templateType: 'hook', ot: { kicker: 'FUNNY STORY', title: 'The Little Cat Who Thought He Was A Dog', note: 'Meet Chip the cat' }, lines: ['Meet Chip, a tiny cat who was sure he was a dog.'] },
    { templateType: 'story', ot: { kicker: 'CHAPTER 1', title: 'Chip Tries To Bark', bubble: 'Woof? Meow?', character: 'chip' }, lines: ['Chip watched the dog next door.', 'He tried to bark back.'] },
    { templateType: 'play', ot: { kicker: 'CHAPTER 2', title: 'The Backyard Chase', play: 'chase' }, lines: ['He chased the ball across the yard.', 'He wagged his tail and made everyone laugh.'] },
    { templateType: 'story', ot: { kicker: 'CHAPTER 3', title: 'Then He Saw The Mirror', bubble: 'Oh! I am a cat!', character: 'chip' }, lines: ['Then Chip saw himself in the mirror.', 'He tilted his head and stared.'] },
    { templateType: 'play', ot: { kicker: 'CHAPTER 4', title: 'A New Best Friend', play: 'friends' }, lines: ['Chip still plays with the dog every day.', 'They share snacks and nap in the sun.'] },
    { templateType: 'outro', ot: { kicker: 'NATKHAT TOONS', title: 'Follow For More Stories' }, lines: ['Follow Natkhat Toons for more funny stories.', 'New stories for kids every week.'] },
  ],
  clipnest7876: [
    { templateType: 'hook', ot: { kicker: 'LIFE HACK', title: 'Peel Garlic In Seconds', note: 'One jar. Ten seconds. Zero mess.', icon: 'jar' }, lines: ['Stop peeling garlic one clove at a time.', 'Here is a much faster way.'] },
    { templateType: 'cards', ot: { kicker: 'STEP 1', title: 'Shake The Jar For Ten Seconds', cards: [{ icon: 'jar', label: 'Put cloves in a jar' }, { icon: 'bolt', label: 'Shake hard 10 seconds' }, { icon: 'check', label: 'Skins fall right off' }] }, lines: ['Put the whole head in a jar.', 'Shake it hard for ten seconds.'] },
    { templateType: 'steps', ot: { kicker: 'QUICK METHOD', title: 'Three Easy Moves', steps: ['Break the head into cloves', 'Drop them in a jar', 'Shake and pour out clean cloves'] }, lines: ['Break the head into single cloves.', 'Shake, then pour out clean peeled cloves.'] },
    { templateType: 'bars', ot: { kicker: 'THE RESULT', title: 'Faster And Cleaner', bars: [{ label: 'Speed', value: 3, suffix: 'x fast', pct: 62 }, { label: 'Mess', value: 0, suffix: '%', pct: 12 }, { label: 'Total time', value: 10, suffix: ' sec', pct: 82 }] }, lines: ['It is about three times faster.', 'The whole job takes ten seconds.'] },
    { templateType: 'cards', ot: { kicker: 'BONUS HACK', title: 'This Phone Setting Saves Battery', cards: [{ icon: 'phone', label: 'Open battery settings' }, { icon: 'battery', label: 'Limit background apps' }, { icon: 'flame', label: 'Phone lasts all day' }] }, lines: ['Turn on this hidden battery setting.', 'Your phone lasts much longer all day.'] },
    { templateType: 'outro', ot: { kicker: 'FOLLOW FOR MORE', title: 'Every Clove Falls Out Peeled', icon: 'star' }, lines: ['Every clove falls out perfectly peeled.', 'Follow for more quick hacks.'] },
  ],
};

const FALLBACK_CAMERA = [
  { shotType: 'wide', cameraMove: 'slow_zoom_in', cutType: 'hard_cut', sfxCue: 'whoosh' },
  { shotType: 'medium', cameraMove: 'pan_right', cutType: 'whip_pan', sfxCue: 'pop' },
  { shotType: 'closeup', cameraMove: 'slow_zoom_in', cutType: 'zoom_cut', sfxCue: 'click' },
  { shotType: 'dutch_tilt', cameraMove: 'shake', cutType: 'flash', sfxCue: 'ding' },
  { shotType: 'over_shoulder', cameraMove: 'slow_zoom_out', cutType: 'hard_cut', sfxCue: 'pop' },
  { shotType: 'wide', cameraMove: 'slow_zoom_in', cutType: 'flash', sfxCue: 'riser' },
];

function buildFallback({ channel, format, topic, cast }) {
  const scenes = FALLBACK_SCENES[channel];
  const chars = cast.characters;
  const count = format === 'long' ? 8 : scenes.length;
  const perShot = format === 'long' ? 6 : 4;
  const shots = [];
  const lines = [];
  let lineNo = 0;
  for (let i = 0; i < count; i++) {
    const scene = scenes[i % scenes.length];
    const id = `shot_${String(i + 1).padStart(2, '0')}`;
    const cam = FALLBACK_CAMERA[i % FALLBACK_CAMERA.length];
    const isOutro = i === count - 1;
    const speakers = [isOutro || i % 2 === 0 ? 'narrator' : chars[0].id, i % 2 === 0 ? chars[0].id : chars[1 % chars.length].id];
    const shotChars = [];
    if (i === 0 || i === 2) shotChars.push({ id: chars[0].id, expression: 'happy', side: 'left' });
    if (i === 1 || i === 3) shotChars.push({ id: chars[1 % chars.length].id, expression: i % 2 ? 'thinking' : 'shocked', side: 'right' });
    if (i === 2) shotChars.push({ id: chars[1 % chars.length].id, expression: 'shocked', side: 'right' });
    shots.push({
      id,
      duration: perShot,
      templateType: scene.templateType,
      onScreenText: scene.ot,
      ...cam,
      characters: shotChars,
    });
    scene.lines.forEach((text, j) => {
      lineNo++;
      lines.push({
        id: `l${lineNo}`,
        shotId: id,
        speaker: speakers[j % speakers.length],
        text,
        emotion: i === 0 ? 'excited' : (j === 0 ? 'neutral' : 'happy'),
        pauseMs: 140,
      });
    });
  }
  const totalDuration = Number(shots.reduce((s, x) => s + x.duration, 0).toFixed(2));
  const theme = detectTheme({ channel, topic, title: shots[0].onScreenText.title });
  const title = topic || shots[0].onScreenText.title;
  return normalizePlan({
    script: {
      title,
      caption: `${title} ${cast.handle}`,
      hashtags: [`#${channel.replace(/_/g, '')}`, '#shorts', '#2danimation'],
      theme,
      lines,
    },
    shotlist: { theme, shots },
  }, { channel, format, topic, cast, fallbackTheme: theme });
}

async function generateWithLlm(prompt) {
  const messages = [
    { role: 'system', content: 'You are a precise video director. Reply with one JSON object only. No prose, no markdown.' },
    { role: 'user', content: prompt },
  ];
  const first = await completeJson({ messages, temperature: 0.8, maxTokens: 6000 });
  try {
    return extractJsonObject(first.content);
  } catch (err) {
    console.log(`[director] JSON parse failed (${err.message}); asking LLM to repair once`);
    const repair = await completeJson({
      messages: [
        ...messages,
        { role: 'assistant', content: String(first.content).slice(0, 12000) },
        { role: 'user', content: 'Your reply was not valid JSON. Return the same plan as ONE valid JSON object with keys "script" and "shotlist" only.' },
      ],
      temperature: 0.2,
      maxTokens: 6000,
    });
    return extractJsonObject(repair.content);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node studio/agents/director.mjs --job <dir> --channel nexusnode --format short [--topic "..."]');
    return;
  }
  if (!opts.job) throw new Error('Missing --job <job_dir>.');
  const channel = normalizeChannel(opts.channel);
  if (!channel) throw new Error(`Unknown channel: ${opts.channel}. Valid: ${Object.keys(CHANNELS).join(', ')}`);
  if (!['short', 'long'].includes(opts.format)) throw new Error('--format must be short or long');
  const cast = getChannelCast(channel);
  const theme = detectTheme({ channel, topic: opts.topic });
  const jobDir = path.resolve(opts.job);
  ensureDir(jobDir);

  console.log('=== Stage 1: Director ===');
  console.log(`Channel: ${channel}  Format: ${opts.format}  Theme: ${theme}`);
  const prompt = buildPrompt({ channel, format: opts.format, topic: opts.topic, cast, theme });

  let plan;
  let provider = 'fallback';
  try {
    const raw = await generateWithLlm(prompt);
    plan = normalizePlan(raw, { channel, format: opts.format, topic: opts.topic, cast, fallbackTheme: theme });
    provider = loadGroqKeys().length > 0 ? 'groq/gemini' : 'gemini';
  } catch (err) {
    if (/No LLM available/.test(err.message)) {
      console.log(`[director] ${err.message}`);
    } else {
      console.log(`[director] LLM plan failed (${err.message.slice(0, 300)}); using local storyline`);
      provider = 'fallback';
    }
    plan = buildFallback({ channel, format: opts.format, topic: opts.topic, cast });
  }

  // If the LLM did not set a good theme but the topic is heroic, switch to heroic music theme.
  const derivedTheme = detectTheme({ channel, topic: opts.topic, title: plan.script.title });
  if (derivedTheme === 'heroic' && plan.script.theme !== 'heroic') {
    plan.script.theme = 'heroic';
    plan.shotlist.theme = 'heroic';
  }

  const scriptPath = path.join(jobDir, '01_script.json');
  const shotlistPath = path.join(jobDir, '02_shotlist.json');
  writeJson(scriptPath, { provider, ...plan.script });
  writeJson(shotlistPath, { provider, ...plan.shotlist });

  console.log(`Provider: ${provider}`);
  console.log(`Script:   ${plan.script.lines.length} lines, ${plan.shotlist.shots.length} shots, ${plan.shotlist.totalDuration}s, theme=${plan.script.theme}`);
  console.log(`Wrote ${path.relative(process.cwd(), scriptPath)} and ${path.relative(process.cwd(), shotlistPath)}`);
}

main().catch((err) => {
  console.error(`director failed: ${err.message}`);
  process.exitCode = 1;
});
