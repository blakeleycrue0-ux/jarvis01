import { h, today, relDay, addDays, fromYmd, uid } from '../util.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { icon } from '../icons.js';
import { iconBtn } from '../ui.js';

export function toggleTask(id) {
  S.update((s) => { const t = s.tasks.find((x) => x.id === id); if (t) { t.done = !t.done; t.doneAt = t.done ? Date.now() : null; } });
}

export function taskRow(t, { showDue = true, deletable = false } = {}) {
  const overdue = !t.done && t.due && t.due < today();
  return h('div', { class: `row task ${t.done ? 'done' : ''}` },
    h('button', { class: `check ${t.done ? 'on' : ''}`, 'aria-label': t.done ? 'Mark as not done' : 'Mark as done', onclick: () => toggleTask(t.id) }, icon('check', 14)),
    h('div', { class: 'row-main' },
      h('span', { class: 'row-t' }, t.title),
      showDue && t.due ? h('span', { class: `row-s ${overdue ? 'neg' : ''}` }, relDay(t.due)) : null),
    t.priority === 2 && !t.done ? h('span', { class: 'tag hot' }, 'High') : null,
    deletable ? iconBtn('trash', 'Delete task', () => S.update((s) => { s.tasks = s.tasks.filter((x) => x.id !== t.id); }), 'ghost sm') : null);
}

export function addTaskForm(key = 'task-add', placeholder = 'Add a task…') {
  const inp = h('input', { class: 'in quick', placeholder, 'data-key': key, 'aria-label': placeholder });
  const form = h('form', { class: 'quick-add', onsubmit: (e) => {
    e.preventDefault();
    const v = inp.value.trim();
    if (!v) return;
    A.addTask({ title: v[0].toUpperCase() + v.slice(1) });
  } }, icon('plus', 16), inp);
  return form;
}

/** Last N days as dots, click to toggle. */
export function habitDots(hb, days = 7, { labels = false } = {}) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today(), -i);
    const on = !!hb.log[d];
    out.push(h('button', {
      class: `dot ${on ? 'on' : ''} ${i === 0 ? 'today' : ''}`, title: d, 'aria-label': `${hb.name} ${d} ${on ? 'done' : 'not done'}`,
      onclick: () => A.toggleHabit(hb.id, d),
    }, labels ? 'SMTWTFS'[fromYmd(d).getDay()] : null));
  }
  return h('div', { class: 'dots' }, out);
}

export function groceryRow(g) {
  return h('div', { class: `row grocery ${g.done ? 'done' : ''}` },
    h('button', { class: `check ${g.done ? 'on' : ''}`, 'aria-label': 'Toggle item', onclick: () => S.update(() => { g.done = !g.done; }) }, icon('check', 14)),
    h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, g.text)),
    iconBtn('x', 'Remove', () => S.update((s) => { s.groceries = s.groceries.filter((x) => x.id !== g.id); }), 'ghost sm'));
}

export const daysToGo = (date) => Math.round((fromYmd(date) - fromYmd(today())) / 864e5);
export { uid };
