// Camera + on-device face recognition. Face data stays in this browser (localStorage); nothing is uploaded.
// The recogniser is face-api.js (MIT, vendored in js/vendor) running on TensorFlow.js in the page.

import * as S from './store.js';
import * as A from './actions.js';
import { h, uid, greeting, ymd } from './util.js';
import { bestMatch } from './nlu.js';
import { arm } from './voice.js';

const THRESH = 0.5;            // lower = stricter. 0.6 is the library default; 0.5 avoids greeting the wrong person.
const GREET_MS = 3 * 3600e3;   // don't greet the same person again within 3 hours
const LOG_MS = 10 * 60e3;
const MAX_DESC = 8;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const cam = { on: false, ready: false, loading: false, error: '', status: '', faces: [] };
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((f) => f(cam));

// The video + overlay live here for good, so the stream survives page re-renders.
const video = h('video', { class: 'cam-video', playsinline: true, muted: true, autoplay: true });
video.muted = true;
const overlay = h('canvas', { class: 'cam-overlay', 'aria-hidden': 'true' });
export const stage = h('div', { class: 'cam-stage' }, video, overlay);
/** Reopen the camera at start-up if it was on, but only when the browser already allows it (no surprise prompt). */
export async function resumeCamera() {
  if (!S.get().settings.cameraOn || cam.on) return;
  try {
    const q = await navigator.permissions.query({ name: 'camera' });
    if (q.state === 'granted') startCamera();
  } catch { /* permissions API missing: wait for the user */ }
}
export const attach = () => { if (cam.on) video.play().catch(() => {}); };

// ---------- models ----------
let fa = null, loading = null;
export function loadModels() {
  if (fa) return Promise.resolve(fa);
  if (!loading) {
    loading = (async () => {
      const m = await import('./vendor/face-api.esm.js');
      try { await m.tf.setBackend('webgl'); } catch { /* cpu fallback */ }
      await m.tf.ready();
      const base = new URL('./vendor/models', import.meta.url).href;
      await Promise.all([m.nets.tinyFaceDetector.loadFromUri(base), m.nets.faceLandmark68TinyNet.loadFromUri(base), m.nets.faceRecognitionNet.loadFromUri(base)]);
      fa = m;
      return m;
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

// ---------- camera ----------
let stream = null;
let starting = null;
export function startCamera() {
  if (cam.on) return Promise.resolve(true);
  if (!starting) starting = openCamera().finally(() => { starting = null; });
  return starting;
}
async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { cam.error = 'This browser cannot open a camera here. Use Chrome over https.'; emit(); return false; }
  cam.loading = true; cam.error = ''; cam.status = 'Starting the camera…'; emit();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    cam.loading = false; cam.status = '';
    cam.error = e.name === 'NotAllowedError' ? 'Camera permission was blocked. Allow it from the icon in the address bar, then try again.'
      : e.name === 'NotFoundError' ? 'No camera was found on this device.' : `I couldn't open the camera: ${e.message}`;
    emit(); return false;
  }
  video.srcObject = stream;
  await video.play().catch(() => {});
  cam.on = true; cam.loading = false; cam.status = 'Loading the face models…'; emit();
  if (!S.get().settings.cameraOn) S.update((x) => { x.settings.cameraOn = true; }, { silent: true });
  loadModels().then(() => { cam.ready = true; cam.status = ''; emit(); loop(); })
    .catch((e) => { cam.error = `The face models didn't load: ${e.message}`; cam.status = ''; emit(); });
  return true;
}

/** Turn the camera off for good (until the user turns it on again). */
export function stopCamera() {
  if (S.get().settings.cameraOn) S.update((x) => { x.settings.cameraOn = false; }, { silent: true });
  if (!cam.on && !stream && !cam.loading) return;
  clearTimeout(timer);
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null; video.srcObject = null;
  Object.assign(cam, { on: false, ready: false, loading: false, status: '', faces: [] });
  const c = overlay.getContext('2d'); c.clearRect(0, 0, overlay.width, overlay.height);
  for (const k of Object.keys(streak)) delete streak[k];
  emit();
}

async function whenReady(ms = 20000) {
  const t0 = Date.now();
  while (cam.on && !cam.ready && !cam.error && Date.now() - t0 < ms) await sleep(150);
  return cam.on && cam.ready;
}

// ---------- detection ----------
let queue = Promise.resolve();
const detectAll = () => fa.detectAllFaces(video, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks(true).withFaceDescriptors();
const detectOnce = () => (queue = queue.then(() => (video.readyState >= 2 ? detectAll() : [])).catch(() => []));

const euclid = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };

function classify(dets) {
  const people = S.get().people;
  return dets.map((d) => {
    const desc = Array.from(d.descriptor);
    let best = null, bd = 9;
    for (const p of people) for (const q of p.descriptors) { const dist = euclid(desc, q); if (dist < bd) { bd = dist; best = p; } }
    const b = d.detection.box;
    return { box: { x: b.x, y: b.y, w: b.width, h: b.height }, desc, person: bd < THRESH ? best : null, dist: bd };
  });
}

let timer = 0;
function loop() { clearTimeout(timer); if (cam.on && cam.ready) timer = setTimeout(scan, 300); }
async function scan() {
  if (!cam.on || !cam.ready) return;
  if (document.hidden) return loop();
  const dets = await detectOnce();
  if (!cam.on) return;
  cam.faces = classify(dets);
  draw(); handle(cam.faces); emit();
  loop();
}

function draw() {
  const W = video.videoWidth, H = video.videoHeight;
  if (!W) return;
  if (overlay.width !== W) { overlay.width = W; overlay.height = H; }
  const c = overlay.getContext('2d');
  c.clearRect(0, 0, W, H);
  const fs = Math.max(13, Math.round(W / 55));
  c.font = `500 ${fs}px Inter, system-ui, sans-serif`; c.textBaseline = 'middle';
  for (const f of cam.faces) {
    const { x: bx, y, w, h: bh } = f.box;
    const x = W - (bx + w); // the video is mirrored with CSS, so mirror the boxes too
    const known = !!f.person;
    c.strokeStyle = known ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.45)';
    c.lineWidth = Math.max(2, W / 520);
    const k = Math.min(w, bh) * 0.22;
    c.beginPath();
    for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + bh, 1, -1], [x + w, y + bh, -1, -1]]) { c.moveTo(px, py + dy * k); c.lineTo(px, py); c.lineTo(px + dx * k, py); }
    c.stroke();
    const label = known ? f.person.name : 'Unknown';
    const tw = c.measureText(label).width, pad = fs * 0.7, lh = fs * 1.9;
    c.fillStyle = known ? '#fff' : 'rgba(20,20,22,.78)';
    const lx = x, ly = y + bh + fs * 0.5;
    c.beginPath(); c.roundRect(lx, ly, tw + pad * 2, lh, lh / 2); c.fill();
    c.fillStyle = known ? '#0a0a0b' : '#f2f2f3';
    c.fillText(label, lx + pad, ly + lh / 2 + 1);
  }
}

