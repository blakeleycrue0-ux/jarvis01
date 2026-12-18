// Offline natural-language understanding. Pure functions, no DOM, fully unit-testable.
// parse(text, now) -> { type, ...fields } | null. Works without any API key.

import { ymd, addDays, WEEKDAYS } from './util.js';

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)';
const monthIdx = (s) => MONTH_NAMES.findIndex((m) => m.startsWith(s.slice(0, 3)));
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, sixty: 60, half: 0.5 };
const toNum = (s) => (/^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NUMW[s]);

// ---------- dates & times ----------
export function parseDate(t, now = new Date(), { mdy = false } = {}) {
  const base = ymd(now);
  const ret = (date, m) => ({ date, matched: m[0] });
  let m;
  if ((m = t.match(/\bday after tomorrow\b/))) return ret(addDays(base, 2), m);
  if ((m = t.match(/\b(?:tomorrow|tmrw)\b/))) return ret(addDays(base, 1), m);
  if ((m = t.match(/\b(?:today|tonight|this evening|this afternoon|this morning)\b/))) return ret(base, m);
  if ((m = t.match(/\bin (\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve) (day|week|month)s?\b/))) {
    const n = toNum(m[1]);
    if (m[2] === 'month') { const d = new Date(now); d.setMonth(d.getMonth() + n); return ret(ymd(d), m); }
    return ret(addDays(base, n * (m[2] === 'week' ? 7 : 1)), m);
  }
  if ((m = t.match(/\bnext week\b/))) return ret(addDays(base, 7), m);
  if ((m = t.match(/\bnext month\b/))) { const d = new Date(now); d.setMonth(d.getMonth() + 1); return ret(ymd(d), m); }

  const dm = t.match(new RegExp(`\\b(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${MONTH_RE}\\b`));
  const md = t.match(new RegExp(`\\b${MONTH_RE} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?\\b`));
  if (dm || md) {
    const day = parseInt(dm ? dm[1] : md[2], 10);
    const mon = monthIdx(dm ? dm[2] : md[1]);
    if (day >= 1 && day <= 31 && mon >= 0) {
      let d = new Date(now.getFullYear(), mon, day);
      if (ymd(d) < base) d = new Date(now.getFullYear() + 1, mon, day);
      return ret(ymd(d), dm || md);
    }
  }
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    let a = +m[1], b = +m[2];
    let day = mdy ? b : a, mon = mdy ? a : b;
    if (mon > 12) [day, mon] = [mon, day];
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      let y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : now.getFullYear();
      let d = new Date(y, mon - 1, day);
      if (!m[3] && ymd(d) < base) d = new Date(y + 1, mon - 1, day);
      return ret(ymd(d), m);
    }
  }
  const wd = t.match(new RegExp(`\\b(?:(next|this|on|by|before) )?(${WEEKDAYS.map((w) => w.toLowerCase()).join('|')})\\b`));
  if (wd) {
    const idx = WEEKDAYS.findIndex((w) => w.toLowerCase() === wd[2]);
    let diff = (idx - now.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    return ret(addDays(base, diff), wd);
  }
  return null;
}

