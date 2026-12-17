import { h, uid, debounce } from '../util.js';
import * as S from '../store.js';
import { card, btn, iconBtn, empty, confirmBox } from '../ui.js';

let q = '';

export function render({ args = [] } = {}) {
  const s = S.get();
  const notes = [...s.notes].sort((a, b) => b.updated - a.updated).filter((n) => !q || (n.title + ' ' + n.body).toLowerCase().includes(q.toLowerCase()));
  const cur = s.notes.find((n) => n.id === args[0]) || notes[0];

  const list = h('div', { class: 'note-list' }, notes.map((n) => h('a', { class: `note-item ${cur && n.id === cur.id ? 'on' : ''}`, href: `#/notes/${n.id}`, 'data-id': n.id },
    h('b', null, n.title || 'Untitled'), h('span', null, n.body.replace(/\s+/g, ' ').slice(0, 70) || 'Empty note'),
    h('small', null, new Date(n.updated).toLocaleDateString([], { day: 'numeric', month: 'short' })))));

  const newNote = () => { const n = { id: uid(), title: '', body: '', updated: Date.now() }; S.update((st) => st.notes.unshift(n)); location.hash = `#/notes/${n.id}`; setTimeout(() => document.querySelector('.note-title')?.focus(), 80); };

  let editor;
  if (cur) {
    const save = debounce(() => {}, 1);
    const title = h('input', { class: 'note-title', placeholder: 'Title', value: cur.title, 'data-key': 'note-title' });
    const body = h('textarea', { class: 'note-body', placeholder: 'Start writing…', 'data-key': 'note-body' }, cur.body);
    const touch = () => {
      cur.title = title.value; cur.body = body.value; cur.updated = Date.now();
      S.update(() => {}, { silent: true });
      const item = document.querySelector(`.note-item[data-id="${cur.id}"]`);
      if (item) { item.querySelector('b').textContent = cur.title || 'Untitled'; item.querySelector('span').textContent = cur.body.replace(/\s+/g, ' ').slice(0, 70) || 'Empty note'; }
    };
    title.addEventListener('input', touch); body.addEventListener('input', touch);
    editor = h('div', { class: 'editor' },
      h('div', { class: 'editor-bar' }, h('span', { class: 'row-s' }, `Edited ${new Date(cur.updated).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`), iconBtn('trash', 'Delete note', () => confirmBox('Delete this note?', () => { S.update((st) => { st.notes = st.notes.filter((n) => n.id !== cur.id); }); location.hash = '#/notes'; }), 'ghost sm')),
      title, body);
  }

  return h('div', { class: 'grid' },
    card('Notes', { cls: 'span-12 notes-card', action: h('div', { class: 'filters' }, h('input', { class: 'in sm', placeholder: 'Search notes', value: q, 'data-key': 'nq', oninput: (e) => { q = e.target.value; S.update(() => {}); } }), btn('New note', newNote, 'primary', 'plus')) },
      notes.length || cur ? h('div', { class: 'notes-split' }, list, editor || empty('Pick a note.')) : empty('No notes yet.', h('p', { class: 'hint' }, 'Say “Jarvis, take a note: …” or press New note.'))));
}
