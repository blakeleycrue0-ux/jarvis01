// Jarvis' brain: offline intent parser first (instant, free, private),
// Claude with tool-use second (open-ended conversation) when an API key is saved.

import * as S from './store.js';
import * as A from './actions.js';
import { parse } from './nlu.js';
import { bestMatch } from './nlu.js';
import { voice, speak, stopListening, setThinking, shutUp } from './voice.js';
import { today, uid, greeting, relDay, fmtDate } from './util.js';
import * as W from './weather.js';
import * as V from './vision.js';

const mdy = /-US$/i.test(navigator.language || '');
const NAV_LABEL = { dashboard: 'the dashboard', calendar: 'the calendar', money: 'Money', study: 'Study', recipes: 'Recipes', tasks: 'Tasks', habits: 'Habits', notes: 'Notes', jarvis: 'our conversation', settings: 'Settings', vision: 'the camera' };
export const go = (page) => { location.hash = `#/${page}`; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const name = () => S.get().profile.name;

export const HELP = [
  ['Money', ['I spent 20 on groceries', 'I got paid 500', "What's my balance?", 'How much have I spent on food this month?']],
  ['Tasks', ['Remind me to call mum on Friday', 'Add task finish essay, urgent', "What's on my to-do list today?", 'Mark finish essay as done']],
  ['Study', ['I have a chemistry exam on 12 January at 9am', "When's my next exam?", 'Start a focus session for 45 minutes on biology']],
  ['Kitchen', ["What's for dinner?", 'Add eggs and bread to the shopping list', 'Plan lasagna for Saturday', 'How do I make pancakes?']],
  ['Life', ['Take a note: renew passport', 'I did my workout', 'Set a timer for 10 minutes', 'Brief me']],
];

export function chatPush(role, text) {
  S.update((s) => { s.chat.push({ role, text, t: Date.now() }); if (s.chat.length > 120) s.chat.splice(0, s.chat.length - 120); }, { silent: true });
  window.dispatchEvent(new CustomEvent('jarvis:chat', { detail: { role, text } }));
}

// Things Jarvis says on his own (greeting someone who walks into view, timer alerts).
window.addEventListener('jarvis:announce', (e) => {
  const text = e.detail && e.detail.text;
  if (!text) return;
  chatPush('jarvis', text);
  if (S.get().settings.speak !== 'never') speak(text);
});

/** Main entry: text in, reply out (also spoken when appropriate). */
export async function ask(text, source = 'text') {
  text = text.trim();
  if (!text) return '';
  chatPush('user', text);
  setThinking(true);
  let reply;
  try {
    reply = await respond(text);
  } catch (e) {
    console.error(e);
    reply = 'Something went wrong on my end. Try that again.';
  }
  setThinking(false);
  if (reply) {
    chatPush('jarvis', reply);
    const mode = S.get().settings.speak;
    if (mode === 'always' || (mode === 'voice' && source === 'voice')) speak(reply);
  }
  return reply;
}

// Jarvis just asked someone's name: take a bare name (or "I'm Sam") as the answer.
function nameReply(text) {
  const t = text.trim().replace(/^(?:hey |hi |ok |okay )?jarvis[,.!]?\s*/i, '').replace(/[.!?]+$/, '').trim();
  const m = t.match(/^(?:my name is|my name's|i'm|i am|it's|its|they call me|you can call me|call me|this is|his name is|her name is|their name is|name's)\s+([A-Za-z][A-Za-z' -]{1,30})$/i);
  const nm = m ? m[1] : (/^[A-Za-z][A-Za-z'-]{1,20}(?: [A-Za-z][A-Za-z'-]{1,20})?$/.test(t) ? t : null);
  if (!nm || /^(?:yes|no|nope|nothing|stop|cancel|nevermind|never mind|none|skip|later|hello|hi|hey|thanks)$/i.test(nm)) return null;
  if (!m && parse(t, new Date(), { mdy, camera: true })) return null; // a real command, not a name
  return { name: nm, self: !!m && /^(?:my name|i'm|i am|they call me|you can call me|call me)/i.test(t) };
}

async function respond(text) {
  if (V.awaitingName()) {
    const n = nameReply(text);
    if (n) return V.enroll(n.name, { self: n.self });
  }
  const intent = parse(text, new Date(), { mdy, camera: V.cam.on });
  if (intent) {
    const r = await execute(intent, text);
    if (r != null) return r;
  }
  if (S.get().settings.apiKey) return llm(text);
  return pick([
    "I didn't catch an action in that.",
    "I'm not sure how to do that offline.",
    "That one's beyond my built-in commands.",
  ]) + ' Say "help" for what I can do, or add a Claude API key in Settings so I can talk about anything.';
}

// ---------- executing parsed intents ----------
async function execute(i, original) {
  switch (i.type) {
    case 'wake': return 'Yes?';
    case 'sleep': stopListening(); shutUp(); return 'Going quiet. Tap the mic when you need me.';
    case 'cancel': shutUp(); return 'Cancelled.';
    case 'clearChat': S.update((s) => { s.chat = []; }); window.dispatchEvent(new CustomEvent('jarvis:chat', { detail: { clear: true } })); return 'Conversation cleared.';
    case 'nav': go(i.page); return `Opening ${NAV_LABEL[i.page] || i.page}.`;
    case 'sidebar': window.dispatchEvent(new CustomEvent('jarvis:sidebar', { detail: { show: i.show } })); return i.show === true ? 'Sidebar is back.' : i.show === false ? 'Sidebar hidden. Say "show the sidebar" to bring it back.' : 'Done.';
    case 'camera': { if (!i.on) { V.stopCamera(); return 'Camera off.'; } go('vision'); return (await V.startCamera()) ? "Camera on. I'm looking." : V.cam.error; }
    case 'greetFriend': go('vision'); return V.greetFriend();
    case 'lookWho': go('vision'); return V.whoIsHere();
    case 'see': { go('vision'); if (S.get().settings.apiKey) { await V.prepareLook(); return llm(original, { look: true }); } return V.whoIsHere(); }
    case 'rememberFace': { go('vision'); if (!i.name) { V.expectName(); return "Sure. What's their name?"; } return V.enroll(i.name, { self: i.self }); }
    case 'forgetPerson': return i.all ? V.forgetAll() : V.forget(i.name);
    case 'personFact': return V.addFact(i.name, i.text) || A.addNote(i.text);
    case 'listPeople': go('vision'); return V.peopleReport();
    case 'whoCame': return V.whoCameReport(i.day);
    case 'expense': return A.addTransaction({ ...i, type: 'expense' });
    case 'income': return A.addTransaction({ ...i, type: 'income' });
    case 'balance': return A.balanceReport();
    case 'spent': return A.spentReport({ category: i.category, period: i.period, last: i.last });
    case 'budgetLeft': return A.budgetLeft();
    case 'addTask': return A.addTask(i);
    case 'listTasks': return i.date ? A.agendaReport(i.date) : A.tasksReport();
    case 'weather': return W.weatherReport();
    case 'setCity': { try { const g = await W.setCity(i.city); return g ? `Got it. I'll use ${g.label} for the weather.` : `I couldn't find a place called ${i.city}.`; } catch { return "I couldn't reach the location service."; } }
    case 'done': {
      const habit = bestMatch(i.query, S.get().habits, (h) => h.name);
      const task = bestMatch(i.query, S.openTasks(), (t) => t.title);
      if (habit && !task) return A.logHabit(i.query);
      if (task) return A.completeTask(i.query);
      return S.get().settings.apiKey ? null : `I couldn't find "${i.query}" in your tasks or habits.`;
    }
    case 'addExam': { const r = A.addExam(i); return r; }
    case 'nextExam': return A.nextExamReport();
    case 'focus': startFocus(i.minutes, i.subject); go('study'); return `Focus session started: ${i.minutes} minutes${i.subject ? ' on ' + i.subject : ''}. I'll chime when it's done.`;
    case 'studyStats': return A.studyStats();
    case 'timer': return A.addTimer(i.seconds, i.label);
    case 'cancelTimers': return A.clearTimers();
    case 'addGrocery': return A.addGroceries(i.items);
    case 'listGroceries': return A.groceriesReport();
    case 'clearGroceries': S.update((s) => { s.groceries = []; }); return 'Shopping list cleared.';
    case 'dinner': return A.dinnerReport();
    case 'suggestMeal': return A.dinnerReport();
    case 'planMeal': return A.planMeal(i.name, i.date);
    case 'addRecipe': return createRecipe(i.name);
    case 'readRecipe': {
      const r = bestMatch(i.name, S.get().recipes, (x) => x.name);
      if (!r) return S.get().settings.apiKey ? null : `I don't have a recipe for "${i.name}". Say "add recipe ${i.name}" to save one.`;
      go(`recipes/cook/${r.id}`);
      return `${r.name}. You'll need ${r.ingredients.slice(0, 8).join(', ') || 'nothing listed yet'}. I've opened cook mode.`;
    }
    case 'addHabit': return A.addHabit(i.name);
    case 'habitStatus': return A.habitsReport();
    case 'addNote': return A.addNote(i.text);
    case 'time': return `It's ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    case 'date': return `It's ${new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`;
    case 'briefing': { const w = S.get().profile.geo ? await W.getWeather() : null; return `${greeting()}${name() ? ', ' + name() : ''}. ` + (w ? `It's ${w.temp}${w.unit} and ${w.text.toLowerCase()}. ` : '') + A.briefing(); }
    case 'help': go('jarvis'); return 'I can run your money, tasks, exams, recipes, habits and notes. Try: "I spent 20 on groceries", "remind me to call mum Friday", or "when\'s my next exam". The full list is on screen.';
    case 'smalltalk': return smalltalk(i.kind);
    default: return null;
  }
}

function smalltalk(kind) {
  const n = name();
  switch (kind) {
    case 'hello': return pick([`At your service${n ? ', ' + n : ''}.`, `${greeting()}${n ? ', ' + n : ''}. What do you need?`, 'Here. Go ahead.']);
    case 'how': return pick(['Running smoothly, thank you. And you?', 'All systems nominal. What can I do for you?']);
    case 'thanks': return pick(['Any time.', 'My pleasure.', 'Of course.']);
    case 'who': return "I'm Jarvis, your personal assistant. I keep your money, studies, kitchen and day in order.";
    case 'joke': return pick(['I would tell you a UDP joke, but you might not get it.', 'Why did the budget go to therapy? Too many unresolved expenses.', 'I tried to organise a surprise party for your exams, but nobody wanted to come.']);
    default: return 'Yes?';
  }
}

async function createRecipe(recipeName) {
  const key = S.get().settings.apiKey;
  if (key) {
    try {
      const r = await generateRecipe(recipeName);
      const rec = A.addRecipe(r);
      go(`recipes/cook/${rec.id}`);
      return `Saved ${rec.name} with ${rec.ingredients.length} ingredients and ${rec.steps.length} steps. Opening it now.`;
    } catch (e) { console.warn(e); }
  }
  const rec = A.addRecipe({ name: recipeName });
  go(`recipes/edit/${rec.id}`);
  return `Created ${recipeName}. Fill in the ingredients and steps, or add an API key so I can write them for you.`;
}

// ---------- focus sessions (live in the timers list so they survive reloads) ----------
export function startFocus(minutes = 25, subject = '') {
  S.update((s) => {
    s.timers = s.timers.filter((t) => t.kind !== 'focus');
    s.timers.push({ id: uid(), kind: 'focus', label: subject ? `Focus · ${subject}` : 'Focus', subject, minutes, end: Date.now() + minutes * 60000 });
  });
}

// ---------- Claude (optional) ----------
const TOOLS = [
  { name: 'add_transaction', description: 'Log money spent or received.', input_schema: { type: 'object', properties: { amount: { type: 'number' }, type: { type: 'string', enum: ['expense', 'income'] }, category: { type: 'string', description: 'Expense: ' + S.CATEGORIES.join(', ') + '. Income: ' + S.INCOME_CATEGORIES.join(', ') }, note: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD, default today' } }, required: ['amount', 'type'] } },
  { name: 'add_task', description: 'Add a to-do task.', input_schema: { type: 'object', properties: { title: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'integer', description: '0 normal, 1 medium, 2 high' } }, required: ['title'] } },
  { name: 'complete_task', description: 'Mark an open task done by (partial) title.', input_schema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
  { name: 'add_exam', description: 'Add an exam to the study calendar.', input_schema: { type: 'object', properties: { subject: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' }, time: { type: 'string', description: 'HH:MM 24h' }, location: { type: 'string' } }, required: ['subject', 'date'] } },
  { name: 'add_note', description: 'Save a note.', input_schema: { type: 'object', properties: { text: { type: 'string' }, title: { type: 'string' } }, required: ['text'] } },
  { name: 'add_to_shopping_list', description: 'Add items to the shopping list.', input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'string' } } }, required: ['items'] } },
  { name: 'add_recipe', description: 'Save a full recipe to the cookbook.', input_schema: { type: 'object', properties: { name: { type: 'string' }, time: { type: 'string', description: 'e.g. 30 min' }, servings: { type: 'integer' }, tags: { type: 'array', items: { type: 'string' } }, ingredients: { type: 'array', items: { type: 'string' } }, steps: { type: 'array', items: { type: 'string' } } }, required: ['name', 'ingredients', 'steps'] } },
  { name: 'plan_meal', description: 'Plan an existing recipe for a date.', input_schema: { type: 'object', properties: { recipe: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['recipe', 'date'] } },
  { name: 'log_habit', description: 'Log a habit as done today.', input_schema: { type: 'object', properties: { habit: { type: 'string' } }, required: ['habit'] } },
  { name: 'start_timer', description: 'Start a countdown timer.', input_schema: { type: 'object', properties: { seconds: { type: 'integer' }, label: { type: 'string' } }, required: ['seconds'] } },
  { name: 'navigate', description: 'Open a page of the app.', input_schema: { type: 'object', properties: { page: { type: 'string', enum: ['dashboard', 'calendar', 'money', 'study', 'recipes', 'tasks', 'habits', 'notes', 'jarvis', 'settings'] } }, required: ['page'] } },
  { name: 'get_weather', description: 'Current weather and today\'s forecast for the user\'s saved city.', input_schema: { type: 'object', properties: {} } },
  { name: 'look_through_camera', description: "Look through the user's camera right now and see what is in front of it. Use when asked what you can see, to read or identify an object, or to comment on the scene. Returns the photo plus who the on-device face recogniser recognises.", input_schema: { type: 'object', properties: {} } },
  { name: 'remember_person', description: "Learn the face currently in front of the camera under a name (the user said who it is).", input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
  { name: 'forget_person', description: 'Forget a remembered person and delete their face data.', input_schema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] } },
  { name: 'add_person_fact', description: 'Remember a fact about a known person (likes, birthday, how you met).', input_schema: { type: 'object', properties: { name: { type: 'string' }, fact: { type: 'string' } }, required: ['name', 'fact'] } },
  { name: 'who_is_here', description: 'Report who is in front of the camera, by the on-device face recogniser.', input_schema: { type: 'object', properties: {} } },
  { name: 'list_people', description: 'List the people whose faces are remembered.', input_schema: { type: 'object', properties: {} } },
  { name: 'get_overview', description: 'Fresh snapshot of the user\'s data (balance, tasks, exams, habits, meals).', input_schema: { type: 'object', properties: {} } },
];

async function runTool(n, a) {
  switch (n) {
    case 'add_transaction': return A.addTransaction(a);
    case 'add_task': return A.addTask(a);
    case 'complete_task': return A.completeTask(a.title) || `No open task matches "${a.title}".`;
    case 'add_exam': return A.addExam(a);
    case 'add_note': return A.addNote(a.text, a.title);
    case 'add_to_shopping_list': return A.addGroceries(a.items || []);
    case 'add_recipe': { const r = A.addRecipe(a); return `Saved recipe "${r.name}".`; }
    case 'plan_meal': return A.planMeal(a.recipe, a.date);
    case 'log_habit': return A.logHabit(a.habit) || `No habit matches "${a.habit}".`;
    case 'start_timer': return A.addTimer(a.seconds, a.label);
    case 'navigate': go(a.page); return `Opened ${a.page}.`;
    case 'get_weather': return W.weatherReport();
    case 'get_overview': return JSON.stringify(A.snapshot());
    case 'look_through_camera': {
      if (!(await V.prepareLook())) return V.cam.error || 'The camera is not available.';
      const data = V.frameBase64();
      if (!data) return 'The camera is not ready yet.';
      return { blocks: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: V.faceSummary() }] };
    }
    case 'remember_person': go('vision'); return V.enroll(a.name);
    case 'forget_person': return V.forget(a.name);
    case 'add_person_fact': return V.addFact(a.name, a.fact) || `I don't know anyone called ${a.name}.`;
    case 'who_is_here': return V.whoIsHere();
    case 'list_people': return V.peopleReport();
    default: return 'Unknown tool.';
  }
}

async function callClaude(body) {
  const { apiKey } = S.get().settings;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json()).error?.message || ''; } catch { /* ignore */ }
    const err = new Error(`API ${res.status}: ${detail}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function systemPrompt() {
  const n = name();
  return `You are JARVIS, ${n ? n + "'s" : "the user's"} personal AI assistant, living inside their personal dashboard (money, study and exams, recipes, tasks, habits, notes).
Voice: calm, sharp, quietly witty, like a very capable butler with modern manners. Never gushing, never use emoji.
Your replies are often spoken aloud, so write plain sentences only: no markdown, no bullet points, no headings. Keep it to one or two short sentences unless the user asks for more detail (recipes and explanations can be longer, still plain prose).
You can see through the user's camera with look_through_camera, and you remember people by face using the on-device recogniser (remember_person, who_is_here, add_person_fact). Never identify anyone from their face yourself: a person's name comes only from the recogniser text or from the user telling you. Describe what you see plainly and briefly.
You can act on the dashboard with tools. Always use a tool to change data, and only say it's done after the tool result confirms it. Resolve relative dates yourself (today is ${today()}, ${new Date().toLocaleDateString([], { weekday: 'long' })}) and pass YYYY-MM-DD.
If asked something outside the dashboard (study help, general questions, advice), just answer well and briefly.
Current data snapshot: ${JSON.stringify(A.snapshot())}`;
}

async function llm(text, opts = {}) {
  const { model } = S.get().settings;
  const history = S.get().chat.slice(-11, -1).map((c) => ({ role: c.role === 'user' ? 'user' : 'assistant', content: c.text }));
  // API requires alternating roles starting with user
  const msgs = [];
  for (const h of history) { if (msgs.length && msgs[msgs.length - 1].role === h.role) msgs[msgs.length - 1].content += '\n' + h.content; else msgs.push({ ...h }); }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  if (msgs.length && msgs[msgs.length - 1].role === 'user') msgs[msgs.length - 1].content += '\n' + text; else msgs.push({ role: 'user', content: text });
  if (opts.look) {
    const data = V.frameBase64();
    const last = msgs[msgs.length - 1];
    if (data) last.content = [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }, { type: 'text', text: `${last.content}\n\n(${V.faceSummary()})` }];
  }

  try {
    for (let round = 0; round < 6; round++) {
      const data = await callClaude({ model: model || S.MODELS[0], max_tokens: 900, system: systemPrompt(), tools: TOOLS, messages: msgs });
      const textOut = data.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim();
      const uses = data.content.filter((b) => b.type === 'tool_use');
      if (data.stop_reason !== 'tool_use' || !uses.length) return textOut || 'Done.';
      msgs.push({ role: 'assistant', content: data.content });
      const results = [];
      for (const u of uses) { let out; try { out = await runTool(u.name, u.input || {}); } catch (e) { out = 'Error: ' + e.message; } results.push({ type: 'tool_result', tool_use_id: u.id, content: out && out.blocks ? out.blocks : String(out) }); }
      msgs.push({ role: 'user', content: results });
    }
    return 'That took more steps than I expected. Check the dashboard to see what went through.';
  } catch (e) {
    if (e.status === 401) return "Your Claude API key was rejected. Check it in Settings.";
    if (e.status === 404) return `The model "${S.get().settings.model}" wasn't found. Pick another in Settings.`;
    if (e.status === 429) return 'The language model is rate limited right now. Give it a minute.';
    if (e.status === 400 && /credit/i.test(e.message)) return 'Your Anthropic account is out of credit.';
    console.warn(e);
    return "I can't reach the language model right now, but my built-in commands still work.";
  }
}

async function generateRecipe(recipeName) {
  const data = await callClaude({
    model: S.get().settings.model || S.MODELS[0], max_tokens: 1200,
    system: 'You write concise home-cook recipes. Reply with ONLY minified JSON: {"name":string,"time":string,"servings":number,"tags":string[],"ingredients":string[],"steps":string[]}. Ingredients include quantities. 5-9 short steps.',
    messages: [{ role: 'user', content: `Recipe: ${recipeName}` }],
  });
  const txt = data.content.map((b) => b.text || '').join('');
  const json = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  return { ...json, name: json.name || recipeName };
}
