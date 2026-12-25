---
name: week-briefing
description: Makes or refreshes the Monday briefing for ASCEND as a page (artifact) with what is finished, what is waiting and three points. Use every Monday, or when the owner asks for the week briefing.
---

# Week briefing

Goal: every Monday one page that the owner reads on a phone in half a minute.

## Steps

1. Read the decisions of the last four weeks in `ascend-admin/docs/decisions/` and the commits of the past week (`git log --since="7 days ago" --oneline`).
2. Get open issues and pull requests with the GitHub tools. Also note the last result of the checks (lint, tests, build) if it can be found, and say so honestly when that fails.
3. Decide on three points: what deserves attention this week, chosen by importance for the mission (training, progress, the goals). No list of everything.
4. Make the page with the Artifact tool. First load the skill `artifact-design`. For the next week update the same page with the existing `url` instead of making a new one.

## Contents of the page

- Title with the week, for example "Weekbriefing 26 oktober".
- What is finished (short, in ordinary words).
- What is waiting, and on whom or what.
- Three points for the week, each with one sentence of explanation.
- One line on the state of the checks.
- One line "Los van MacroFactor Workouts": which points from `ascend-admin/background/vision/detached-from-macrofactor.md` are already true and which are not (without weight or other personal data). The measures for strength (prediction, adjusting, stronger) come from `calibrate` in `src/engine/forge/session/forgeCalibration.ts` (`lines`, `allGood` and the judgment per measure); the page shows only the result per measure (good, not yet, too little data), no exercise or weight. When all of them are true, make it the first of the three points, and update the "Stand" at the bottom of that file (in the private repository `suromirp/ascend-admin`, cloned to `/home/user/ascend-admin`; commit and push it there).

## Style

- The same design language as the app, calm. No RPG look.
- Human Dutch, no tables, no fold-out blocks, no dash characters (no U+2013 and no U+2014).
- Numbers get a short explanation.
- Never personal data on the page (no weight, heart rate, place of residence or backup contents).

Afterwards give the link to the page and the three points in three short sentences.
