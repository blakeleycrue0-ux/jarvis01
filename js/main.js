import { h, $, $$, today, fmtDate, pad, uid } from './util.js';
import * as S from './store.js';
import { icon } from './icons.js';
import { voice, toggleListening, startListening, speak, chime } from './voice.js';
import { ask } from './brain.js';
import { modal, field, input, toast, btn } from './ui.js';
import { loadSample } from './sample.js';
import { mountIsland, say } from './island.js';
import * as dashboard from './views/dashboard.js';
import * as money from './views/money.js';
import * as study from './views/study.js';
import * as recipes from './views/recipes.js';
import * as tasks from './views/tasks.js';
import * as calendar from './views/calendar.js';
import * as habits from './views/habits.js';
import * as notes from './views/notes.js';
import * as jarvis from './views/jarvis.js';
import * as vision from './views/vision.js';
import { startCamera, resumeCamera, cam as camState, onChange as onCam } from './vision.js';
import * as settings from './views/settings.js';

const PAGES = [
  ['dashboard', 'Dashboard', 'home', dashboard],
  ['money', 'Money', 'wallet', money],
  ['study', 'Study', 'study', study],
  ['recipes', 'Kitchen', 'recipes', recipes],
  ['tasks', 'Tasks', 'tasks', tasks],
  ['calendar', 'Calendar', 'calendar', calendar],
  ['habits', 'Habits', 'habits', habits],
  ['notes', 'Notes', 'notes', notes],
  ['vision', 'Vision', 'camera', vision],
  ['jarvis', 'Jarvis', 'jarvis', jarvis],
];
const ALL = [...PAGES, ['settings', 'Settings', 'settings', settings]];

// ---------- shell ----------
const app = $('#app');
const view = h('div', { id: 'view', tabindex: -1 });
const titleEl = h('h2', { class: 'page-title' });
const dateEl = h('span', { class: 'page-date' });
const timersEl = h('div', { class: 'timers' });
const navLinks = ALL.map(([id, label, ic]) => h('a', { class: 'nav-item', href: `#/${id}`, 'data-page': id, title: label }, icon(ic, 18), h('span', null, label)));

const side = h('aside', { class: 'side' },
  h('div', { class: 'brand-row' },
    h('a', { class: 'brand', href: '#/dashboard', 'aria-label': 'Jarvis home' }, h('span', { class: 'mark' }), h('span', { class: 'word' }, 'JARVIS')),
    h('button', { class: 'side-collapse', type: 'button', title: 'Hide sidebar (Alt+B)', 'aria-label': 'Hide sidebar', onclick: () => setSide(true) }, icon('panel', 17))),
  h('nav', { class: 'nav', 'aria-label': 'Main' }, navLinks.slice(0, PAGES.length)),
  h('div', { class: 'side-foot' }, navLinks[PAGES.length]));

const sideOpen = h('button', { class: 'side-open', type: 'button', title: 'Show sidebar (Alt+B)', 'aria-label': 'Show sidebar', onclick: () => setSide(false) }, icon('panel', 17));
const camChip = h('button', { class: 'cam-chip', type: 'button', hidden: true, title: 'Camera is on. Click to open Vision.', onclick: () => { location.hash = '#/vision'; } }, h('i'), 'Camera');
onCam(() => { camChip.hidden = !camState.on; });
const top = h('header', { class: 'top' }, h('div', { class: 'top-l' }, sideOpen, titleEl, dateEl), h('div', { class: 'top-r' }, camChip, timersEl));

// ---------- sidebar (can be hidden; remembered) ----------
function setSide(hidden) { S.update((s) => { s.settings.sideHidden = !!hidden; }); }
window.addEventListener('jarvis:sidebar', (e) => { const show = e.detail && e.detail.show; setSide(show === null || show === undefined ? !S.get().settings.sideHidden : !show); });

// ---------- dock (global command bar) ----------
const dockIn = h('input', { class: 'dock-in', placeholder: 'Ask Jarvis…  (press / to focus)', autocomplete: 'off', 'aria-label': 'Command Jarvis', 'data-key': 'dock' });
const dockMic = h('button', { class: 'dock-mic', type: 'button', 'aria-label': 'Toggle microphone', onclick: () => toggleListening() }, icon('mic', 18));
const dock = h('form', { class: 'dock', onsubmit: (e) => { e.preventDefault(); const v = dockIn.value; dockIn.value = ''; if (v.trim()) ask(v, 'text'); } },
  dockMic, dockIn, h('button', { class: 'dock-send', type: 'submit', 'aria-label': 'Send' }, icon('send', 16)));
