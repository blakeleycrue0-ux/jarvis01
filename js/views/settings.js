import { h } from '../util.js';
import * as S from '../store.js';
import { listVoices, speak, voice } from '../voice.js';
import { setCity } from '../weather.js';
import { loadSample } from '../sample.js';
import { card, btn, field, input, select, modal, confirmBox, toast } from '../ui.js';

export function render() {
  const s = S.get();
  const p = s.profile, st = s.settings;
  const set = (fn) => S.update(fn, { silent: true });

  const name = input({ value: p.name, placeholder: 'What should I call you?', oninput: (e) => set((x) => { x.profile.name = e.target.value; }) });
  const city = input({ value: p.city || '', placeholder: 'e.g. Manchester', 'data-key': 'city' });
  const units = select([['c', 'Celsius'], ['f', 'Fahrenheit']], st.units, { onchange: (e) => set((x) => { x.settings.units = e.target.value; }) });
  const cur = input({ value: p.currency, maxlength: 3, style: { maxWidth: '90px' }, oninput: (e) => set((x) => { x.profile.currency = e.target.value || '$'; }) });

  const voices = listVoices().filter((v) => /^en/i.test(v.lang));
  const voiceSel = select([['', 'Automatic (best British voice)'], ...voices.map((v) => [v.name, `${v.name} (${v.lang})`])], st.voice, { onchange: (e) => set((x) => { x.settings.voice = e.target.value; }) });
  const rate = input({ type: 'range', min: '0.7', max: '1.4', step: '0.02', value: st.rate, oninput: (e) => set((x) => { x.settings.rate = +e.target.value; }) });
  const pitch = input({ type: 'range', min: '0.6', max: '1.4', step: '0.02', value: st.pitch, oninput: (e) => set((x) => { x.settings.pitch = +e.target.value; }) });
  const lang = select([['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-AU', 'English (Australia)'], ['en-CA', 'English (Canada)'], ['en-IN', 'English (India)'], ['en-IE', 'English (Ireland)']], st.lang, { onchange: (e) => set((x) => { x.settings.lang = e.target.value; }) });
  const speakMode = select([['voice', 'Only when I speak to it'], ['always', 'Always'], ['never', 'Never']], st.speak, { onchange: (e) => set((x) => { x.settings.speak = e.target.value; }) });
  const auto = h('input', { type: 'checkbox', checked: st.autoListen, onchange: (e) => set((x) => { x.settings.autoListen = e.target.checked; }) });
  const wake = h('input', { type: 'checkbox', checked: st.wake, onchange: (e) => set((x) => { x.settings.wake = e.target.checked; }) });

  const key = input({ type: 'password', value: st.apiKey, placeholder: 'sk-ant-…', autocomplete: 'off', oninput: (e) => set((x) => { x.settings.apiKey = e.target.value.trim(); }) });
  const model = select(S.MODELS.map((m) => [m, m]), st.model, { onchange: (e) => set((x) => { x.settings.model = e.target.value; }) });

  const file = h('input', { type: 'file', accept: 'application/json', style: { display: 'none' }, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); const key = S.get().settings.apiKey; data.settings = { ...(data.settings || {}), apiKey: (data.settings && data.settings.apiKey) || key }; S.replaceAll(data); toast('Backup restored'); } catch { toast('That file is not a Jarvis backup'); }
  } });

  return h('div', { class: 'grid' },
    window.__installEvt ? card('Install Jarvis', { cls: 'span-12', sub: 'Runs in its own window, opens instantly, works offline' }, btn('Install as an app', async () => { const e = window.__installEvt; e.prompt(); await e.userChoice; window.__installEvt = null; S.update(() => {}); }, 'primary')) : null,
    h('div', { class: 'span-6 stack' },
    card('You', {}, h('div', { class: 'form two' }, field('Name', name), field('Currency symbol', cur),
      field('City (for weather)', city, p.geo ? `Using ${p.geo.label}` : 'Weather by Open-Meteo, no account needed'), field('Units', units)),
      h('div', { class: 'btn-row', style: { marginTop: '14px' } }, btn('Save city', async () => { const g = await setCity(city.value.trim()).catch(() => null); toast(g ? `Weather set to ${g.label}` : 'Could not find that place'); }))),
    card('Claude (optional)', { sub: 'Lets Jarvis hold real conversations and write recipes' },
      h('div', { class: 'form' }, field('Anthropic API key', key, 'Stored only in this browser and sent only to api.anthropic.com. Get one at console.anthropic.com.'), field('Model', model)))),
    h('div', { class: 'span-6 stack' },
    card('Voice', { sub: 'Works best in Google Chrome' },
      h('div', { class: 'form' },
        h('label', { class: 'switch' }, wake, h('span', null, h('b', null, 'Require the wake word “Jarvis”'), h('small', null, 'Off means every phrase it hears is treated as a command.'))),
        h('label', { class: 'switch' }, auto, h('span', null, h('b', null, 'Start listening when Jarvis opens'), h('small', null, 'Once Chrome has your microphone permission, Jarvis is hands-free on launch. Install it as an app for the best effect.'))),
        field('Recognition language', lang),
        field('Jarvis speaks replies', speakMode),
        field('Voice', voiceSel),
        field('Speed', rate), field('Pitch', pitch),
        h('div', { class: 'btn-row' }, btn('Test voice', () => speak(`${S.get().profile.name ? S.get().profile.name + ', ' : ''}all systems are online.`), '', 'volume')))),
    card('Your data', { sub: 'Everything is stored on this device only' },
      h('div', { class: 'form' },
        h('div', { class: 'btn-row wrap' },
          btn('Export backup', () => {
            const copy = JSON.parse(JSON.stringify(S.get())); copy.settings.apiKey = ''; // never put your key in a backup file
            const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json' })), download: `jarvis-backup-${new Date().toISOString().slice(0, 10)}.json` });
            document.body.append(a); a.click(); a.remove();
          }),
          btn('Import backup', () => file.click()), file,
          btn('Load sample data', () => confirmBox('This replaces your current data with a demo. Export a backup first if you have real entries.', () => { loadSample(); toast('Sample data loaded'); }, 'Load sample')),
          btn('Erase everything', () => confirmBox('This permanently deletes all data on this device.', () => { S.reset(); toast('Everything erased'); }, 'Erase'), 'danger')),
        h('p', { class: 'hint' }, 'Data lives in your browser’s storage. Clearing site data or switching browsers starts fresh, so export a backup now and then.')))));
}
