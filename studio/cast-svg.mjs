/**
 * Character rig helpers shared by studio agents.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STUDIO_DIR = path.dirname(fileURLToPath(import.meta.url));
const CHARS_PATH = path.join(STUDIO_DIR, 'config', 'characters.json');

let cached = null;
export function loadCharacters() {
  if (!cached) cached = JSON.parse(fs.readFileSync(CHARS_PATH, 'utf8'));
  return cached;
}

export function getChannelCast(channel) {
  const data = loadCharacters();
  const ch = data.channels && data.channels[channel];
  if (!ch) return { viewBox: data.viewBox || '0 0 360 520', handle: null, accent: null, characters: [] };
  return { viewBox: data.viewBox || '0 0 360 520', ...ch };
}

export function getCharacter(channel, id) {
  const cast = getChannelCast(channel);
  return cast.characters.find((c) => c.id === id) || null;
}

export const EXPRESSION_NAMES = ['neutral', 'happy', 'shocked', 'thinking', 'angry'];

export function expressionForEmotion(emotion) {
  const e = String(emotion || 'neutral').toLowerCase();
  const map = {
    neutral: 'neutral',
    happy: 'happy',
    excited: 'happy',
    serious: 'thinking',
    whisper: 'thinking',
    thinking: 'thinking',
    shocked: 'shocked',
    angry: 'angry',
    sad: 'thinking',
  };
  return map[e] || 'neutral';
}

function applyColors(svg, colors) {
  return String(svg || '')
    .replace(/\{ink\}/g, colors.ink || '#0F172A')
    .replace(/\{paper\}/g, colors.paper || '#FFFFFF')
    .replace(/\{accent\}/g, colors.accent || '#38BDF8')
    .replace(/\{body\}/g, colors.body || '#38BDF8');
}

/**
 * Build an SVG string for one character with a given expression and mouth state.
 */
export function buildCharacterSvg(channel, charId, expression = 'neutral', mouthOpen = false) {
  const data = loadCharacters();
  const char = getCharacter(channel, charId);
  if (!char) throw new Error(`Unknown character "${charId}" for channel ${channel}`);
  const exprName = EXPRESSION_NAMES.includes(expression) ? expression : 'neutral';
  const expr = (char.expressions && char.expressions[exprName]) || (char.expressions && char.expressions.neutral) || {};
  const colors = char.colors || {};
  const mouth = mouthOpen ? (char.mouthOpen || data.mouthOpen || '') : (expr.mouth || '');
  const inner = [
    char.base || '',
    expr.eyes || '',
    expr.brows || '',
    mouth,
  ].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${data.viewBox || '0 0 360 520'}" width="360" height="520">${applyColors(inner, colors)}</svg>`;
}
