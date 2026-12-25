---
name: lookout
description: Lookout's fixed walk-through of ASCEND in Chromium at 360, 390 and 412 px with a slowed processor and real touch, and the look - a judgement of every changed screen by someone who did not build it (does it look good, does it fit the visuals, is it logical to tap, does it fit the bigger picture). Use for every UI check before a push to main, instead of writing scripts yourself.
---

# Lookout: the fixed walk-through and the look

Two parts, both for every change with something visible: the walk-through measures, the look judges. Decision: `ascend-admin/docs/decisions/2026-12-22-lookout-judges-the-look.md`.

## Part 1: the walk-through (measured)

Write no new helper scripts. The kit in `.claude/skills/lookout/kit/` does the heavy work.

1. Build in your own folder: `npx vite build --outDir <scratchpad>/lookout-<topic>/dist`.
2. Start the preview on a free port and remember the pid:
   `npx vite preview --outDir <folder>/dist --port <port> --strictPort & echo $! > <folder>/pv.pid`.
   Stop only that pid, never `pkill -f vite` (that also stops the coordinator's shell).
3. Run the fixed walk-through: `LOOKOUT_PORT=<port> LOOKOUT_SHOTS=<folder>/shots node .claude/skills/lookout/kit/walkthrough.mjs [tabs]`.
   Tabs: today, week, standing, ascend, logbook, forge. Without tabs all six.
4. For what changed: a small script of a few lines that imports `open`, `startForge`, `swipe`,
   `audit` and `rowIds` from `kit/lib.mjs`. Keep it in the scratchpad, not in the repository.
5. Report green or red per step, with the full path of every screenshot.

The walk-through also prints the measured look per screen (`look` in `kit/lib.mjs`): two filled mint buttons within one screen height, a tap target without a name, a tap target inside another, a button in capitals, a dash character, text that is cut off or runs out of its box. Each line is a finding until it is explained.

Changed a settings page, a row or the rest bar? Also run `LOOKOUT_PORT=<port> node .claude/skills/lookout/kit/narrow.mjs`: it opens every settings page, the page that links a watch and the rest bar at 360 px and fails when text is cut off or runs out of its box (about a minute and a half; give routes to measure only those).

`open` sets the fixed clock of the states (31 October 2026, `kit/lib.mjs#CLOCK`), otherwise the app lays the sheet "Rustiger instap" over every screen on the real date; a state with a path (a backup) keeps the real clock (or the time you pass as `clock`), and `clock: false` turns it off.

The state `kit/state-strength.json` is made up (the strength demo program) and starts calmly: it has had one planning round on the fixed clock, so no notice "Weekplanning bijgewerkt" covers your screenshots. There are also `state-watch.json` (mornings from the watch, a run with detail), `state-holiday.json`, `state-no-goal.json`, `state-sick.json` and `state-proposal.json` (a mountain goal and a proposal in the week review), `state-two-machines.json` (two machines from one family for "Ook op een ander toestel") and `state-beginner-race.json` (a beginner with a 10 km race, on the ladder of walking and jogging, made through the start itself): `open(390, { state: 'watch' })`. They come from `npm run app-map:states`. You use a backup of the owner
only when the coordinator's assignment names the path (the owner's permission, 31 October 2026): then read only, screenshots only in the scratchpad, never anything of it in the
repository, tests or commits, and quote no notes or personal data in your report.

## Part 2: the look (judged)

Why (owner, 22 December): green checks say nothing about whether a screen looks good, fits the app, is logical to tap and fits the bigger picture. The walk-through measures sizes; somebody has to look.

Who: someone who did not build it. Never the builder and never the chat that wrote the assignment's design. Sonnet or higher (a small model does not see enough in a screenshot); Fable for a new screen.

What the judge gets, all from the kit:
1. The screenshots of part 1 of the branch at 360, 390 and 412 px (`<tab>-<width>.png` is the first screen as the phone shows it, `<tab>-<width>-heel.png` the whole screen down to the end; `fullShot` in `kit/lib.mjs` makes the second for a sheet or a route of your own), and of every changed sheet and state (step 4 of part 1).
2. The same screens of main. A change is judged beside what it replaces. `node .claude/skills/lookout/kit/pair.mjs <#/route> [--state <name or path>] [--tap <text or css:selector>]...` builds `origin/main` and your tree, serves both and saves `before/` and `after/` at the three widths; `--tap` leads to a sheet or a state of the screen. Fetch main first.
3. The tab it lives in and one neighbouring tab at 412 px, to compare card shape, type and spacing.
4. For every changed screen the tap check: `LOOKOUT_PORT=<port> node .claude/skills/lookout/kit/taps.mjs <tab or #/route> [--state <name or path>] [--clock <time>] [--tap <text or css:selector>]...`. It taps every tap target once on a fresh state and lists the ones after which nothing visible changed. It waits until the screen has loaded and fails when it finds no tap target.

The judge reads `docs/architecture/design-and-tokens.md` and the section Design of `CLAUDE.md`, opens every screenshot (a path in a report is not looking), and answers four questions. Every "no" names the screen, the width, the screenshot and what is wrong from the user's side.

1. **Does it look good?** One thing draws the eye first and it is the right thing. Edges line up; the space inside and between cards is the same as in the cards around it. Nothing is cut off, wraps to one orphan word or is squeezed at 360 px; nothing leaves a hole at 412 px. Numbers stand in line. No more text than the screen needs: a card that explains itself in more than two sentences is a finding. Read every changed text aloud against the voice Gids (`ascend-admin/docs/decisions/2026-12-24-voice-gids.md`): a sentence about the app's bookkeeping instead of the person, telegram style, a semicolon, "ik", or English that reads as translated Dutch is a finding, with the rewrite as the proposal. Visual first (owner, 23 December, `2026-12-23-visual-first.md`): a sentence that a picture could say better, or that repeats the picture beside it, is a finding, above all on a screen you use while training; so is a picture that adds nothing.
2. **Does it fit the visuals?** Lay it beside its tab: the same card, corner, border, type sizes and line icons as its neighbours, the sky band where a tab has one. One mint accent per screen, ice blue only for status, amber only for attention. No new shape for something a primitive in `src/components/core/` already does. Stoic, alpine, premium: nothing that reads as a game or as a generic gym app.
3. **Is it logical to tap?** What you can tap looks like it (a button shape, a border, a chevron) and what you cannot does not. The words on a button say what happens. The filled button is what you really do at that moment. Something visible answers within a second (read the list of `taps.mjs`: every line is explained or a finding). There is a way back, and something you cannot undo does not sit beside the main button looking like its equal.
4. **Does it fit the bigger picture?** The short form of Pathfinder, on the changed screen only: you need this at this moment and it stays away when you do not; it has one home and is not said twice; what you use every session is at most one tap from Vandaag; Vandaag still tells the mission in two seconds; the thing has the same name as elsewhere. A new screen or a new flow gets the full walk of the skill `pathfinder` instead of this question.

Report, without tables and without dash characters: per finding the severity (blocking, must, may), the question it belongs to, the place and the proposal. Then one line per question with yes or no, what could not be seen (a made-up state is not the owner's phone; motion and touch feel do not show in a still), and as the last line "Akkoord voor main" or "Niet akkoord".

What happens with it: "blocking" and "must" go back to the builder, as with Warden; "may" goes to the backlog. The judge points out and does not decide alone: when the builder disagrees the coordinator decides and writes down why. A finding that can be measured becomes a line in `look`, a scan test or an invariant after the repair, so nobody has to see it again. The message to the owner that something is live carries one screenshot of the changed screen at 412 px: his eye stays the last test.
