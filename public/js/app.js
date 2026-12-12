(() => {
'use strict';
const B = window.BANK.mocks, $ = s => document.querySelector(s), NEXT = document.getElementById('bNext');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VOICES = ['en-GB-SoniaNeural', 'en-GB-RyanNeural', 'en-GB-LibbyNeural', 'en-GB-ThomasNeural'];
const SEC = { rs: 'Repeat Sentence', di: 'Describe Image', rt: 'Retell Story', la: 'Story: Listen and Answer' };
const INSTR = {
  rs: 'You will hear a sentence. Repeat the sentence exactly as you hear it. You will hear the sentence only once.',
  di: 'Look at the picture and describe it in detail. You have 25 seconds to study the picture and prepare. When the recording opens, you have 40 seconds to speak.',
  rt: 'You will hear a short story. After listening, retell the story in your own words. You will have 30 seconds to speak.',
  la: 'You will hear a short story, then three questions about it. Give a simple, short answer to each question. Often one word or a few words is enough.'
};
const P = window.PHOTOS;
const imgSrc = name => P[name].src || '/api/img?id=' + encodeURIComponent(P[name].id); // charts are our own files
const photoHtml = (name, cls = 'pic') => `<div class="${cls}"><img src="${imgSrc(name)}" alt="Picture to describe" decoding="async"></div>`;
/* Describe Image: show the photo in a fixed frame with "Loading photo…", retry a failed load, and
   resolve only once it is on screen, so the preparation time never starts on an empty box. */
const PIC_CACHE = {};
function warmPhoto(name) { if (!PIC_CACHE[name]) { const im = new Image(); im.src = imgSrc(name); PIC_CACHE[name] = im; } }
function showPhoto(host, name) {
  host.innerHTML = `<div class="pic frame loading"><img alt="Picture to describe" decoding="async"><p class="picmsg" role="status">Loading picture…</p></div>`;
  const box = host.firstElementChild, im = box.querySelector('img'), msg = box.querySelector('.picmsg');
  return new Promise(resolve => {
    let tries = 0, timer;
    const load = () => {
      clearTimeout(timer); tries++;
      box.className = 'pic frame loading'; msg.textContent = tries > 1 ? 'Loading picture… (trying again)' : 'Loading picture…';
      const u = imgSrc(name); im.src = u + (tries > 1 ? (u.includes('?') ? '&' : '?') + 'r=' + tries + '-' + Date.now() : '');
      timer = setTimeout(fail, 15000); // a stuck request counts as a failure
    };
    const fail = () => {
      clearTimeout(timer); im.removeAttribute('src');
      if (tries < 3) { setTimeout(load, tries * 1500); return; }
      box.className = 'pic frame failed';
      msg.innerHTML = `The picture didn't load. Check your internet connection, then <button class="btn sm" type="button">Try again</button>`;
      msg.querySelector('button').onclick = () => { tries = 0; load(); };
      console.warn('photo failed to load', name);
    };
    im.onload = () => { clearTimeout(timer); box.className = 'pic frame'; msg.textContent = ''; resolve(); };
    im.onerror = fail;
    load();
  });
}
const credit = name => P[name].chart ? '' : `<p class="small" style="margin:4px 0 0">Photo: <a href="https://unsplash.com/photos/${esc(P[name].page)}" target="_blank" rel="noopener">Unsplash</a></p>`;
const MIC_SENTENCE = 'I am taking this test to show my English speaking and listening skills.';
let ST = { azure: false, marker: 'none', mock: false };

/* ---------------- API ---------------- */
async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opts });
  if (r.status === 401) { showGate(); throw { code: 'passcode', message: 'Passcode needed' }; }
  if (!r.ok) { let m = 'Error ' + r.status; try { m = (await r.json()).error || m; } catch (e) {} throw { code: r.status, message: m }; }
  return (r.headers.get('content-type') || '').includes('json') ? r.json() : r;
}
function showGate() { $('#gate').hidden = false; setTimeout(() => $('#gCode').focus(), 50); }
$('#gForm').onsubmit = async e => {
  e.preventDefault();
  $('#gErr').textContent = '';
  const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ code: $('#gCode').value }) });
  if (r.ok) { $('#gate').hidden = true; boot(); } else $('#gErr').textContent = 'That passcode is not right. Try again.';
};

