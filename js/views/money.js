import { h, today, addDays, relDay, fmtDate, sum, countUp } from '../util.js';
import { num, dots, countDots } from '../dots.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { card, btn, iconBtn, bars, meter, empty, modal, field, input, select, toast } from '../ui.js';
import { icon } from '../icons.js';

let range = 'month', kind = 'all', query = '';

export function render() {
  const s = S.get();
  const ms = S.monthSummary();
  const bal = S.balance();
  const rate = ms.income ? Math.round(((ms.income - ms.spent) / ms.income) * 100) : null;

  const balEl = h('div', { class: 'big dm-big', role: 'text' });
  requestAnimationFrame(() => countDots(balEl, bal, (n) => S.money(n)));

  const days = Array.from({ length: 30 }, (_, i) => addDays(today(), i - 29));
  const daily = days.map((d) => sum(s.transactions.filter((t) => t.type === 'expense' && t.date === d), (t) => t.amount));

  return h('div', { class: 'grid' },
    h('section', { class: 'card span-3 kpi' }, h('span', { class: 'eyebrow' }, 'Balance'), balEl),
    kpi('Income · month', S.money(ms.income), 'pos'),
    kpi('Spent · month', S.money(ms.spent)),
    kpi('Saved', rate == null ? '—' : rate + '%', rate != null && rate < 0 ? 'neg' : ''),

    h('div', { class: 'span-8 stack' },
      card('Last 30 days', { sub: 'Daily spending', action: btn('Add transaction', () => txModal(), 'primary', 'plus') },
        sum(daily) ? bars(daily, days.map((d, i) => (i % 5 === 0 ? d.slice(8) : '')), { height: 150, highlight: 29, fmt: (v) => S.money(v) }) : empty('Nothing spent in the last 30 days.')),
      card('Transactions', { action: filters() }, txList(s))),

    h('div', { class: 'span-4 stack' },
      card('Monthly budget', { action: iconBtn('edit', 'Edit budgets', () => budgetModal(), 'ghost') }, budgetBlock(s, ms)),
      goalCard(s), topCats(ms)));
}

const kpi = (k, v, cls = '') => h('section', { class: `card span-3 kpi ${cls}` }, h('span', { class: 'eyebrow' }, k), h('div', { class: 'big dm-big' }, num(v, { anim: true })));

function budgetBlock(s, ms) {
  const bud = s.profile.monthlyBudget;
  const cats = Object.entries(s.budgets).filter(([, v]) => v > 0);
  return h('div', null,
    bud ? h('div', { class: 'budget-main' },
      h('div', { class: 'cat-h' }, h('span', null, 'Overall'), h('b', null, S.money(ms.spent), h('em', null, ` / ${S.money(bud, { decimals: 0 })}`))),
      meter((ms.spent / bud) * 100, { warn: ms.spent / bud > 0.8, over: ms.spent > bud }),
      h('p', { class: 'hint' }, ms.spent > bud ? `${S.money(ms.spent - bud)} over` : `${S.money(bud - ms.spent)} left this month`))
      : h('p', { class: 'hint' }, 'Set a monthly budget to see how you’re tracking.'),
    cats.length ? h('div', { class: 'cats tight' }, cats.map(([c, lim]) => {
      const v = ms.byCat[c] || 0;
      return h('div', { class: 'cat' }, h('div', { class: 'cat-h' }, h('span', null, c), h('b', null, S.money(v, { decimals: 0 }), h('em', null, ` / ${S.money(lim, { decimals: 0 })}`))), meter((v / lim) * 100, { warn: v / lim > 0.8, over: v > lim }));
    })) : null);
}

function goalCard(s) {
  const { goalName, goalTarget } = s.profile;
  if (!goalTarget) return card('Savings goal', { action: iconBtn('edit', 'Set goal', () => budgetModal(), 'ghost') }, h('p', { class: 'hint' }, 'What are you saving for? Set a target and track it here.'));
  const have = Math.max(0, S.balance());
  const pct = Math.min(100, (have / goalTarget) * 100);
  return card(goalName || 'Savings goal', { action: iconBtn('edit', 'Edit goal', () => budgetModal(), 'ghost') },
    h('div', { class: 'goal' }, h('b', { class: 'dm-big' }, num(Math.round(pct) + '%', { anim: true })), h('span', { class: 'row-s' }, `${S.money(have, { decimals: 0 })} of ${S.money(goalTarget, { decimals: 0 })}`)),
    meter(pct));
}

function topCats(ms) {
  const cats = Object.entries(ms.byCat).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!cats.length) return null;
  const total = sum(cats, (c) => c[1]);
  return card('Where it went', { sub: 'This month' }, h('div', { class: 'cats tight' }, cats.map(([c, v]) =>
    h('div', { class: 'cat' }, h('div', { class: 'cat-h' }, h('span', null, c), h('b', null, S.money(v), h('em', null, ` ${Math.round((v / ms.spent) * 100)}%`))), meter((v / total) * 100)))));
}

