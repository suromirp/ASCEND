# ASCEND

**Train. Progress. Explore. Ascend.**

ASCEND is a personal training app that answers one question within two seconds: *what is my mission today?*
It plans strength, running and hiking as one week, and points that week at something bigger: a race, a
stronger body, or a multi-day trek through the Alps with a pack on your back.

<p>
  <img src="docs/images/today.png" width="30%" alt="Today: the mission of the day, a 50 minute long run">
  <img src="docs/images/week.png" width="30%" alt="Week: seven days with done, missed and planned training">
  <img src="docs/images/ascend.png" width="30%" alt="Ascend: how ready you are for your goal">
</p>

[Open the app](https://suromirp.github.io/ASCEND/) · [Android app](docs/android-app.md) · The app is in Dutch; English can be chosen in the settings and is not complete yet. Screenshots show made-up data.

## What it does

- **Today.** One mission, with the briefing, the weather and the route that go with it, or without a route when you run your own round.
- **Week.** A plan that moves with your life. Missed a day? You get a proposal, never a silent change. With a race ahead, it shows the road to it: when the tempo starts, the race block, the taper.
- **Why this training.** The minutes, the effort and the day of a run, hike or strength training, each as a picture with your own numbers, and a mark that says whether research backs it, it fits the research, or it is a choice.
- **Forge.** Strength training with a target for every set, based on what you lifted before. Two exercises can go in turns as a superset. An exercise you left out comes back later that week. You correct the weights of your gym while you train, and on a machine with plates you choose whether both sides carry the same or only the total counts. On Android your set, your rest and your whole training also stand above the lock screen and in a live notification, or only in the notification if you choose that.
- **Running and mountains.** Paces from your own tests, your pace at an easy heart rate on the road apart from hills and trail, routes with elevation that fit the time of your training, several times over the hill you start at when that is where the climb is, a flat version when no hill is near, places near and further away with the way there in your maps app, short cues at each turn and roundabout on Android (a tone or a voice that says the metres) with your pace in the band of the training, the steps of that training one by one, up and down a hill with which time it is, the heart rate to aim for, and the other ways at the next crossings, a new route by itself when you leave yours, on a map that keeps the size you give it, also above the lock screen, your heart rate live from a Bluetooth chest strap on Android, on its own and on the zone bar of that run, and a build-up in climbing and pack weight.
- **Ascend.** Your goal, and an honest view of how ready you are for it.
- **Stand** and **Logbook.** Whether you are going to make it: one answer with one picture or one next step, for a race, a trek, strength or a week you keep up, and also when you are ill, hurt or were away. And everything you have done. A workout counts from your watch, typed in,
  or read from a `.fit` file of any app.

## What it stands for

- **You decide.** The planner follows fixed rules, without AI. A change to your training is a proposal you accept or decline.
- **History stays history.** A log is what really happened. Changing the plan never rewrites it.
- **Your data stays with you.** No account and no ASCEND server. Everything is stored on your device and exports to readable JSON.
  Features such as weather, maps and routes do ask outside services, and those receive the location or route involved.
  The Android app can keep the routes of the Netherlands and the map around a place on your phone, and then finds a route and its turns without internet.
- **Honest numbers.** An estimate is called an estimate, and too little data is called too little data.

## Run it

You need Node.js 22 or newer.

```bash
npm ci
npm run dev      # local app
npm test         # all tests
npm run lint
npm run conventions  # counts per domain that only go down
npm run build    # type check and production build
```

A push to `main` publishes the web app to GitHub Pages, and builds the Android app when something native changed.

## How it is built

React 19, TypeScript (strict), Vite, Tailwind CSS v4 and IndexedDB, wrapped with Capacitor for Android.

| Folder | What lives there |
| --- | --- |
| `src/engine/` | All training logic, free of React and storage |
| `src/storage/` | IndexedDB, backups and migrations |
| `src/integrations/` | Adapters for outside sources, such as Health Connect, Intervals.icu and Open-Meteo |
| `src/text/` | The texts of the app in Dutch and English, a folder per topic, and the chosen language |
| `src/state/` | Connects storage and engine to the screens |
| `src/components/`, `src/pages/` | The screens, without training logic |

Read further: the [knowledge index](docs/knowledge-index/README.md) for every topic and the
[code standard](docs/architecture/code-standard.md). A file name such as `2026-11-01-android-app.md` in a comment or document
is a decision with its reasons; those are kept in a private repository, the rules that follow from them are here.

## Licence

All rights reserved, see [LICENSE](LICENSE): the code is public to read, and any copying, changing or reuse needs written permission. The exercise drawings in
`public/exercise-art/` are an exception, under [CC BY-SA 4.0](public/exercise-art/LICENSE.md)
(see the [attribution](public/exercise-art/ATTRIBUTION.md)), and so are the training places in
`src/data/openPlaces/`, under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), © OpenStreetMap contributors, with heights from AHN (CC0). The opening sound in
`public/sounds/opening/` is made from recordings of VSCO 2 Community Edition by Versilian Studios ([CC0](public/sounds/opening/SOURCE.md)).