export function parseTime(t) {
  let m;
  if ((m = t.match(/\b(?:at |@ )?(\d{1,2})(?::(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)/))) {
    let hh = +m[1] % 12; if (/p/.test(m[3])) hh += 12;
    return { time: `${String(hh).padStart(2, '0')}:${m[2] || '00'}`, matched: m[0] };
  }
  if ((m = t.match(/\bat (\d{1,2}):(\d{2})\b/))) return { time: `${m[1].padStart(2, '0')}:${m[2]}`, matched: m[0] };
  if ((m = t.match(/\bat (noon|midday)\b/))) return { time: '12:00', matched: m[0] };
  return null;
}

// ---------- money ----------
const AMT = '(?:[£$€]\\s?)?(\\d[\\d,]*(?:\\.\\d{1,2})?)(\\s?k\\b)?';
const CUR = '(?:\\s?(?:dollars?|bucks|pounds?|quid|euros?|usd|gbp|eur|aud|cad))?';
const amount = (num, k) => parseFloat(num.replace(/,/g, '')) * (k ? 1000 : 1);

const CAT_RULES = [
  ['Groceries', /\b(grocer\w*|supermarket|tesco|aldi|lidl|walmart|costco|sainsbury\w*|woolworths|coles|waitrose|asda|food shop|veg|vegetables|milk|bread|eggs|fruit|food)\b/],
  ['Eating out', /\b(lunch|dinner|breakfast|coffee|caf[eé]|restaurant|takeaway|take-?out|pizza|burger|mcdonald\w*|starbucks|uber eats|deliveroo|snack|drinks?|beer|pub|bar|kebab|sushi|nandos|subway|brunch|tea)\b/],
  ['Transport', /\b(bus|train|uber|taxi|cab|fuel|petrol|gas|parking|tube|metro|ticket|flight|lyft|tram|transport|fare|oyster)\b/],
  ['Bills & rent', /\b(rent|bills?|electric\w*|water|internet|wi-?fi|phone|subscription|insurance|netflix|spotify|utilities|council tax|mortgage)\b/],
  ['Fun', /\b(movie|cinema|games?|gaming|concert|fun|party|club|entertainment|steam|festival|bowling|hobby)\b/],
  ['Shopping', /\b(clothes|clothing|shoes|trainers|amazon|shop|shopping|gift|jacket|shirt|jeans|dress|ebay|hoodie|sneakers)\b/],
  ['Health', /\b(doctor|pharmacy|medicine|gym|dentist|health|prescription|vitamins|haircut|barber)\b/],
  ['Study', /\b(books?|course|tuition|school|uni|university|stationery|textbooks?|exam fee|college|notebook|laptop)\b/],
];
export function guessCategory(text) {
  for (const [cat, re] of CAT_RULES) if (re.test(text)) return cat;
  return 'Other';
}

// ---------- matching ----------
export function norm(s) { return s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
export function bestMatch(query, items, key = (x) => x) {
  const q = norm(query);
  if (!q) return null;
  const qt = q.split(' ').filter((w) => !['the', 'a', 'an', 'my', 'to', 'of', 'task', 'habit', 'for', 'and'].includes(w));
  let best = null, score = 0;
  for (const it of items) {
    const n = norm(key(it));
    if (!n) continue;
    let s = 0;
    if (n === q) s = 100;
    else if (n.includes(q) || q.includes(n)) s = 60 + Math.min(n.length, q.length);
    else {
      const nt = n.split(' ');
      const hit = qt.filter((w) => nt.some((x) => x === w || (w.length > 3 && (x.startsWith(w) || w.startsWith(x))))).length;
      s = qt.length ? (hit / qt.length) * 50 : 0;
    }
    if (s > score) { score = s; best = it; }
  }
  return score >= 25 ? best : null;
}

const NAV = {
  dashboard: /^(dashboard|home|overview|main|start)$/,
  money: /^(money|finances?|finance|budget|spending|bank|cash|wallet)$/,
  study: /^(study|studies|exams?|school|uni|university|revision)$/,
  recipes: /^(recipes?|food|cooking|kitchen|meals?|meal plan|cookbook)$/,
  tasks: /^(tasks?|to-?dos?|to do|to do list|todo list|tasks list|reminders?)$/,
  calendar: /^(calendar|agenda|schedule|diary|planner|timetable|month)$/,
  habits: /^(habits?|routines?|streaks?)$/,
  notes: /^(notes?|notebook|notepad|journal)$/,
  jarvis: /^(jarvis|chat|conversation|assistant)$/,
  settings: /^(settings?|preferences|options|setup)$/,
  vision: /^(vision|camera|webcam|people|faces?|face recognition|face id|friends|who i know)$/,
};

const NOT_NAMES = new Set(('a an the my your our his her their so very great good nice awesome amazing not it here there fine ok okay done ready late tired hungry right wrong true cool funny weird strange nothing something everything what who how why when where broken perfect beautiful correct wrong me you him them us this that one two three').split(' '));
const titleCase = (n) => n.replace(/\b[a-z]/g, (c) => c.toUpperCase());
const NAME = "([a-z][a-z'-]{1,20}(?: [a-z][a-z'-]{1,20})?)";
const okName = (n) => n && !n.split(' ').some((w) => NOT_NAMES.has(w));

// ---------- main parser ----------
export function parse(raw, now = new Date(), opts = {}) {
  let t = ' ' + raw.toLowerCase().replace(/[“”"]/g, '').replace(/[’]/g, "'") + ' ';
  if (/^\s*(?:open|go to|show(?: me)?|take me to|switch to)(?: the| my)?\s+jarvis(?: page| chat)?[.!?]?\s*$/.test(t)) return { type: 'nav', page: 'jarvis' };
  t = t.replace(/^\s*(?:(?:hey|hi|ok|okay|yo)\s+)?jarvis\b[,.!:]?\s*/, ' ').replace(/[,.]?\s*\bjarvis[.!?]?\s*$/, ' ');
  t = t.replace(/^(?:\s*(?:please|could you|can you|would you|will you|kindly|i want you to|i'd like you to|go ahead and)\b[,]?)+/g, ' ').replace(/\bplease\s*$/g, ' ');
  t = t.replace(/[.!?]+\s*$/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return { type: 'wake' };
  let m;

  // --- voice / session control
  if (/^(stop listening|go to sleep|sleep|mute( yourself)?|be quiet|shut up|silence|that's all|that will be all|goodnight|good night)$/.test(t)) return { type: 'sleep' };
  if (/^(stop|cancel|never ?mind|forget it|nothing)$/.test(t)) return { type: 'cancel' };
  if (/^(clear|reset|wipe) (the |my )?(chat|conversation|history)$/.test(t)) return { type: 'clearChat' };

  // --- sidebar
  if ((m = t.match(/^(hide|close|collapse|remove|get rid of|minimi[sz]e|show|open|bring back|expand|toggle|unhide)(?: the| my)? (?:side ?bar|side menu|side panel|menu|navigation)(?: bar)?$/))) {
    return { type: 'sidebar', show: /^(show|open|bring back|expand|unhide)$/.test(m[1]) ? true : m[1] === 'toggle' ? null : false };
  }

  // --- camera & faces
  if ((m = t.match(/^(?:turn|switch) (on|off) (?:the |your )?(?:camera|webcam|eyes|vision)$/)) || (m = t.match(/^(open|start|stop|close|enable|disable) (?:the |your )?(?:camera|webcam)$/))) return { type: 'camera', on: /^(on|open|start|enable)$/.test(m[1]) };
  if (/^stop (?:looking|watching)$/.test(t)) return { type: 'camera', on: false };
  if (/\b(?:hello|hi|hey|greet|welcome)\b.*\b(?:my|our)\s+(?:friends?|mates?|buddy|buddies|brother|sister|mum|mom|dad|girlfriend|boyfriend|partner|colleague|guests?|cousin|teacher|family|flatmate|roommate|neighbou?r)\b|\b(?:meet|introduce yourself to) (?:my|our) \w+|^(?:say )?(?:hello|hi|hey) to (?:him|her|them|everyone|everybody)$|^(?:greet|welcome) (?:him|her|them|everyone|the guests?)$/.test(t)) return { type: 'greetFriend' };
  if (/\bwho(?:'s| is| are) (?:that|this|there|here|in front of (?:you|me|the camera)|on (?:the )?camera|at the door|with me)\b|\bwho do you (?:see|recogni[sz]e)\b|\bwho can you see\b|\bcan you (?:see|recogni[sz]e) (?:me|him|her|us|them|who)\b|\bdo you (?:know|recogni[sz]e) (?:me|him|her|us|them|this (?:person|guy|girl|man|woman))\b/.test(t)) return { type: 'lookWho' };
  if (/^(?:what|whatcha) (?:do you|can you) see$|^(?:look at|check out|have a look at) (?:this|that|what i'm holding|what i have|my \w+)$/.test(t) || (opts.camera && /^(?:what(?:'s| is) (?:this|that)(?: in my hand)?|read (?:this|that|it)|what am i (?:holding|wearing|doing))$/.test(t))) return { type: 'see' };
  if (/\b(?:who (?:do you|have you) (?:know|met|remember)|list (?:the |all )?(?:people|faces)|people you know|faces you know)\b/.test(t)) return { type: 'listPeople' };
  if (/\bwho (?:came|came by|visited|dropped by|stopped by|has come|has been|was (?:here|around|there|in|at)|came over)\b/.test(t)) return { type: 'whoCame', day: /yesterday/.test(t) ? 'yesterday' : 'today' };
  if (opts.camera || /\bface\b/.test(t)) {
    if ((m = t.match(/^(?:(?:remember|learn|save) (?:my |this |his |her |their )?face)(?: as ([a-z' -]+))?$/))) return { type: 'rememberFace', name: m[1] && okName(m[1].trim()) ? titleCase(m[1].trim()) : null };
  }
  if (opts.camera) {
    if ((m = t.match(new RegExp(`^(?:this|that) is (?:my (?:friend|mate|buddy|brother|sister|cousin|colleague|partner) )?${NAME}$`))) && okName(m[1])) return { type: 'rememberFace', name: titleCase(m[1]), self: false };
    if ((m = t.match(new RegExp(`^(?:his|her|their) name is ${NAME}$`))) && okName(m[1])) return { type: 'rememberFace', name: titleCase(m[1]), self: false };
    if ((m = t.match(new RegExp(`^(?:my name is|call me|remember me as|you can call me) ${NAME}$`))) && okName(m[1])) return { type: 'rememberFace', name: titleCase(m[1]), self: true };
    if ((m = t.match(new RegExp(`^(?:call (?:him|her|them)|remember (?:him|her|them|this (?:person|guy|girl|man|woman)|my friend) as|meet) ${NAME}$`))) && okName(m[1])) return { type: 'rememberFace', name: titleCase(m[1]), self: false };
  }
  if ((m = t.match(new RegExp(`^forget (?:about |the face of |the person |person )?(everyone|everybody|all (?:the )?(?:faces|people)|${NAME})$`))) && !/^(it|that|this|me|nothing)$/.test(m[1])) return { type: 'forgetPerson', all: /^(everyone|everybody|all)/.test(m[1]), name: titleCase(m[1]) };
  if ((m = t.match(/^remember (?:that )?([a-z][a-z'-]{1,20})(?:'s| (?:is|are|likes?|loves?|hates?|has|works|lives|plays|studies|wants|needs|prefers|drinks|eats|was|can't|doesn't|does|birthday))\b.*$/)) && okName(m[1])) return { type: 'personFact', name: titleCase(m[1]), text: cap(clean(t.replace(/^remember (?:that )?/, ''))) };

  // --- navigation (bare verb + page name)
  if ((m = t.match(/^(?:open|go to|go|show|show me|take me to|switch to|pull up|bring up|navigate to|view|see)\s+(?:me )?(?:to )?(?:the |my |your )?(.+?)(?: page| tab| screen| section| view)?$/))) {
    const target = m[1].trim();
    for (const [page, re] of Object.entries(NAV)) if (re.test(target)) return { type: 'nav', page };
  }
  if (/^(?:dashboard|home)$/.test(t)) return { type: 'nav', page: 'dashboard' };

  // --- timers
  if ((m = t.match(/^(?:set|start|create)(?: a| an)? (?:timer|alarm|countdown)(?: for| of)? (\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty|half)(?: and a half)? ?(second|sec|minute|min|hour|hr)s?(?: (?:called|for|to) (.+))?$/)
      || t.match(/^(?:timer|alarm)(?: for)? (\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty|half) ?(second|sec|minute|min|hour|hr)s?(?: (?:called|for|to) (.+))?$/)
      || t.match(/^remind me in (\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|sixty|half) ?(second|sec|minute|min|hour|hr)s?(?: to (.+))?$/))) {
    const n = toNum(m[1]);
    const unit = m[2].startsWith('h') ? 3600 : m[2].startsWith('s') ? 1 : 60;
    return { type: 'timer', seconds: Math.round(n * unit), label: (m[3] || '').trim() };
  }
  if (/^(stop|cancel|clear|delete) (the |my |all )?(timers?|alarms?)$/.test(t)) return { type: 'cancelTimers' };

  // --- study sessions
  if ((m = t.match(/^(?:start|begin|run|kick off)(?: a| an| my)? (?:focus|pomodoro|study|revision)(?: session| timer| block)?(?: for (\d+) ?(?:minutes?|mins?))?(?: (?:on|for) (.+))?$/))) {
    return { type: 'focus', minutes: m[1] ? +m[1] : 25, subject: (m[2] || '').trim() };
  }
  if (/how (?:much|long) (?:have i|did i) (?:studied|study|revised)/.test(t)) return { type: 'studyStats' };

  // --- money: expenses
  if ((m = t.match(new RegExp(`\\b(?:bought|got) (?:an? |some |the )?(.+?) for ${AMT}${CUR}$`)))) {
    return { type: 'expense', amount: amount(m[2], m[3]), note: m[1], category: guessCategory(m[1]), ...tryDate(t, now, opts) };
  }
  if ((m = t.match(new RegExp(`\\b(?:spent|(?<!got |was )paid|blew|dropped|used|cost me|it cost me|that cost me)\\s+(?:about |around |roughly |like )?${AMT}${CUR}\\s*(?:on|for|at|in|towards|to)?\\s*(.*)$`)))) {
    let note = clean(m[3]);
    const d = tryDate(note, now, opts); note = d.matchedText ? clean(note.replace(d.matchedText, '')) : note;
    return { type: 'expense', amount: amount(m[1], m[2]), note, category: guessCategory(note || t), date: d.date };
  }
  if ((m = t.match(new RegExp(`^(?:add|log|record|put|enter)\\s+(?:an? |a new )?(?:expense|spend|spending|purchase|payment|transaction)\\s*(?:of |for )?${AMT}${CUR}\\s*(?:on|for|at|in|to)?\\s*(.*)$`)))
      || t.match(new RegExp(`^(?:add|log|record|put|enter)\\s+${AMT}${CUR}\\s*(?:on|for|at|to)\\s+(.+)$`))) {
    const hasCur = /[£$€]|dollars?|bucks|pounds?|quid|euros?/.test(t) || /expense|spend|purchase|payment/.test(t);
    if (hasCur) {
      const note = clean(m[3]);
      return { type: 'expense', amount: amount(m[1], m[2]), note, category: guessCategory(note || t) };
    }
  }

  // --- money: income
  if ((m = t.match(new RegExp(`\\b(?:got paid|was paid|i got|received|earned|made|got sent|deposited|add(?: an?)? income(?: of)?|log(?: an?)? income(?: of)?|income of|salary of|paycheck of|payday)\\s*(?:about |around )?${AMT}${CUR}\\s*(?:from|for|as|on|by|in)?\\s*(.*)$`)))) {
    if (!/\bgot (?:\d+ )?(tasks?|exams?)\b/.test(t) && (/[£$€]/.test(t) || /dollars?|bucks|pounds?|quid|euros?|paid|received|earned|income|salary|paycheck|payday|deposit/.test(t))) {
      const note = clean(m[3]);
      return { type: 'income', amount: amount(m[1], m[2]), note: note || 'Income', category: /allowance|pocket/.test(t) ? 'Allowance' : /gift|birthday/.test(t) ? 'Gift' : /job|work|salary|wage|pay/.test(t) ? 'Job' : 'Other' };
    }
  }

  // --- money: queries
  if (/\b(balance|how much (?:money |cash )?(?:do i have|have i got|am i worth|i got)|what do i have in (?:the )?bank|am i broke|my money)\b/.test(t) && !/spent|spend/.test(t)) return { type: 'balance' };
  if ((m = t.match(/^how much (?:have i |did i |i |am i )?(?:spent|spend|spending)(?: so far)?(?: on (.+?))?(?: (this|last) (week|month|year))?$/))
      || (m = t.match(/^(?:what(?:'s| is| was)|show(?: me)?) (?:my )?(?:total )?spending(?: on (.+?))?(?: (this|last) (week|month))?$/))) {
    const cat = m[1] ? (/^(?:food|eating|meals?|food and drink|dining)$/.test(m[1].trim()) ? 'Food' : guessCategory(m[1])) : null;
    return { type: 'spent', category: cat && cat !== 'Other' ? cat : null, what: m[1] || '', period: m[3] || 'month', last: m[2] === 'last' };
  }
  if (/\b(budget left|left (?:in|of|for) (?:my |the )?budget|remaining budget|how am i doing (?:on|with) (?:my )?budget|can i afford)\b/.test(t)) return { type: 'budgetLeft' };

  // --- exams
  if (/\b(next|upcoming|first) (exam|test)s?\b|\bwhen(?:'s| is| are) (?:my )?(?:exams?|tests?)\b|how (?:long|many days) (?:until|till|before|to) (?:my )?(?:next |the )?(?:exam|test)|\bexam countdown\b|\bmy exams\b.*\b(?:when|list)\b|\bwhat exams\b/.test(t)) return { type: 'nextExam' };
  if (/\b(exam|test)\b/.test(t) && /\b(add|have|got|schedule|set|there's|there is|i've|put|book|booked|create)\b/.test(t) && !/^how |^when |^what /.test(t)) {
    const d = parseDate(t, now, opts);
    if (d) {
      const tm = parseTime(t);
      let rest = t.replace(d.matched, ' ');
      if (tm) rest = rest.replace(tm.matched, ' ');
      let subject = '';
      let sm;
      if ((sm = rest.match(/\b(?:an?|my|the|new)\s+([a-z][a-z &'-]*?)\s+(?:exam|test|final|midterm)\b/))) subject = sm[1];
      else if ((sm = rest.match(/\b(?:exam|test)\s+(?:in|for|on|about)\s+([a-z][a-z &'-]*?)(?:\s+(?:on|at|in|next|this)\b|$)/))) subject = sm[1];
      else if ((sm = rest.match(/\b([a-z][a-z &'-]*?)\s+(?:exam|test)\b/))) subject = sm[1];
      if (!subject.replace(/\b(add|have|got|schedule|set|there's|there is|i've|i|put|book|booked|create|an?|my|the|new)\b/g, '').trim() && (sm = rest.match(/\b(?:exam|test)\s+([a-z][a-z &'-]*?)\s*$/))) subject = sm[1];
      subject = subject.replace(/\b(add|have|got|schedule|set|there's|there is|i've|i|put|book|booked|create|an?|my|the|new|exam|test)\b/g, ' ').replace(/\s+/g, ' ').trim();
      return { type: 'addExam', subject: subject || 'Exam', date: d.date, time: tm ? tm.time : '' };
    }
  }

  // --- tasks
  if ((m = t.match(/^(?:mark |tick |check )?(?:off )?(?:the )?(?:task )?(.+?) (?:as )?(?:done|complete|completed|finished)$/)) && !/^(?:i'm|i am|it's|we're)\b/.test(t)) return { type: 'done', query: clean(m[1]) };
  if ((m = t.match(/^(?:i(?:'ve| have)? )?(?:complete|completed|finish|finished|done with|did|tick off|check off|cross off|mark off|ticked off|checked off|crossed off|log|logged|just did|just finished|just completed)\s+(?:my |the |a |an )?(?:task |habit )?(.+)$/))) return { type: 'done', query: clean(m[1]) };
  if (/\b(what(?:'s| is| are| do i have)?|list|read|tell me|show me)\b.*\b(tasks?|to-?dos?|agenda|on today|due today|my day|schedule|plan for)\b/.test(t) || /^what do i (?:have|need) (?:to do )?(today|tomorrow|this week)$/.test(t) || /^what(?:'s| is) (?:on )?(?:for )?(?:today|tomorrow)$/.test(t) || /^what do i need to do/.test(t)) {
    const d = parseDate(t, now, opts);
    return { type: 'listTasks', date: d ? d.date : null, all: !d && /all|every/.test(t) };
  }
  if ((m = t.match(/^(?:add|create|make|new|put|set)\s+(?:an? |a new )?(?:task|to-?do|todo|reminder)(?: for me)?\s*(?:to|called|named|:|that says)?\s*(.+)$/))
      || (m = t.match(/^(?:remind me|don't let me forget|do not let me forget|remember)\s+(?:to |about )?(.+)$/))
      || (m = t.match(/^(?:add|put) (.+?) (?:to|on|onto|in) (?:my |the )?(?:to-?do|task|tasks)(?: list)?$/))
      || (m = t.match(/^(?:i (?:need|have|got|gotta|must|should)(?: got)? to|i've got to|i must) (.+)$/))) {
    let title = m[1];
    const d = parseDate(title, now, opts);
    if (d) title = title.replace(d.matched, ' ');
    const tm = parseTime(title); if (tm) title = title.replace(tm.matched, ' ');
    let priority = 0;
    if (/\b(urgent|high priority|important|asap|top priority)\b/.test(title)) { priority = 2; title = title.replace(/\b(urgent(ly)?|high priority|important|asap|top priority)\b/g, ' '); }
    else if (/\blow priority\b/.test(title)) { priority = 0; title = title.replace(/\blow priority\b/g, ' '); }
    title = clean(title.replace(/\b(on|by|before|for|at|due)\s*$/g, '').replace(/^that i /, ''));
    if (title) return { type: 'addTask', title: cap(title), due: d ? d.date : '', priority };
  }

  // --- groceries
  if ((m = t.match(/^(?:add|put|get|buy|we need|i need|need)\s+(.+?)\s+(?:to|on|onto|in) (?:my |the |our )?(?:grocery|groceries|shopping|shop|supermarket)(?: list)?$/))) {
    return { type: 'addGrocery', items: splitList(m[1]) };
  }
  if (/\b(what(?:'s| is)? ?(?:on )?(?:my |the |our )?(?:grocery|groceries|shopping) list|read (?:my |the )?(?:grocery|shopping) list|what do i need to (?:buy|get))\b/.test(t)) return { type: 'listGroceries' };
  if (/^(?:clear|empty|reset) (?:my |the )?(?:grocery|shopping)(?: list)?$/.test(t)) return { type: 'clearGroceries' };

  // --- recipes / meals
  if ((m = t.match(/^(?:plan|schedule|put|set|cook|make)\s+(.+?)\s+(?:for|on)\s+(?:dinner|tea|supper|meal)?\s*(.*)$/)) && /(dinner|tea|supper|tonight|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/.test(t) && !/^(?:make|cook)\b/.test(t)) {
    const d = parseDate(t, now, opts);
    const name = clean(m[1].replace(/\b(dinner|for dinner)\b/, ''));
    return { type: 'planMeal', name, date: d ? d.date : ymd(now) };
  }
  if (/\b(what(?:'s| is)(?: for| on for)? (?:dinner|tea|supper|the menu)|what (?:am i|are we|should i|shall i|can i) (?:cook|cooking|eat|have|make|eating)(?: tonight| for dinner| today)?|what to (?:cook|eat)|dinner (?:tonight|plan))\b/.test(t)) return { type: 'dinner' };
  if ((m = t.match(/^(?:add|create|save|new|make)\s+(?:an? |a new )?recipe(?: for| called| named| of|:)?\s*(.+)$/))) return { type: 'addRecipe', name: cap(clean(m[1])) };
  if ((m = t.match(/^(?:read|read out|tell me|show|open|cook|start cooking|walk me through|how do i make|how to make|how do you make)\s+(?:me )?(?:the |my |a )?(?:recipe (?:for |of )?)?(.+?)(?: recipe)?$/)) && /recipe|cook|how do i make|how to make|how do you make|walk me through/.test(t)) {
    return { type: 'readRecipe', name: clean(m[1]) };
  }
  if (/\b(show|open|list|what are)\b.*\b(recipes|cookbook)\b/.test(t)) return { type: 'nav', page: 'recipes' };
  if (/\b(random|surprise me|suggest|pick) (?:a )?(?:meal|dinner|recipe)\b/.test(t)) return { type: 'suggestMeal' };

  // --- habits
  if (/\b(how (?:are|is) (?:my )?habits?|habit (?:streaks?|status|progress)|my streaks?)\b/.test(t)) return { type: 'habitStatus' };
  if ((m = t.match(/^(?:add|create|start|new|track)\s+(?:an? |a new )?habit(?: called| named| of| to| for)?\s*(.+)$/))) return { type: 'addHabit', name: cap(clean(m[1])) };

  // --- notes
  if ((m = t.match(/^(?:take|make|write|add|create|jot down|save|record)\s+(?:a |an |this )?(?:quick |new )?note(?: that| to self| saying| for me| about)?[:,]?\s*(.+)$/))
      || (m = t.match(/^(?:note (?:that|to self|down)|note)[:,]?\s*(.+)$/))
      || (m = t.match(/^(?:jot down|write down|make a note of)[:,]?\s*(?:that )?(.+)$/))) {
    return { type: 'addNote', text: cap(clean(m[1])) };
  }

  // --- weather & location
  if ((m = t.match(/^(?:set|change|update) (?:my )?(?:city|location|town)(?: to)? (.+)$/)) || (m = t.match(/^(?:i live in|i'm in|i am in|my (?:city|location|town) is) (.+)$/))) return { type: 'setCity', city: clean(m[1]).replace(/\b[a-z]/g, (c) => c.toUpperCase()) };
  if (/\b(weather|forecast|temperature|is it (?:raining|cold|hot|warm|snowing|sunny)|will it rain|do i need an? (?:umbrella|coat|jacket)|how (?:cold|hot|warm) is it)\b/.test(t)) return { type: 'weather', tomorrow: /tomorrow/.test(t) };

  // --- time & info
  if (/\bwhat(?:'s| is) (?:the )?time\b|\bwhat time is it\b|\bcurrent time\b|\btell me the time\b/.test(t)) return { type: 'time' };
  if (/\bwhat(?:'s| is) (?:the |today's )?date\b|\bwhat day is (?:it|today)\b|\bwhat(?:'s| is) today\b|\btoday's date\b/.test(t)) return { type: 'date' };
  if (/^(?:how are you|how're you|how are you doing|how's it going|you good)/.test(t)) return { type: 'smalltalk', kind: 'how' };
  if (/^(?:hello|hi|hey|yo|sup|good (?:morning|afternoon|evening)|are you there|you there|wake up|jarvis)$/.test(t)) return { type: 'smalltalk', kind: 'hello' };
  if (/^(?:thanks|thank you|cheers|nice one|great|perfect|awesome|good job|well done|brilliant|thanks jarvis)$/.test(t)) return { type: 'smalltalk', kind: 'thanks' };
  if (/\b(who are you|what are you|what's your name|your name)\b/.test(t)) return { type: 'smalltalk', kind: 'who' };
  if (/\b(what can you do|help|what do you do|commands|capabilities|how do i use you|what can i say)\b/.test(t)) return { type: 'help' };
  if (/^(?:tell me )?(?:a )?joke$|^make me laugh$/.test(t)) return { type: 'smalltalk', kind: 'joke' };
  if (/\b(summary|summarise|summarize|brief me|briefing|catch me up|overview of my day|how(?:'s| is) my day|daily brief)\b/.test(t) && !/\bmoney\b/.test(t)) return { type: 'briefing' };

  return null;
}

// ---------- helpers ----------
function clean(s = '') { return s.replace(/\s+/g, ' ').replace(/^(?:the |a |an |some |my )(?=\w)/, (x) => (/^(a|an)\s/.test(x) ? '' : x)).replace(/^[\s,:.-]+|[\s,:.-]+$/g, ''); }
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
function splitList(s) { return s.split(/\s*(?:,|\band\b|\bplus\b|&)\s*/).map((x) => clean(x)).filter(Boolean); }
function tryDate(t, now, opts) {
  const d = parseDate(t, now, opts);
  return d ? { date: d.date, matchedText: d.matched } : {};
}
