# Knowledge index

Read this first. Per topic it says where the work brief and the fixed documents are; the rules that hold are in there.
The decisions with their reasons, the research and the reports are in the private repository suromirp/ascend-admin, with
an index of the same kind there: `ascend-admin/docs/knowledge-index/README.md`.

Made with `npm run knowledge-index`; do not edit it by hand. A new document in `docs/` gets a line in
`docs/knowledge-index/sources.json` with the topic, the core in one sentence and the state. Then run `npm run knowledge-index`,
or `scripts/knowledge-index/build.test.mjs` fails.

Not in the index: `docs/app-map/` (the text map of the app, `npm run app-map`), this folder and pictures.

## Forge

- Work brief: [work-briefs/forge.md](../work-briefs/forge.md)
- [architecture/forge.md](../architecture/forge.md): How strength training works: comparing, the session, the prescription, the week per muscle, the strength block, swapping and the pictures.

## Integrations and data

- Work brief: [work-briefs/integrations-and-data.md](../work-briefs/integrations-and-data.md)
- [android-app.md](../android-app.md): Installing and updating the Android app, bringing your data along, and the test build.
- [android-signing-key.md](../android-signing-key.md): The Android app is always signed with the same key, or a new version cannot install over the old one; this says how the workflow does that.
- [architecture/guided-run.md](../architecture/guided-run.md): The guided run in full: what the test mode keeps and how a log runs again on a computer, when a cue sounds and when the voice says metres, roundabouts, power saving, the lock screen, and how turns are found.
- [architecture/integrations-and-data.md](../architecture/integrations-and-data.md): How data from outside reaches ASCEND, what is stored and sent, the backup, routes and maps, and what the app learns from the watch.
- [architecture/routes-on-the-phone.md](../architecture/routes-on-the-phone.md): Routes and a map without internet on Android: how the routing data is made and kept, when the phone is asked instead of the network, and the kept map around a place.

## Running and tests

- Work brief: [work-briefs/running-and-tests.md](../work-briefs/running-and-tests.md)
- [architecture/guided-run.md](../architecture/guided-run.md): The guided run in full: what the test mode keeps and how a log runs again on a computer, when a cue sounds and when the voice says metres, roundabouts, power saving, the lock screen, and how turns are found.
- [architecture/reasons.md](../architecture/reasons.md): Why a training is what it is: the register of rules with their sources, the three marks and what a sentence may claim.
- [architecture/routes-on-the-phone.md](../architecture/routes-on-the-phone.md): Routes and a map without internet on Android: how the routing data is made and kept, when the phone is asked instead of the network, and the kept map around a place.
- [architecture/running-and-tests.md](../architecture/running-and-tests.md): How a run is read, how a test sets the paces, how climb is counted and how the route for a run is chosen.
- [work-briefs/navigatie.md](../work-briefs/navigatie.md): Work brief: a guided run, with cues at a turn, the full map, the height graph and the Android part.

## Goals

- Work brief: [work-briefs/goals.md](../work-briefs/goals.md)
- [architecture/goals.md](../architecture/goals.md): How the Ascend tab, readiness, a race with a goal time, closing a goal, skills and a period without a goal work, and why.

## Planning

- Work brief: [work-briefs/planning.md](../work-briefs/planning.md)
- [architecture/planning.md](../architecture/planning.md): How the planning works: main goal, scheduler, the planning run, who may touch a session, free days and treks, the return after a pause and no goal.
- [architecture/reasons.md](../architecture/reasons.md): Why a training is what it is: the register of rules with their sources, the three marks and what a sentence may claim.

## Week

- Work brief: [work-briefs/week.md](../work-briefs/week.md)
- [architecture/week.md](../architecture/week.md): How the Week tab works: one picture of the week, warnings with proposals, moving by hand, holidays, missed trainings and undo.

## Body and recovery

- Work brief: [work-briefs/body-and-recovery.md](../work-briefs/body-and-recovery.md)
- [architecture/body-and-recovery.md](../architecture/body-and-recovery.md): How complaints, tired legs, nights, heart rate numbers, body weight and notes about your life reach the training.

## History and logs

- Work brief: [work-briefs/history-and-logs.md](../work-briefs/history-and-logs.md)
- [architecture/history-and-logs.md](../architecture/history-and-logs.md): Why a log is never rewritten, the nine exceptions at the request of the owner and the append-only pattern for additions.

## Controls and motion

- Work brief: [work-briefs/controls-and-motion.md](../work-briefs/controls-and-motion.md)
- [architecture/controls-and-motion.md](../architecture/controls-and-motion.md): How the back button, scrolling, the tab bar, settings, haptics, transitions and the Android shell work, and why.
- [architecture/design-and-tokens.md](../architecture/design-and-tokens.md): The look of ASCEND: colours, type, buttons, icons, voice and motion, and the tokens that carry them.

## Way of working

- No work brief. How work on ASCEND is done: roles, gates, costs and the open work.
- [architecture/code-standard.md](../architecture/code-standard.md): The code standard: sixteen short rules for folders, size, names, layers, imports, types, errors, comments, React, tests, CSS, scripts and commits, each marked as guarded by a check or left to the reviewer.
- [architecture/word-list.md](../architecture/word-list.md): The words for names in the code, Dutch to English: one word per concept, what the code already has, and which stored ids and values never change.
- [work-briefs/README.md](../work-briefs/README.md): What a work brief is, its fixed form and how it is kept up to date.

## General

- No work brief. What belongs to no work brief or is about the whole app.
- [architecture/code-standard.md](../architecture/code-standard.md): The code standard: sixteen short rules for folders, size, names, layers, imports, types, errors, comments, React, tests, CSS, scripts and commits, each marked as guarded by a check or left to the reviewer.
- [architecture/topics.md](../architecture/topics.md): One entry per topic: the rule that never bends and the page that explains it.
- [architecture/word-list.md](../architecture/word-list.md): The words for names in the code, Dutch to English: one word per concept, what the code already has, and which stored ids and values never change.
