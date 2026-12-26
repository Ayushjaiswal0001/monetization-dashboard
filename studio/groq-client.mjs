/**
 * Shared LLM client.
 *
 * Groq keys are read in this order (values are never logged or written):
 *   1. process.env.GROQ_API_KEYS (comma separated)
 *   2. process.env.GROQ_API_KEY
 *   3. C:\Users\DELL\Desktop\groq.txt (one key per line; override with GROQ_KEYS_FILE)
 *
 * On HTTP 429, 5xx, or a network error, the client rotates to the next key and
 * logs only the key index, for example: groq_key_2.
 *
 * If no Groq key exists (or all keys fail), completeJson() can fall back to
 * Gemini (GEMINI_API_KEY) so the studio still runs. Callers may also fall back
 * to a local deterministic script.
 */
import fs from 'node:fs';
import path from 'node:path';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const DEFAULT_GROQ_KEYS_FILE = 'C:\\Users\\DELL\\Desktop\\groq.txt';

function loadDotEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = path.join(process.cwd(), name);
    if (!fs.existsSync(file)) continue;
    try {
      const text = fs.readFileSync(file, 'utf8');
      for (const line of text.split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        if (process.env[m[1]] == null) {
          process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
        }
      }
    } catch { /* ignore */ }
  }
}

function readKeysFile(file) {
  try {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
  } catch {
    return [];
  }
}

export function loadGroqKeys() {
  loadDotEnv();
  const keys = [];
  const push = (v) => {
    const k = String(v || '').trim();
    if (k && !keys.includes(k)) keys.push(k);
  };
  const multi = process.env.GROQ_API_KEYS;
  if (multi) String(multi).split(',').forEach(push);
  if (process.env.GROQ_API_KEY) push(process.env.GROQ_API_KEY);
  const keysFile = process.env.GROQ_KEYS_FILE || DEFAULT_GROQ_KEYS_FILE;
  readKeysFile(keysFile).forEach(push);
  return keys;
}

function isRetryableStatus(status) {
  return status === 429 || status >= 500;
}

class GroqKeyRotator {
  constructor(keys) {
    this.keys = Array.isArray(keys) ? keys.slice() : [];
    this.index = 0;
    this.model = DEFAULT_GROQ_MODEL;
  }

  get available() { return this.keys.length > 0; }

  async chat({ messages, temperature = 0.7, maxTokens = 3000, json = true, model } = {}) {
    if (this.keys.length === 0) throw new Error('No Groq API keys found (GROQ_API_KEYS, GROQ_API_KEY, or groq.txt).');
    let lastError = null;
    const totalAttempts = this.keys.length * 2;
    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      const idx = this.index % this.keys.length;
      const label = `groq_key_${idx + 1}`;
      const key = this.keys[idx];
      try {
        const res = await fetch(GROQ_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: model || this.model,
            temperature,
            max_tokens: maxTokens,
            ...(json ? { response_format: { type: 'json_object' } } : {}),
            messages,
          }),
        });
        if (!res.ok) {
          const bodyText = await res.text().catch(() => '');
          const err = new Error(`HTTP ${res.status}: ${bodyText.slice(0, 200)}`);
          err.status = res.status;
          throw err;
        }
        const data = await res.json();
        const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
        if (!content) throw new Error('Groq returned an empty completion.');
        return { content, provider: 'groq', keyLabel: label, keyIndex: idx, model: data.model || model || this.model };
      } catch (err) {
        lastError = err;
        const retryable = err.status == null || isRetryableStatus(err.status);
        if (!retryable) {
          throw new Error(`${label} failed with non-retryable error: ${err.message}`);
        }
        console.log(`[llm] ${label} failed (${err.status ? `HTTP ${err.status}` : 'network error'}); rotating key`);
        this.index = (idx + 1) % this.keys.length;
      }
    }
    throw new Error(`All Groq keys failed (last: ${lastError ? lastError.message : 'unknown'})`);
  }
}

export function createGroqClient() {
  return new GroqKeyRotator(loadGroqKeys());
}

function messagesToPrompt(messages) {
  return (messages || []).map((m) => {
    const role = m.role === 'system' ? 'SYSTEM INSTRUCTIONS' : m.role === 'assistant' ? 'ASSISTANT' : 'USER';
    return `[${role}]\n${m.content}`;
  }).join('\n\n');
}

export async function geminiJson({ messages, temperature = 0.7, maxTokens = 3000, model } = {}) {
  loadDotEnv();
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set.');
  const useModel = model || DEFAULT_GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${useModel}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: messagesToPrompt(messages) }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        responseMimeType: 'application/json',
      },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data && data.error && data.error.message ? data.error.message : `HTTP ${res.status}`;
    throw new Error(`Gemini request failed: ${msg}`);
  }
  const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  const content = Array.isArray(parts) ? parts.map((p) => p.text || '').join('') : '';
  if (!content) throw new Error('Gemini returned an empty completion.');
  return { content, provider: 'gemini', keyLabel: `gemini:${useModel}`, model: useModel };
}

/**
 * Ask for a JSON object. Groq (rotating keys) is tried first when keys exist.
 * If Groq has no keys or all keys fail, Gemini is tried as a fallback.
 */
export async function completeJson({ messages, temperature = 0.7, maxTokens = 3000, groqModel, geminiModel } = {}) {
  const groq = createGroqClient();
  let groqError = null;
  if (groq.available) {
    console.log(`[llm] Groq keys available: ${groq.keys.length}`);
    try {
      const out = await groq.chat({ messages, temperature, maxTokens, json: true, model: groqModel });
      console.log(`[llm] Generated with ${out.provider} (${out.keyLabel}, ${out.model})`);
      return out;
    } catch (err) {
      groqError = err;
      console.log(`[llm] Groq unavailable after rotation: ${err.message}`);
    }
  } else {
    console.log('[llm] No Groq keys found; trying Gemini fallback');
  }
  try {
    const out = await geminiJson({ messages, temperature, maxTokens, model: geminiModel });
    console.log(`[llm] Generated with ${out.provider} (${out.keyLabel})`);
    return out;
  } catch (gemErr) {
    const parts = [];
    if (groqError) parts.push(`Groq: ${groqError.message}`);
    else parts.push('Groq: no keys found');
    parts.push(`Gemini: ${gemErr.message}`);
    throw new Error(`No LLM available. ${parts.join(' | ')}`);
  }
}

export function extractJsonObject(text) {
  const raw = String(text || '').trim();
  const fenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(fenced);
  } catch { /* keep trying */ }
  const start = fenced.indexOf('{');
  const end = fenced.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const sliced = fenced.slice(start, end + 1);
    try {
      return JSON.parse(sliced);
    } catch { /* fall through */ }
  }
  throw new Error('LLM response did not contain a valid JSON object.');
}
