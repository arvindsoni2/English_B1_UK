/**
 * English B1 UK — test simulator API (Cloudflare Worker).
 *
 * Routes (all JSON unless noted):
 *   GET  /api/status            -> what is configured (no secrets)
 *   POST /api/login {code}      -> sets the passcode cookie
 *   GET  /api/tts?t=&v=         -> audio/mpeg, British neural voice (Azure), cached in KV
 *   GET  /api/img?id=photo-…    -> Describe Image photo from Unsplash, cached in KV
 *   POST /api/assess?ref=       -> body: 16 kHz mono PCM WAV. Azure pronunciation assessment.
 *   POST /api/mark {items}      -> content marking by an LLM (Anthropic / OpenCode / Workers AI)
 *   GET  /api/attempts          -> past mock results (D1)
 *   POST /api/attempts          -> save a mock result (D1)
 *
 * Secrets: ACCESS_CODE, AZURE_SPEECH_KEY, AZURE_SPEECH_REGION,
 *          ANTHROPIC_API_KEY or OPENCODE_API_KEY (optional; Workers AI is the fallback).
 * Vars:    MARK_PROVIDER, MARK_MODEL, OPENCODE_BASE_URL, MOCK ("1" only for local tests).
 */

const VOICES = ['en-GB-SoniaNeural', 'en-GB-RyanNeural', 'en-GB-LibbyNeural', 'en-GB-ThomasNeural'];
const SR = 16000;
const MAX_SEG_SEC = 29; // Azure pronunciation assessment accepts at most 30 s per request

const json = (o, s = 200, h = {}) =>
  new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ---------------- passcode ---------------- */
const cookieToken = env => sha256hex(`${env.ACCESS_CODE}:english-b1-uk`);
async function authed(req, env) {
  if (!env.ACCESS_CODE) return true; // no passcode configured -> open
  const c = req.headers.get('cookie') || '';
  const m = c.match(/(?:^|;\s*)b1=([a-f0-9]{64})/);
  return !!m && m[1] === (await cookieToken(env));
}
async function login(req, env) {
  const { code } = await req.json().catch(() => ({}));
  if (!env.ACCESS_CODE) return json({ ok: true });
  if (typeof code !== 'string' || code.trim() !== env.ACCESS_CODE) {
    await new Promise(r => setTimeout(r, 800)); // slow down guessing
    return json({ ok: false, error: 'That passcode is not right.' }, 401);
  }
  const tok = await cookieToken(env);
  return json({ ok: true }, 200, { 'set-cookie': `b1=${tok}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000` });
}

/* ---------------- text to speech ---------------- */
const escXml = s => s.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
function silentWav(sec = 0.4) {
  const n = Math.round(SR * sec);
  return wav(new Int16Array(n));
}
async function tts(url, env, ctx) {
  const t = (url.searchParams.get('t') || '').trim();
  const v = VOICES.includes(url.searchParams.get('v')) ? url.searchParams.get('v') : VOICES[0];
  if (!t || t.length > 1500) return json({ error: 'Text missing or too long' }, 400);
  if (env.MOCK === '1') return new Response(silentWav(0.4), { headers: { 'content-type': 'audio/wav' } });
  if (!env.AZURE_SPEECH_KEY) return json({ error: 'Azure speech is not configured' }, 503);
  const key = 'tts:v1:' + (await sha256hex(v + '|' + t));
  const cached = env.AUDIO ? await env.AUDIO.get(key, 'arrayBuffer') : null;
  const headers = { 'content-type': 'audio/mpeg', 'cache-control': 'private, max-age=86400' };
  if (cached) return new Response(cached, { headers });
  const ssml = `<speak version="1.0" xml:lang="en-GB" xmlns="http://www.w3.org/2001/10/synthesis"><voice name="${v}">${escXml(t)}</voice></speak>`;
  const r = await fetch(`https://${env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'english-b1-uk'
    },
    body: ssml
  });
  if (!r.ok) return json({ error: `Azure text-to-speech failed (${r.status})` }, 502);
  const buf = await r.arrayBuffer();
  if (env.AUDIO) ctx.waitUntil(env.AUDIO.put(key, buf));
  return new Response(buf, { headers });
}

/* ---------------- photos (Unsplash, cached) ---------------- */
const PHOTO_ID = /^photo-\d{9,16}-[0-9a-f]{8,16}$/;
const MOCK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="853"><rect width="100%" height="100%" fill="#9ab"/><text x="50%" y="50%" font-size="48" text-anchor="middle" fill="#fff">Test photo</text></svg>';
async function img(url, env, ctx) {
  const id = url.searchParams.get('id') || '';
  if (!PHOTO_ID.test(id)) return json({ error: 'Unknown photo' }, 400);
  if (env.MOCK === '1') return new Response(MOCK_SVG, { headers: { 'content-type': 'image/svg+xml' } });
  const headers = { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800' };
  const key = 'img:v1:' + id;
  const cached = env.AUDIO ? await env.AUDIO.get(key, 'arrayBuffer') : null;
  if (cached) return new Response(cached, { headers });
  let r = null; // one retry: a slow or failed first fetch from Unsplash shouldn't leave an empty box
  for (let k = 0; k < 2 && !(r && r.ok); k++) {
    try { r = await fetch(`https://images.unsplash.com/${id}?w=1280&q=80&fm=jpg&fit=max`, { headers: { 'User-Agent': 'english-b1-uk' }, signal: AbortSignal.timeout(10000) }); }
    catch (e) { r = null; console.error('img fetch', id, k, String(e)); }
  }
  if (!r || !r.ok) { console.error('img unavailable', id, r && r.status); return json({ error: `Photo unavailable (${r ? r.status : 'timeout'})` }, 502); }
  const buf = await r.arrayBuffer();
  if (env.AUDIO && buf.byteLength < 5 * 1024 * 1024) ctx.waitUntil(env.AUDIO.put(key, buf));
  return new Response(buf, { headers });
}