// ---------- sightings, greetings ----------
const streak = {}, lastTouch = new Map(), lastLog = new Map();
let unknownStreak = 0, lastUnknownSay = 0;

export const announce = (text) => window.dispatchEvent(new CustomEvent('jarvis:announce', { detail: { text } }));

function handle(faces) {
  const now = Date.now();
  const seen = new Set();
  for (const f of faces) {
    if (!f.person) continue;
    const p = f.person;
    seen.add(p.id);
    const prev = p.last || 0;
    streak[p.id] = (streak[p.id] || 0) + 1;
    if (now - (lastTouch.get(p.id) || 0) > 30000) { lastTouch.set(p.id, now); p.last = now; S.update(() => {}, { silent: true }); }
    if (now - (lastLog.get(p.id) || 0) > LOG_MS) { lastLog.set(p.id, now); logSighting(p); }
    if (streak[p.id] === 2) maybeGreet(p, now, prev);
  }
  for (const id of Object.keys(streak)) if (!seen.has(id)) streak[id] = 0;
  const unk = faces.some((f) => !f.person);
  unknownStreak = unk ? unknownStreak + 1 : 0;
  if (unknownStreak === 4 && S.get().settings.visionUnknown && Date.now() - lastUnknownSay > 90000 && !awaitingName()) {
    lastUnknownSay = Date.now();
    expectName();
    announce("I can see someone I don't recognise. Tell me their name and I'll remember them.");
  }
}

function logSighting(p) {
  S.update((s) => { s.faceLog.push({ pid: p.id, name: p.name, t: Date.now() }); if (s.faceLog.length > 300) s.faceLog.splice(0, s.faceLog.length - 300); });
}

const first = (n) => n.split(' ')[0];
function ago(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} minutes`;
  const hrs = Math.round(m / 60);
  if (hrs < 36) return `${hrs} hours`;
  return `${Math.round(hrs / 24)} days`;
}

function greetLine(p, prev, { force = false } = {}) {
  const now = Date.now();
  const away = prev ? now - prev : 0;
  const n = first(p.name);
  const s = S.get().settings;
  if (p.owner) {
    const firstToday = !p.greeted || ymd(new Date(p.greeted)) !== ymd();
    let line = `${greeting()}, ${n}.`;
    if (!force && firstToday && s.visionBrief) line += ' ' + A.briefing();
    else if (away > 6 * 3600e3) line += ` Welcome back.`;
    return line;
  }
  let line = pick([`Hello ${n}.`, `Good to see you, ${n}.`, `${n}! Welcome.`]);
  if (away > 24 * 3600e3) line += ` It's been ${ago(away)}.`;
  const fact = p.facts && p.facts.length ? pick(p.facts) : null;
  if (fact && Math.random() < 0.5) line += ` I have a note here: ${fact.text}.`;
  return line;
}

