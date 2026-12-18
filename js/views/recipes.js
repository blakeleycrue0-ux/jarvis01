import { h, today, addDays, fmtDate, relDay, WEEKDAYS, fromYmd, uid } from '../util.js';
import * as S from '../store.js';
import * as A from '../actions.js';
import { speak, shutUp } from '../voice.js';
import { card, btn, iconBtn, empty, modal, field, input, select, confirmBox, toast } from '../ui.js';
import { icon } from '../icons.js';
import { groceryRow } from './shared.js';

let q = '', tag = '', editing = null;

export function render({ args = [] } = {}) {
  const [mode, id] = args;
  const r = S.get().recipes.find((x) => x.id === id);
  if (mode === 'cook' && r) return cookView(r);
  if (mode === 'edit' && r && editing !== r.id) { editing = r.id; setTimeout(() => editModal(r), 0); }
  return library();
}

// ---------- library ----------
function library() {
  const s = S.get();
  const tags = [...new Set(s.recipes.flatMap((r) => r.tags))].sort();
  let rs = s.recipes.filter((r) => (!q || (r.name + ' ' + r.ingredients.join(' ')).toLowerCase().includes(q.toLowerCase())) && (!tag || r.tags.includes(tag)));
  rs = rs.sort((a, b) => (b.fav - a.fav) || a.name.localeCompare(b.name));
  return h('div', { class: 'grid' },
    card('Cookbook', { cls: 'span-8', sub: `${s.recipes.length} recipes`, action: h('div', { class: 'filters' },
      h('input', { class: 'in sm', placeholder: 'Search recipes', value: q, 'data-key': 'rq', oninput: (e) => { q = e.target.value; S.update(() => {}); } }),
      btn('New recipe', () => editModal(), 'primary', 'plus')) },
      tags.length ? h('div', { class: 'filters tag-row' }, [h('button', { class: `chip ${!tag ? 'on' : ''}`, onclick: () => { tag = ''; S.update(() => {}); } }, 'All'), ...tags.map((t) => h('button', { class: `chip ${tag === t ? 'on' : ''}`, onclick: () => { tag = t; S.update(() => {}); } }, t))]) : null,
      rs.length ? h('div', { class: 'recipe-grid' }, rs.map(recipeTile)) : empty(s.recipes.length ? 'No matches.' : 'Your cookbook is empty.', s.recipes.length ? null : h('p', { class: 'hint' }, 'Say “Jarvis, add recipe chicken curry” and I’ll write it for you (with an API key), or tap New recipe.'))),
    h('div', { class: 'span-4 stack' }, planCard(s), shoppingCard(s)));
}

function recipeTile(r) {
  return h('article', { class: 'recipe-tile' },
    h('a', { href: `#/recipes/cook/${r.id}`, class: 'recipe-link' },
      h('h4', null, r.name),
      h('p', { class: 'row-s' }, [r.time, r.servings ? `${r.servings} serving${r.servings === 1 ? '' : 's'}` : '', `${r.ingredients.length} ingredients`].filter(Boolean).join('  ·  ')),
      r.tags.length ? h('div', { class: 'tags' }, r.tags.slice(0, 3).map((t) => h('span', { class: 'tag' }, t))) : null),
    h('button', { class: `star ${r.fav ? 'on' : ''}`, 'aria-label': 'Favourite', onclick: () => S.update(() => { r.fav = !r.fav; }) }, icon('star', 16)));
}

function planCard(s) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  return card('This week’s dinners', { action: btn('Add to list', () => toast(A.addPlannedIngredients()), 'ghost sm', 'cart') },
    h('div', { class: 'plan' }, days.map((d) => {
      const cur = s.mealPlan[d] || '';
      const sel = select([['', '—'], ...s.recipes.map((r) => [r.id, r.name])], cur, { 'aria-label': `Dinner ${d}`, onchange: (e) => S.update((st) => { if (e.target.value) st.mealPlan[d] = e.target.value; else delete st.mealPlan[d]; }) });
      return h('div', { class: `plan-row ${d === today() ? 'now' : ''}` }, h('span', null, d === today() ? 'Today' : WEEKDAYS[fromYmd(d).getDay()].slice(0, 3)), sel);
    })));
}

function shoppingCard(s) {
  const inp = h('input', { class: 'in quick', placeholder: 'Add an item…', 'data-key': 'groc-add' });
  return card('Shopping list', { sub: `${s.groceries.filter((g) => !g.done).length} to get`, action: s.groceries.some((g) => g.done) ? btn('Clear done', () => S.update((st) => { st.groceries = st.groceries.filter((g) => !g.done); }), 'ghost sm') : null },
    s.groceries.length ? h('div', { class: 'rows' }, s.groceries.map(groceryRow)) : h('p', { class: 'hint' }, 'Nothing needed.'),
    h('form', { class: 'quick-add', onsubmit: (e) => { e.preventDefault(); const v = inp.value.trim(); if (v) A.addGroceries([v]); } }, icon('plus', 16), inp));
}