/* ---------------- prompt audio ---------------- */
const player = new Audio(); player.preload = 'auto';
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
let bctx = null, unlocked = false;
function unlock() {
  if (unlocked) return; unlocked = true;
  try { player.src = SILENT; const p = player.play(); if (p) p.catch(() => {}); } catch (e) {}
  try { bctx = new (window.AudioContext || window.webkitAudioContext)(); bctx.resume(); } catch (e) {}
}
document.addEventListener('pointerdown', unlock, true); document.addEventListener('keydown', unlock, true);
function beep() { try { const o = bctx.createOscillator(), g = bctx.createGain(); o.frequency.value = 880; g.gain.value = .12; o.connect(g).connect(bctx.destination); o.start(); o.stop(bctx.currentTime + .2); } catch (e) {} }
const audioCache = new Map();
function audioUrl(text, vi = 0) {
  const v = VOICES[vi % 4], k = v + '|' + text;
  if (!audioCache.has(k)) {
    audioCache.set(k, (async () => {
      if (!ST.azure && !ST.mock) throw new Error('no tts');
      const r = await fetch('/api/tts?' + new URLSearchParams({ t: text, v }), { credentials: 'same-origin' });
      if (!r.ok) throw new Error('tts ' + r.status);
      return URL.createObjectURL(await r.blob());
    })().catch(e => { audioCache.delete(k); throw e; }));
  }
  return audioCache.get(k);
}
const promptsOf = it => !it ? [] : it.t === 'rs' ? [[it.text, it.n]] : it.t === 'rt' ? [[it.text, it.n + 1]] : it.t === 'la' ? (it.q === 0 ? [[it.story, it.set], [it.qText, it.set + 2]] : [[it.qText, it.set + 2]]) : [];
const preload = it => { promptsOf(it).forEach(([t, v]) => audioUrl(t, v).catch(() => {})); if (it && it.t === 'di') warmPhoto(it.photo); };
let gbVoice = null;
const pickV = () => { try { const v = speechSynthesis.getVoices(); gbVoice = v.find(x => x.lang === 'en-GB') || v.find(x => /^en/.test(x.lang)) || null; } catch (e) {} };
if ('speechSynthesis' in window) { pickV(); speechSynthesis.onvoiceschanged = pickV; }
function browserSay(text, rate) {
  return new Promise((res, rej) => {
    try { const u = new SpeechSynthesisUtterance(text); if (gbVoice) u.voice = gbVoice; u.lang = 'en-GB'; u.rate = rate; u.onend = () => res(); u.onerror = rej; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { rej(e); }
  });
}
async function say(text, vi = 0, showOnFail = true, free = false) {
  const rate = RUN ? RUN.rate : 1, R = free ? (p => p) : rs;
  try {
    const url = await R(audioUrl(text, vi));
    await R(new Promise((res, rej) => {
      player.onended = res; player.onerror = () => rej(new Error('play'));
      player.src = url; player.playbackRate = rate;
      const p = player.play(); if (p) p.catch(rej);
    }));
    return;
  } catch (e) { if (e === SKIP) { stopAudio(); throw e; } }
  if ('speechSynthesis' in window) {
    try { await R(browserSay(text, rate)); return; } catch (e) { try { speechSynthesis.cancel(); } catch (_) {} if (e === SKIP) throw e; }
  }
  if (!showOnFail) return;
  const f = document.createElement('div'); f.className = 'fallback'; f.textContent = 'Audio could not play here, so read this instead: ' + text;
  $('#dCard').append(f); await wait(Math.max(3000, text.split(' ').length * 380)); f.remove();
}
function stopAudio() { try { player.pause(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} }
const sayFree = (t, v) => say(t, v, false, true).catch(() => {});

/* ---------------- flow control ---------------- */
const SKIP = { skip: 1 }; let cur = null, RUN = null, clockIv = null;
function newCur() { let r; const p = new Promise(x => r = x); cur = { skipped: false, p, onSkip: null, fire() { if (this.skipped) return; this.skipped = true; r(SKIP); this.onSkip && this.onSkip(); } }; return cur; }
async function rs(pr) { const c = cur; if (!c) return pr; const v = await Promise.race([pr, c.p]); if (c.skipped) throw SKIP; return v; }
const wait = ms => rs(new Promise(r => setTimeout(r, ms)));
/* Next is greyed out while a prompt plays or counts down, and ignores clicks for a moment after
   it becomes usable, so a stray or double click can't skip a question (or the Listen and Answer story). */
let nextReadyAt = 0;
const lockNext = () => { NEXT.disabled = true; };
const armNext = () => { NEXT.disabled = false; nextReadyAt = performance.now() + 800; };
NEXT.onclick = () => {
  if (NEXT.disabled || performance.now() < nextReadyAt) return;
  nextReadyAt = performance.now() + 800;
  stopAudio(); cur && cur.fire();
};
$('#bQuit').onclick = () => $('#dlg').showModal();
$('#dlgStay').onclick = () => $('#dlg').close();
$('#dlgLeave').onclick = () => { $('#dlg').close(); if (RUN) RUN.quit = true; stopAudio(); if (recFinish) recFinish('quit'); cur && cur.fire(); };

/* ---------------- recording ---------------- */
let recFinish = null;
function record(maxSec, o = {}) {
  return new Promise(resolve => {
    const strict = RUN && RUN.mode === 'mock' && !o.check;
    const box = document.createElement('div'); box.className = 'status rec';
    box.innerHTML = `<div class="lab">Status</div><div class="val"><span class="dot"></span>Recording <span class="small" data-left></span></div><div class="track"><i></i></div><div class="meter" title="Microphone level"><b></b></div><p class="small" style="margin:8px 0 0" data-msg>Speak now.</p>`;
    (o.host || $('#dCard')).append(box);
    if (!Mic.ready) { box.querySelector('[data-msg]').textContent = 'The microphone is not available.'; setTimeout(() => { box.remove(); resolve({ blob: null, ms: 0, reason: 'nomic' }); }, 1500); return; }
    Mic.start();
    const t0 = performance.now(); let done = false;
    const finish = reason => {
      if (done) return; done = true; clearInterval(iv); recFinish = null;
      const r = Mic.stop(); box.remove();
      const blob = r && r.spoke ? r.blob : null; // nothing said -> no recording to mark
      resolve({ blob, url: blob ? URL.createObjectURL(blob) : null, ms: performance.now() - t0, reason, spoke: !!(r && r.spoke) });
    };
    recFinish = finish;
    if (cur && !o.check) cur.onSkip = () => finish('next');
    const bar = box.querySelector('.track i'), meter = box.querySelector('.meter b'), left = box.querySelector('[data-left]'), msg = box.querySelector('[data-msg]');
    const iv = setInterval(() => {
      const r = Mic.rec; if (!r) return;
      const el = (performance.now() - t0) / 1000;
      bar.style.width = Math.min(100, el / maxSec * 100) + '%';
      left.textContent = Math.max(0, Math.ceil(maxSec - el)) + ' s left';
      meter.style.width = Math.min(100, Mic.level / 0.15 * 100) + '%';
      if (r.spoke) msg.textContent = 'Recording your answer…';
      if (el >= maxSec) finish('time');
      const quiet = performance.now() - r.last;
      if ((strict || o.check) && r.spoke && quiet > (o.check ? 2000 : 3000)) finish('silence');
      if (strict && !r.spoke && el > 4) finish('silence');
    }, 100);
  });
}

/* ---------------- screens ---------------- */
const card = html => { $('#dCard').innerHTML = html; };
function statusBox(label) { const d = document.createElement('div'); d.className = 'status'; d.innerHTML = `<div class="lab">Status</div><div class="val">${esc(label)}</div><div class="track"><i></i></div>`; $('#dCard').append(d); return d; }
async function countdown(sec, label) {
  const s = statusBox(''), v = s.querySelector('.val'), b = s.querySelector('i'), t0 = Date.now();
  try { while (true) { const el = (Date.now() - t0) / 1000; if (el >= sec) break; v.textContent = `${label} ${Math.ceil(sec - el)} seconds`; b.style.width = (el / sec * 100) + '%'; await wait(100); } } finally { s.remove(); }
}
async function playing(text, vi) { const s = statusBox('Playing'); s.querySelector('i').style.width = '100%'; try { await say(text, vi); } finally { s.remove(); } }
function header(it) { $('#dItem').textContent = `${SEC[it.t]} · ${it.n} of ${it.of}`; return `<h2>${SEC[it.t]}</h2><p class="instr">${INSTR[it.t]}</p>`; }

async function runItem(it, next) {
  const H = header(it);
  preload(it); preload(next);
  lockNext(); // no skipping while the prompt plays or counts down
  const answer = sec => { armNext(); beep(); return record(sec); };
  if (it.t === 'rs') { card(H); await countdown(3, 'Beginning in'); await playing(it.text, it.n); return answer(15); }
  if (it.t === 'di') { card(H + '<div id="picHost"></div>'); await Promise.race([showPhoto($('#picHost'), it.photo), new Promise(r => { const iv = setInterval(() => { if (!RUN || RUN.quit) { clearInterval(iv); r(); } }, 200); })]); if (!RUN || RUN.quit) throw SKIP; await countdown(25, 'Recording begins in'); return answer(40); }
  if (it.t === 'rt') { card(H); await countdown(3, 'Beginning in'); await playing(it.text, it.n + 1); await countdown(10, 'Recording begins in'); return answer(30); }
  if (it.t === 'la') {
    card(H + `<div class="qnum">${[0, 1, 2].map(i => `<i class="${i <= it.q ? 'on' : ''}"></i>`).join('')}</div><p style="margin:0"><b>Question ${it.q + 1} of 3</b></p>`);
    if (it.q === 0) { await countdown(3, 'Beginning in'); await playing(it.story, it.set); } else await countdown(1, 'Next question in');
    await playing(it.qText, it.set + 2); return answer(10);
  }
}
function itemsOf(M, only, mi) {
  const L = [], tag = mi == null ? '' : `m${mi}`;
  if (!only || only === 'rs') M.rs.forEach((t, i) => L.push({ t: 'rs', id: `${tag}rs${i}`, text: t }));
  if (!only || only === 'di') M.di.forEach((d, i) => L.push({ t: 'di', id: `${tag}di${i}`, photo: d.photo, keys: P[d.photo].keys, model: P[d.photo].model }));
  if (!only || only === 'rt') M.rt.forEach((d, i) => L.push({ t: 'rt', id: `${tag}rt${i}`, text: d.text, keys: d.keys, model: d.model }));
  if (!only || only === 'la') M.la.forEach((d, s) => d.qs.forEach((q, qi) => L.push({ t: 'la', id: `${tag}la${s}_${qi}`, story: d.text, qText: q.q, exp: q.a, set: s, q: qi })));
  return L;
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** m: mock index, or 'mix' for questions drawn from all mocks (a whole mixed mock when `only` is empty). Numbers each item within its task. */
function buildItems(m, only) {
  let L;
  if (m === 'mix' && !only) L = ['rs', 'di', 'rt', 'la'].flatMap(t => buildItems('mix', t));
  else if (m === 'mix') {
    if (only === 'la') { // keep each story with its three questions
      const sets = shuffle(B.flatMap((M, mi) => M.la.map((d, s) => ({ M, mi, s }))).slice()).slice(0, 4);
      L = sets.flatMap(({ M, mi, s }, k) => itemsOf({ rs: [], di: [], rt: [], la: [M.la[s]] }, 'la', `${mi}x${s}`).map(x => ({ ...x, set: k })));
    } else {
      const n = { rs: 17, di: 4, rt: 3 }[only];
      L = shuffle(B.flatMap((M, mi) => itemsOf(M, only, mi))).slice(0, n);
    }
  } else L = itemsOf(B[m], only);
  const counts = {}, totals = {};
  L.forEach(x => { totals[x.t] = (totals[x.t] || 0) + 1; });
  L.forEach(x => { counts[x.t] = (counts[x.t] || 0) + 1; x.n = counts[x.t]; x.of = totals[x.t]; });
  return L;
}
function startClock() { const t0 = Date.now(); clearInterval(clockIv); clockIv = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('#dClock').textContent = `Time ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 500); }
function openDrv(title) { $('#drv').classList.add('on'); $('#dTitle').textContent = title; document.body.style.overflow = 'hidden'; startClock(); }
function resetBtns() { $('#dBtns').innerHTML = ''; $('#dBtns').append(NEXT); NEXT.textContent = 'Next'; NEXT.disabled = false; }
function closeDrv() { $('#drv').classList.remove('on'); document.body.style.overflow = ''; clearInterval(clockIv); resetBtns(); }
async function waitNext(label = 'Next') { NEXT.textContent = label; armNext(); newCur(); await cur.p; NEXT.textContent = 'Next'; }

async function equipmentCheck(final = 'Start test') {
  $('#dItem').textContent = 'Equipment check';
  card(`<h2>Equipment check</h2><p class="instr">First check that you can hear the audio clearly. Then click <b>Test microphone</b>, wait for the beep, and read this sentence aloud:</p>
   <p style="font-size:20px;font-weight:600">"${MIC_SENTENCE}"</p>
   <div class="row"><button class="btn" id="eqPlay">Play test sound</button><button class="btn" id="eqMic">Test microphone</button></div><div id="eqOut"></div>`);
  $('#eqPlay').onclick = () => sayFree('This is a sound check. If you can hear this clearly, your headphones are working.', 0);
  $('#eqMic').onclick = async () => {
    const host = $('#eqOut'); host.innerHTML = ''; $('#eqMic').disabled = true;
    const c = cur; cur = null; beep();
    const r = await record(10, { check: true, host }); cur = c;
    if (!r.blob) { host.innerHTML = `<div class="fallback">We didn't hear anything. Check that the right microphone is selected and not muted, then try again.</div>`; $('#eqMic').disabled = false; return; }
    host.innerHTML = `<div class="fallback">Checking…</div>`;
    const a = await assessBlob(r.blob, MIC_SENTENCE);
    host.innerHTML = `<div class="fallback">${a.down ? `We recorded you, but speech scoring isn't available right now. ${DOWN_HELP}` : a.error ? `We recorded you, but scoring isn't working yet (${esc(a.error)}).` : `We heard: <b>${esc(a.transcript) || '(nothing clear)'}</b>${a.scores ? `<br>Pronunciation <b>${a.scores.pron ?? '–'}</b> · Accuracy ${a.scores.accuracy ?? '–'} · Fluency ${a.scores.fluency ?? '–'}` : ''}`}</div>
      <div class="acts" style="margin-top:8px"><button class="btn sm" id="eqHear">Play my recording</button></div>`;
    $('#eqHear').onclick = () => { player.src = r.url; player.playbackRate = 1; player.play().catch(() => {}); };
    $('#eqMic').disabled = false;
  };
  await waitNext(final); stopAudio();
}
async function preTest() {
  $('#dItem').textContent = 'Before you begin';
  card(`<h2>Before you begin</h2><p>This is a practice simulation of a secure English test. In the real test you agree not to share or copy any test content.</p>
  <ul><li>The test has 4 parts: Repeat Sentence, Describe Image, Retell Story and Story: Listen and Answer.</li><li>Each recording plays only <b>once</b>, and you can't re-record an answer.</li><li>Recording starts by itself after the beep. Start speaking straight away.</li><li>The recording stops when the time runs out, or about 3 seconds after you stop talking.</li><li>Click <b>Next</b> to finish your answer or move on. It's greyed out while audio plays. You can't go back.</li></ul>`);
  await waitNext(); if (RUN.quit) return;
  await equipmentCheck();
}
async function sectionIntro(t, count) {
  $('#dItem').textContent = SEC[t];
  card(`<h2>${SEC[t]}</h2><p class="instr">${INSTR[t]}</p><p class="small">${count} ${t === 'la' ? 'questions' : 'items'} in this part.</p>`);
  await waitNext('Begin');
}

/* ---------------- scoring ---------------- */
const NUM = { '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten', '11': 'eleven', '12': 'twelve', '15': 'fifteen', '20': 'twenty', '30': 'thirty', '80': 'eighty' };
const norm = s => String(s).toLowerCase().replace(/[’‘]/g, "'").replace(/(\d+):(\d+)/g, '$1 $2').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => NUM[w] || w.replace(/^'|'$/g, ''));
function lcs(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const hit = new Set(); let i = 0, j = 0;
  while (i < m && j < n) { if (a[i] === b[j]) { hit.add(i); i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return hit;
}
function scoreRS(target, resp) {
  const a = norm(target), hit = lcs(a, norm(resp)), sc = Math.round(100 * hit.size / a.length);
  return { score: sc, diff: target.replace(/[.,?!]/g, '').split(/\s+/).map((w, i) => `<span class="${hit.has(i) ? 'hit' : 'miss'}">${esc(w)}</span>`).join(' ') };
}
const wc = s => (s || '').split(/\s+/).filter(Boolean).length;
const avg = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? Math.round(v.reduce((x, y) => x + y, 0) / v.length) : null; };

/* ---------------- speech service outages ---------------- */
let FAIL = false; // tests only: the MOCK server pretends the speech service is down
const failQ = () => FAIL ? { fail: 1 } : {};
const DOWN_HELP = 'This is a problem with the speech scoring service, not with your answers. Usually its monthly limit has been reached, or it is down for a moment.';
async function speechOk() {
  try { return !!(await api('/api/health?' + new URLSearchParams(failQ()))).speech; } catch (e) { return false; }
}
async function assessBlob(blob, ref) {
  try { return await api('/api/assess?' + new URLSearchParams({ ...(ref ? { ref } : {}), ...failQ() }), { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: blob }); }
  catch (e) {
    const down = e.code !== 'passcode' && (!(+e.code) || +e.code >= 500); // no answer, or the server/Azure failed
    return { error: e.message || String(e.code || e), down, transcript: '', scores: null, words: [] };
  }
}
/** Score in the background; remember if the service failed so the test can pause. */
function track(it) { it.assessP = assessItem(it).then(a => { it.as = a; if (a.down && RUN) RUN.down = true; return a; }); }
/** Two-button screen: Next (main) or the other button. Resolves 'ok' or 'alt'. */
function choose(html, okLabel, altLabel) {
  card(html); const b = $('#dBtns'); b.innerHTML = '';
  const alt = document.createElement('button'); alt.className = 'btn'; alt.textContent = altLabel;
  b.append(alt, NEXT); NEXT.textContent = okLabel; armNext();
  return new Promise(res => { alt.onclick = () => res('alt'); newCur().p.then(() => res('ok')); });
}
/** When speech scoring is down, explain and offer Try again. true = carry on, false = stop. */
async function speechGate(start) {
  if (start && await speechOk()) return true;
  for (let tries = 0; ; tries++) {
    $('#dItem').textContent = 'Speech scoring';
    const c = await choose(`<h2>${start ? "Speech scoring isn't available right now" : 'Speech scoring has stopped working'}</h2>
      <p>${start ? 'Your answers could be recorded but not marked, so it is better to wait before you start.' : 'The test is paused. Your answers so far are kept, and they will be marked when the service works again.'}</p>
      <p>${DOWN_HELP}</p><p>Wait a few minutes, then click <b>Try again</b>.</p>
      ${tries ? '<div class="fallback">Still not working. Please try again a bit later.</div>' : ''}<div id="sgOut"></div>`, 'Try again', start ? 'Close' : 'Stop test');
    resetBtns();
    if (c === 'alt' || !RUN || RUN.quit) return false;
    $('#sgOut').innerHTML = '<div class="fallback">Checking…</div>';
    if (await speechOk()) return true;
  }
}
const assessItem = it => (it.resp && it.resp.blob) ? assessBlob(it.resp.blob, it.t === 'rs' ? it.text : '') : Promise.resolve({ transcript: '', scores: null, words: [], empty: true });
const pack = it => {
  const o = { id: it.id, type: it.t.toUpperCase(), transcript: it.as.transcript || '(no response)', seconds: it.as.seconds || +(it.resp.ms / 1000).toFixed(1), words: wc(it.as.transcript) };
  if (it.t === 'di') o.picture_key_points = it.keys;
  if (it.t === 'rt') { o.story = it.text; o.key_points = it.keys; }
  if (it.t === 'la') { o.story = it.story; o.question = it.qText; o.expected = it.exp; }
  return o;
};
async function markItems(items, priorities) {
  const todo = items.filter(x => x.as.transcript);
  items.filter(x => x.as.down).forEach(x => { x.mk = { score: null, feedback: 'This answer could not be scored because speech scoring was not available.', fix: '' }; });
  items.filter(x => !x.as.transcript && !x.as.down).forEach(x => { x.mk = { score: 0, feedback: x.as.error ? 'This answer could not be checked: ' + x.as.error : 'No answer was recorded.', fix: 'Start speaking straight after the beep.' }; });
  if (!todo.length) return [];
  const o = await api('/api/mark', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: todo.map(pack), priorities }) });
  const map = Object.fromEntries(o.items.map(x => [x.id, x]));
  todo.forEach(x => { x.mk = map[x.id] || null; });
  return o.priorities || [];
}
/** Item score: content plus speech. Speech = mean of Azure accuracy, fluency (and rhythm when given). */
function combine(it) {
  const p = it.as && it.as.scores, speech = p ? avg([p.accuracy, p.fluency, p.prosody]) : null;
  let content = null;
  if (it.as && it.as.down) { it.content = null; it.speech = null; it.score = null; return; }
  if (!it.as || !it.as.transcript) { it.content = 0; it.speech = null; it.score = 0; return; }
  if (it.t === 'rs') { const r = scoreRS(it.text, it.as.transcript); it.diff = r.diff; content = r.score; }
  else content = it.mk ? it.mk.score : null;
  it.content = content; it.speech = speech;
  if (content == null) it.score = speech;
  else if (it.t === 'la' || speech == null) it.score = content;
  else it.score = Math.round(it.t === 'rs' ? .5 * content + .5 * speech : .6 * content + .4 * speech);
}

