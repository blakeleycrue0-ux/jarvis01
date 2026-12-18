import { h, ymd } from '../util.js';
import * as S from '../store.js';
import { card, btn, iconBtn, empty, confirmBox, modal, field, input, toast } from '../ui.js';
import { icon } from '../icons.js';
import * as V from '../vision.js';
import { ask } from '../brain.js';

const first = (n) => n.split(' ')[0];
const when = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} h ago`;
  const d = Math.round(hr / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
};

export function render() {
  const s = S.get();
  return h('div', { class: 'grid vision' },
    cameraCard(),
    h('div', { class: 'stack span-4' }, peopleCard(s), recentCard(s), behaviourCard(s)));
}

// ---------- camera ----------
function cameraCard() {
  const status = h('p', { class: 'cam-status', role: 'status' });
  const wrap = h('div', { class: 'cam-wrap' },
    V.stage,
    h('div', { class: 'cam-empty' }, icon('camera', 30), h('p', null, 'The camera is off'), h('p', { class: 'hint' }, 'Faces are recognised on this device. Nothing is uploaded.')));
  const toggle = h('button', { class: 'btn primary', type: 'button' });
  const hello = btn('Say hello', () => ask('say hello to my friend', 'text'), '', 'mic');
  const name = input({ placeholder: 'Their name', 'data-key': 'cam-name', 'aria-label': 'Name to remember', autocomplete: 'off' });
  const learn = h('button', { class: 'btn', type: 'submit' }, 'Remember this face');
  const form = h('form', { class: 'cam-name', onsubmit: async (e) => {
    e.preventDefault();
    const n = name.value.trim(); if (!n) return name.focus();
    learn.disabled = true; learn.textContent = 'Learning…';
    const r = await V.enroll(n); name.value = '';
    learn.disabled = false; learn.textContent = 'Remember this face';
    V.announce(r);
  } }, name, learn);

  const sync = () => {
    if (!wrap.isConnected && wrap.dataset.ready) return off();
    wrap.dataset.ready = 1;
    wrap.dataset.on = V.cam.on ? '1' : '0';
    toggle.textContent = V.cam.on ? 'Turn camera off' : V.cam.loading ? 'Starting…' : 'Turn camera on';
    toggle.classList.toggle('primary', !V.cam.on);
    toggle.disabled = V.cam.loading;
    hello.disabled = !V.cam.on; learn.disabled = !V.cam.on; name.disabled = !V.cam.on;
    const f = V.cam.faces;
    status.classList.toggle('err', !!V.cam.error);
    status.textContent = V.cam.error || V.cam.status
      || (!V.cam.on ? '' : !f.length ? 'Looking… nobody in view.' : `${f.length} ${f.length === 1 ? 'face' : 'faces'}: ${f.map((x) => (x.person ? x.person.name : 'unknown')).join(', ')}`);
  };
  toggle.onclick = () => (V.cam.on ? V.stopCamera() : V.startCamera());
  const off = V.onChange(sync);
  sync();
  V.attach();

  return card('Camera', { cls: 'span-8', sub: 'Sit in front of it and say “Jarvis, say hello to my friend.”' },
    wrap, status,
    h('div', { class: 'cam-controls' }, toggle, hello, form));
}

// ---------- people ----------
function peopleCard(s) {
  const ps = s.people;
  return card('People', { sub: ps.length ? `${ps.length} remembered` : 'Nobody yet' },
    ps.length ? h('div', { class: 'rows people' }, ps.map((p) =>
      h('button', { class: 'row person', type: 'button', onclick: () => personModal(p.id) },
        p.thumb ? h('img', { class: 'avatar', src: p.thumb, alt: '' }) : h('span', { class: 'avatar blank' }, icon('user', 18)),
        h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, p.name, p.owner ? h('em', { class: 'badge' }, 'You') : null),
          h('span', { class: 'row-s' }, `${p.last ? 'Seen ' + when(p.last) : 'Not seen yet'}${p.facts.length ? ` · ${p.facts.length} ${p.facts.length === 1 ? 'note' : 'notes'}` : ''}`)),
        icon('chevron', 14))))
    : empty('Turn the camera on and say “this is” and a name.', h('p', { class: 'hint' }, 'Or type a name under the video and press Remember this face.')));
}

function personModal(id) {
  const p = S.get().people.find((x) => x.id === id);
  if (!p) return;
  const nm = input({ value: p.name });
  const factsEl = h('div', { class: 'facts' });
  const drawFacts = () => factsEl.replaceChildren(...(p.facts.length
    ? p.facts.map((f, i) => h('div', { class: 'fact' }, h('span', null, f.text), iconBtn('x', 'Remove note', () => { S.update(() => { p.facts.splice(i, 1); }, { silent: true }); drawFacts(); }, 'ghost sm')))
    : [h('p', { class: 'hint' }, 'Nothing noted yet. Say “remember that ' + first(p.name) + ' likes football”.')]));
  drawFacts();
  const nf = input({ placeholder: `Add a note about ${first(p.name)}` });
  const addF = () => { const v = nf.value.trim(); if (!v) return; S.update(() => { p.facts.push({ t: Date.now(), text: v }); }, { silent: true }); nf.value = ''; drawFacts(); };
  nf.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addF(); } });
  modal({
    title: p.name,
    body: h('div', { class: 'form' },
      h('div', { class: 'person-head' }, p.thumb ? h('img', { class: 'avatar lg', src: p.thumb, alt: '' }) : null,
        h('p', { class: 'row-s' }, `First met ${new Date(p.first).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} · seen ${p.seen || 1} ${p.seen === 1 ? 'time' : 'times'}`)),
      field('Name', nm), field('Notes', h('div', null, factsEl, h('div', { class: 'btn-row', style: { marginTop: '8px' } }, nf, btn('Add', addF, 'sm'))))),
    actions: [
      { label: 'Forget this person', cls: 'danger', onclick: (close) => { close(); confirmBox(`Forget ${p.name} and delete their face data?`, () => V.forget(p.name)); return false; }, keep: true },
      { label: 'Save', cls: 'primary', onclick: () => { const v = nm.value.trim(); if (v) S.update(() => { p.name = v; }); } },
    ],
  });
}

// ---------- recent & behaviour ----------
function recentCard(s) {
  const log = s.faceLog.filter((l) => ymd(new Date(l.t)) === ymd()).slice(-6).reverse();
  return card('Today', { sub: 'Who has been seen' },
    log.length ? h('div', { class: 'rows compact' }, log.map((l) => h('div', { class: 'row' }, h('div', { class: 'row-main' }, h('span', { class: 'row-t' }, l.name)), h('span', { class: 'row-s' }, new Date(l.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })))))
      : h('p', { class: 'hint' }, 'Nobody yet. Ask “who came by today?” later.'));
}

function behaviourCard(s) {
  const st = s.settings;
  const sw = (key, title, sub) => h('label', { class: 'switch' },
    h('input', { type: 'checkbox', checked: !!st[key], onchange: (e) => S.update((x) => { x.settings[key] = e.target.checked; }) }),
    h('span', null, h('b', null, title), h('small', null, sub)));
  return card('Behaviour', {},
    h('div', { class: 'form' },
      sw('visionGreet', 'Greet people I know', 'Says hello when someone walks into view (once every few hours).'),
      sw('visionBrief', 'Brief me when I sit down', 'The first time each day it sees you, it reads your briefing.'),
      sw('visionUnknown', 'Mention people I don’t know', 'Says so when an unfamiliar face stays in view.'),
      h('p', { class: 'hint' }, 'Face data is stored only in this browser. Delete it any time from a person’s card. With a Claude key, a photo is sent to Anthropic only when you ask what Jarvis can see.'),
      s.people.length ? h('div', null, btn('Forget everyone', () => confirmBox('Delete every remembered face?', () => V.forgetAll()), 'danger sm')) : null));
}
