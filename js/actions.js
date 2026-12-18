// Domain operations. The UI and Jarvis (voice, typed, or LLM tool calls) all go through here,
// so everything behaves identically. Every function returns plain text that can be spoken.

import * as S from './store.js';
import { uid, today, addDays, relDay, fmtDate, daysBetween, fromYmd, WEEKDAYS, sum } from './util.js';
import { bestMatch, guessCategory } from './nlu.js';

const st = () => S.get();
const m = S.money;
const list = (arr) => arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];

// ---------- money ----------
export function addTransaction({ amount, type = 'expense', category, note = '', date }) {
  amount = Math.abs(Number(amount));
  if (!amount || !isFinite(amount)) return 'I need an amount for that.';
  const cat = category || (type === 'income' ? 'Other' : guessCategory(note));
  S.update((s) => s.transactions.push({ id: uid(), date: date || today(), amount, type, category: cat, note }));
  const bal = S.balance();
  if (type === 'income') return `Logged ${m(amount)} income${note && note !== 'Income' ? ' from ' + note : ''}. Your balance is ${m(bal)}.`;
  const lim = st().budgets[cat];
  let extra = '';
  if (lim) {
    const spent = S.monthSummary().byCat[cat] || 0;
    extra = spent > lim ? ` That puts ${cat} over budget by ${m(spent - lim)}.` : ` ${m(lim - spent)} left in ${cat} this month.`;
  }
  const what = note || (cat !== 'Other' ? cat.toLowerCase() : '');
  return `Logged ${m(amount)}${what ? ' on ' + what : ''}. Balance is ${m(bal)}.${extra}`;
}

export function balanceReport() {
  const b = S.balance();
  const { income, spent } = S.monthSummary();
  const bits = [`Your balance is ${m(b)}.`];
  if (income || spent) bits.push(`This month you've taken in ${m(income)} and spent ${m(spent)}.`);
  const bud = st().profile.monthlyBudget;
  if (bud) bits.push(spent > bud ? `You're ${m(spent - bud)} over your monthly budget.` : `${m(bud - spent)} left of your ${m(bud)} budget.`);
  return bits.join(' ');
}

export function spentReport({ category, period = 'month', last = false } = {}) {
  let from, to = today(), label;
  const now = new Date();
  if (period === 'week') {
    const dow = (now.getDay() + 6) % 7; // Monday start
    from = addDays(today(), -dow - (last ? 7 : 0));
    to = last ? addDays(from, 6) : today();
    label = last ? 'last week' : 'this week';
  } else if (period === 'year') {
    const y = now.getFullYear() - (last ? 1 : 0);
    from = `${y}-01-01`; to = `${y}-12-31`; label = last ? 'last year' : 'this year';
  } else {
    const d = new Date(now.getFullYear(), now.getMonth() - (last ? 1 : 0), 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    from = `${ym}-01`; to = `${ym}-31`; label = last ? 'last month' : 'this month';
  }
  let tx = st().transactions.filter((t) => t.type === 'expense' && t.date >= from && t.date <= to);
  if (category) tx = tx.filter((t) => (category === 'Food' ? ['Groceries', 'Eating out'].includes(t.category) : t.category === category));
  const total = sum(tx, (t) => t.amount);
  if (!tx.length) return `Nothing logged${category ? ' for ' + category.toLowerCase() : ''} ${label}.`;
  return `You've spent ${m(total)}${category ? ' on ' + category.toLowerCase() : ''} ${label}, across ${tx.length} ${tx.length === 1 ? 'purchase' : 'purchases'}.`;
}

export function budgetLeft() {
  const bud = st().profile.monthlyBudget;
  const { spent } = S.monthSummary();
  if (!bud) return `You haven't set a monthly budget yet. You've spent ${m(spent)} this month. Set one in Money.`;
  const daysLeft = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate() + 1;
  const left = bud - spent;
  return left >= 0
    ? `${m(left)} left this month, about ${m(left / daysLeft)} a day for the next ${daysLeft} days.`
    : `You're ${m(-left)} over your ${m(bud)} budget.`;
}

export function deleteTransaction(id) { S.update((s) => { s.transactions = s.transactions.filter((t) => t.id !== id); }); }

// ---------- tasks ----------
export function addTask({ title, due = '', priority = 0 }) {
  if (!title) return 'What should the task be?';
  S.update((s) => s.tasks.push({ id: uid(), title, due, priority, done: false, created: Date.now() }));
  return `Added "${title}"${due ? ', due ' + relDay(due).toLowerCase() : ''}.`;
}

export function completeTask(query) {
  const open = S.openTasks();
  const t = bestMatch(query, open, (x) => x.title);
  if (!t) return null;
  S.update(() => { t.done = true; t.doneAt = Date.now(); });
  const left = S.openTasks().length;
  return `Done: "${t.title}". ${left ? left + ' left.' : 'Nothing else open. Nicely done.'}`;
}

export function tasksReport(date) {
  let tasks = S.openTasks();
  let label = 'open';
  if (date) { tasks = tasks.filter((t) => t.due && t.due <= date); label = relDay(date).toLowerCase(); }
  tasks.sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.priority - a.priority);
  if (!tasks.length) return date ? `Nothing due ${label}. Clear skies.` : 'Your task list is empty.';
  const top = tasks.slice(0, 5).map((t) => t.title);
  return `You have ${tasks.length} ${date ? 'due ' + label : 'open'}: ${list(top)}${tasks.length > 5 ? ', and more' : ''}.`;
}

