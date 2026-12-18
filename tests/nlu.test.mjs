import { parse, parseDate } from '../js/nlu.js';
import assert from 'node:assert/strict';
const now = new Date(2026, 11, 17, 22, 0); // Thu 17 Dec 2026
const p = (s) => parse(s, now, { camera: true });
const pOff = (s) => parse(s, now);
const cases = [
  ['I spent 20 on groceries', { type: 'expense', amount: 20, category: 'Groceries' }],
  ['spent $15.50 at Starbucks', { type: 'expense', amount: 15.5, category: 'Eating out' }],
  ['Jarvis, I paid 800 for rent', { type: 'expense', amount: 800, category: 'Bills & rent' }],
  ['bought a jacket for 60 dollars', { type: 'expense', amount: 60, category: 'Shopping' }],
  ['add an expense of 12 for lunch', { type: 'expense', amount: 12, category: 'Eating out' }],
  ['I got paid 500', { type: 'income', amount: 500 }],
  ['I received 40 from my aunt as a gift', { type: 'income', amount: 40, category: 'Gift' }],
  ["what's my balance", { type: 'balance' }],
  ['how much money do I have', { type: 'balance' }],
  ['how much have I spent on food this month', { type: 'spent', category: 'Food' }],
  ['how much did I spend on coffee', { type: 'spent', category: 'Eating out' }],
  ['add task buy milk tomorrow', { type: 'addTask', title: 'Buy milk' }],
  ['remind me to call mum on friday', { type: 'addTask', title: 'Call mum' }],
  ['I need to finish my essay urgent', { type: 'addTask', title: 'Finish my essay', priority: 2 }],
  ['add chemistry revision to my to-do list', { type: 'addTask', title: 'Chemistry revision' }],
  ['I have a chemistry exam on 12 January at 9am', { type: 'addExam', subject: 'chemistry', date: '2027-01-12', time: '09:00' }],
  ['add exam maths on friday', { type: 'addExam', subject: 'maths', date: '2026-12-18' }],
  ["when's my next exam", { type: 'nextExam' }],
  ['mark buy milk as done', { type: 'done', query: 'buy milk' }],
  ['I finished my essay', { type: 'done', query: 'essay' }],
  ['add eggs and bread to the shopping list', { type: 'addGrocery' }],
  ["what's for dinner", { type: 'dinner' }],
  ['plan lasagna for dinner on saturday', { type: 'planMeal', name: 'lasagna', date: '2026-12-19' }],
  ['add recipe chicken curry', { type: 'addRecipe', name: 'Chicken curry' }],
  ['how do I make pancakes', { type: 'readRecipe', name: 'pancakes' }],
  ['take a note: call the bank about the card', { type: 'addNote' }],
  ['remember that the wifi password is on the fridge', { type: 'addTask' }],
  ['set a timer for 10 minutes', { type: 'timer', seconds: 600 }],
  ['remind me in 5 minutes to check the oven', { type: 'timer', seconds: 300, label: 'check the oven' }],
  ['start a focus session for 45 minutes on biology', { type: 'focus', minutes: 45, subject: 'biology' }],
  ['go to money', { type: 'nav', page: 'money' }],
  ['show me my tasks', { type: 'nav', page: 'tasks' }],
  ['open settings', { type: 'nav', page: 'settings' }],
  ["what's on my to-do list today", { type: 'listTasks' }],
  ["what time is it", { type: 'time' }],
  ["what can you do", { type: 'help' }],
  ['hello', { type: 'smalltalk' }],
  ['good morning', { type: 'smalltalk' }],
  ['stop listening', { type: 'sleep' }],
  ['brief me', { type: 'briefing' }],
  ['how are my habits', { type: 'habitStatus' }],
  ["what's the weather like", { type: 'weather' }],
  ['will it rain tomorrow', { type: 'weather', tomorrow: true }],
  ['set my city to manchester', { type: 'setCity', city: 'Manchester' }],
  ['I live in New York', { type: 'setCity', city: 'New York' }],
  ['open the calendar', { type: 'nav', page: 'calendar' }],
  ["what's on tomorrow", { type: 'listTasks' }],
  ['I paid 15 for the bus', { type: 'expense', amount: 15, category: 'Transport' }],
  ['please add a task to book the dentist next week', { type: 'addTask', title: 'Book the dentist' }],
  ['hey jarvis', { type: 'wake' }],
  ['open jarvis', { type: 'nav', page: 'jarvis' }],
  ['what is my balance jarvis', { type: 'balance' }],
  ['Jarvis, add task water the plants', { type: 'addTask', title: 'Water the plants' }],
  ['write an essay about the roman empire', null],
  ['explain how photosynthesis works', null],
  ['hide the sidebar', { type: 'sidebar', show: false }],
  ['show the menu', { type: 'sidebar', show: true }],
  ['toggle the side bar', { type: 'sidebar', show: null }],
  ['turn on the camera', { type: 'camera', on: true }],
  ['Jarvis, stop the camera', { type: 'camera', on: false }],
  ['say hello to my friend', { type: 'greetFriend' }],
  ['Jarvis say hi to my brother', { type: 'greetFriend' }],
  ['meet my friend', { type: 'greetFriend' }],
  ["who's that", { type: 'lookWho' }],
  ['do you recognise me', { type: 'lookWho' }],
  ['what do you see', { type: 'see' }],
  ['what is this', { type: 'see' }],
  ['this is Sam', { type: 'rememberFace', name: 'Sam', self: false }],
  ['this is my friend Maria Lopez', { type: 'rememberFace', name: 'Maria Lopez' }],
  ['my name is Alex', { type: 'rememberFace', name: 'Alex', self: true }],
  ["her name is priya", { type: 'rememberFace', name: 'Priya' }],
  ['this is great', null],
  ['remember my face', { type: 'rememberFace', name: null }],
  ['forget Sam', { type: 'forgetPerson', name: 'Sam', all: false }],
  ['forget all the faces', { type: 'forgetPerson', all: true }],
  ['forget it', { type: 'cancel' }],
  ['remember that Sam likes football', { type: 'personFact', name: 'Sam' }],
  ['who do you know', { type: 'listPeople' }],
  ['who came by today', { type: 'whoCame', day: 'today' }],
  ['who was here yesterday', { type: 'whoCame', day: 'yesterday' }],
  ['open the camera page', { type: 'nav', page: 'vision' }],
];
let fail = 0;
for (const [txt, want] of cases) {
  const got = p(txt);
  try {
    if (want === null) assert.equal(got, null);
    else { assert.ok(got, 'no intent'); for (const [k, v] of Object.entries(want)) assert.equal(got[k], v, `${k}`); }
  } catch (e) { fail++; console.log('FAIL', JSON.stringify(txt), '→', JSON.stringify(got), '|', e.message); }
}
assert.equal(pOff('this is Sam'), null);
assert.equal(pOff('my name is Alex'), null);
assert.equal(pOff('say hello to my friend').type, 'greetFriend');
assert.equal(parseDate('on friday', now).date, '2026-12-18');
assert.equal(parseDate('in 2 weeks', now).date, '2026-12-31');
console.log(fail ? `${fail} failed` : `all ${cases.length} passed`);
process.exit(fail ? 1 : 0);
