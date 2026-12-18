// Dot-matrix numerals drawn as inline SVG (5×7 grid, round dots). No font needed, works offline.
import { svg, h } from './util.js';

const rows = (s) => s.split(',');
const G = {
  '0': rows('01110,10001,10011,10101,11001,10001,01110'),
  '1': rows('00100,01100,00100,00100,00100,00100,01110'),
  '2': rows('01110,10001,00001,00010,00100,01000,11111'),
  '3': rows('11110,00001,00001,01110,00001,00001,11110'),
  '4': rows('00010,00110,01010,10010,11111,00010,00010'),
  '5': rows('11111,10000,11110,00001,00001,10001,01110'),
  '6': rows('00110,01000,10000,11110,10001,10001,01110'),
  '7': rows('11111,00001,00010,00100,01000,01000,01000'),
  '8': rows('01110,10001,10001,01110,10001,10001,01110'),
  '9': rows('01110,10001,10001,01111,00001,00010,01100'),
  ':': rows('0,0,1,0,1,0,0'),
  '.': rows('0,0,0,0,0,0,1'),
  ',': rows('00,00,00,00,00,01,10'),
  '-': rows('000,000,000,111,000,000,000'),
  '%': rows('11001,11010,00010,00100,01000,01011,10011'),
  '+': rows('00000,00100,00100,11111,00100,00100,00000'),
  '/': rows('00001,00010,00010,00100,01000,01000,10000'),
  '$': rows('00100,01111,10100,01110,00101,11110,00100'),
  '£': rows('00110,01001,01000,11100,01000,01000,11111'),
  '€': rows('00110,01001,11100,01000,11100,01001,00110'),
  '¥': rows('10001,01010,00100,11111,00100,11111,00100'),
  ' ': rows('00,00,00,00,00,00,00'),
};

export const canDots = (str) => !!str && [...String(str)].every((c) => G[c]);

// Returns an <svg> (height comes from CSS: --dh), or null when a character has no glyph.
export function dots(str, { anim = false } = {}) {
  str = String(str);
  if (!canDots(str)) return null;
  const circles = [];
  let x = 0, i = 0;
  for (const ch of str) {
    const g = G[ch];
    const w = g[0].length;
    g.forEach((row, y) => [...row].forEach((c, cx) => {
      if (c === '1') circles.push(svg('circle', { cx: x + cx + 0.5, cy: y + 0.5, r: 0.36, class: ch === ':' ? 'c' : null, style: anim ? `--i:${i++}` : null }));
    }));
    x += w + 1;
  }
  const W = Math.max(1, x - 1);
  const el = svg('svg', { class: `dm${anim ? ' anim' : ''}`, viewBox: `0 0 ${W} 7`, 'aria-hidden': 'true', style: `aspect-ratio:${W}/7` }, circles);
  return el;
}

// A dot-matrix number that keeps its text for screen readers; falls back to plain text for unknown glyphs.
export function num(str, opts) {
  const d = dots(str, opts);
  return h('span', { class: 'dmw', role: 'text', 'aria-label': String(str) }, d || String(str));
}

// Tween a value into a dot-matrix element (rebuilds the glyphs each frame, which is cheap at this size).
export function countDots(el, to, format = (n) => String(Math.round(n)), ms = 900) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  const set = (v) => { const t = format(v); el.setAttribute('aria-label', t); el.replaceChildren(dots(t) || t); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || from === to) return set(to);
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
    set(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