// ---------- cook mode ----------
function cookView(r) {
  const checked = new Set();
  let active = 0;
  const stepsEl = h('ol', { class: 'steps' });
  const drawSteps = () => stepsEl.replaceChildren(...r.steps.map((st, i) => h('li', { class: i === active ? 'on' : i < active ? 'past' : '', onclick: () => { active = i; drawSteps(); } },
    h('span', { class: 'n' }, i + 1), h('p', null, st), i === active ? iconBtn('volume', 'Read this step aloud', (e) => { e.stopPropagation(); speak(st); }, 'ghost sm') : null)));
  drawSteps();
  const nav = (d) => { active = Math.min(r.steps.length - 1, Math.max(0, active + d)); drawSteps(); speak(r.steps[active]); };

  return h('div', { class: 'grid cook' },
    h('div', { class: 'span-12 cook-head' },
      h('a', { class: 'link back', href: '#/recipes' }, icon('chevron', 14), 'Cookbook'),
      h('div', { class: 'cook-title' },
        h('div', null, h('h1', null, r.name), h('p', { class: 'row-s' }, [r.time, r.servings ? `Serves ${r.servings}` : '', ...r.tags].filter(Boolean).join('  ·  '))),
        h('div', { class: 'btn-row' },
          btn('Read aloud', () => speak(`${r.name}. Ingredients: ${r.ingredients.join(', ')}. ${r.steps.map((s, i) => `Step ${i + 1}. ${s}`).join(' ')}`), '', 'volume'),
          btn('Stop', () => shutUp(), 'ghost'),
          btn('To shopping list', () => toast(A.addGroceries(r.ingredients)), '', 'cart'),
          iconBtn('edit', 'Edit recipe', () => editModal(r)),
          iconBtn('trash', 'Delete recipe', () => confirmBox(`Delete “${r.name}”?`, () => { S.update((s) => { s.recipes = s.recipes.filter((x) => x.id !== r.id); for (const k in s.mealPlan) if (s.mealPlan[k] === r.id) delete s.mealPlan[k]; }); location.hash = '#/recipes'; }))))),
    card('Ingredients', { cls: 'span-4' }, r.ingredients.length ? h('div', { class: 'rows' }, r.ingredients.map((ing, i) => h('div', { class: 'row', onclick: (e) => { const c = e.currentTarget; c.classList.toggle('done'); c.querySelector('.check').classList.toggle('on'); } },
      h('button', { class: 'check', 'aria-label': 'Got it' }, icon('check', 14)), h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, ing))))) : h('p', { class: 'hint' }, 'No ingredients yet. Edit the recipe to add them.')),
    card('Method', { cls: 'span-8', action: h('div', { class: 'btn-row' }, btn('Back', () => nav(-1), 'ghost sm'), btn('Next step', () => nav(1), 'primary sm')) },
      r.steps.length ? stepsEl : h('p', { class: 'hint' }, 'No steps yet.')));
}

// ---------- edit ----------
function editModal(r) {
  const name = input({ value: r?.name || '', placeholder: 'Recipe name' });
  const time = input({ value: r?.time || '', placeholder: 'e.g. 30 min' });
  const serv = input({ type: 'number', min: '1', value: r?.servings || 2 });
  const tags = input({ value: (r?.tags || []).join(', '), placeholder: 'Quick, Vegetarian' });
  const ing = h('textarea', { class: 'in', rows: 7, placeholder: 'One ingredient per line' }, (r?.ingredients || []).join('\n'));
  const steps = h('textarea', { class: 'in', rows: 7, placeholder: 'One step per line' }, (r?.steps || []).join('\n'));
  const lines = (el) => el.value.split('\n').map((x) => x.trim()).filter(Boolean);
  modal({
    title: r ? 'Edit recipe' : 'New recipe', wide: true,
    onClose: () => { editing = null; if (location.hash.includes('/edit/')) location.hash = '#/recipes'; },
    body: h('div', { class: 'form two' }, field('Name', name), field('Time', time), field('Servings', serv), field('Tags', tags), field('Ingredients', ing), field('Steps', steps)),
    actions: [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', onclick: () => {
      if (!name.value.trim()) return false;
      const data = { name: name.value.trim(), time: time.value.trim(), servings: +serv.value || 2, tags: tags.value.split(',').map((t) => t.trim()).filter(Boolean), ingredients: lines(ing), steps: lines(steps) };
      if (r) S.update(() => Object.assign(r, data)); else A.addRecipe(data);
    } }],
  });
}