const dockWrap = h('div', { class: 'dock-wrap' }, dock);

app.append(side, h('main', { class: 'main' }, top, view), dockWrap);
mountIsland(document.body);

voice.setHandler((cmd, src) => ask(cmd, src));
voice.on(() => {
  const st = voice.state;
  dockWrap.dataset.state = st;
  dockIn.placeholder = st === 'standby' ? 'Say “Jarvis…” or type a command' : st === 'listening' ? 'Listening…' : 'Ask Jarvis…  (press / to focus)';
});

// ---------- routing ----------
function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0].split('/').filter(Boolean);
  const page = ALL.some((p) => p[0] === parts[0]) ? parts[0] : 'dashboard';
  return { page, args: parts.slice(1) };
}

let lastPage = null, raf = 0;
function render(forceEnter = false) {
  const { page, args } = route();
  const entry = ALL.find((p) => p[0] === page);
  const entering = forceEnter || page !== lastPage;
  const act = document.activeElement;
  const key = act && act.dataset && act.dataset.key;
  const caret = key && act.selectionStart != null ? [act.selectionStart, act.selectionEnd] : null;
  const scroll = view.scrollTop || document.scrollingElement.scrollTop;

  view.className = `view ${entering ? 'enter' : ''}`;
  let el;
  try { el = entry[3].render({ args }); } catch (e) { console.error(e); el = h('div', { class: 'card' }, h('p', null, 'Something broke rendering this page: ' + e.message)); }
  view.replaceChildren(el);
  document.body.dataset.page = page;
  document.body.classList.toggle('side-off', !!S.get().settings.sideHidden);
  if (page === 'vision' && entering) startCamera();
  titleEl.textContent = entry[1];
  dateEl.textContent = fmtDate(today(), { year: true });
  navLinks.forEach((a) => a.classList.toggle('on', a.dataset.page === page));
  document.title = `${entry[1]} · Jarvis`;

  if (entering) { window.scrollTo(0, 0); } else { document.scrollingElement.scrollTop = scroll; }
  if (key) {
    const n = view.querySelector(`[data-key="${key}"]`) || dock.querySelector(`[data-key="${key}"]`);
    if (n && n !== act) { n.focus(); if (caret && n.setSelectionRange) try { n.setSelectionRange(...caret); } catch { /* not text */ } }
  }
  lastPage = page;
  requestAnimationFrame(fitDash);
  setTimeout(fitDash, 450);
}

// On roomy screens the dashboard fills the viewport exactly; hide whatever rows don't fit so nothing is cut mid-row.
const FIT = matchMedia('(min-width: 1181px) and (min-height: 860px)');
function fitDash() {
  const cards = $$('.dash > .card');
  cards.forEach((c) => $$('[data-hid]', c).forEach((e) => { e.removeAttribute('hidden'); e.removeAttribute('data-hid'); }));
  if (!FIT.matches || route().page !== 'dashboard') return;
  cards.forEach((c) => {
    const items = $$('.row, .exam, .cat', c);
    const soft = $$('.week, .spark', c); // decorative extras go first
    let i = items.length;
    while (c.scrollHeight > c.clientHeight + 1) {
      const el = soft.find((x) => !x.hasAttribute('hidden')) || (i > 1 ? items[--i] : null);
      if (!el) break;
      el.setAttribute('hidden', ''); el.setAttribute('data-hid', '1');
    }
  });
}
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fitDash, 120); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitDash());

const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => render(false)); };
S.subscribe(schedule);
window.addEventListener('hashchange', () => render(true));