/* ---------------- WAV helpers ---------------- */
function wav(pcm) {
  const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, SR, true);
  d.setUint32(28, SR * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data');
  d.setUint32(40, pcm.length * 2, true);
  new Int16Array(b, 44).set(pcm);
  return b;
}
function readWav(buf) {
  const d = new DataView(buf);
  if (buf.byteLength < 44 || d.getUint32(0, false) !== 0x52494646) throw new Error('Not a WAV file');
  let o = 12, rate = 0, ch = 0, bits = 0;
  while (o + 8 <= buf.byteLength) {
    const id = String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
    const size = d.getUint32(o + 4, true);
    if (id === 'fmt ') { ch = d.getUint16(o + 10, true); rate = d.getUint32(o + 12, true); bits = d.getUint16(o + 22, true); }
    if (id === 'data') {
      if (rate !== SR || ch !== 1 || bits !== 16) throw new Error('Audio must be 16 kHz mono 16-bit WAV');
      const len = Math.min(size, buf.byteLength - o - 8) >> 1;
      return new Int16Array(buf.slice(o + 8, o + 8 + len * 2));
    }
    o += 8 + size + (size & 1);
  }
  throw new Error('WAV has no data');
}
/** Split into <= MAX_SEG_SEC pieces, cutting at the quietest 50 ms in the last 4 s of each piece. */
function segments(pcm) {
  const max = MAX_SEG_SEC * SR, out = [];
  let start = 0;
  while (pcm.length - start > max) {
    let best = start + max, bestE = Infinity;
    const win = 800; // 50 ms
    for (let p = start + max - 4 * SR; p + win <= start + max; p += win) {
      let e = 0; for (let i = p; i < p + win; i++) e += pcm[i] * pcm[i];
      if (e < bestE) { bestE = e; best = p + win / 2; }
    }
    out.push(pcm.subarray(start, best)); start = best;
  }
  out.push(pcm.subarray(start));
  return out.filter(s => s.length > SR * 0.3);
}
const rms = pcm => { let e = 0; for (let i = 0; i < pcm.length; i++) e += pcm[i] * pcm[i]; return Math.sqrt(e / Math.max(1, pcm.length)) / 32768; };

