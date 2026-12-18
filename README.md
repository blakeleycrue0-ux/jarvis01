# Jarvis

A voice-driven personal command centre: money, study and exams, recipes and meal planning, tasks, habits and notes on one dashboard, with an assistant you talk to.

No build step, no backend, no tracking. Everything is stored in your browser on your own device.

## Using it

1. Open the site in **Google Chrome** (best on a Chromebook; voice needs Chrome's speech engine and an internet connection).
2. Tap the mic and allow the microphone. Say **"Jarvis, I spent 12 on lunch."**
3. Optional: install it as an app (Chrome menu → *Install Jarvis*) and turn on *Start listening when Jarvis opens* in Settings for hands-free launch.

### Things you can say

| Area | Examples |
| --- | --- |
| Money | "I spent 20 on groceries" · "I got paid 500" · "What's my balance?" · "How much have I spent on food this month?" |
| Tasks | "Remind me to call mum on Friday" · "Add task finish essay, urgent" · "What's on my to-do list today?" · "Mark finish essay as done" |
| Study | "I have a chemistry exam on 12 January at 9am" · "When's my next exam?" · "Start a focus session for 45 minutes on biology" |
| Kitchen | "What's for dinner?" · "Add eggs and bread to the shopping list" · "Plan lasagna for Saturday" · "How do I make pancakes?" |
| Life | "Take a note: renew passport" · "I did my workout" · "Set a timer for 10 minutes" · "Brief me" |
| Day | "What's on tomorrow?" · "What's the weather?" · "Set my city to Manchester" · "Open the calendar" |

The built-in command parser works offline and is free. For open-ended conversation ("explain photosynthesis", "write me a recipe for carbonara and save it") paste an Anthropic API key under **Settings → Claude**. Jarvis then uses Claude with tool-use, so it can still edit your dashboard from natural conversation. The key is stored only in your browser and sent only to `api.anthropic.com`.

## Running locally

```bash
npm start          # serves on http://localhost:8080
npm test           # parser unit tests
```

## Deploying (GitHub Pages)

1. Merge to `main`.
2. In the repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The workflow in `.github/workflows/pages.yml` runs the tests and publishes the site.

## Layout

```
index.html            app shell
css/app.css           design system (charcoal / white, no frameworks)
js/main.js            router, dock, timers, onboarding
js/nlu.js             offline natural-language parser (pure, tested)
js/brain.js           intent dispatcher + optional Claude tool-use
js/voice.js           wake word, speech recognition and synthesis
js/actions.js         every operation the UI and Jarvis share
js/store.js           state + localStorage persistence
js/weather.js         live weather (Open-Meteo, no key)
js/views/*            one file per page (dashboard, money, study, kitchen, tasks, calendar, habits, notes, jarvis, settings)
```

## Data and privacy

State lives in `localStorage` under `jarvis.state.v1`. Use **Settings → Export backup** regularly (your API key is never included); clearing browser data erases it. Nothing is ever sent to a server except, if you add a key, the messages you send to Claude.


## Camera and faces

Open **Vision** (or say "Jarvis, say hello to my friend"). Faces are recognised on the device with face-api.js
(MIT, vendored in `js/vendor`, so it works offline after the first load). Face data lives only in this browser's
localStorage; delete it from a person's card or say "forget Sam". With a Claude API key, a single photo is sent to
Anthropic only when you ask what Jarvis can see. The sidebar can be hidden with the panel button, Alt+B, or by voice.
