// Speech in (Web Speech API recognition, wake word "Jarvis") and speech out (speechSynthesis).
// Chrome / ChromeOS ship both. Recognition streams audio to Google, so it needs internet and https.

import * as S from './store.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
const WAKE_RE = /\b(jarvis|jervis|jarvas|jarvus|garvis|travis|jarvi)\b/i;

const listeners = new Set();
let rec = null, wanted = false, running = false;
let armedUntil = 0, mutedUntil = 0, speaking = false, thinking = false;
let onCommand = () => {};
let restartDelay = 250, lastStart = 0;

export const voice = {
  supported: !!SR,
  get canSpeak() { return !!synth || (S.get().settings.voiceProvider === 'eleven' && !!S.get().settings.elevenKey); },
  interim: '',
  error: '',
  ttsError: '',
  get listening() { return wanted; },
  get armed() { return Date.now() < armedUntil; },
  get state() { return speaking ? 'speaking' : thinking ? 'thinking' : wanted ? (this.armed || !S.get().settings.wake ? 'listening' : 'standby') : 'idle'; },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  setHandler(fn) { onCommand = fn; },
};

const emit = () => listeners.forEach((f) => f(voice));

function ensureRec() {
  if (rec || !SR) return;
  rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.onstart = () => { running = true; lastStart = Date.now(); voice.error = ''; emit(); };
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const txt = r[0].transcript.trim();
      if (r.isFinal) handleFinal(txt); else interim += txt + ' ';
    }
    voice.interim = speaking ? '' : interim.trim();
    emit();
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      wanted = false;
      voice.error = 'Microphone access is blocked. Click the lock icon in the address bar and allow the microphone.';
    } else if (e.error === 'network') {
      voice.error = 'Speech recognition needs an internet connection.';
      restartDelay = 2500;
    } else if (e.error === 'audio-capture') {
      wanted = false;
      voice.error = 'No microphone found.';
    }
    emit();
  };
  rec.onend = () => {
    running = false;
    voice.interim = '';
    if (wanted) {
      // Chrome ends sessions after silence; quietly restart. Back off if it dies instantly.
      const quick = Date.now() - lastStart < 1200;
      setTimeout(() => { if (wanted && !running) { try { rec.lang = S.get().settings.lang || 'en-US'; rec.start(); } catch { /* already started */ } } }, quick ? Math.max(restartDelay, 900) : 200);
    }
    emit();
  };
}

function handleFinal(txt) {
  voice.interim = '';
  if (!txt) return;
  if (speaking && /^(?:hey |ok |okay )?(?:jarvis[\s,.]*)?(?:stop|quiet|be quiet|shut up|hush|cancel|enough|silence|that's enough)[.!]?$/i.test(txt)) { shutUp(); return; }
  if (speaking || Date.now() < mutedUntil) return; // ignore our own voice
  const settings = S.get().settings;
  let cmd = null;
  if (!settings.wake || Date.now() < armedUntil) {
    cmd = txt; armedUntil = 0;
  } else {
    const m = txt.match(WAKE_RE);
    if (!m) return;
    cmd = txt.slice(m.index + m[0].length).replace(/^[\s,.:;!-]+/, '');
    if (!cmd) {
      armedUntil = Date.now() + 9000;
      chime('wake');
      emit();
      setTimeout(emit, 9100);
      return;
    }
  }
  onCommand(cmd, 'voice');
}

/** Start continuous listening. Taps count as "armed": the next phrase needs no wake word. */
export function startListening() {
  if (!SR) { voice.error = 'This browser has no speech recognition. Use Chrome on your Chromebook.'; emit(); return false; }
  ensureRec();
  wanted = true;
  armedUntil = Date.now() + 10000;
  rec.lang = S.get().settings.lang || 'en-US';
  if (!running) { try { rec.start(); } catch { /* already running */ } }
  chime('wake');
  emit();
  setTimeout(emit, 10100);
  return true;
}

/** Accept the next phrase without a wake word (e.g. after Jarvis asked a question). */
export function arm(ms = 12000) { if (wanted) { armedUntil = Date.now() + ms; emit(); } }

export function stopListening() {
  wanted = false; armedUntil = 0; voice.interim = '';
  try { rec && rec.stop(); } catch { /* ignore */ }
  emit();
}

export function toggleListening() { return wanted ? (stopListening(), false) : startListening(); }
export function setThinking(b) { thinking = b; emit(); }

// ---------- speaking ----------
let cachedVoices = [];
const PREFERRED = [/google uk english male/i, /daniel/i, /microsoft (ryan|george|guy|james)/i, /british.*male|male.*british/i, /en[-_]gb/i, /google us english/i, /en[-_]us/i];

export function listVoices() {
  cachedVoices = synth ? synth.getVoices() : [];
  return cachedVoices;
}
if (synth) { synth.onvoiceschanged = () => listVoices(); listVoices(); }

function pickVoice() {
  const vs = cachedVoices.length ? cachedVoices : listVoices();
  const chosen = S.get().settings.voice;
  if (chosen) { const v = vs.find((x) => x.name === chosen); if (v) return v; }
  for (const re of PREFERRED) {
    const v = vs.find((x) => re.test(x.name) || re.test(x.lang));
    if (v) return v;
  }
  return vs.find((v) => /^en/i.test(v.lang)) || vs[0] || null;
}

// ---------- ElevenLabs (optional natural voice; key stays in this browser) ----------
let audio = null, abortCtl = null;
const playBlob = (blob, ctl) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob);
  const a = new Audio(url); audio = a;
  const done = () => URL.revokeObjectURL(url);
  a.onended = () => { done(); resolve(); };
  a.onerror = () => { done(); reject(new Error('The audio could not be played.')); };
  ctl.signal.addEventListener('abort', () => { a.pause(); done(); resolve(); }, { once: true });
  a.play().catch(reject);
});