export function agendaReport(date = today()) {
  const isToday = date === today();
  const label = isToday ? 'today' : relDay(date).toLowerCase();
  const tasks = S.openTasks().filter((t) => t.due && (isToday ? t.due <= date : t.due === date));
  const exams = st().exams.filter((e) => e.date === date);
  const dinner = st().recipes.find((r) => r.id === st().mealPlan[date]);
  const bits = [];
  exams.forEach((e) => bits.push(`${e.subject} exam${e.time ? ' at ' + e.time : ''}`));
  if (tasks.length) bits.push(`${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}: ${list(tasks.slice(0, 4).map((t) => t.title))}`);
  if (dinner) bits.push(`dinner is ${dinner.name}`);
  return bits.length ? `For ${label}: ${list(bits)}.` : `Nothing scheduled ${label}. Clear skies.`;
}

// ---------- study ----------
export function addExam({ subject, date, time = '', location = '' }) {
  if (!date) return `When is the ${subject || ''} exam?`.replace('  ', ' ');
  subject = subject ? subject[0].toUpperCase() + subject.slice(1) : 'Exam';
  S.update((s) => s.exams.push({ id: uid(), subject, date, time, location, topics: [] }));
  const n = daysBetween(today(), date);
  return `Added ${subject} exam on ${fmtDate(date)}${time ? ' at ' + time : ''}. That's ${n === 0 ? 'today' : n === 1 ? 'tomorrow' : n + ' days away'}.`;
}

export function nextExamReport() {
  const ex = S.upcomingExams();
  if (!ex.length) return 'No exams on the calendar. Enjoy it.';
  const e = ex[0];
  const n = daysBetween(today(), e.date);
  const when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days, on ${WEEKDAYS[fromYmd(e.date).getDay()]} ${fmtDate(e.date)}`;
  const more = ex.length > 1 ? ` After that: ${list(ex.slice(1, 3).map((x) => `${x.subject} in ${daysBetween(today(), x.date)} days`))}.` : '';
  return `Your next exam is ${e.subject}, ${when}.${more}`;
}

export function logStudy({ minutes, subject = '' }) {
  S.update((s) => s.studyLog.push({ id: uid(), date: today(), minutes: Math.round(minutes), subject }));
}

export function studyStats() {
  const wkStart = addDays(today(), -((new Date().getDay() + 6) % 7));
  const wk = sum(st().studyLog.filter((l) => l.date >= wkStart), (l) => l.minutes);
  const td = sum(st().studyLog.filter((l) => l.date === today()), (l) => l.minutes);
  const fmt = (min) => (min >= 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : `${min} minutes`);
  return `${td ? fmt(td) : 'Nothing'} today, ${wk ? fmt(wk) : 'nothing'} this week.`;
}

// ---------- groceries & recipes ----------
export function addGroceries(items) {
  const clean = items.map((i) => i.trim()).filter(Boolean);
  if (!clean.length) return 'What should I add?';
  S.update((s) => clean.forEach((text) => {
    if (!s.groceries.some((g) => !g.done && g.text.toLowerCase() === text.toLowerCase())) s.groceries.push({ id: uid(), text, done: false });
  }));
  return `Added ${list(clean)} to your shopping list.`;
}

export function groceriesReport() {
  const items = st().groceries.filter((g) => !g.done);
  return items.length ? `${items.length} on the list: ${list(items.slice(0, 8).map((g) => g.text))}.` : 'Your shopping list is empty.';
}

export function addRecipe(r) {
  const recipe = { id: uid(), name: r.name, time: r.time || '', servings: r.servings || 2, tags: r.tags || [], ingredients: r.ingredients || [], steps: r.steps || [], fav: false };
  S.update((s) => s.recipes.push(recipe));
  return recipe;
}

export function planMeal(name, date) {
  const r = bestMatch(name, st().recipes, (x) => x.name);
  if (!r) return `I don't have a recipe called "${name}" yet. Say "add recipe ${name}" first.`;
  S.update((s) => { s.mealPlan[date] = r.id; });
  return `${r.name} is planned for ${relDay(date).toLowerCase()}.`;
}

export function dinnerReport() {
  const id = st().mealPlan[today()];
  const r = st().recipes.find((x) => x.id === id);
  if (r) return `Tonight you're making ${r.name}${r.time ? ', about ' + r.time : ''}.`;
  if (!st().recipes.length) return `Nothing planned, and you haven't saved any recipes yet. Say "add recipe" and a name.`;
  const pick = st().recipes[Math.floor(Math.random() * st().recipes.length)];
  return `Nothing planned for tonight. How about ${pick.name}?`;
}

