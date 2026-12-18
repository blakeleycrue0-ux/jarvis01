import { h, today, addDays, greeting, WEEKDAYS, MONTHS, countUp, relDay, pad, fmtDate, sum } from '../util.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { card, linkBtn, sparkline, meter, empty, bars } from '../ui.js';
import { num, countDots, dots } from '../dots.js';
import { getWeather } from '../weather.js';
import { taskRow, addTaskForm, habitDots, groceryRow, daysToGo } from './shared.js';

export function render() {
  const s = S.get();
  return h('div', { class: 'grid dash' },
    hero(s), balanceCard(s),
    spendingCard(s), examsCard(s), tasksCard(s),
    habitsCard(s), kitchenCard(s), notesCard(s));
}

// ---------- hero ----------
const tile = (title, sub, value, unit, href) => h('a', { class: 'tile', href },
  h('h4', null, title), h('p', { class: 'sub' }, sub),
  h('div', { class: 'tile-v' }, num(value, { anim: true }), unit ? h('span', { class: 'unit' }, unit) : null));

function hero(s) {
  const clock = h('div', { class: 'clock' });
  const tick = () => {
    if (!clock.isConnected && clock.dataset.ready) return clearInterval(iv);
    const d = new Date();
    clock.dataset.ready = 1;
    const t = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (clock.dataset.t === t) return;
    clock.dataset.t = t; clock.setAttribute('aria-label', t);
    clock.replaceChildren(dots(t));
  };
  const iv = setInterval(tick, 1000); tick();

  const d = new Date();
  const dueToday = S.openTasks().filter((t) => t.due && t.due <= today()).length;
  const ex = S.upcomingExams()[0];
  const bits = [];
  if (dueToday) bits.push(`${dueToday} ${dueToday === 1 ? 'task' : 'tasks'} due`);
  if (ex) { const n = daysToGo(ex.date); bits.push(`${ex.subject} ${n === 0 ? 'exam today' : n === 1 ? 'exam tomorrow' : `exam in ${n} days`}`); }
  const dinner = s.recipes.find((r) => r.id === s.mealPlan[today()]);
  if (dinner) bits.push(`${dinner.name} tonight`);

  const wx = h('p', { class: 'weather' });
  if (s.profile.geo) {
    wx.textContent = s.profile.geo.label.split(',')[0];
    getWeather().then((w) => { if (w) wx.textContent = `${w.label.split(',')[0]}  ·  ${w.temp}${w.unit} ${w.text}  ·  H ${w.hi}°  L ${w.lo}°${w.rain >= 40 ? `  ·  ${w.rain}% rain` : ''}`; });
  } else wx.append(h('a', { href: '#/settings' }, 'Add your city for live weather'));

  const doneMin = sum(s.studyLog.filter((l) => l.date === today()), (l) => l.minutes);
  const nOpen = S.openTasks().length;
  const tiles = h('div', { class: 'tiles' },
    tile('Tasks', dueToday ? `${dueToday} due today` : 'all clear', nOpen, 'open', '#/tasks'),
    tile('Next exam', ex ? ex.subject : 'none scheduled', ex ? daysToGo(ex.date) : '-', ex ? 'days' : '', '#/study'),
    tile('Focus', 'studied today', doneMin, 'min', '#/study'));

  return h('section', { class: 'card hero span-7' },
    h('div', { class: 'hero-l' },
      h('p', { class: 'eyebrow' }, `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`),
      clock,
      h('h1', null, `${greeting()}${s.profile.name ? ', ' + s.profile.name : ''}.`),
      h('p', { class: 'brief' }, bits.length ? bits.join('  ·  ') : 'A clear board. Say “Jarvis” and tell me what to add.'), wx),
    tiles);
}

// ---------- money ----------
function balanceCard(s) {
  const bal = S.balance();
  const { income, spent, net } = S.monthSummary();
  // cumulative balance for the last 30 days
  const vals = [];
  let run = S.balance();
  const byDay = {};
  s.transactions.forEach((t) => { byDay[t.date] = (byDay[t.date] || 0) + S.signed(t); });
  for (let i = 0; i < 30; i++) { vals.unshift(run); run -= byDay[addDays(today(), -i)] || 0; }
  const big = h('div', { class: 'big dm-big', role: 'text' });
  requestAnimationFrame(() => countDots(big, bal, (n) => S.money(n)));
  const bud = s.profile.monthlyBudget;
  return card('Balance', { cls: 'span-5 balance', action: linkBtn('Money', '#/money') },
    big,
    h('p', { class: `delta ${net >= 0 ? 'pos' : 'neg'}` }, `${net >= 0 ? '▲' : '▼'} ${S.money(Math.abs(net))} this month`),
    sparkline(vals, { h: 64 }),
    h('div', { class: 'stats' },
      stat('Income', S.money(income)),
      stat('Spent', S.money(spent)),
      stat(bud ? 'Budget left' : 'Budget', bud ? S.money(bud - spent) : 'Not set')));
}
const stat = (k, v) => h('div', { class: 'stat' }, h('span', null, k), h('b', null, v));