/* ---------------- feedback rendering ---------------- */
const REG = [];
function wordsHtml(it) {
  const ws = (it.as && it.as.words) || [];
  if (!ws.length) return '';
  return `<div><div class="k">Pronunciation by word (red = needs work)</div><p class="words">${ws.map(w => {
    const cls = w.err === 'Omission' ? 'om' : w.err === 'Insertion' ? 'ins' : (w.err === 'Mispronunciation' || w.acc < 60) ? 'bad' : '';
    return `<span class="${cls}" title="${esc(w.err)} · ${esc(w.acc)}">${esc(w.w)}</span>`;
  }).join('')}</p></div>`;
}
function feedbackHtml(it) {
  const idx = REG.push(it) - 1, a = it.as || {}, p = a.scores || {};
  const sub = (l, v) => v == null ? '' : `<span class="sub">${l} <b>${v}</b></span>`;
  const model = it.t === 'la' ? it.exp : it.model;
  return `<div class="fb">
    <div class="scoreline"><div><div class="sc">${it.score ?? '–'}</div><div class="k">Score (60 = secure B1)</div></div>
      <div class="subs">${sub('Content', it.content)}${sub('Pronunciation', p.accuracy)}${sub('Fluency', p.fluency)}${sub('Rhythm and stress', p.prosody)}</div></div>
    <div><div class="k">What we heard (${wc(a.transcript)} words${a.seconds ? `, ${Math.round(a.seconds)} s` : ''})</div><p>${esc(a.transcript) || '<i>Nothing recorded</i>'}</p></div>
    ${it.t === 'rs' && it.diff ? `<div><div class="k">The sentence (green = said, red = missed)</div><p class="diff">${it.diff}</p></div>` : ''}
    ${wordsHtml(it)}
    ${it.mk && it.t !== 'rs' ? `<div><div class="k">Examiner feedback</div><p>${esc(it.mk.feedback)}</p>${it.mk.fix ? `<p><b>Next time:</b> ${esc(it.mk.fix)}</p>` : ''}</div>` : ''}
    ${a.error ? `<p class="err">Scoring problem: ${esc(a.error)}</p>` : ''}
    ${model ? `<div><div class="k">${it.t === 'la' ? 'Expected answer' : 'Model B1 answer'}</div><p>${esc(model)}</p></div>` : ''}
    <div class="acts">
      ${it.resp && it.resp.url ? `<button class="btn sm" data-act="mine" data-i="${idx}">Play my answer</button>` : ''}
      ${it.t !== 'di' ? `<button class="btn sm" data-act="q" data-i="${idx}">Hear the audio again</button>` : ''}
      ${it.t === 'di' || it.t === 'rt' ? `<button class="btn sm" data-act="model" data-i="${idx}">Hear the model answer</button>` : ''}
    </div></div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const it = REG[+b.dataset.i], act = b.dataset.act;
  stopAudio();
  if (act === 'word') return sayFree(b.dataset.w, 0);
  if (!it) return;
  if (act === 'mine') { player.src = it.resp.url; player.playbackRate = 1; player.play().catch(() => {}); }
  if (act === 'q') sayFree(it.t === 'la' ? it.story + ' ' + it.qText : it.text, it.t === 'la' ? it.set : it.n);
  if (act === 'model') sayFree(it.model, 1);
});

async function practiceFeedback(it) {
  const fb = document.createElement('div'); fb.className = 'fb'; fb.innerHTML = '<p class="small">Checking your answer…</p>';
  $('#dCard').append(fb);
  it.as = await it.assessP;
  if (it.t !== 'rs' && it.as.transcript) { try { await markItems([it], false); } catch (e) { it.mk = { score: null, feedback: 'Marking did not work this time: ' + (e.message || e.code), fix: '' }; } }
  else if (it.t !== 'rs') await markItems([it], false);
  combine(it);
  fb.outerHTML = feedbackHtml(it) + (it.t === 'di' ? credit(it.photo) : '');
  const btns = $('#dBtns'); btns.innerHTML = '';
  const again = document.createElement('button'); again.className = 'btn'; again.textContent = 'Try again';
  btns.append(again, NEXT);
  return new Promise(res => { again.onclick = () => { stopAudio(); res('again'); }; newCur().p.then(() => res('next')); });
}

/* ---------------- run ---------------- */
const mockName = m => m === 'mix' ? 'Mixed mock test' : `Mock test ${m + 1}`;
async function run(m, mode, only) {
  RUN = { m, mode, only, quit: false, rate: mode === 'practice' ? +$('#pRate').value : 1, items: mode === 'check' || mode === 'words' ? [] : buildItems(m, only), t0: Date.now() };
  openDrv(mode === 'mock' ? mockName(m) : mode === 'check' ? 'Equipment check' : mode === 'words' ? 'Word practice' : `Practice: ${SEC[only]} (${m === 'mix' ? 'mixed questions' : `Mock ${m + 1} questions`})`);
  try { await Mic.init(); }
  catch (e) {
    $('#dItem').textContent = 'Microphone';
    card(`<h2>Microphone needed</h2><p>The simulator couldn't use your microphone: ${esc(e.message || e.name)}.</p><p>Click the lock or settings icon next to the web address, allow the microphone for this site, then reload the page.</p>`);
    await waitNext('Close'); closeDrv(); RUN = null; return;
  }
  try {
    if (mode === 'check') { await equipmentCheck('Done'); }
    if (mode !== 'check' && !(await speechGate(true))) RUN.quit = true; // checks first; only shows a screen if it's down
    if (mode === 'words' && !RUN.quit) await wordPractice(WORDS);
    RUN.items.filter(x => x.t === 'di').forEach(x => warmPhoto(x.photo)); // fetch this run's photos early
    if (mode === 'mock') await preTest();
    let lastT = null;
    for (let k = 0; k < RUN.items.length; k++) {
      const it = RUN.items[k];
      if (RUN.quit) break;
      if (RUN.down) {
        if (!(await speechGate(false))) { RUN.quit = true; break; }
        RUN.down = false; RUN.items.filter(x => x.as && x.as.down).forEach(track);
      }
      if (mode === 'mock' && it.t !== lastT) { await sectionIntro(it.t, RUN.items.filter(x => x.t === it.t).length); if (RUN.quit) break; }
      lastT = it.t;
      while (true) {
        resetBtns(); newCur(); let resp;
        try { resp = await runItem(it, RUN.items[k + 1]); } catch (e) { if (e !== SKIP) throw e; resp = { blob: null, ms: 0, reason: 'skipped' }; }
        if (RUN.quit) break;
        it.resp = resp || { blob: null, ms: 0 };
        track(it); // scored in the background while the test goes on
        if (mode === 'mock') { if (!RUN.quit) { const s = statusBox('Completed'); s.querySelector('i').style.width = '100%'; await waitNext(); } break; } // same screen however the answer ended
        const a = await practiceFeedback(it); if (a !== 'again' || RUN.quit) break;
      }
    }
  } catch (e) { console.error(e); }
  const done = RUN; stopAudio(); closeDrv();
  if (done.quit || mode !== 'mock') { RUN = null; if (mode === 'words') loadHist(); return; }
  await results(done); RUN = null;
}

