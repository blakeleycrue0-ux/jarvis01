// Reusable UI pieces: cards, modals, toasts, form fields and hand-rolled SVG charts.
import { h, svg, $ } from './util.js';
import { icon } from './icons.js';

export function card(title, { action, cls = '', sub } = {}, ...kids) {
  return h('section', { class: `card ${cls}` },
    title || action ? h('header', { class: 'card-h' },
      h('div', null, h('h3', null, title), sub ? h('p', { class: 'sub' }, sub) : null),
      action || null) : null,
    ...kids);
}

export const linkBtn = (label, href) => h('a', { class: 'link', href }, label, icon('chevron', 14));
export const btn = (label, onclick, cls = '', ic) => h('button', { class: `btn ${cls}`, type: 'button', onclick }, ic ? icon(ic, 16) : null, label);
export const iconBtn = (ic, label, onclick, cls = '') => h('button', { class: `icon-btn ${cls}`, type: 'button', 'aria-label': label, title: label, onclick }, icon(ic, 16));

export function empty(text, cta) {
  return h('div', { class: 'empty' }, h('p', null, text), cta || null);
}

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
}
export const input = (attrs = {}) => h('input', { class: 'in', ...attrs });
export const select = (options, value, attrs = {}) => h('select', { class: 'in', ...attrs },
  options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v, selected: v === value }, l); }));

// ---------- toast ----------
let toastT;
export function toast(msg) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------- modal ----------
export function modal({ title, body, actions = [], wide = false, onClose }) {
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    back.classList.add('out'); setTimeout(() => back.remove(), 160);
    document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', close);
    onClose && onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div', { class: `modal ${wide ? 'wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', null, h('h2', null, title), iconBtn('x', 'Close', close)),
    h('div', { class: 'modal-b' }, body),
    actions.length ? h('footer', null, actions.map((a) => h('button', { class: `btn ${a.cls || ''}`, type: 'button', onclick: () => { const r = a.onclick ? a.onclick(close) : close(); if (r !== false && !a.keep) close(); } }, a.label))) : null);
  const back = h('div', { class: 'backdrop', onmousedown: (e) => { if (e.target === back) close(); } }, box);
  document.body.append(back);
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  const first = box.querySelector('input, textarea, select');
  if (first) setTimeout(() => first.focus(), 30);
  return close;
}

export function confirmBox(message, onYes, label = 'Delete') {
  modal({ title: 'Are you sure?', body: h('p', { class: 'muted' }, message), actions: [{ label: 'Cancel' }, { label, cls: 'danger', onclick: () => { onYes(); } }] });
}

// ---------- charts ----------
/** Smooth area sparkline. */
export function sparkline(values, { w = 320, h: ht = 72, stroke = '#f2f2f3' } = {}) {
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = w / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => [i * step, ht - 6 - ((v - min) / span) * (ht - 14)]);
  const d = pts.map((p, i) => (i ? `L${p[0].toFixed(1)},${p[1].toFixed(1)}` : `M${p[0].toFixed(1)},${p[1].toFixed(1)}`)).join(' ');
  const id = 'g' + Math.random().toString(36).slice(2, 7);
  const grad = svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
    svg('stop', { offset: '0%', 'stop-color': stroke, 'stop-opacity': '.18' }),
    svg('stop', { offset: '100%', 'stop-color': stroke, 'stop-opacity': '0' }));
  const line = svg('path', { d, fill: 'none', stroke, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'draw' });
  const el = svg('svg', { viewBox: `0 0 ${w} ${ht}`, preserveAspectRatio: 'none', class: 'spark', width: '100%', height: ht },
    svg('defs', null, grad),
    svg('path', { d: `${d} L${w},${ht} L0,${ht} Z`, fill: `url(#${id})`, class: 'fade' }),
    line);
  requestAnimationFrame(() => { const len = line.getTotalLength?.() || 600; line.style.setProperty('--len', len); });
  return el;
}

/** Vertical bar chart with hover titles. */
export function bars(values, labels = [], { height = 120, highlight = -1, fmt = (v) => v } = {}) {
  const max = Math.max(...values, 1);
  return h('div', { class: 'bars', style: { height: height + 'px' } },
    values.map((v, i) => h('div', { class: `bar-col ${i === highlight ? 'hl' : ''}`, title: `${labels[i] ?? ''} ${fmt(v)}`.trim() },
      h('div', { class: 'bar', style: { '--h': (v / max) * 100 + '%', '--i': i } }),
      labels[i] != null && labels[i] !== '' ? h('span', null, labels[i]) : null)));
}

/** Horizontal progress bar. */
export function meter(pct, { warn = false, over = false } = {}) {
  return h('div', { class: `meter ${over ? 'over' : warn ? 'warn' : ''}` }, h('i', { style: { '--w': Math.min(100, Math.max(0, pct)) + '%' } }));
}