function maybeGreet(p, now, prev) {
  if (now - (p.greeted || 0) < GREET_MS) return;
  if (S.get().settings.visionGreet) announce(greetLine(p, prev));
  S.update(() => { p.greeted = now; p.seen = (p.seen || 0) + 1; }, { silent: true });
}

// ---------- asking for a name ----------
let nameUntil = 0;
export const expectName = (ms = 30000) => { nameUntil = Date.now() + ms; arm(ms); };
export const awaitingName = () => Date.now() < nameUntil;
export const clearExpect = () => { nameUntil = 0; };

// ---------- helpers for commands ----------
async function ensureLooking(ms = 5000) {
  if (!cam.on && !(await startCamera())) return null;
  if (!(await whenReady())) return null;
  const t0 = Date.now();
  let faces = [];
  while (Date.now() - t0 < ms) {
    faces = classify(await detectOnce());
    if (faces.length) break;
    await sleep(250);
  }
  cam.faces = faces; draw(); emit();
  return faces;
}

const names = (list) => list.length <= 1 ? (list[0] || '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
const uniq = (arr) => [...new Map(arr.map((p) => [p.id, p])).values()];

export async function greetFriend() {
  const faces = await ensureLooking(6000);
  if (!faces) return cam.error || "I can't open the camera.";
  if (!faces.length) return "I can't see anyone yet. Step in front of the camera and ask me again.";
  const known = uniq(faces.filter((f) => f.person).map((f) => f.person));
  const unknown = faces.filter((f) => !f.person).length;
  const parts = [];
  for (const p of known) {
    parts.push(greetLine(p, p.last, { force: true }));
    S.update(() => { p.greeted = Date.now(); p.last = Date.now(); p.seen = (p.seen || 0) + 1; }, { silent: true });
    logSighting(p);
  }
  if (unknown) {
    expectName();
    parts.push(unknown === 1 && !known.length ? "Hello there. I'm Jarvis. I don't think we've met. What's your name?"
      : `I can also see ${unknown === 1 ? 'someone' : unknown + ' people'} I haven't met. Tell me ${unknown === 1 ? 'their' : 'a'} name and I'll remember them.`);
  }
  return parts.join(' ');
}

export async function whoIsHere() {
  const faces = await ensureLooking(4000);
  if (!faces) return cam.error || "I can't open the camera.";
  if (!faces.length) return "I don't see anyone in frame.";
  const known = uniq(faces.filter((f) => f.person).map((f) => f.person)).map((p) => p.name);
  const unknown = faces.filter((f) => !f.person).length;
  if (unknown) expectName();
  const bits = [];
  if (known.length) bits.push(names(known));
  if (unknown) bits.push(`${unknown === 1 ? 'one person' : unknown + ' people'} I don't recognise`);
  return `I can see ${names(bits)}.` + (unknown ? ' If you tell me a name, I will remember them.' : '');
}

function cropThumb(b) {
  const m = Math.max(b.w, b.h) * 0.35, side = Math.max(b.w, b.h) + m * 2;
  const sx = Math.max(0, b.x + b.w / 2 - side / 2), sy = Math.max(0, b.y + b.h / 2 - side / 2);
  const c = document.createElement('canvas'); c.width = c.height = 96;
  c.getContext('2d').drawImage(video, sx, sy, Math.min(side, video.videoWidth - sx), Math.min(side, video.videoHeight - sy), 0, 0, 96, 96);
  return c.toDataURL('image/jpeg', 0.72);
}

const area = (f) => f.box.w * f.box.h;
const round = (d) => d.map((v) => Math.round(v * 1e4) / 1e4);

/** Learn the largest face in view (preferring an unknown one) under a name. */
export async function enroll(name, { self = false } = {}) {
  name = (name || '').trim().replace(/\s+/g, ' ');
  if (!name) { expectName(); return 'What should I call them?'; }
  if (!cam.on && !(await startCamera())) return cam.error || "I can't open the camera.";
  if (!(await whenReady())) return cam.error || 'The face models are still loading. Try again in a moment.';
  const descs = []; let thumb = null, matched = null;
  for (let i = 0; i < 10 && descs.length < 4; i++) {
    const cl = classify(await detectOnce());
    const unknown = cl.filter((f) => !f.person);
    const pool = (unknown.length ? unknown : cl).slice().sort((a, b) => area(b) - area(a));
    if (!pool.length) { await sleep(250); continue; }
    const f = pool[0];
    if (f.person) matched = f.person;
    descs.push(round(f.desc));
    if (!thumb && !f.person) thumb = cropThumb(f.box);
    await sleep(180);
  }
  clearExpect();
  if (!descs.length) return "I can't see a face right now. Look at the camera and try again.";
  const s = S.get();
  let p = s.people.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!p && matched) return `I already know that face as ${matched.name}. Say "forget ${first(matched.name)}" first if I've got it wrong.`;
  const known = !!p;
  S.update((st) => {
    if (!p) {
      p = { id: uid(), name: titleCase(name), owner: false, facts: [], descriptors: [], thumb: thumb || '', first: Date.now(), last: Date.now(), seen: 1, greeted: Date.now() };
      st.people.push(p);
    }
    p.descriptors = [...p.descriptors, ...descs].slice(-MAX_DESC);
    if (thumb && !p.thumb) p.thumb = thumb;
    const isMe = (st.profile.name && st.profile.name.toLowerCase() === first(name).toLowerCase()) || (self && !st.profile.name);
    if (isMe && !st.people.some((x) => x.owner && x.id !== p.id)) p.owner = true;
    if (p.owner && !st.profile.name) st.profile.name = first(p.name);
  });
  const n = first(p.name);
  if (known) return `Updated what I know of ${n}'s face. I'll recognise them even better now.`;
  return p.owner ? `Pleasure, ${n}. I'll recognise you from now on.`
    : `Nice to meet you, ${n}. I'll remember your face. Tell me anything you'd like me to remember about ${n === name ? 'them' : n}.`;
}