/* ---------------- results ---------------- */
function verdict(sc) {
  const v = Object.values(sc).filter(x => x != null), o = avg(v), mn = Math.min(...v);
  if (o >= 60 && mn >= 45) return ['Likely pass', 'p']; if (o >= 52 && mn >= 35) return ['Borderline', 'b']; return ['Not yet', 'f'];
}
const pillCls = v => v === 'Likely pass' ? 'p' : v === 'Borderline' ? 'b' : 'f';
async function results(R) {
  window.scrollTo(0, 0); $('#home').style.display = 'none';
  const el = $('#res'); el.classList.add('on');
  el.innerHTML = `<section class="band verdict"><div class="wrap"><h1 style="font-size:32px">${mockName(R.m)}: marking your answers…</h1><p>Scoring pronunciation and content. This usually takes under a minute.</p></div></section>`;
  const I = R.items;
  await Promise.all(I.map(async it => { it.as = await it.assessP; }));
  const redo = I.filter(x => x.as.down);
  if (redo.length && await speechOk()) { redo.forEach(track); await Promise.all(redo.map(x => x.assessP)); }
  const lost = I.filter(x => x.as.down).length;
  let pri = [], markErr = '';
  try { pri = await markItems(I.filter(x => x.t !== 'rs'), true); } catch (e) { markErr = e.message || String(e.code); }
  I.forEach(combine);
  const sc = {}; ['rs', 'di', 'rt', 'la'].forEach(t => { sc[t] = avg(I.filter(x => x.t === t).map(x => x.score)); });
  const overall = lost ? null : avg(Object.values(sc)); const [vt, vc] = lost ? ['Not marked', 'f'] : verdict(sc);
  const scored = I.filter(x => x.as && x.as.scores);
  const pron = { accuracy: avg(scored.map(x => x.as.scores.accuracy)), fluency: avg(scored.map(x => x.as.scores.fluency)), prosody: avg(scored.map(x => x.as.scores.prosody)) };
  const bad = {}; I.forEach(x => (x.as.words || []).forEach(w => { if (w.err === 'Mispronunciation' || (w.err === 'None' && w.acc < 60)) { const k = w.w.toLowerCase(); bad[k] = (bad[k] || 0) + 1; } }));
  const badWords = Object.entries(bad).sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0]);
  const att = { at: Date.now(), mock: R.m === 'mix' ? 'Mixed' : R.m + 1, sc, overall, verdict: vt, pri, pron, badWords, mins: Math.round((Date.now() - R.t0) / 60000) };
  if (!lost) saveAttempt(att); // a half-marked mock would spoil the progress chart
  el.innerHTML = `<section class="band verdict"><div class="wrap vgrid">
    <div><p style="margin:0 0 6px;opacity:.9">${mockName(R.m)}, ${att.mins} min</p><div class="big">${vt}</div><p style="margin:10px 0 0;font-size:20px">Overall estimate <b>${overall ?? '–'}</b> / 100</p>
      ${lost ? `<p style="margin:10px 0 0;font-size:17px">Speech scoring stopped working, so ${lost} answer${lost > 1 ? 's' : ''} could not be marked. This result was <b>not saved</b> to your progress. Please take this mock again later.</p>` : ''}
      <p class="small" style="color:#fff;opacity:.85">This is an estimate. The real test is marked pass or fail by Pearson's own system.${markErr ? ' Content marking failed this time (' + esc(markErr) + '), so those scores use pronunciation only.' : ''}</p></div>
    <div class="bars">${['rs', 'di', 'rt', 'la'].map(t => `<div class="bar"><div class="h"><span>${SEC[t]}</span><span>${sc[t] ?? 'Not scored'}</span></div><div class="tr"><i style="width:${sc[t] || 0}%"></i></div></div>`).join('')}</div>
  </div></section>
  <section class="band"><div class="wrap">
    <div class="cards2">
      <div class="panel"><h2>Pronunciation</h2><div class="subs" style="margin-bottom:12px"><span class="sub">Accuracy <b>${pron.accuracy ?? '–'}</b></span><span class="sub">Fluency <b>${pron.fluency ?? '–'}</b></span><span class="sub">Rhythm and stress <b>${pron.prosody ?? '–'}</b></span></div>
        ${badWords.length ? `<div class="k" style="margin-bottom:6px">Words to practise. Click a word to hear it in a British voice.</div><div>${badWords.map(w => `<button class="wordbtn" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join('')}</div>` : '<p class="small">No problem words found.</p>'}</div>
      <div class="panel"><h2>Practise these next</h2>${pri.length ? `<ol style="margin:0;padding-left:22px">${pri.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : '<p class="small">No suggestions this time.</p>'}</div>
    </div>
    <div class="panel"><h2>Review every answer</h2>${['rs', 'di', 'rt', 'la'].map(t => `<h3 style="font-size:19px;margin:18px 0 4px">${SEC[t]}</h3>` + I.filter(x => x.t === t).map(review).join('')).join('')}</div>
    <div class="row" style="margin-top:20px"><button class="btn pri" id="rHome">Back to start</button><button class="btn" id="rAgain">${R.m === 'mix' ? 'Take another mixed mock' : `Retake mock ${R.m + 1}`}</button></div>
  </div></section>`;
  $('#rHome').onclick = () => { el.classList.remove('on'); el.innerHTML = ''; $('#home').style.display = ''; window.scrollTo(0, 0); loadHist(); };
  $('#rAgain').onclick = () => { el.classList.remove('on'); el.innerHTML = ''; $('#home').style.display = ''; run(R.m, 'mock'); };
}
function review(x) {
  const title = x.t === 'rs' ? x.text : x.t === 'di' ? `Picture ${x.n}` : x.t === 'rt' ? `Story ${x.n}` : x.qText;
  const cls = x.score == null ? '' : x.score >= 60 ? 'p' : x.score >= 45 ? 'b' : 'f';
  return `<details class="it"><summary><span>${esc(title)}</span><span class="pill ${cls}">${x.score ?? '–'}</span></summary>
   ${x.t === 'di' ? photoHtml(x.photo, 'pic small-pic') + credit(x.photo) : ''}${feedbackHtml(x)}</details>`;
}

/* ---------------- progress ---------------- */
async function saveAttempt(a) {
  try { const L = JSON.parse(localStorage.getItem('b1.att') || '[]'); L.unshift(a); localStorage.setItem('b1.att', JSON.stringify(L.slice(0, 40))); } catch (e) {}
  try { await api('/api/attempts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }); } catch (e) { console.warn(e); }
}
async function loadHist() {
  let L = [];
  try { L = (await api('/api/attempts')).attempts || []; } catch (e) {}
  if (!L.length) { try { L = JSON.parse(localStorage.getItem('b1.att') || '[]'); } catch (e) {} }
  renderHist(L);
}
const TASKS = {
  rs: 'Listen to a sentence, then say it back exactly. 17 in a mock.',
  di: 'Talk about a photo or a chart: 25 s to prepare, 40 s to speak. 4 in a mock.',
  rt: 'Listen to a short story, then tell it in your own words. 3 in a mock.',
  la: 'Hear a short story and answer 3 questions about it. 4 stories in a mock.'
};
const VWORD = { 'Likely pass': 'Likely pass', Borderline: 'Borderline, getting close', 'Not yet': 'Not ready yet' };
const mockLabel = a => a.mock === 'Mixed' ? 'Mixed mock' : `Mock ${a.mock}`;
const smooth = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
let NEXTM = 0, WORDS = [];

/* ---------------- word practice ---------------- */
/* Problem words come from every saved mock (newest first). A word leaves the list once she says it
   with an accuracy of WORD_OK or more, and comes back if a later mock flags it again. Saved on this device. */
const WORD_OK = 80;
const wState = () => { try { return JSON.parse(localStorage.getItem('b1.words') || '{}'); } catch (e) { return {}; } };
const wSave = st => { try { localStorage.setItem('b1.words', JSON.stringify(st)); } catch (e) {} };
function wordList(L) {
  const st = wState(), seen = new Set(), out = [];
  L.forEach(a => (a.badWords || []).forEach(w => {
    const k = String(w).toLowerCase().trim(); if (!k || seen.has(k)) return; seen.add(k); // first sighting = the latest mock that flagged it
    if (st[k] && st[k].okAt > (a.at || 0)) return; // said well since then
    out.push(k);
  }));
  return out;
}
function exampleFor(w) {
  const re = new RegExp(`\\b${w.replace(/[^a-z']/gi, '')}\\b`, 'i');
  for (const m of B) for (const x of m.rs) if (re.test(x)) return x;
  return '';
}
async function wordPractice(words) {
  const st = wState(), list = words.slice(0, 10); let good = 0;
  if (!list.length) { card('<h2>No words to practise</h2><p>Take a mock, and any words that were hard to understand will appear here.</p>'); await waitNext('Close'); return; }
  for (let i = 0; i < list.length && !RUN.quit; i++) {
    const w = list[i], ex = exampleFor(w);
    $('#dItem').textContent = `Word ${i + 1} of ${list.length}`;
    resetBtns();
    card(`<h2>Say this word</h2><p class="instr">Listen, then click <b>Say it</b> and say the word clearly. A score of ${WORD_OK} or more takes it off your list.</p>
      <p class="bigword">${esc(w)}</p>${ex ? `<p class="small">Example: ${esc(ex)}</p>` : ''}
      <div class="acts"><button class="btn sm" id="wHear">Listen again</button><button class="btn sm pri" id="wSay">Say it</button></div><div id="wOut" aria-live="polite"></div>`);
    const out = $('#wOut'), hear = $('#wHear'), sayB = $('#wSay');
    hear.onclick = () => sayFree(w, i);
    sayB.onclick = async () => {
      sayB.disabled = hear.disabled = true; NEXT.disabled = true; stopAudio(); out.innerHTML = '';
      beep(); const r = await record(5, { check: true, host: out });
      if (!r.blob) out.innerHTML = '<div class="fallback">We didn\'t hear anything. Click <b>Say it</b> and try again.</div>';
      else {
        out.innerHTML = '<div class="fallback">Checking…</div>';
        const a = await assessBlob(r.blob, w);
        const one = a.words && a.words.find(x => String(x.w).toLowerCase() === w);
        const v = a.scores ? Math.round(one ? one.acc : a.scores.accuracy) : null;
        const heard = a.transcript && !new RegExp(`\\b${w.replace(/[^a-z']/gi, '')}\\b`, 'i').test(a.transcript) ? ` We heard: “${esc(a.transcript)}”.` : '';
        const s = st[w] = st[w] || { n: 0, best: 0 }; s.n++; if (v != null) s.best = Math.max(s.best, v);
        let msg;
        if (v == null) msg = a.down ? `We recorded you, but speech scoring isn't available right now. ${DOWN_HELP}` : `We recorded you, but scoring isn't working right now${a.error ? ` (${esc(a.error)})` : ''}.`;
        else if (v >= WORD_OK) { if (!s.okAt) good++; s.okAt = Date.now(); msg = `<b>Well said: ${v}.</b> This word is off your list.`; }
        else if (v >= 60) msg = `<b>Nearly: ${v}.</b> Listen again and try once more.${heard}`;
        else msg = `<b>Keep practising: ${v}.</b> Listen again, say it slowly, then try again.${heard}`;
        wSave(st);
        out.innerHTML = `<div class="fallback ${v >= WORD_OK ? 'okmsg' : ''}">${msg}</div>`;
      }
      sayB.disabled = hear.disabled = false; armNext();
    };
    sayFree(w, i);
    await waitNext(i < list.length - 1 ? 'Next word' : 'Finish'); stopAudio();
  }
  if (RUN.quit) return;
  $('#dItem').textContent = 'Finished';
  card(`<h2>Word practice finished</h2><p>You said <b>${good}</b> of ${list.length} words well.</p><p>${good < list.length ? 'The others stay on your list, so you can practise them again next time.' : 'Well done!'}</p>`);
  await waitNext('Done');
}

/* ---------------- progress chart ---------------- */
/* One small line chart per task (same 0-100 scale), oldest mock on the left, dashed pass line at 60. */
function progressHtml(L) {
  const A = L.filter(a => a && a.sc).slice(0, 12).reverse();
  if (A.length < 2) return `<p class="small" style="margin:0">After two mocks, this shows how each task score changes over time.</p>`;
  const W = 280, H = 140, pl = 30, pr = 12, pt = 12, pb = 24;
  const x = i => pl + i * (W - pl - pr) / (A.length - 1), y = v => pt + (100 - v) * (H - pt - pb) / 100;
  const fd = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return Object.keys(SEC).map(t => {
    const pts = A.map((a, i) => ({ i, v: a.sc[t], a })).filter(p => p.v != null);
    if (!pts.length) return '';
    const first = pts[0].v, last = pts[pts.length - 1].v, d = last - first;
    const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
    const grid = [0, 100].map(v => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${pl - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`).join('');
    const pass = `<line x1="${pl}" x2="${W - pr}" y1="${y(60)}" y2="${y(60)}" class="pass"/><text x="${pl - 6}" y="${y(60) + 4}" class="ax" text-anchor="end">60</text>`;
    const dots = pts.map(p => `<g class="pt" tabindex="0"><circle class="hit" cx="${x(p.i)}" cy="${y(p.v)}" r="11"/><circle cx="${x(p.i)}" cy="${y(p.v)}" r="4"/><title>${esc(fd(p.a.at))}, ${esc(mockLabel(p.a))}: ${p.v}</title></g>`).join('');
    const xl = `<text x="${pl}" y="${H - 6}" class="ax">${esc(fd(A[0].at))}</text><text x="${W - pr}" y="${H - 6}" class="ax" text-anchor="end">${esc(fd(A[A.length - 1].at))}</text>`;
    const lab = `${SEC[t]}: ${first} in your first mock shown, ${last} in your latest. Pass mark 60.`;
    return `<figure class="pchart"><figcaption><b>${SEC[t]}</b><span><b class="pv">${last}</b> <span class="small">${d === 0 ? 'no change' : (d > 0 ? '+' : '') + d + ' since ' + esc(fd(pts[0].a.at))}</span></span></figcaption>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(lab)}">${grid}${pass}<path d="${line}" class="ln"/>${dots}${xl}</svg></figure>`;
  }).join('');
}
/** Draws the home dashboard from past attempts (newest first). */
function renderHist(L) {
  L = (L || []).filter(a => a && a.sc);
  const n = v => v == null ? '–' : esc(v);
  const last = {}; L.forEach(a => { if (!last[a.mock]) last[a.mock] = a; });

  // Next step: the first mock not taken yet, else the one with the lowest last score
  let nx = B.findIndex((_, i) => !last[i + 1]); const allDone = nx < 0;
  if (allDone) nx = B.reduce((m, _, i) => (last[i + 1].overall ?? 0) < (last[m + 1].overall ?? 0) ? i : m, 0);
  NEXTM = nx;
  $('#nextH').textContent = allDone ? `Retake Mock ${nx + 1}` : `Mock ${nx + 1} is next`;
  $('#nextP').textContent = allDone ? `You have taken all ${B.length} mocks. Mock ${nx + 1} has your lowest score. It takes about 25 minutes.`
    : `${L.length ? 'A' : 'Start with a'} full timed test, like the real one. It takes about 25 minutes. Wear headphones and sit somewhere quiet.`;
  $('#startNext').textContent = `${allDone ? 'Retake' : 'Start'} Mock ${nx + 1}`;
  $('#mocks').innerHTML = B.map((_, i) => {
    const a = last[i + 1], c = i === nx ? 'nx' : a ? pillCls(a.verdict) : '';
    const note = i === nx ? 'Next' : a ? (a.overall ?? '–') : 'To do';
    const lab = `Start Mock ${i + 1}. ` + (a ? `Last result: ${a.verdict}, ${a.overall ?? 'no score'}.` : 'Not taken yet.');
    return `<li><button class="mock ${c}" data-mock="${i}" aria-label="${esc(lab)}" title="${esc(lab)}">${i + 1}</button><span class="note ${c}" aria-hidden="true">${esc(note)}</span></li>`;
  }).join('');
  $('#mocks').querySelectorAll('[data-mock]').forEach(b => b.onclick = () => run(+b.dataset.mock, 'mock'));

  // Readiness and task scores: average of the last 3 mocks
  const R3 = L.slice(0, 3), ts = {};
  Object.keys(SEC).forEach(t => { ts[t] = avg(R3.map(a => a.sc[t])); });
  const rd = $('#ready');
  if (!R3.length) {
    rd.className = 'panel ready';
    rd.innerHTML = '<h2>How ready you are</h2><p class="v">No mock taken yet</p><p>After your first mock, this shows how close you are to a likely pass.</p>';
  } else {
    const [vt, vc] = verdict(ts), o = avg(R3.map(a => a.overall));
    const weak = Object.keys(ts).filter(t => ts[t] != null).sort((x, y) => ts[x] - ts[y])[0];
    rd.className = 'panel ready ' + vc;
    rd.innerHTML = `<h2>How ready you are</h2><p class="v">${VWORD[vt]}</p>
      <p>${R3.length === 1 ? 'Your last mock scored' : `Your last ${R3.length} mocks average`} ${n(o)}. A likely pass needs 60 or more on average, with no task below 45.</p>
      <p>${weak && ts[weak] < 60 ? `${SEC[weak]} is holding you back. Practise it before your next mock.` : 'All four tasks are at 60 or more. Keep taking mocks to stay there.'}</p>`;
  }

  // Practise one task, weakest first
  const has = Object.values(ts).some(v => v != null), order = Object.keys(SEC);
  if (has) order.sort((x, y) => (ts[x] ?? 101) - (ts[y] ?? 101));
  $('#tasksNote').textContent = has ? 'Weakest first, from your last mocks. The line on each bar is the pass mark of 60. Practice lets you replay audio, slow it down and try again.'
    : 'Practice lets you replay audio, slow it down and try again. You get feedback after every answer.';
  $('#tasks').innerHTML = order.map((t, k) => {
    const v = ts[t];
    return `<div class="trow"><div class="tn"><b>${SEC[t]}</b>${k === 0 && v != null && v < 60 ? '<span class="tag">Start here</span>' : ''}<div>${TASKS[t]}</div></div>
      ${has ? `<div class="tbar">${v == null ? '<span class="none">No score yet</span>' : `<div class="tr" role="img" aria-label="${SEC[t]}: ${v} out of 100. Pass mark 60."><i class="${v >= 60 ? 'ok' : ''}" style="width:${Math.min(100, v)}%"></i><s></s></div><span class="num">${v}</span>`}</div>` : ''}
      <button class="btn out" data-t="${t}">Practise</button></div>`;
  }).join('');
  $('#tasks').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const v = $('#pMock').value; run(v === 'mix' ? 'mix' : +v, 'practice', b.dataset.t); });

  // Work on next: tips from the latest mock, and the words to practise from all of them
  const lp = L[0];
  WORDS = wordList(L);
  $('#pri').innerHTML = !lp ? '<p class="small" style="margin:0">After a mock, the examiner\'s top tips and your words to practise show here.</p>'
    : (lp.pri && lp.pri.length ? `<ol>${lp.pri.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : '<p class="small" style="margin:0">No tips from your last mock.</p>')
    + (WORDS.length ? `<p class="k" style="margin:16px 0 6px">Words to practise (${WORDS.length}), from all your mocks. Click a word to hear it.</p><div>${WORDS.slice(0, 12).map(w => `<button class="wordbtn" data-act="word" data-w="${esc(w)}">${esc(w)}</button>`).join('')}${WORDS.length > 12 ? ` <span class="small">and ${WORDS.length - 12} more</span>` : ''}</div>
       <button class="btn out" id="wordGo" style="margin-top:12px">Practise these words</button>` : '<p class="small" style="margin:16px 0 0">No words to practise right now.</p>');
  if ($('#wordGo')) $('#wordGo').onclick = () => run(null, 'words');
  $('#prog').innerHTML = progressHtml(L);

  // Recent results, and the full table on request
  const fd = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  $('#recent').innerHTML = L.length ? L.slice(0, 3).map(a => `<div class="rrow"><span class="d">${esc(fd(a.at))}</span><span class="m">${esc(mockLabel(a))}</span><span class="o">${n(a.overall)}</span><span class="pill ${pillCls(a.verdict)}">${esc(a.verdict)}</span></div>`).join('')
    : '<p class="small" style="margin:0">No results yet. Your mock scores will show here.</p>';
  $('#allBtn').hidden = !L.length;
  if (!L.length) { $('#hist').innerHTML = '<p class="small" style="margin:0">No results yet. Your mock scores will show here, so you can see progress over time.</p>'; return; }
  const f = d => fd(d) + ' ' + new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  $('#hist').innerHTML = `<table class="stack"><thead><tr><th>Date</th><th>Mock</th><th class="n">Repeat</th><th class="n">Describe</th><th class="n">Retell</th><th class="n">Answer</th><th class="n">Pronunciation</th><th class="n">Overall</th><th>Result</th></tr></thead><tbody>${L.map(a => `<tr><td>${esc(f(a.at))}</td><td>${esc(mockLabel(a))}</td>${['rs', 'di', 'rt', 'la'].map(t => `<td class="n">${n(a.sc[t])}</td>`).join('')}<td class="n">${n(a.pron && a.pron.accuracy)}</td><td class="n"><b>${n(a.overall)}</b></td><td><span class="pill ${pillCls(a.verdict)}">${esc(a.verdict)}</span></td></tr>`).join('')}</tbody></table>`;
}
function showAll(open) {
  const s = $('#allRes'), b = $('#allBtn');
  s.hidden = !open; b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Hide all results' : 'See all results';
  if (open) s.scrollIntoView({ behavior: smooth(), block: 'start' });
}

/* Label table cells for the stacked phone layout */
function labelTables() { document.querySelectorAll('table.stack').forEach(t => { const h = [...t.rows[0].cells].map(c => c.textContent); [...t.tBodies[0].rows].forEach(r => [...r.cells].forEach((c, i) => { c.dataset.l = h[i] || ''; })); }); }
new MutationObserver(labelTables).observe(document.body, { childList: true, subtree: true });

/* ---------------- boot ---------------- */
function chips() {
  const mk = { anthropic: 'Claude', opencode: 'OpenCode', 'workers-ai': 'Cloudflare Workers AI', mock: 'test mode', none: 'not set up' }[ST.marker] || ST.marker;
  const sp = ST.azure ? 'British audio and pronunciation scoring are ready.' : ST.mock ? 'Test mode, so scores are made up.' : "Azure speech isn't set up.";
  $('#chips').textContent = `Setup: ${sp} Content marking: ${mk}.`;
  const w = $('#warn'); w.hidden = !!ST.azure;
  w.textContent = ST.mock ? 'Test mode: scores are made up.' : "Speech scoring isn't set up yet, so your answers can't be scored.";
}
$('#trackH').textContent = `Your ${B.length} mocks`;
$('#startMix').textContent = `Mixed mock from all ${B.length}`;
$('#pMock').innerHTML = `<option value="mix">Mixed (all ${B.length} mocks)</option>` + B.map((_, i) => `<option value="${i}">Mock ${i + 1}</option>`).join('');
$('#micCheck').onclick = () => run(0, 'check');
/* Light or dark: light unless the person picks dark. Saved on this device. */
function setTheme(t, save) {
  document.documentElement.dataset.theme = t;
  if (save) { try { localStorage.setItem('b1.theme', t); } catch (e) {} }
  const b = $('#themeBtn'), other = t === 'dark' ? 'light' : 'dark';
  b.querySelector('span').textContent = other === 'dark' ? 'Dark mode' : 'Light mode';
  b.setAttribute('aria-label', `Switch to ${other} mode`);
}
setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', false);
$('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', true);
$('#startNext').onclick = () => run(NEXTM, 'mock');
$('#startMix').onclick = () => run('mix', 'mock');
$('#allBtn').onclick = () => showAll($('#allRes').hidden);
$('#navAll').onclick = e => { e.preventDefault(); showAll(true); };
$('#navAbout').onclick = e => { e.preventDefault(); const d = $('#about'); d.open = true; d.scrollIntoView({ behavior: smooth(), block: 'start' }); };
async function boot() {
  try { ST = await (await fetch('/api/status', { credentials: 'same-origin' })).json(); } catch (e) {}
  if (ST.passcode && !ST.authed) { showGate(); renderHist([]); return; }
  chips(); loadHist();
}
renderHist([]); labelTables(); boot();
window.__b1 = { buildItems, combine, scoreRS, showPhoto, failSpeech: v => { FAIL = !!v; } }; // for tests
})();
