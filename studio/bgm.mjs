/**
 * BGM resolver for the studio + scripts.
 *
 * Policy: D:/roblox-pool/assets/bgm.mp3 is used ONLY for the heroic theme.
 * Every other theme uses the channel-specific track in assets/bgm/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUDIO_DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(STUDIO_DIR, '..');
const MUSIC_CONFIG = path.join(STUDIO_DIR, 'config', 'music.json');

let cachedConfig = null;
function loadMusicConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    cachedConfig = JSON.parse(fs.readFileSync(MUSIC_CONFIG, 'utf8'));
  } catch {
    cachedConfig = { heroic: {}, channels: {} };
  }
  return cachedConfig;
}

const HEROIC_PATTERN = /\b(hero|heroic|heroes|battle|victory|champion|legend|legendary|epic|warrior|conquer|triumph|motivat|comeback|history|rewrite)\b/i;

export function detectTheme({ channel, topic, title, theme } = {}) {
  const explicit = String(theme || '').trim().toLowerCase();
  const cfg = loadMusicConfig();
  const allowed = new Set(['heroic', ...Object.values(cfg.channels || {}).map((c) => c.theme)]);
  if (explicit && (explicit === 'heroic' || explicit === 'auto' || allowed.has(explicit))) {
    if (explicit !== 'auto') return explicit;
  }
  const haystack = `${topic || ''} ${title || ''}`;
  if (haystack.trim() && HEROIC_PATTERN.test(haystack)) return 'heroic';
  const channelCfg = (cfg.channels || {})[channel];
  return channelCfg ? channelCfg.theme : 'tech';
}

function firstExisting(candidates) {
  for (const c of candidates) {
    if (!c) continue;
    const abs = path.isAbsolute(c) ? c : path.join(ROOT, c);
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).size > 20000) return abs;
    } catch { /* ignore */ }
  }
  return null;
}

/**
 * Resolve the BGM file for a job.
 * @returns {{path:string|null, theme:string, title:string, artist:string, license:string, attribution:string}}
 */
export function resolveBgm({ channel, theme, explicit } = {}) {
  const cfg = loadMusicConfig();
  const resolvedTheme = detectTheme({ channel, theme });

  if (explicit) {
    const abs = path.resolve(explicit);
    if (!fs.existsSync(abs)) throw new Error(`--bgm file not found: ${explicit}`);
    const isHero = resolvedTheme === 'heroic';
    const info = isHero ? (cfg.heroic || {}) : ((cfg.channels || {})[channel] || {});
    return {
      path: abs, theme: resolvedTheme,
      title: info.title || path.basename(abs), artist: info.artist || '', license: info.license || '', attribution: info.attribution || '',
    };
  }

  if (resolvedTheme === 'heroic') {
    const hero = cfg.heroic || {};
    const candidates = [process.env.HEROIC_BGM_PATH, hero.file, ...(hero.altFiles || [])];
    const found = firstExisting(candidates);
    if (found) {
      return {
        path: found, theme: 'heroic',
        title: hero.title || 'heroic theme', artist: hero.artist || '', license: hero.license || '', attribution: hero.attribution || '',
      };
    }
    return { path: null, theme: 'heroic', title: '', artist: '', license: '', attribution: '' };
  }

  const ch = (cfg.channels || {})[channel] || null;
  if (!ch) return { path: null, theme: resolvedTheme, title: '', artist: '', license: '', attribution: '' };
  const found = firstExisting([ch.file]);
  return {
    path: found, theme: resolvedTheme,
    title: ch.title || '', artist: ch.artist || '', license: ch.license || '', attribution: ch.attribution || '',
  };
}
