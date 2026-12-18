// Optional demo data so you can see the whole dashboard alive. Loadable from Settings.
import * as S from './store.js';
import { uid, today, addDays } from './util.js';

export function loadSample() {
  const T = today();
  const d = (n) => addDays(T, n);
  const tx = [];
  const add = (n, amount, type, category, note) => tx.push({ id: uid(), date: d(n), amount, type, category, note });
  add(-15, 1200, 'income', 'Job', 'Paycheck');
  add(-14, 640, 'expense', 'Bills & rent', 'Rent');
  add(-25, 54.3, 'expense', 'Groceries', 'Weekly shop');
  add(-24, 8.5, 'expense', 'Eating out', 'Coffee + bagel');
  add(-22, 22, 'expense', 'Transport', 'Bus pass top-up');
  add(-21, 15.99, 'expense', 'Fun', 'Streaming');
  add(-19, 41.2, 'expense', 'Groceries', 'Groceries');
  add(-18, 18.4, 'expense', 'Eating out', 'Pizza with friends');
  add(-16, 35, 'expense', 'Study', 'Textbook');
  add(-14, 200, 'income', 'Allowance', 'Side gig');
  add(-13, 47.8, 'expense', 'Groceries', 'Groceries');
  add(-11, 12.5, 'expense', 'Eating out', 'Lunch');
  add(-10, 60, 'expense', 'Shopping', 'Trainers');
  add(-9, 9.99, 'expense', 'Bills & rent', 'Phone plan');
  add(-7, 52.1, 'expense', 'Groceries', 'Weekly shop');
  add(-6, 14, 'expense', 'Fun', 'Cinema');
  add(-5, 6.2, 'expense', 'Eating out', 'Coffee');
  add(-4, 25, 'expense', 'Transport', 'Train');
  add(-2, 38.6, 'expense', 'Groceries', 'Groceries');
  add(-1, 11, 'expense', 'Eating out', 'Takeaway');
  add(0, 4.5, 'expense', 'Eating out', 'Coffee');

  const ing = (s) => s.split('|');
  S.update((s) => {
    if (!s.profile.name) s.profile.name = 'Alex';
    s.profile.startingBalance = 320; s.profile.monthlyBudget = 1300; s.profile.goalName = 'New laptop'; s.profile.goalTarget = 1200;
    s.profile.onboarded = true;
    s.transactions = tx;
    s.budgets = { Groceries: 220, 'Eating out': 90, Fun: 60, Transport: 80, Shopping: 100 };
    s.tasks = [
      { id: uid(), title: 'Finish chemistry lab report', due: d(1), priority: 2, done: false, created: Date.now() },
      { id: uid(), title: 'Email Dr. Patel about extension', due: T, priority: 1, done: false, created: Date.now() },
      { id: uid(), title: 'Renew student rail card', due: d(4), priority: 0, done: false, created: Date.now() },
      { id: uid(), title: 'Book dentist', due: '', priority: 0, done: false, created: Date.now() },
      { id: uid(), title: 'Pay phone bill', due: d(-1), priority: 1, done: true, doneAt: Date.now(), created: Date.now() },
    ];
    s.exams = [
      { id: uid(), subject: 'Chemistry', date: d(9), time: '09:00', location: 'Hall B', topics: [{ id: uid(), t: 'Organic reactions', done: true }, { id: uid(), t: 'Thermodynamics', done: true }, { id: uid(), t: 'Kinetics', done: false }, { id: uid(), t: 'Past papers 2022-24', done: false }] },
      { id: uid(), subject: 'Mathematics', date: d(15), time: '14:00', location: 'Room 204', topics: [{ id: uid(), t: 'Integration', done: true }, { id: uid(), t: 'Matrices', done: false }, { id: uid(), t: 'Probability', done: false }] },
      { id: uid(), subject: 'History', date: d(24), time: '10:30', location: 'Main Hall', topics: [{ id: uid(), t: 'Cold War essays', done: false }, { id: uid(), t: 'Source analysis', done: false }] },
    ];
    s.studyLog = [-6, -5, -4, -3, -2, -1, 0].map((n, i) => ({ id: uid(), date: d(n), minutes: [45, 90, 60, 0, 120, 75, 50][i], subject: ['Chemistry', 'Maths', 'Chemistry', '', 'History', 'Maths', 'Chemistry'][i] })).filter((l) => l.minutes);
    const r1 = { id: uid(), name: 'Creamy tomato pasta', time: '25 min', servings: 2, tags: ['Quick', 'Vegetarian'], fav: true, ingredients: ing('200g penne|1 tin chopped tomatoes|2 cloves garlic|100ml double cream|Handful of basil|Parmesan, to serve|Olive oil, salt, pepper'), steps: ing('Boil the penne in salted water until just tender.|Fry the garlic in olive oil for 30 seconds. Add the tomatoes and simmer for 10 minutes.|Stir in the cream and season well.|Toss the drained pasta through the sauce with a splash of pasta water.|Serve with basil and plenty of parmesan.') };
    const r2 = { id: uid(), name: 'Sheet-pan chicken & veg', time: '45 min', servings: 3, tags: ['High protein', 'Easy'], fav: false, ingredients: ing('4 chicken thighs|1 red onion|2 peppers|300g baby potatoes|2 tbsp olive oil|1 tsp smoked paprika|1 lemon'), steps: ing('Heat the oven to 200°C.|Chop the veg and potatoes and spread on a large tray.|Rub the chicken with oil, paprika, salt and pepper and nestle among the veg.|Roast for 35 minutes until golden and cooked through.|Squeeze lemon over to finish.') };
    const r3 = { id: uid(), name: 'Overnight oats', time: '5 min', servings: 1, tags: ['Breakfast', 'Meal prep'], fav: true, ingredients: ing('50g rolled oats|150ml milk|2 tbsp yoghurt|1 tsp honey|Berries'), steps: ing('Mix oats, milk, yoghurt and honey in a jar.|Refrigerate overnight.|Top with berries in the morning.') };
    s.recipes = [r1, r2, r3];
    s.mealPlan = { [T]: r1.id, [d(1)]: r2.id };
    s.groceries = ['Penne', 'Double cream', 'Basil', 'Chicken thighs', 'Lemons'].map((text, i) => ({ id: uid(), text, done: i === 0 }));
    s.habits = [
      { id: uid(), name: 'Workout', log: Object.fromEntries([-6, -4, -3, -2, -1, 0].map((n) => [d(n), true])) },
      { id: uid(), name: 'Read 20 pages', log: Object.fromEntries([-5, -4, -3, -2, -1].map((n) => [d(n), true])) },
      { id: uid(), name: 'Drink 2L water', log: Object.fromEntries([-6, -5, -2, -1, 0].map((n) => [d(n), true])) },
    ];
    s.notes = [
      { id: uid(), title: 'Ideas for the lab report', body: 'Lead with the yield discrepancy.\nCompare against theoretical values in the appendix.\nAsk Dr. Patel about including the failed run.', updated: Date.now() - 3600e3 },
      { id: uid(), title: 'Gift ideas: mum\'s birthday', body: 'Cookbook, the blue scarf, spa voucher.', updated: Date.now() - 86400e3 },
    ];
  });
}
