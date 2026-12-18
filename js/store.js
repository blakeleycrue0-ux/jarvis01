// Single source of truth. Everything lives in localStorage on this device.
import { today } from './util.js';

const KEY = 'jarvis.state.v1';

export const CATEGORIES = ['Groceries', 'Eating out', 'Transport', 'Bills & rent', 'Fun', 'Shopping', 'Health', 'Study', 'Other'];
export const INCOME_CATEGORIES = ['Job', 'Allowance', 'Gift', 'Other'];
export const MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];

const LOCALE = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
const REGION = (LOCALE.split('-')[1] || 'US').toUpperCase();
const GUESS_LANG = /^en-/i.test(LOCALE) ? LOCALE : 'en-US';
const GUESS_CUR = REGION === 'GB' ? '£' : ['IE', 'DE', 'FR', 'ES', 'IT', 'NL', 'PT', 'BE', 'AT', 'FI', 'GR'].includes(REGION) ? '€' : '$';

export const defaults = () => ({
  v: 1,
  profile: { name: '', currency: GUESS_CUR, startingBalance: 0, monthlyBudget: 0, goalName: '', goalTarget: 0, onboarded: false, city: '', geo: null },
  transactions: [],   // { id, date, amount (always positive), type:'expense'|'income', category, note }
  budgets: {},        // category -> monthly limit
  tasks: [],          // { id, title, due, priority:0|1|2, done, doneAt, created }
  exams: [],          // { id, subject, date, time, location, topics:[{id,t,done}] }
  studyLog: [],       // { id, date, minutes, subject }
  recipes: [],        // { id, name, time, servings, tags:[], ingredients:[], steps:[], fav }
  mealPlan: {},       // 'YYYY-MM-DD' -> recipeId
  groceries: [],      // { id, text, done }
  habits: [],         // { id, name, log:{ 'YYYY-MM-DD': true } }
  notes: [],          // { id, title, body, updated }
  timers: [],         // { id, label, end }
  chat: [],           // { role:'user'|'jarvis', text, t }
  people: [],         // { id, name, owner, facts:[{t,text}], descriptors:[[128 numbers]], thumb, first, last, seen, greeted } (face data never leaves this device)
  faceLog: [],        // { pid, name, t } who was seen when
  settings: {
    apiKey: '', model: MODELS[0],
    wake: true, speak: 'voice', // 'voice' = speak replies to spoken commands, 'always', 'never'
    voice: '', rate: 1.02, pitch: 0.92, lang: GUESS_LANG, autoListen: true, cameraOn: false, units: REGION === 'US' ? 'f' : 'c',
    voiceProvider: 'browser', elevenKey: '', elevenVoice: 'JBFqnCBsd6RMkjVDRZzb', elevenModel: 'eleven_flash_v2_5',
    sideHidden: false, visionGreet: true, visionUnknown: false, visionBrief: true,
  },
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const saved = JSON.parse(raw);
    const d = defaults();
    return {
      ...d, ...saved,
      profile: { ...d.profile, ...saved.profile },
      settings: { ...d.settings, ...saved.settings },
    };
  } catch (e) {
    console.warn('Could not read saved data, starting fresh', e);
    return defaults();
  }
}

let state = load();
const subs = new Set();
let saveTimer;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Save failed', e); }
  }, 120);
}
window.addEventListener('beforeunload', () => {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ }
});

export const get = () => state;
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

/** Mutate state. Pass {silent:true} to save without re-rendering (e.g. while typing in notes). */
export function update(fn, { silent = false } = {}) {
  fn(state);
  persist();
  if (!silent) subs.forEach((f) => f(state));
}

export function replaceAll(next) {
  const d = defaults();
  state = {
    ...d, ...next,
    profile: { ...d.profile, ...(next.profile || {}) },
    settings: { ...d.settings, ...(next.settings || {}) },
  };
  persist();
  subs.forEach((f) => f(state));
}

export function reset() { replaceAll(defaults()); }

// ---------- derived helpers ----------
export const sym = () => state.profile.currency || '$';

export function money(n, { sign = false, decimals } = {}) {
  const abs = Math.abs(n);
  const dec = decimals ?? (abs >= 1000 && Number.isInteger(abs) ? 0 : 2);
  const body = abs.toLocaleString(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const s = n < 0 ? '−' : sign && n > 0 ? '+' : '';
  return `${s}${sym()}${body}`;
}

export const signed = (t) => (t.type === 'income' ? 1 : -1) * t.amount;
export const balance = () => state.profile.startingBalance + state.transactions.reduce((a, t) => a + signed(t), 0);

export function monthTx(ym = today().slice(0, 7)) {
  return state.transactions.filter((t) => t.date.startsWith(ym));
}

export function monthSummary(ym) {
  const tx = monthTx(ym);
  const income = tx.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const spent = tx.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const byCat = {};
  tx.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
  return { income, spent, net: income - spent, byCat };
}

export const openTasks = () => state.tasks.filter((t) => !t.done);
export const upcomingExams = () => state.exams.filter((e) => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
