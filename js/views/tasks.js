import { h, today, addDays, relDay, uid } from '../util.js';
import * as S from '../store.js';
import { card, btn, empty, input, select } from '../ui.js';
import { icon } from '../icons.js';
import { taskRow } from './shared.js';

let filter = 'open';

export function render() {
  const s = S.get();
  const T = today();
  const all = s.tasks;
  const open = all.filter((t) => !t.done);
  const sets = {
    open: open,
    today: open.filter((t) => t.due && t.due <= T),
    upcoming: open.filter((t) => t.due && t.due > T),
    done: all.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)),
  };
  const labels = { open: 'All open', today: 'Today', upcoming: 'Upcoming', done: 'Done' };
  const list = [...sets[filter]].sort((a, b) => (a.due || '9').localeCompare(b.due || '9') || b.priority - a.priority);

  const title = h('input', { class: 'in', placeholder: 'What needs doing?', 'data-key': 'task-title', 'aria-label': 'Task title' });
  const due = input({ type: 'date', 'aria-label': 'Due date' });
  const pri = select([['0', 'Normal'], ['1', 'Medium'], ['2', 'High']], '0', { 'aria-label': 'Priority' });
  const form = h('form', { class: 'task-form', onsubmit: (e) => {
    e.preventDefault();
    const v = title.value.trim(); if (!v) return;
    S.update((st) => st.tasks.push({ id: uid(), title: v[0].toUpperCase() + v.slice(1), due: due.value, priority: +pri.value, done: false, created: Date.now() }));
  } }, title, due, pri, btn('Add', null, 'primary', 'plus'));
  form.lastChild.type = 'submit';

  const groups = [];
  if (filter === 'open' || filter === 'today') {
    const overdue = list.filter((t) => t.due && t.due < T);
    const todays = list.filter((t) => t.due === T);
    const later = list.filter((t) => t.due && t.due > T);
    const none = list.filter((t) => !t.due);
    if (overdue.length) groups.push(['Overdue', overdue]);
    if (todays.length) groups.push(['Today', todays]);
    if (later.length) groups.push(['Upcoming', later]);
    if (none.length) groups.push(['No date', none]);
  } else groups.push([null, list]);

  return h('div', { class: 'grid' },
    h('div', { class: 'span-8 stack' },
      card('Tasks', { sub: `${open.length} open · ${sets.done.length} done`, action: h('div', { class: 'filters' }, Object.entries(labels).map(([k, l]) => h('button', { class: `chip ${filter === k ? 'on' : ''}`, onclick: () => { filter = k; S.update(() => {}); } }, l, k !== 'done' && sets[k].length ? h('em', null, sets[k].length) : null))) },
        form,
        list.length ? groups.map(([g, ts]) => h('div', null, g ? h('div', { class: `day-h ${g === 'Overdue' ? 'neg' : ''}` }, g) : null, h('div', { class: 'rows' }, ts.map((t) => taskRow(t, { showDue: g === 'Upcoming' || g === null, deletable: true }))))) : empty(filter === 'done' ? 'Nothing completed yet.' : 'All clear.'))),
    h('div', { class: 'span-4 stack' },
      card('Tip', {}, h('p', { class: 'muted' }, 'Say “Jarvis, remind me to call mum on Friday” or “add task finish essay, urgent”. Dates and priority are picked out of the sentence.')),
      sets.done.length ? card('Clean up', {}, btn('Clear completed', () => S.update((st) => { st.tasks = st.tasks.filter((t) => !t.done); }), '', 'trash')) : null));
}
