---
name: test-person
description: Quick start for an AI test person who walks through ASCEND as a user with a profile (running or Forge), replays weeks and writes a report. Use for every assignment "test as <profile>", so the tester does not have to find out how to start and fill the app and move it through time.
---

# Test person: how to begin within ten minutes

You are not a builder. You play a profile, measure and report. You write no code outside your report and your scratchpad.

## 1. Start the app (5 minutes, do not work it out yourself)

- `npm ci` only when `node_modules` is missing.
- Build and serve like Lookout: `npx vite build --outDir <scratchpad>/test/dist`, then
  `npx vite preview --outDir <scratchpad>/test/dist --port <5200-5299> --strictPort & echo $! > <scratchpad>/test/pv.pid`.
- The app is at **`http://localhost:<port>/ascend/`**, not at `/`. Whoever opens `/` gets a 404 on every file (the base is `/ascend/`, `vite.config.ts`). If you want `/`, build with `ASCEND_BASE_PATH=/`.
- At the end stop only your own pid. Never `pkill -f vite`.

## 2. Do not set up Playwright yourself: use the kit

Import from `.claude/skills/lookout/kit/lib.mjs` (set `LOOKOUT_PORT` and `LOOKOUT_SHOTS`):
- `open(390, { state })` opens at phone size with the fixed clock (31 October 2026). Without the fixed clock the app lays the sheet "Rustiger instap" over every screen on the real date.
- `startForge(390, opts)` opens a strength session directly.
- `audit(page, sel)` reports tap targets under 44 px, text under 12 px and overflow.
- `swipe`, `rowIds` for lists and swiping.

Choose a state that fits your profile instead of filling everything through the onboarding (that costs the most time):
- start empty (to test the onboarding): `open(390, { clock: ... })` without a state;
- strength: `strength`, `no-gym`, `skill`, `draft`;
- running: `general`, `hill`, `watch`, `recovery`;
- goal and proposals: `proposal`, `proposal-waiting`, `trek`, `no-goal`;
- sick, holiday, rest week: `sick`, `sick-earlier`, `holiday`, `rest-week`.
The full list is in `.claude/skills/lookout/kit/` (state-*.json). Everything is made up.

## 3. Replaying weeks

- Use `.claude/skills/replay/SKILL.md` to run through weeks in the engine (fast, without a browser).
- Use the browser only for what the user sees: a few moments per week (Monday Week, the day itself Vandaag, after logging the review).
- Time in the browser: `page.clock` or the option `clock` of `open`. Set the clock before loading, otherwise the app first plans on the real date.
- A fixed browser profile (persistent context, IndexedDB stays) with a new clock per day works well to play days in a row.
- Play the first two weeks by hand. After that script only the logging, and read Week and every review yourself each Monday: whoever reads only the first lines of a screen misses the faults.
- Check one log full screen before you run a series. If a day fails (no Gedaan button, a script error), find the reason and write it down; an unexplained day is not a finding.

## 4. Traps that cost earlier testers time

- 404 on files: wrong base URL (see 1).
- A notice "Weekplanning bijgewerkt" over your screenshot: you did not use a kit state; the states have already had a planning round.
- A Forge session that seems stuck on the first warm-up set: see whether the input block is out of view (scroll) before you report it as a fault; do report it if it would be unclear to a real user too.
- Clicking through the whole onboarding by hand costs much time. Do it once per profile, then use a state.
- Always play pain twice: without a spot, and with spot, side and number. Otherwise nobody knows whether the planning adjusts with a complete form.
- Ticking off without sets or within one minute gives no evidence about time, rest, volume or progression, and produces false findings (such as "159% zwaarder"). Enter real sets, or say beforehand that you do not. Timed exercises such as the plank have their own input.
- An audit with empty lists does not prove that all is well: run `audit` from the kit again on the screen you mean.

## 5. Report

- File `ascend-admin/background/maintenance/test-<name>.md`, no tables, no dash characters.
- Order: top 5 by severity (broken, confusing, good to keep), timeline per week, what you could not test.
- Mark every claim [Certain], [Likely] or [Guess], and write down your own choices that affect the plan (chosen days, minutes, how you logged).
- End with the heading **Way of working** (required): what cost you time to get going, what worked, one tip for the next tester. The coordinator works that into this skill.
- Screenshots in the scratchpad, never in a repository. The report goes into the private repository `suromirp/ascend-admin` (add_repo, clone to `/home/user/ascend-admin`); commit only your report there. Nothing goes into this repository.
- All data made up: never real names, places, e-mail or an API key.
