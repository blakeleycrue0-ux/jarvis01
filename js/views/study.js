import { h, today, addDays, fmtDate, sum, uid, pad } from '../util.js';
import { num, dots, countDots } from '../dots.js';
import * as S from '../store.js';
import { startFocus } from '../brain.js';
import { card, btn, iconBtn, bars, meter, empty, modal, field, input, select, confirmBox } from '../ui.js';
import { icon } from '../icons.js';
import { daysToGo } from './shared.js';

export function render() {
  const s = S.get();
  const exams = [...s.exams].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = exams.filter((e) => e.date >= today());
  const past = exams.filter((e) => e.date < today());
  return h('div', { class: 'grid' },
    h('div', { class: 'span-8 stack' },
      card('Exams', { sub: `${upcoming.length} upcoming`, action: btn('Add exam', () => examModal(), 'primary', 'plus') },
        upcoming.length ? h('div', { class: 'exam-list' }, upcoming.map(examCard)) : empty('No exams on the calendar.', h('p', { class: 'hint' }, 'Say “Jarvis, I have a chemistry exam on 12 January.”'))),
      past.length ? card('Past', { sub: 'Finished' }, h('div', { class: 'rows' }, past.slice(-5).reverse().map((e) => h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, e.subject), h('span', { class: 'row-s' }, fmtDate(e.date, { year: true }))), iconBtn('trash', 'Delete', () => S.update((st) => { st.exams = st.exams.filter((x) => x.id !== e.id); }), 'ghost sm'))))) : null),
    h('div', { class: 'span-4 stack' }, focusCard(s), weekCard(s)));
}

function examCard(e) {
  const n = daysToGo(e.date);
  const done = e.topics.filter((t) => t.done).length;
  const pct = e.topics.length ? (done / e.topics.length) * 100 : 0;
  const topicInp = h('input', { class: 'in quick', placeholder: 'Add a topic to revise…', 'data-key': 'topic-' + e.id });
  return h('article', { class: `exam-card ${n <= 3 ? 'soon' : ''}` },
    h('div', { class: 'exam-big' }, num(n, { anim: true }), h('span', null, n === 1 ? 'day' : 'days')),
    h('div', { class: 'exam-body' },
      h('header', null,
        h('div', null, h('h4', null, e.subject), h('p', { class: 'row-s' }, [fmtDate(e.date, { year: true }), e.time, e.location].filter(Boolean).join('  ·  '))),
        h('div', { class: 'row-actions' }, iconBtn('edit', 'Edit', () => examModal(e), 'ghost sm'), iconBtn('trash', 'Delete', () => confirmBox(`Remove the ${e.subject} exam?`, () => S.update((s) => { s.exams = s.exams.filter((x) => x.id !== e.id); })), 'ghost sm'))),
      e.topics.length ? h('div', { class: 'topic-prog' }, meter(pct), h('span', { class: 'row-s' }, `${done}/${e.topics.length} topics`)) : null,
      h('div', { class: 'topics' }, e.topics.map((t) => h('div', { class: `row topic ${t.done ? 'done' : ''}` },
        h('button', { class: `check ${t.done ? 'on' : ''}`, 'aria-label': 'Toggle topic', onclick: () => S.update(() => { t.done = !t.done; }) }, icon('check', 14)),
        h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, t.t)),
        iconBtn('x', 'Remove topic', () => S.update(() => { e.topics = e.topics.filter((x) => x.id !== t.id); }), 'ghost sm')))),
      h('form', { class: 'quick-add', onsubmit: (ev) => { ev.preventDefault(); const v = topicInp.value.trim(); if (v) S.update(() => { e.topics.push({ id: uid(), t: v, done: false }); }); } }, icon('plus', 16), topicInp)));
}

// ---------- focus timer ----------
function focusCard(s) {
  const active = s.timers.find((t) => t.kind === 'focus');
  const subjects = [...new Set(S.upcomingExams().map((e) => e.subject))];
  if (active) {
    const time = h('div', { class: 'focus-time' });
    const total = active.minutes * 60000;
    const ring = h('div', { class: 'focus-bar' }, h('i'));
    const tick = () => {
      if (!time.isConnected && time.dataset.r) return clearInterval(iv);
      time.dataset.r = 1;
      const left = Math.max(0, active.end - Date.now());
      const sec = Math.ceil(left / 1000);
      const tt = `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
      if (time.dataset.t !== tt) { time.dataset.t = tt; time.setAttribute('aria-label', tt); time.replaceChildren(dots(tt)); }
      ring.firstChild.style.width = (100 - (left / total) * 100) + '%';
    };
    const iv = setInterval(tick, 250); tick();
    return card('Focus session', { sub: active.subject || 'Deep work' }, time, ring,
      h('div', { class: 'btn-row' }, btn('Stop & log', () => {
        const mins = Math.max(1, Math.round((Date.now() - (active.end - total)) / 60000));
        S.update((st) => { st.timers = st.timers.filter((t) => t.id !== active.id); st.studyLog.push({ id: uid(), date: today(), minutes: mins, subject: active.subject || '' }); });
      }), btn('Discard', () => S.update((st) => { st.timers = st.timers.filter((t) => t.id !== active.id); }), 'ghost')));
  }
  const subj = input({ list: 'subj', placeholder: 'Subject (optional)', 'data-key': 'focus-subj' });
  const dl = h('datalist', { id: 'subj' }, subjects.map((x) => h('option', { value: x })));
  return card('Focus session', { sub: 'Pomodoro-style, logged for you' },
    field('Subject', subj), dl,
    h('div', { class: 'btn-row wrap' }, [25, 45, 60, 90].map((m) => btn(`${m} min`, () => startFocus(m, subj.value.trim()), m === 25 ? 'primary' : '', 'play'))));
}

function weekCard(s) {
  const wkStart = addDays(today(), -((new Date().getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => sum(s.studyLog.filter((l) => l.date === addDays(wkStart, i)), (l) => l.minutes));
  const total = sum(week);
  const bySub = {};
  s.studyLog.filter((l) => l.date >= wkStart).forEach((l) => { const k = l.subject || 'General'; bySub[k] = (bySub[k] || 0) + l.minutes; });
  return card('This week', { sub: total ? `${Math.floor(total / 60)}h ${total % 60}m studied` : 'No sessions yet' },
    bars(week, ['M', 'T', 'W', 'T', 'F', 'S', 'S'], { height: 90, highlight: (new Date().getDay() + 6) % 7, fmt: (v) => v + ' min' }),
    Object.keys(bySub).length ? h('div', { class: 'rows compact' }, Object.entries(bySub).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, k)), h('span', { class: 'row-s' }, `${v} min`)))) : null);
}

// ---------- modal ----------
function examModal(e) {
  const subject = input({ value: e?.subject || '', placeholder: 'e.g. Chemistry' });
  const date = input({ type: 'date', value: e?.date || addDays(today(), 14) });
  const time = input({ type: 'time', value: e?.time || '' });
  const loc = input({ value: e?.location || '', placeholder: 'Room / hall' });
  modal({
    title: e ? 'Edit exam' : 'Add exam',
    body: h('div', { class: 'form two' }, field('Subject', subject), field('Date', date), field('Time', time), field('Location', loc)),
    actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onclick: () => {
      if (!subject.value.trim() || !date.value) return false;
      S.update((s) => {
        if (e) Object.assign(e, { subject: subject.value.trim(), date: date.value, time: time.value, location: loc.value.trim() });
        else s.exams.push({ id: uid(), subject: subject.value.trim(), date: date.value, time: time.value, location: loc.value.trim(), topics: [] });
      });
    } }],
  });
}