/* ---------------- Azure speech to text + pronunciation ---------------- */
const b64 = s => { let b = ''; for (const x of new TextEncoder().encode(s)) b += String.fromCharCode(x); return btoa(b); };
async function azureRecognise(env, wavBuf, pa) {
  const headers = {
    'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY,
    'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
    Accept: 'application/json'
  };
  if (pa) headers['Pronunciation-Assessment'] = b64(JSON.stringify(pa));
  const r = await fetch(`https://${env.AZURE_SPEECH_REGION}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-GB&format=detailed`, { method: 'POST', headers, body: wavBuf });
  if (!r.ok) {
    const e = new Error(`Azure speech ${r.status}`); e.status = r.status;
    e.detail = (await r.text().catch(() => '')).slice(0, 300); // Azure's reason, e.g. quota or bad request (never contains the key)
    console.error('azure speech', r.status, e.detail);
    throw e;
  }
  return r.json();
}
async function assessSegment(env, seg, ref) {
  const buf = wav(seg);
  let reference = ref, recognised = null;
  if (!reference) { // unscripted: transcribe first, then score the speech against its own transcript
    recognised = await azureRecognise(env, buf);
    const nb = recognised.NBest && recognised.NBest[0];
    if (recognised.RecognitionStatus !== 'Success' || !nb || !nb.Lexical) return { transcript: '', words: [], n: 0 };
    reference = nb.Lexical;
  }
  const base = { ReferenceText: reference, GradingSystem: 'HundredMark', Granularity: 'Word', Dimension: 'Comprehensive', EnableMiscue: ref ? 'True' : 'False' };
  let res;
  try { res = await azureRecognise(env, buf, { ...base, EnableProsodyAssessment: 'True' }); }
  catch (e) { if (e.status !== 400) throw e; res = await azureRecognise(env, buf, base); } // prosody not offered for this locale
  const nb = res.NBest && res.NBest[0];
  if (res.RecognitionStatus !== 'Success' || !nb) {
    return { transcript: recognised ? recognised.NBest[0].Display : '', words: [], n: 0 };
  }
  const words = (nb.Words || []).map(w => ({ w: w.Word, acc: Math.round(w.AccuracyScore ?? (w.PronunciationAssessment || {}).AccuracyScore ?? 0), err: w.ErrorType || (w.PronunciationAssessment || {}).ErrorType || 'None' }));
  const g = k => nb[k] ?? (nb.PronunciationAssessment || {})[k];
  return {
    transcript: recognised ? recognised.NBest[0].Display : (nb.Display || ''),
    words,
    n: Math.max(1, words.filter(w => w.err !== 'Omission').length),
    accuracy: g('AccuracyScore'), fluency: g('FluencyScore'), prosody: g('ProsodyScore'),
    completeness: g('CompletenessScore'), pron: g('PronScore')
  };
}
/** Azure refused or failed (monthly free limit used up, service down, bad key). The app pauses and offers a retry. */
function speechDown(status) {
  return json({ error: 'Speech scoring is not available right now', unavailable: true, status }, 503);
}
/** Cheap check that Azure speech-to-text is answering: half a second of silence. */
async function health(url, env) {
  if (env.MOCK === '1' && !url.searchParams.get('real')) return json({ speech: !url.searchParams.get('fail') });
  if (!env.AZURE_SPEECH_KEY || !env.AZURE_SPEECH_REGION) return json({ speech: false, status: 0 });
  try { await azureRecognise(env, silentWav(0.5)); return json({ speech: true }); }
  catch (e) { console.error('azure health failed', e.status || String(e)); return json({ speech: false, status: e.status || 0, detail: e.detail || String(e.message || e) }); }
}
async function assess(req, url, env) {
  const ref = (url.searchParams.get('ref') || '').trim().slice(0, 400);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > 6 * 1024 * 1024) return json({ error: 'Recording too long' }, 413);
  const pcm = readWav(buf);
  const seconds = +(pcm.length / SR).toFixed(1);
  if (rms(pcm) < 0.002 || pcm.length < SR * 0.3) return json({ transcript: '', seconds, empty: true, scores: null, words: [] });
  if (env.MOCK === '1') {
    if (url.searchParams.get('fail')) return speechDown(503);
    const t = ref || 'There are some people in a park and a dog is running after a ball.';
    return json({ transcript: t, seconds, mock: true, scores: { accuracy: 78, fluency: 70, prosody: 66, completeness: ref ? 100 : null, pron: 74 }, words: t.split(' ').map((w, i) => ({ w, acc: i === 2 ? 45 : 88, err: i === 2 ? 'Mispronunciation' : 'None' })) });
  }
  if (!env.AZURE_SPEECH_KEY) return json({ error: 'Azure speech is not configured' }, 503);
  const segs = segments(pcm);
  const parts = [];
  // Scripted answers (Repeat Sentence, the mic check) are short, so they're one segment scored against the script.
  try {
    for (const s of segs) parts.push(await assessSegment(env, s, segs.length === 1 ? ref : ''));
  } catch (e) {
    if (!e.status) throw e;
    console.error('azure speech failed', e.status);
    return speechDown(e.status);
  }
  const scored = parts.filter(p => p.n && p.accuracy != null);
  const wavg = k => {
    const xs = scored.filter(p => p[k] != null);
    if (!xs.length) return null;
    return Math.round(xs.reduce((a, p) => a + p[k] * p.n, 0) / xs.reduce((a, p) => a + p.n, 0));
  };
  return json({
    transcript: parts.map(p => p.transcript).filter(Boolean).join(' '),
    seconds,
    scores: scored.length ? { accuracy: wavg('accuracy'), fluency: wavg('fluency'), prosody: wavg('prosody'), completeness: ref ? wavg('completeness') : null, pron: wavg('pron') } : null,
    words: parts.flatMap(p => p.words)
  });
}