const titleCase = (n) => n.replace(/\b[a-z]/g, (c) => c.toUpperCase());

export function findPerson(q) { return bestMatch(q, S.get().people, (p) => p.name); }

export function addFact(name, text) {
  const p = findPerson(name);
  if (!p) return null;
  S.update(() => { p.facts.push({ t: Date.now(), text: text.trim() }); });
  return `Noted. I'll remember that about ${first(p.name)}.`;
}

export function forget(name) {
  const p = findPerson(name);
  if (!p) return `I don't know anyone called ${name}.`;
  S.update((s) => { s.people = s.people.filter((x) => x.id !== p.id); s.faceLog = s.faceLog.filter((x) => x.pid !== p.id); });
  return `Done. I've forgotten ${p.name}'s face and everything I knew about them.`;
}
export function forgetAll() {
  const n = S.get().people.length;
  S.update((s) => { s.people = []; s.faceLog = []; });
  return n ? `Forgotten. I've deleted ${n === 1 ? 'the 1 face' : 'all ' + n + ' faces'} I knew.` : "I don't know any faces yet.";
}

export function peopleReport() {
  const ps = S.get().people;
  if (!ps.length) return 'I don\'t know anyone yet. Open the camera and say "this is" and a name, and I\'ll remember them.';
  return `I know ${ps.length === 1 ? '1 person' : ps.length + ' people'}: ${names(ps.map((p) => p.name))}.`;
}

export function whoCameReport(day = 'today') {
  const d = day === 'yesterday' ? ymd(new Date(Date.now() - 864e5)) : ymd();
  const log = S.get().faceLog.filter((l) => ymd(new Date(l.t)) === d);
  if (!log.length) return `Nobody I know has been seen ${day === 'yesterday' ? 'yesterday' : 'today'}.`;
  const by = new Map();
  for (const l of log) by.set(l.name, new Date(l.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  return `${day === 'yesterday' ? 'Yesterday' : 'Today'} I saw ${names([...by].map(([n, t]) => `${n} at ${t}`))}.`;
}

// ---------- for Claude ----------
/** A small JPEG of what the camera sees right now (base64, no prefix), or null. */
export function frameBase64(maxW = 768) {
  if (!cam.on || video.readyState < 2 || !video.videoWidth) return null;
  const k = Math.min(1, maxW / video.videoWidth);
  const c = document.createElement('canvas'); c.width = Math.round(video.videoWidth * k); c.height = Math.round(video.videoHeight * k);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8).split(',')[1];
}
/** Who the on-device recogniser sees. Claude never identifies faces itself; it gets this list instead. */
export function faceSummary() {
  if (!cam.on) return 'The camera is off.';
  const known = uniq(cam.faces.filter((f) => f.person).map((f) => f.person));
  const unknown = cam.faces.filter((f) => !f.person).length;
  if (!cam.faces.length) return 'No faces are in view.';
  return `On-device face recogniser: ${known.length ? 'recognised ' + names(known.map((p) => p.name)) : 'nobody recognised'}${unknown ? `; ${unknown} unrecognised face${unknown > 1 ? 's' : ''}` : ''}.`;
}
export async function prepareLook() {
  const faces = await ensureLooking(3000);
  return faces ? true : false;
}
