// The Jarvis island: a small black pill at the top of the screen that grows when Jarvis listens, thinks or talks.
import { h } from './util.js';
import { voice, toggleListening } from './voice.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
let msg = '', msgT, update = () => {};

// Show a line in the island for a while (replies, timer alerts).
export function say(text, ms) {
  if (!text) return;
  msg = text;
  clearTimeout(msgT);
  msgT = setTimeout(() => { msg = ''; update(); }, ms || Math.min(14000, 3500 + text.length * 55));
  update();
}

export function mountIsland(parent) {
  const bars = h('span', { class: 'isl-bars', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map((i) => h('i', { style: { '--i': i } })));
  const dot = h('span', { class: 'isl-dot', 'aria-hidden': 'true' });
  const label = h('span', { class: 'isl-text' });
  const inner = h('span', { class: 'isl-in' }, dot, bars, label);
  const el = h('button', { class: 'island', type: 'button', 'aria-live': 'polite', title: 'Talk to Jarvis (Alt+M)', onclick: () => toggleListening() }, inner);
  parent.append(el);

  let last = '';
  update = () => {
    const st = voice.state;
    let text = '', mode = 'rest';
    if (voice.error) { text = voice.error; mode = 'err'; }
    else if (voice.interim) { text = `“${voice.interim}”`; mode = 'hear'; }
    else if (st === 'thinking') { text = 'Thinking'; mode = 'think'; }
    else if (msg) { text = msg; mode = 'say'; }
    else if (st === 'listening') { text = 'Listening'; mode = 'hear'; }
    else if (st === 'speaking') { text = 'Speaking'; mode = 'say'; }
    else text = voice.listening ? 'Say “Jarvis”' : 'Tap to talk';
    const key = `${st}|${mode}|${text}`;
    if (key === last) return;
    last = key;
    el.dataset.state = st;
    el.dataset.mode = mode;
    label.textContent = text;
    el.setAttribute('aria-label', mode === 'rest' ? 'Jarvis. Tap to talk' : text);
    size();
  };

  // Animate width/height to the content's natural size (CSS cannot transition to "auto").
  function size() {
    const w = Math.ceil(inner.offsetWidth), hh = Math.ceil(inner.offsetHeight);
    el.style.width = `${w + 28}px`;
    el.style.height = `${hh + 16}px`;
    el.style.borderRadius = `${Math.min(26, (hh + 16) / 2)}px`;
  }

  voice.on(update);
  window.addEventListener('jarvis:chat', (e) => { if (e.detail && e.detail.role === 'jarvis') say(e.detail.text); });
  window.addEventListener('resize', size);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
  update(); size();
  if (REDUCED) el.classList.add('still');
  return el;
}
