import { h } from '../util.js';
import * as S from '../store.js';
import { ask, HELP } from '../brain.js';
import { voice, toggleListening, shutUp } from '../voice.js';
import { mountOrb } from '../orb.js';
import { card, btn } from '../ui.js';
import { icon } from '../icons.js';

export function render() {
  const s = S.get();
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
  const bubble = (role, text) => h('div', { class: `msg ${role}` }, h('div', null, text));
  const draw = () => { log.replaceChildren(...S.get().chat.map((c) => bubble(c.role, c.text))); if (!S.get().chat.length) log.append(h('div', { class: 'chat-empty' }, 'Nothing yet. Type below, or tap the mic and say “Jarvis”.')); log.scrollTop = log.scrollHeight; };
  draw();
  const onChat = (e) => {
    if (!log.isConnected) return window.removeEventListener('jarvis:chat', onChat);
    if (e.detail.clear) return draw();
    log.querySelector('.chat-empty')?.remove();
    log.append(bubble(e.detail.role, e.detail.text));
    log.scrollTop = log.scrollHeight;
  };
  window.addEventListener('jarvis:chat', onChat);

  const inp = h('input', { class: 'in chat-in', placeholder: 'Ask Jarvis anything, or give an order…', 'data-key': 'chat-in', autocomplete: 'off', 'aria-label': 'Message Jarvis' });
  const form = h('form', { class: 'chat-form', onsubmit: (e) => { e.preventDefault(); const v = inp.value; inp.value = ''; ask(v, 'text'); } },
    inp, h('button', { class: 'send', type: 'submit', 'aria-label': 'Send' }, icon('send', 18)));

  const canvas = h('canvas', { class: 'orb big', 'aria-hidden': 'true' });
  const status = h('p', { class: 'orb-status lg' });
  const interim = h('p', { class: 'interim' });
  const micBtn = h('button', { class: 'btn primary mic', onclick: () => toggleListening() });
  const upd = () => {
    if (!status.isConnected && status.dataset.r) return off();
    status.dataset.r = 1;
    const st = voice.state;
    status.textContent = ({ idle: 'Voice is off', standby: 'Waiting for “Jarvis”', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' })[st];
    interim.textContent = voice.error || voice.interim || '';
    interim.classList.toggle('err', !!voice.error);
    micBtn.replaceChildren(icon('mic', 16), voice.listening ? 'Stop listening' : 'Start listening');
    log.classList.toggle('busy', st === 'thinking');
  };
  const off = voice.on(upd); upd();
  requestAnimationFrame(() => mountOrb(canvas));

  const hasKey = !!s.settings.apiKey;
  return h('div', { class: 'grid' },
    card(null, { cls: 'span-5 presence' },
      h('div', { class: 'presence-in' }, canvas, status, interim,
        h('div', { class: 'btn-row center' }, micBtn, btn('Hush', () => shutUp(), 'ghost')),
        h('p', { class: 'hint center' }, voice.supported ? (s.settings.wake ? 'Say “Jarvis” followed by your request.' : 'Wake word is off: every phrase is a command.') : 'Voice recognition needs Google Chrome.'),
        h('div', { class: `ai-badge ${hasKey ? 'on' : ''}` }, hasKey ? `Claude connected · ${s.settings.model}` : h('span', null, 'Offline mode. ', h('a', { href: '#/settings' }, 'Add an API key'), ' for open conversation.')))),
    card('Conversation', { cls: 'span-7 chat', action: btn('Clear', () => ask('clear chat'), 'ghost sm') }, log, form),
    card('Things you can say', { cls: 'span-12' },
      h('div', { class: 'help-grid' }, HELP.map(([g, phrases]) => h('div', { class: 'help-col' }, h('h4', null, g), phrases.map((p) => h('button', { class: 'phrase', onclick: () => ask(p, 'text') }, p)))))));
}
