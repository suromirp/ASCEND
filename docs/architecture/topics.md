# Topics and their hard rules

One entry per topic: the rule that never bends and the page that explains it. The work brief of a topic is in
`docs/work-briefs/` under the same name; the rules for the whole app are in `CLAUDE.md`.

## Planning (`docs/architecture/planning.md`)

- A training is never recognised from a list of template ids but by its role (`engine/planning/templateRoles.ts`).
  Everything that counts sets goes through `engine/forge/session/workSets.ts#isWorkSet`.
- Two heavy leg sessions are never within 48 hours. `src/storage/planning/planGolden.test.ts` moves only with the reason in
  the commit.
- Who may touch a planned session is decided by `engine/week/weekValidator.ts#lockLevel` and `engine/planning/planPass.ts`:
  history never; what the user fixed never by the automatic planning; a test or race only through a proposal.
- A new label or a goal that changes is always a proposal with "Akkoord".
- Nothing creates a program or planning at start without a proposal with "Akkoord"
  (`storage/core/databaseSeed.ts#seedIfEmpty`, `engine/planning/firstPlan.ts`).
- Reporting sick, days off, holidays and treks are always a proposal with "Akkoord"; the period is stored only then.
- Weeks are derived and never stored.

## Without a goal (`ascend-admin/docs/decisions/2026-10-31-direction-and-week-budget.md`)

- A direction, week budget, waves or beginner start changes the plan only through a proposal with "Akkoord".
- Without a goal there is no mountain trek, walking day or backpack ladder. The golden scenarios with a goal (A and C) do not
  move.

## Goals (`docs/architecture/goals.md`)

- Changes in order, label or shelter are always a proposal with "Akkoord".
- One percentage per goal: extend the engine function instead of adding a second percentage or "x van y".

## Week (`docs/architecture/week.md`)

- A solution for a problem in the week is a proposal with "Akkoord".
- Dragging goes through `moveTo` in `pages/Week.tsx` and `decideMove`; `planGolden.test.ts` does not move.

## Body and recovery (`docs/architecture/body-and-recovery.md`)

- A report changes the planning only through a proposal with "Akkoord".
- Care texts say "kan helpen", never "voorkomt".
- `legFatigueOn` and the planner stay as they are when a card about tired legs changes.
- The morning card (`ascend-admin/docs/decisions/2026-10-31-morning-card-renewed.md`): `morningConsequence` is text only and plans
  nothing.

## Forge (`docs/architecture/forge.md`)

- An existing log is never written to; sets count through `isWorkSet`; there is at most one Forge session.
- The drawings of exercises are never in `globPatterns` of `vite.config.ts`. A changed drawing keeps `LICENSE.md` and
  `ATTRIBUTION.md` in that folder true.

## Running and tests (`docs/architecture/running-and-tests.md`)

- Paces, prediction and watch read `pacesFromLogs` or `engine/running/racePrediction.ts#countedTests`, never `tests.at(-1)`.
- `bestEffort` and `runDetail` are derived and append-only.

## Connections and data (`docs/architecture/integrations-and-data.md`)

- ASCEND never writes to Strava.
- Every signal from your data can be set and never changes the planning itself
  (`ascend-admin/docs/decisions/2026-10-31-data-opportunities-step-0.md`).

## Controls and motion (`docs/architecture/controls-and-motion.md`)

- Every sheet, dialog or overlay goes through `useSheetClose`. Never rewrite the address while a layer is open.

## History and logs (`docs/architecture/history-and-logs.md`)

- `SessionLog` is append-only; `SessionTemplate` is the definition, `PlannedSession` a template on a date that may move or be
  skipped. Only a decision of the owner adds an exception.

## Text map (`ascend-admin/docs/decisions/2026-10-31-app-map.md`)

- After every change `npm run app-map:compare` runs and every difference is explained. An inconsistency that was found becomes
  an invariant in `scripts/app-map/invariants.mjs`.