function spendingCard(s) {
  const { byCat, spent } = S.monthSummary();
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return card('Spending', { cls: 'span-4', sub: 'This month', action: linkBtn('Details', '#/money') },
    cats.length ? h('div', { class: 'cats' }, cats.map(([c, v]) => {
      const lim = s.budgets[c];
      return h('div', { class: 'cat' },
        h('div', { class: 'cat-h' }, h('span', null, c), h('b', null, S.money(v), lim ? h('em', null, ` / ${S.money(lim, { decimals: 0 })}`) : null)),
        meter(lim ? (v / lim) * 100 : (v / spent) * 100, { warn: lim && v / lim > 0.8, over: lim && v > lim }));
    })) : empty('No spending logged yet.', h('p', { class: 'hint' }, 'Try: “Jarvis, I spent 12 on lunch.”')));
}

// ---------- study ----------
function examsCard(s) {
  const ex = S.upcomingExams().slice(0, 3);
  const wkStart = addDays(today(), -((new Date().getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => sum(s.studyLog.filter((l) => l.date === addDays(wkStart, i)), (l) => l.minutes));
  return card('Exams', { cls: 'span-4', action: linkBtn('Study', '#/study') },
    ex.length ? h('div', { class: 'exams' }, ex.map((e) => {
      const n = daysToGo(e.date);
      const done = e.topics.filter((t) => t.done).length;
      return h('div', { class: 'exam' },
        h('div', { class: 'exam-n' }, num(n, { anim: true }), h('span', null, n === 1 ? 'day' : 'days')),
        h('div', { class: 'exam-m' }, h('span', { class: 'row-t' }, e.subject), h('span', { class: 'row-s' }, `${fmtDate(e.date)}${e.time ? ' · ' + e.time : ''}`),
          e.topics.length ? meter((done / e.topics.length) * 100) : null));
    })) : empty('No exams scheduled.', h('p', { class: 'hint' }, 'Try: “I have a maths exam on Friday.”')),
    sum(week) ? h('div', { class: 'week' }, h('p', { class: 'sub' }, `Study this week · ${Math.round(sum(week) / 6) / 10} h`), bars(week, ['M', 'T', 'W', 'T', 'F', 'S', 'S'], { height: 44, highlight: (new Date().getDay() + 6) % 7, fmt: (v) => v + ' min' })) : null);
}

// ---------- tasks ----------
function tasksCard(s) {
  const open = S.openTasks().sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.priority - a.priority);
  const shown = open.slice(0, 5);
  return card('Tasks', { cls: 'span-4', sub: `${open.length} open`, action: linkBtn('All', '#/tasks') },
    shown.length ? h('div', { class: 'rows' }, shown.map((t) => taskRow(t))) : empty('Nothing open. Enjoy it.'),
    addTaskForm('dash-task'));
}

// ---------- habits ----------
function habitsCard(s) {
  return card('Habits', { cls: 'span-4', action: linkBtn('All', '#/habits') },
    s.habits.length ? h('div', { class: 'rows' }, s.habits.slice(0, 5).map((hb) =>
      h('div', { class: 'row habit' },
        h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, hb.name), h('span', { class: 'row-s' }, `${A.streak(hb)} day streak`)),
        habitDots(hb, 7)))) : empty('Track something small, daily.', h('p', { class: 'hint' }, 'Try: “Add habit workout.”')));
}

// ---------- kitchen ----------
function kitchenCard(s) {
  const dinner = s.recipes.find((r) => r.id === s.mealPlan[today()]);
  const tmr = s.recipes.find((r) => r.id === s.mealPlan[addDays(today(), 1)]);
  const items = s.groceries.filter((g) => !g.done);
  return card('Kitchen', { cls: 'span-4', action: linkBtn('Recipes', '#/recipes') },
    h('div', { class: 'tonight' },
      h('span', { class: 'eyebrow' }, 'Tonight'),
      dinner ? h('a', { class: 'tonight-t', href: `#/recipes/cook/${dinner.id}` }, dinner.name) : h('span', { class: 'tonight-t muted' }, 'Nothing planned'),
      dinner ? h('span', { class: 'row-s' }, [dinner.time, tmr ? `Tomorrow: ${tmr.name}` : ''].filter(Boolean).join('  ·  ')) : null),
    h('div', { class: 'sub-h' }, h('span', null, 'Shopping list'), h('span', { class: 'sub' }, `${items.length} to get`)),
    items.length ? h('div', { class: 'rows' }, s.groceries.slice(0, 3).map(groceryRow)) : h('p', { class: 'hint' }, 'Empty. “Jarvis, add eggs to the shopping list.”'));
}

// ---------- notes ----------
function notesCard(s) {
  const notes = s.notes.slice(0, 3);
  return card('Notes', { cls: 'span-4', action: linkBtn('All', '#/notes') },
    notes.length ? h('div', { class: 'rows' }, notes.map((n) => h('a', { class: 'row note-row', href: `#/notes/${n.id}` },
      h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, n.title || 'Untitled'), h('span', { class: 'row-s clamp' }, n.body.replace(/\s+/g, ' ').slice(0, 90)))))) : empty('Jot something down.', h('p', { class: 'hint' }, 'Try: “Take a note: renew passport.”')));
}