export function addPlannedIngredients(days = 7) {
  const wanted = [];
  for (let i = 0; i < days; i++) {
    const r = st().recipes.find((x) => x.id === st().mealPlan[addDays(today(), i)]);
    if (r) wanted.push(...r.ingredients);
  }
  if (!wanted.length) return 'No planned meals have ingredients to add.';
  return addGroceries([...new Set(wanted)]);
}

// ---------- habits ----------
export function addHabit(name) {
  if (st().habits.some((h) => h.name.toLowerCase() === name.toLowerCase())) return `You already track ${name}.`;
  S.update((s) => s.habits.push({ id: uid(), name, log: {} }));
  return `Now tracking "${name}". Say "I did ${name.toLowerCase()}" to log it.`;
}

export const streak = (h) => {
  let d = h.log[today()] ? today() : addDays(today(), -1);
  let n = 0;
  while (h.log[d]) { n++; d = addDays(d, -1); }
  return n;
};

export function logHabit(query, date = today()) {
  const h = bestMatch(query, st().habits, (x) => x.name);
  if (!h) return null;
  S.update(() => { h.log[date] = true; });
  const n = streak(h);
  return `Logged ${h.name}. ${n > 1 ? n + ' day streak.' : 'Day one.'}`;
}

export function toggleHabit(id, date) {
  S.update((s) => { const h = s.habits.find((x) => x.id === id); if (h) { if (h.log[date]) delete h.log[date]; else h.log[date] = true; } });
}

export function habitsReport() {
  const hs = st().habits;
  if (!hs.length) return `You aren't tracking any habits yet. Say "add habit" and a name.`;
  const doneToday = hs.filter((h) => h.log[today()]);
  const todo = hs.filter((h) => !h.log[today()]);
  const best = [...hs].sort((a, b) => streak(b) - streak(a))[0];
  return `${doneToday.length} of ${hs.length} done today${todo.length ? '. Still to do: ' + list(todo.map((h) => h.name)) : ''}. Best streak: ${best.name}, ${streak(best)} days.`;
}

// ---------- notes ----------
export function addNote(text, title) {
  const t = title || text.split(/[.!?\n]/)[0].slice(0, 48);
  S.update((s) => s.notes.unshift({ id: uid(), title: t, body: text, updated: Date.now() }));
  return 'Noted.';
}

// ---------- timers ----------
export function addTimer(seconds, label = '') {
  S.update((s) => s.timers.push({ id: uid(), label, end: Date.now() + seconds * 1000 }));
  const mins = seconds / 60;
  const dur = seconds < 90 ? `${seconds} seconds` : mins < 90 ? `${Math.round(mins)} minutes` : `${(mins / 60).toFixed(1).replace('.0', '')} hours`;
  return `Timer set for ${dur}${label ? ' to ' + label : ''}.`;
}
export function clearTimers() { const n = st().timers.length; S.update((s) => { s.timers = []; }); return n ? 'Timers cleared.' : 'No timers running.'; }

// ---------- briefing ----------
export function briefing() {
  const bits = [];
  const due = S.openTasks().filter((t) => t.due && t.due <= today());
  bits.push(due.length ? `${due.length} ${due.length === 1 ? 'task is' : 'tasks are'} due: ${list(due.slice(0, 3).map((t) => t.title))}.` : 'Nothing due today.');
  const ex = S.upcomingExams()[0];
  if (ex) { const n = daysBetween(today(), ex.date); bits.push(`${ex.subject} exam ${n === 0 ? 'is today' : n === 1 ? 'is tomorrow' : `in ${n} days`}.`); }
  const r = st().recipes.find((x) => x.id === st().mealPlan[today()]);
  if (r) bits.push(`Dinner is ${r.name}.`);
  const hs = st().habits.filter((h) => !h.log[today()]);
  if (hs.length) bits.push(`${hs.length} ${hs.length === 1 ? 'habit' : 'habits'} still to log.`);
  bits.push(`Balance ${m(S.balance())}.`);
  return bits.join(' ');
}

// compact snapshot handed to the language model as context
export function snapshot() {
  const s = st();
  const ms = S.monthSummary();
  return {
    now: new Date().toString(),
    name: s.profile.name,
    currency: s.profile.currency,
    balance: S.balance(),
    month: { income: ms.income, spent: ms.spent, byCategory: ms.byCat, budget: s.profile.monthlyBudget },
    openTasks: S.openTasks().slice(0, 15).map((t) => ({ title: t.title, due: t.due, priority: t.priority })),
    exams: S.upcomingExams().slice(0, 6).map((e) => ({ subject: e.subject, date: e.date, time: e.time, daysAway: daysBetween(today(), e.date) })),
    habits: s.habits.map((h) => ({ name: h.name, doneToday: !!h.log[today()], streak: streak(h) })),
    dinnerTonight: (s.recipes.find((r) => r.id === s.mealPlan[today()]) || {}).name || null,
    recipes: s.recipes.slice(0, 30).map((r) => r.name),
    shoppingList: s.groceries.filter((g) => !g.done).map((g) => g.text),
    notes: s.notes.slice(0, 5).map((n) => n.title),
  };
}