async function speakEleven(text, st) {
  if (synth) synth.cancel();
  if (abortCtl) abortCtl.abort();
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  const parts = []; // group sentences so each request is a natural phrase but the first one starts fast
  for (const sn of sentences) { const last = parts.length - 1; if (last > 0 && parts[last].length + sn.length < 220) parts[last] += ' ' + sn; else parts.push(sn); }
  const ctl = new AbortController(); abortCtl = ctl;
  const fetchPart = (t) => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(st.elevenVoice || 'JBFqnCBsd6RMkjVDRZzb')}?output_format=mp3_44100_64`, {
    method: 'POST', signal: ctl.signal,
    headers: { 'xi-api-key': st.elevenKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text: t, model_id: st.elevenModel || 'eleven_flash_v2_5' }),
  }).then((r) => { if (!r.ok) { const e = new Error(r.status === 401 ? 'ElevenLabs rejected the key.' : `ElevenLabs error ${r.status}.`); e.status = r.status; throw e; } return r.blob(); });
  speaking = true; voice.ttsError = ''; emit();
  let played = false, failed = null;
  try {
    let next = fetchPart(parts[0]);
    for (let i = 0; i < parts.length; i++) {
      const blob = await next;
      if (ctl.signal.aborted) return;
      if (i + 1 < parts.length) next = fetchPart(parts[i + 1]); // fetch the next phrase while this one plays
      await playBlob(blob, ctl);
      played = true;
    }
  } catch (e) { if (!ctl.signal.aborted) failed = e; }
  finally { if (abortCtl === ctl) { abortCtl = null; audio = null; speaking = false; mutedUntil = Date.now() + 700; emit(); } }
  if (failed) { voice.ttsError = failed.message; emit(); if (!played) return speakBrowser(text); }
}

export function speak(text) {
  if (!text) return Promise.resolve();
  const st = S.get().settings;
  if (st.voiceProvider === 'eleven' && st.elevenKey) return speakEleven(text, st);
  return speakBrowser(text);
}

function speakBrowser(text) {
  if (!synth || !text) return Promise.resolve();
  synth.cancel();
  const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  const settings = S.get().settings;
  const v = pickVoice();
  return new Promise((resolve) => {
    let i = 0;
    const next = () => {
      if (i >= parts.length) { speaking = false; mutedUntil = Date.now() + 700; emit(); resolve(); return; }
      const u = new SpeechSynthesisUtterance(parts[i++].trim());
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = settings.rate || 1; u.pitch = settings.pitch || 1;
      u.onstart = () => { speaking = true; emit(); };
      u.onend = next;
      u.onerror = () => { speaking = false; mutedUntil = Date.now() + 300; emit(); resolve(); };
      synth.speak(u);
    };
    speaking = true; emit();
    next();
  });
}

export function shutUp() { if (synth) synth.cancel(); if (abortCtl) { abortCtl.abort(); abortCtl = null; } if (audio) { audio.pause(); audio = null; } speaking = false; emit(); }

// ---------- tiny UI sounds (WebAudio, no assets) ----------
let ac;
export function chime(kind = 'wake') {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const seq = kind === 'wake' ? [[660, 0, .07], [990, .08, .09]] : kind === 'done' ? [[784, 0, .14], [784, .22, .14], [1046, .44, .28]] : [[520, 0, .08]];
    const t0 = ac.currentTime;
    for (const [f, at, dur] of seq) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + at);
      g.gain.linearRampToValueAtTime(0.06, t0 + at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(ac.destination);
      o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
    }
  } catch { /* audio not available */ }
}