/* ---------------- content marking ---------------- */
const RUBRIC = `You are an experienced examiner for a UK Home Office B1 (CEFR) speaking and listening test in the style of PTE Home B1. Mark the CONTENT and LANGUAGE of each candidate response below. Pronunciation is scored separately by a speech engine, so do not mark pronunciation; you may mention it only if the transcript shows a word was clearly misheard.
The responses are automatic speech-recognition transcripts. Ignore punctuation, capitalisation and spelling, and be charitable about obvious recognition errors.
Rubrics:
- DI (Describe Image, 40 s): a B1 answer names the scene and most key elements, adds details (colours, positions, actions) and links ideas with simple connectors. About 60-100 words is typical. Under 25 words or off-topic is weak. If picture_key_points describe a chart or table, a B1 answer says what it shows, gives the highest and lowest values or the main trend with some numbers, and compares a few items; exact numbers can be approximate.
- RT (Retell Story, 30 s): a B1 answer retells the main events in order, mostly in the candidate's own words, with the key people and the outcome. About 45-80 words is typical.
- LA (Listen and Answer, 10 s): correct if the meaning matches the expected answer. One word is fine and grammar doesn't matter. Score 100 for correct, 50 for partly correct, 0 for wrong or empty.
Score each item 0-100, where 60 means a secure B1 performance on that task. An empty response scores 0. Write feedback in plain, simple English that a B1 learner can follow, speaking to the candidate as "you".`;

function markPrompt(items, withPri) {
  return `${RUBRIC}

Return JSON only, no other text, in this shape: {"items":[{"id":"<id>","score":<integer 0-100>,"feedback":"<what was good or missing, max 25 words>","fix":"<one concrete thing to do next time, max 20 words>"}]${withPri ? ',"priorities":["<exactly 3 short practice priorities for the whole test>"]' : ''}}. For LA items keep feedback to a few words.

Responses:
${JSON.stringify(items)}`;
}
function extractJson(text) {
  if (text && typeof text === 'object') return text;
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('Marker did not return JSON');
  return JSON.parse(s.slice(a, b + 1));
}
const MARK_SCHEMA = {
  type: 'object',
  properties: {
    items: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, score: { type: 'integer' }, feedback: { type: 'string' }, fix: { type: 'string' } }, required: ['id', 'score', 'feedback', 'fix'] } },
    priorities: { type: 'array', items: { type: 'string' } }
  },
  required: ['items']
};
/** MARK_MODEL only applies when it fits the provider, so a leftover value can't break marking. */
const modelFor = (env, fallback, prefix) => {
  const m = env.MARK_MODEL || '';
  return m && !m.startsWith('@') && (!prefix || m.startsWith(prefix)) ? m : fallback;
};
function provider(env) {
  if (env.MARK_PROVIDER) return env.MARK_PROVIDER;
  if (env.ANTHROPIC_API_KEY) return 'anthropic';
  if (env.OPENCODE_API_KEY) return 'opencode';
  return env.AI ? 'workers-ai' : 'none';
}
async function callModel(env, prompt) {
  const p = provider(env);
  if (p === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelFor(env, 'claude-sonnet-5-5', 'claude-'), max_tokens: 4000, messages: [{ role: 'user', content: prompt }] })
    });
    if (!r.ok) throw new Error(`Anthropic ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const o = await r.json();
    return (o.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  }
  if (p === 'opencode') {
    const base = env.OPENCODE_BASE_URL || 'https://opencode.ai/zen/go/v1';
    const r = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.OPENCODE_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelFor(env, 'glm-5.2'), messages: [{ role: 'user', content: prompt }], max_tokens: 4000 })
    });
    if (!r.ok) throw new Error(`OpenCode ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const o = await r.json();
    return o.choices?.[0]?.message?.content || '';
  }
  if (p === 'workers-ai') {
    // MARK_MODEL is only used here if it is a Workers AI model id (they start with "@")
    const model = env.MARK_MODEL && env.MARK_MODEL.startsWith('@') ? env.MARK_MODEL : '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    const base = { messages: [{ role: 'system', content: 'You are a fair, experienced English examiner. Reply with JSON only.' }, { role: 'user', content: prompt }], max_tokens: 3500, temperature: 0.2 };
    try {
      const o = await env.AI.run(model, { ...base, response_format: { type: 'json_schema', json_schema: MARK_SCHEMA } });
      return o.response ?? o;
    } catch (e) { // "JSON Mode couldn't be met": retry once without it and parse the text
      const o = await env.AI.run(model, base);
      return o.response ?? o;
    }
  }
  throw new Error('No marking model is configured');
}
async function mark(req, env) {
  const { items, priorities } = await req.json();
  if (!Array.isArray(items) || !items.length || items.length > 40) return json({ error: 'items must be 1-40 entries' }, 400);
  const clean = items.map(i => ({
    id: String(i.id).slice(0, 20), type: String(i.type).slice(0, 4),
    transcript: String(i.transcript || '(no response)').slice(0, 1500),
    seconds: +i.seconds || 0, words: +i.words || 0,
    ...(i.picture_key_points ? { picture_key_points: String(i.picture_key_points).slice(0, 800) } : {}),
    ...(i.story ? { story: String(i.story).slice(0, 1200) } : {}),
    ...(i.key_points ? { key_points: String(i.key_points).slice(0, 800) } : {}),
    ...(i.question ? { question: String(i.question).slice(0, 300) } : {}),
    ...(i.expected ? { expected: String(i.expected).slice(0, 300) } : {})
  }));
  if (env.MOCK === '1') {
    return json({ provider: 'mock', items: clean.map(i => ({ id: i.id, score: 62, feedback: 'Clear answer that covers most key points.', fix: 'Add one more detail and use a linking word.' })), priorities: priorities ? ['Speak for the full time', 'Use linking words like "and then" and "because"', 'Practise numbers and times'] : undefined });
  }
  const out = extractJson(await callModel(env, markPrompt(clean, !!priorities)));
  if (!Array.isArray(out.items)) throw new Error('Marker returned no items');
  out.items = out.items.map(x => ({ id: String(x.id), score: Math.max(0, Math.min(100, Math.round(+x.score || 0))), feedback: String(x.feedback || ''), fix: String(x.fix || '') }));
  if (out.priorities) out.priorities = out.priorities.slice(0, 3).map(String);
  return json({ provider: provider(env), ...out });
}

