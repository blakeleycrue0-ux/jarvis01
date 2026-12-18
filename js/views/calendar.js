import { h, today, addDays, fromYmd, ymd, MONTHS, WEEKDAYS, relDay, fmtDate, uid } from '../util.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { card, iconBtn, btn, select, empty } from '../ui.js';
import { icon } from '../icons.js';
import { taskRow } from './shared.js';

let cursor = today().slice(0, 7); // 'YYYY-MM'
let selected = today();

const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return ymd(d).slice(0, 7); };

export function render() {
  const s = S.get();
  const [y, m] = cursor.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(h('div', { class: 'cal-cell blank' }));
  for (let d = 1; d <= days; d++) {
    const date = `${cursor}-${String(d).padStart(2, '0')}`;
    const exams = s.exams.filter((e) => e.date === date);
    const tasks = s.tasks.filter((t) => !t.done && t.due === date);
    const meal = s.recipes.find((r) => r.id === s.mealPlan[date]);
    cells.push(h('button', { class: `cal-cell ${date === today() ? 'today' : ''} ${date === selected ? 'sel' : ''} ${date < today() ? 'past' : ''}`, onclick: () => { selected = date; S.update(() => {}); }, 'aria-label': fmtDate(date) },
      h('span', { class: 'cal-d' }, d),
      h('div', { class: 'cal-items' },
        exams.map((e) => h('i', { class: 'cal-pill exam' }, e.subject)),
        tasks.length ? h('i', { class: 'cal-pill task' }, `${tasks.length} task${tasks.length > 1 ? 's' : ''}`) : null,
        meal ? h('i', { class: 'cal-pill meal' }, meal.name) : null)));
  }

  return h('div', { class: 'grid' },
    card(null, { cls: 'span-8 cal' },
      h('div', { class: 'cal-head' },
        h('h3', null, `${MONTHS[m - 1]} ${y}`),
        h('div', { class: 'btn-row' },
          iconBtn('chevron', 'Previous month', () => { cursor = shiftMonth(cursor, -1); S.update(() => {}); }, 'flip'),
          btn('Today', () => { cursor = today().slice(0, 7); selected = today(); S.update(() => {}); }, 'sm'),
          iconBtn('chevron', 'Next month', () => { cursor = shiftMonth(cursor, 1); S.update(() => {}); }))),
      h('div', { class: 'cal-grid' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('span', { class: 'cal-dow' }, d)), cells),
      h('div', { class: 'cal-legend' }, h('span', null, h('i', { class: 'cal-pill exam' }, 'Exam')), h('span', null, h('i', { class: 'cal-pill task' }, 'Tasks due')), h('span', null, h('i', { class: 'cal-pill meal' }, 'Dinner')))),
    dayPanel(s));
}

function dayPanel(s) {
  const exams = s.exams.filter((e) => e.date === selected);
  const tasks = s.tasks.filter((t) => t.due === selected);
  const mealId = s.mealPlan[selected] || '';
  const sel = select([['', 'Nothing planned'], ...s.recipes.map((r) => [r.id, r.name])], mealId, { 'aria-label': 'Dinner', onchange: (e) => S.update((st) => { if (e.target.value) st.mealPlan[selected] = e.target.value; else delete st.mealPlan[selected]; }) });
  const inp = h('input', { class: 'in quick', placeholder: `Add a task for ${relDay(selected).toLowerCase()}…`, 'data-key': 'cal-task' });
  return h('div', { class: 'span-4 stack' },
    card(relDay(selected) === fmtDate(selected) ? fmtDate(selected, { year: true }) : relDay(selected), { sub: fmtDate(selected, { year: true }) },
      h('div', { class: 'sub-h first' }, h('span', null, 'Exams')),
      exams.length ? exams.map((e) => h('a', { class: 'row', href: '#/study' }, h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, e.subject), h('span', { class: 'row-s' }, [e.time, e.location].filter(Boolean).join(' · ') || 'All day')))) : h('p', { class: 'hint' }, 'None'),
      h('div', { class: 'sub-h' }, h('span', null, 'Tasks')),
      tasks.length ? h('div', { class: 'rows' }, tasks.map((t) => taskRow(t, { showDue: false }))) : h('p', { class: 'hint' }, 'Nothing due'),
      h('form', { class: 'quick-add', onsubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) A.addTask({ title: v[0].toUpperCase() + v.slice(1), due: selected }); } }, icon('plus', 16), inp),
      h('div', { class: 'sub-h' }, h('span', null, 'Dinner')),
      sel));
}