// ---------- transactions ----------
function filters() {
  const chip = (label, val, cur, set) => h('button', { class: `chip ${cur === val ? 'on' : ''}`, onclick: () => { set(val); S.update(() => {}); } }, label);
  return h('div', { class: 'filters' },
    h('input', { class: 'in sm', placeholder: 'Search', value: query, 'data-key': 'tx-q', oninput: (e) => { query = e.target.value; S.update(() => {}); } }),
    chip('Month', 'month', range, (v) => { range = v; }), chip('All time', 'all', range, (v) => { range = v; }),
    chip('All', 'all', kind, (v) => { kind = v; }), chip('Spend', 'expense', kind, (v) => { kind = v; }), chip('Income', 'income', kind, (v) => { kind = v; }));
}

function txList(s) {
  let tx = [...s.transactions].sort((a, b) => b.date.localeCompare(a.date) || 0);
  if (range === 'month') tx = tx.filter((t) => t.date.startsWith(today().slice(0, 7)));
  if (kind !== 'all') tx = tx.filter((t) => t.type === kind);
  if (query) tx = tx.filter((t) => (t.note + ' ' + t.category).toLowerCase().includes(query.toLowerCase()));
  if (!tx.length) return empty('No transactions here yet.', h('p', { class: 'hint' }, 'Say “Jarvis, I spent 12 on lunch” or use Add transaction.'));
  const out = [];
  let last = '';
  tx.slice(0, 80).forEach((t) => {
    if (t.date !== last) { out.push(h('div', { class: 'day-h' }, relDay(t.date) === fmtDate(t.date) ? fmtDate(t.date) : `${relDay(t.date)} · ${fmtDate(t.date)}`)); last = t.date; }
    out.push(h('div', { class: 'row tx' },
      h('div', { class: `tx-i ${t.type}` }, icon(t.type === 'income' ? 'arrowDown' : 'arrowUp', 14)),
      h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, t.note || t.category), h('span', { class: 'row-s' }, t.category)),
      h('b', { class: `amt ${t.type === 'income' ? 'pos' : ''}` }, S.money(S.signed(t), { sign: true })),
      iconBtn('trash', 'Delete', () => A.deleteTransaction(t.id), 'ghost sm')));
  });
  return h('div', { class: 'rows tx-list' }, out);
}

// ---------- modals ----------
export function txModal(preset = {}) {
  let type = preset.type || 'expense';
  const amount = input({ type: 'number', step: '0.01', min: '0', placeholder: '0.00', inputMode: 'decimal' });
  const note = input({ placeholder: 'What was it?' });
  const cat = select(S.CATEGORIES, 'Groceries');
  const date = input({ type: 'date', value: today() });
  const seg = h('div', { class: 'seg' });
  const draw = () => {
    seg.replaceChildren(...['expense', 'income'].map((k) => h('button', { type: 'button', class: type === k ? 'on' : '', onclick: () => { type = k; cat.replaceChildren(...(k === 'income' ? S.INCOME_CATEGORIES : S.CATEGORIES).map((c) => h('option', { value: c }, c))); draw(); } }, k === 'expense' ? 'Expense' : 'Income')));
  };
  draw();
  modal({
    title: 'Add transaction',
    body: h('div', { class: 'form' }, seg, field('Amount', amount), field('Note', note), field('Category', cat), field('Date', date)),
    actions: [{ label: 'Cancel' }, { label: 'Add', cls: 'primary', onclick: () => {
      if (!parseFloat(amount.value)) { toast('Enter an amount'); return false; }
      const r = A.addTransaction({ amount: parseFloat(amount.value), type, category: cat.value, note: note.value.trim(), date: date.value });
      toast(r.split('.')[0]);
    } }],
  });
}

function budgetModal() {
  const p = S.get().profile;
  const bud = input({ type: 'number', min: '0', value: p.monthlyBudget || '', placeholder: 'e.g. 900' });
  const gName = input({ value: p.goalName || '', placeholder: 'e.g. New laptop' });
  const gTarget = input({ type: 'number', min: '0', value: p.goalTarget || '' });
  const start = input({ type: 'number', step: '0.01', value: p.startingBalance || 0 });
  const cats = S.CATEGORIES.map((c) => [c, input({ type: 'number', min: '0', value: S.get().budgets[c] || '', placeholder: '—' })]);
  modal({
    title: 'Budget & goals', wide: true,
    body: h('div', { class: 'form two' },
      field('Starting balance', start, 'What you had before you started tracking'),
      field('Monthly budget', bud),
      field('Savings goal', gName), field('Goal target', gTarget),
      h('div', { class: 'span-2 sub-h' }, h('span', null, 'Category limits (monthly)')),
      ...cats.map(([c, i]) => field(c, i))),
    actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onclick: () => {
      S.update((s) => {
        s.profile.startingBalance = parseFloat(start.value) || 0;
        s.profile.monthlyBudget = parseFloat(bud.value) || 0;
        s.profile.goalName = gName.value.trim(); s.profile.goalTarget = parseFloat(gTarget.value) || 0;
        s.budgets = Object.fromEntries(cats.map(([c, i]) => [c, parseFloat(i.value) || 0]).filter(([, v]) => v > 0));
      });
    } }],
  });
}