// ---------- timers ----------
function tickTimers() {
  const now = Date.now();
  const timers = S.get().timers;
  const finished = timers.filter((t) => t.end <= now);
  if (finished.length) {
    S.update((s) => { s.timers = s.timers.filter((t) => t.end > now); });
    finished.forEach((t) => {
      chime('done');
      const focus = t.kind === 'focus';
      if (focus) S.update((s) => s.studyLog.push({ id: uid(), date: today(), minutes: t.minutes, subject: t.subject || '' }));
      const msg = focus ? `Focus session complete. ${t.minutes} minutes logged.` : `Timer finished${t.label ? ': ' + t.label : ''}.`;
      toast(msg);
      say(msg, 9000);
      if (S.get().settings.speak !== 'never') speak(msg);
      if ('Notification' in window && Notification.permission === 'granted') new Notification('Jarvis', { body: msg });
    });
  }
  const live = S.get().timers;
  const sig = live.map((t) => t.id).join();
  if (timersEl.dataset.sig !== sig) {
    timersEl.dataset.sig = sig;
    timersEl.replaceChildren(...live.map((t) => h('a', { class: 'timer-chip', href: t.kind === 'focus' ? '#/study' : null, 'data-id': t.id, title: t.label || 'Timer' }, icon('clock', 13), h('b', null), t.label ? h('span', null, t.label) : null)));
  }
  live.forEach((t) => {
    const b = timersEl.querySelector(`[data-id="${t.id}"] b`);
    if (b) { const sec = Math.max(0, Math.ceil((t.end - now) / 1000)); b.textContent = sec >= 3600 ? `${Math.floor(sec / 3600)}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}` : `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`; }
  });
}
setInterval(tickTimers, 1000);

// ---------- keyboard ----------
document.addEventListener('keydown', (e) => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); dockIn.focus(); }
  else if (e.altKey && e.key.toLowerCase() === 'm') { e.preventDefault(); toggleListening(); }
  else if (e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); setSide(!S.get().settings.sideHidden); }
  else if (e.key === 'Escape' && document.activeElement === dockIn) dockIn.blur();
});

// ---------- onboarding ----------
function onboard() {
  const name = input({ placeholder: 'Your first name' });
  const cur = input({ value: S.get().profile.currency || '$', maxlength: 3, style: { maxWidth: '90px' } });
  const bal = input({ type: 'number', step: '0.01', placeholder: '0.00' });
  const finish = (demo) => {
    S.update((s) => {
      s.profile.name = name.value.trim() || s.profile.name;
      s.profile.currency = cur.value.trim() || '$';
      s.profile.startingBalance = parseFloat(bal.value) || 0;
      s.profile.onboarded = true;
    });
    if (demo) loadSample();
    askMic();
  };
  modal({
    title: 'Welcome. I’m Jarvis.',
    wide: true,
    onClose: () => { if (!S.get().profile.onboarded) S.update((s) => { s.profile.onboarded = true; }); },
    body: h('div', { class: 'welcome' },
      h('p', { class: 'muted' }, 'Your money, studies, kitchen, tasks, habits and notes in one place, and one voice to run it. Everything stays on this device.'),
      h('div', { class: 'form two' }, field('What should I call you?', name), field('Currency', cur), field('Current balance (optional)', bal)),
      h('p', { class: 'hint' }, 'Tip: tap the microphone, then say “Jarvis, I spent twelve on lunch.” Voice works best in Google Chrome. When you press a button below, your browser will ask to use the microphone. Choose Allow so I can hear you say “Jarvis”. (Chrome sends the audio to Google to turn it into text.)')),
    actions: [
      { label: 'Explore with demo data', onclick: () => finish(true) },
      { label: 'Start fresh', cls: 'primary', onclick: () => finish(false) },
    ],
  });
}

// ---------- install prompt & storage ----------
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__installEvt = e; if (route().page === 'settings') schedule(); });
window.addEventListener('appinstalled', () => { window.__installEvt = null; toast('Jarvis installed'); });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- boot ----------
render(true);
tickTimers();
if (!S.get().profile.onboarded) setTimeout(onboard, 400);
// Ask for the microphone: on boot if enabled, and otherwise on the very first tap/key
// (browsers show their permission prompt when listening starts).
function askMic() {
  if (!voice.supported) return;
  try { localStorage.setItem('jarvis.micAsked', '1'); } catch { /* private mode */ }
  if (!voice.listening) startListening();
}
const micAsked = (() => { try { return localStorage.getItem('jarvis.micAsked') === '1'; } catch { return true; } })();
if (S.get().profile.onboarded) {
  if (S.get().settings.autoListen && voice.supported) setTimeout(askMic, 800);
  setTimeout(resumeCamera, 1200);
  if (!micAsked) {
    const once = () => { removeEventListener('pointerdown', once, true); removeEventListener('keydown', once, true); askMic(); };
    addEventListener('pointerdown', once, true); addEventListener('keydown', once, true);
  }
}