/* ---------------- attempts (D1) ---------------- */
async function listAttempts(env) {
  if (!env.DB) return json({ attempts: [] });
  const { results } = await env.DB.prepare('SELECT data FROM attempts ORDER BY at DESC LIMIT 50').all();
  return json({ attempts: results.map(r => JSON.parse(r.data)) });
}
async function saveAttempt(req, env) {
  if (!env.DB) return json({ ok: false, error: 'No database bound' }, 503);
  const a = await req.json();
  const data = JSON.stringify(a);
  if (data.length > 200000) return json({ error: 'Attempt too large' }, 413);
  const id = 'a' + (+a.at || Date.now());
  await env.DB.prepare('INSERT OR REPLACE INTO attempts (id, at, mock, overall, verdict, data) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, +a.at || Date.now(), +a.mock || 0, a.overall ?? null, String(a.verdict || ''), data).run();
  return json({ ok: true, id });
}

/* ---------------- router ---------------- */
/** Secrets pasted into a dashboard often carry a stray space or newline, which breaks HTTP headers. */
function cleanEnv(env) {
  const e = Object.create(env);
  for (const k of ['ACCESS_CODE', 'AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION', 'ANTHROPIC_API_KEY', 'OPENCODE_API_KEY', 'MARK_PROVIDER', 'MARK_MODEL', 'OPENCODE_BASE_URL']) {
    if (typeof env[k] === 'string') Object.defineProperty(e, k, { value: env[k].trim() });
  }
  return e;
}

export default {
  async fetch(req, rawEnv, ctx) {
    const env = cleanEnv(rawEnv);
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      const route = `${req.method} ${url.pathname}`;
      if (route === 'POST /api/login') return await login(req, env);
      const ok = await authed(req, env);
      if (route === 'GET /api/status') {
        return json({ authed: ok, passcode: !!env.ACCESS_CODE, azure: !!(env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION), marker: provider(env), mock: env.MOCK === '1', db: !!env.DB });
      }
      if (!ok) return json({ error: 'passcode' }, 401);
      // `return await` so a failure inside a handler is caught below and returned as JSON
      switch (route) {
        case 'GET /api/tts': return await tts(url, env, ctx);
        case 'GET /api/img': return await img(url, env, ctx);
        case 'POST /api/assess': return await assess(req, url, env);
        case 'GET /api/health': return await health(url, env);
        case 'POST /api/mark': return await mark(req, env);
        case 'GET /api/attempts': return await listAttempts(env);
        case 'POST /api/attempts': return await saveAttempt(req, env);
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      console.error('api error', url.pathname, e && e.stack || e);
      return json({ error: String(e && e.message || e) }, 500);
    }
  }
};
