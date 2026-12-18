import { h, today, addDays, fromYmd, uid } from '../util.js';
import { num, dots, countDots } from '../dots.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { card, btn, iconBtn, empty, confirmBox } from '../ui.js';
import { icon } from '../icons.js';
import { habitDots } from './shared.js';

export function render() {
  const s = S.get();
  const days = 14;
  const head = Array.from({ length: days }, (_, i) => { const d = addDays(today(), i - (days - 1)); return h('span', { class: d === today() ? 'today' : '' }, 'SMTWTFS'[fromYmd(d).getDay()]); });
  const inp = h('input', { class: 'in quick', placeholder: 'New habit, e.g. Read 20 pages', 'data-key': 'habit-new' });
  const add = h('form', { class: 'quick-add', onsubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) A.addHabit(v[0].toUpperCase() + v.slice(1)); } }, icon('plus', 16), inp);

  const doneToday = s.habits.filter((x) => x.log[today()]).length;
  const rate = s.habits.length ? Math.round(s.habits.reduce((a, x) => a + Array.from({ length: 7 }, (_, i) => (x.log[addDays(today(), -i)] ? 1 : 0)).reduce((p, c) => p + c, 0), 0) / (s.habits.length * 7) * 100) : 0;

  return h('div', { class: 'grid' },
    h('section', { class: 'card span-4 kpi' }, h('span', { class: 'eyebrow' }, 'Today'), h('div', { class: 'big dm-big' }, num(`${doneToday}/${s.habits.length}`, { anim: true }))),
    h('section', { class: 'card span-4 kpi' }, h('span', { class: 'eyebrow' }, '7-day consistency'), h('div', { class: 'big dm-big' }, num(rate + '%', { anim: true }))),
    h('section', { class: 'card span-4 kpi' }, h('span', { class: 'eyebrow' }, 'Best streak'), h('div', { class: 'big dm-big' }, num(s.habits.length ? Math.max(...s.habits.map(A.streak)) : 0, { anim: true }), h('span', { class: 'unit' }, 'days'))),
    card('Habits', { cls: 'span-12', sub: 'Tap a day to toggle it' },
      s.habits.length ? h('div', { class: 'habit-table' },
        h('div', { class: 'habit-row head' }, h('span'), h('div', { class: 'dots lbl' }, head), h('span')),
        s.habits.map((hb) => h('div', { class: 'habit-row' },
          h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, hb.name), h('span', { class: 'row-s' }, `${A.streak(hb)} day streak`)),
          habitDots(hb, days),
          iconBtn('trash', 'Delete habit', () => confirmBox(`Stop tracking “${hb.name}”?`, () => S.update((st) => { st.habits = st.habits.filter((x) => x.id !== hb.id); })), 'ghost sm'))))
        : empty('No habits yet.'),
      add));
}
