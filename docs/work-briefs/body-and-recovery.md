# Body and recovery

Body figure, complaints, heavy leg days, sleep, signs of illness, heart rate numbers, body weight and Je stand.

## Files
- `engine/body/bodyMap.ts#hitBoxes` spots, tap areas and care per spot; data in `data/bodySpots.ts` and `data/bodyCare.ts`
- `engine/body/bodyCheck.ts#bodyCheckEvents` the card "Hoe voelt je lijf?" on Vandaag, only with a reason
- `engine/body/painProposal.ts#painSpotAdvice` PAIN-SPOT; `engine/body/painComplaint.ts#complaintsFromLog` a complaint from a log
- `engine/body/legDayEase.ts#legEaseCardSession` a heavy leg day on tired legs: lighter or a day later
- `engine/body/legFatigue.ts#legFatigueOn` the leg index; `engine/body/legIndexLearning.ts#legFactorsOf` your factor
- `engine/body/shortNight.ts#judgmentsInUse` the rule for nights; `engine/body/sleepPattern.ts#sleepPattern` the pattern
- `engine/body/illnessSigns.ts` early signs of illness, with `components/body/useIllnessSign.ts`
- `storage/integrations/sourceAnchors.ts#syncSourceAnchors` adjusts heart rate numbers; `thresholdFromRuns.ts`, `heartMode.ts`
- `engine/body/weightTrend.ts#weightTrend` body weight, with `engine/body/weightCard.ts` and `engine/body/weightOverview.ts`
- `components/goals/standing/useStandingData.ts` what Je stand reads
- `engine/planning/influence.ts#affectedMorning` what was going on: the one rule for which morning a note touches
- `state/bodyAndLeave.ts#useBodyAndLeave` where complaints and notes are written

## Never
- A report that changes the planning without a proposal with Akkoord.
- Care texts with "voorkomt"; the wording is "kan helpen", with the strength of the evidence.
- The urgent text of a spot (`direct` in `data/bodyCare.ts`) or the list "Naar een fysio of je huisarts bij" inside
  something that folds (`components/body/complaints/careWarning.scan.test.ts`).
- Changing `legFatigueOn` or the planner from a card.
- Legs called tired while `fatigueWord` says fresh, or fresh after pain (`engine/forge/program/legsTired.ts`).
- `engine/goals/usualStrength.ts` outside the load still to come, or longer than `minutesOf` (return, light start).
- Your own leg factor below 1 in anything that decides (planner, week check, advice, Lichter, Forge, body check, proposal sheet):
  always the `safe` value of `legFactorsOf`. Floor, pain points and `FATIGUE_THRESHOLDS` never scale with it.
- Changing a log for a note or a judgment: it is a list beside it.
- Deriving alcohol or cannabis yourself; a reason never appears in a list, a notification or the Strava text.
- Changing numbers at Garmin or intervals.icu for "Niet goed gemeten".
- Taking over the threshold heart rate of a source, or erasing a line of its history.
- Changing a number on "Zelf ingesteld", a lab value, or one typed or put back after that run.
- Lowering the threshold from ordinary runs, or the maximum without a test or proven race.
- A margin in beats without a measurement under it (`ThresholdMargin.sound`).

## Traps

### Complaints and pain
- A complaint is stored under the name from `data/bodyAreas.ts` with the side after it; INJURY-LEGS
  knows no other name. A new leg spot belongs in `engine/body/legSpots.ts#LEG_BODY_PARTS`, for INJURY-LEGS and PAIN-SPOT.
- An answered PAIN-SPOT proposal stays in the list that makes INJURY-LEGS give way (`engine/today/adviceCompute.ts`), or
  the same complaint is asked twice.
- The morning question about a painful spot does not return after an answer on an earlier morning: pass the mornings to
  `engine/body/wellbeing.ts#recentPainSpot`.
- Pass `injuries` to `buildWeekReview`, or the week review does not know that the pain is already recorded.
- The sentence after a report says "Je planning verandert niet." only for soreness, stiffness, Licht and spots without
  muscles (`engine/body/painForge.ts#afterReportLine`).

### Heavy legs
- MORNING-CHECK and the card make the same choice (`legEaseCardSession`): one soreness gives one card, not two.
- A soreness note of the same day has no time, so it does not make a logged training tired; the morning check does.
- "Alleen bovenlichaam" does not count as sore legs for MORNING-CHECK, the card or the leg index.
- After yes on tired, "Wat stijf", "Spierpijn" and "Flinke spierpijn" appear only after no on the leg question
  (`engine/body/morningCard.ts#legsChoicesShown`).
- The RPE of a test counts as 10 in the leg index, and a test run with warm-up and cool-down counts in two parts.
  So after a test everything reads a lower index (`engine/planning/freshnessAfterTest.test.ts`).
- `components/body/LegFatigueCard.tsx#useLegFatigueInputs` gives `safe` by default. Ask for `shown` only for words.

### Nights
- Never calculate with `settings.nightJudgments` directly; use `judgmentsInUse`. Else a judgment still counts with
  "Vragen bij een korte nacht" off. Only `components/body/ShortNightAsk.tsx` and the backup read the raw list.
- A question you open yourself never stores "Klopt", or the night line stays and the compact question disappears.
- The sleep pattern has a fixed limit, never your own 28-day average: that sinks along.
- `engine/today/adviceSleep.ts#sleepAdvice` gives way to every proposal for the same days and never changes the volume.

### Illness and its early signs
- Heavy again after illness: only from `calmDays`. Placing or putting back asks `dayTakes` or `tooEarlyFor`.
- Nights come apart (`ignoredNights`): only the HRV drops out, the resting heart rate stays.
- A morning you cannot judge is no proof of health. Skip it when the resting heart rate is high; a normal or missing
  resting heart rate and an explained morning do break the series.
- A morning without a night (no sleep, no HRV) has a higher, daytime heart rate. Skip it, also in the average of this
  signal; the morning card still counts every morning.
- `from` of `IllnessSign` is the earliest morning that counts and can shift when you judge a night afterwards. Never read
  it as the start of the complaints or store it.
- Test a change on a calm period of real length and count questions.

### Heart rate numbers
- The sheet builds from what is in storage now (`patchSettings`), never its own copy; after a round call `refresh()`.
- Own maximum: select on the sport, not `cardioData` or cadence.
- Past weeks count with `heartRateOn`, so a plan stays; showing an old run goes through `runHeartRate`, never `settings.heartRate`.
- `chestStrapSeen` is true from a tenth of a run: enough to raise the maximum, little else. `heartSensor` goes before it.
- The estimate of `body/ageMax.ts` is never stored and never judges, counts or goes to a watch.
- After a change to `anchorsAfterImport` test the round after a restore.

### Body weight
- Everything reads `engine/body/bodyWeight.ts#weightsInUse`, never `settings.weightEntries`: a weighing of your own and
  one from Health Connect on one day would count twice.
- Every calculation with it reads `engine/body/weightTrend.ts#loadBodyKg` (by `weightForLoad`), never `currentBodyKg` or `weightTrend`.
- A trend weight from MacroFactor is not smoothed again and never counts as a weighing (`weightTrend.ts#weightLineAt`).
- Never prefill a weighing with the trend.
- The row Gewicht is not in `cardOrder`: fixed at the bottom of Je stand.
- Text in an svg scales with the width: choose the viewBox so that `fontSize` 12 stays 12 px at 360 px wide
  (`components/goals/standing/WeightChart.tsx`).

### Other
- The evening before only reads; never an empty card. In `dayOrder` "morgen" is the day after: never show it
  there. A route line only for a saved one.
- Notification ids are 1001 rest, 2001 and up morning, 3001 week and 4001 evening. A new notification gets its own range.
- Facts ASCEND knows itself (heat, a short night, illness) count by themselves and are never stored
  (`engine/planning/influence.ts#derivedFactEntries`).
- A loose log stands in for an open training only with the same measure as linking afterwards: from a source and of the
  same kind. A log entered by hand is always extra (`engine/history/looseLog.ts`).
- A new field in a stored shape gets a readable migration in `storage/core/migrationsBody.ts` and goes into the backup.

## Testing
- While working: `npx vitest run engine/body components/body engine/planning/influence`
- Heart rate numbers: `npx vitest run integrations/sourceAnchors body/ownMaxHr components/body/HeartAnchorNotice`
- Never let these move: `storage/planning/planGolden.test.ts` and `engine/body/legIndexSafety.test.ts`.
- `npm run app-map:compare` when Lichaam or a card on Vandaag changes.

## Read more
- `docs/architecture/body-and-recovery.md`
- `2026-10-24-body-as-figure.md`
- `2026-10-25-what-was-going-on.md`
- `2026-10-26-how-does-your-body-feel.md`
- `2026-10-27-soreness-and-heavy-leg-day.md`
- `2026-11-02-rpe-in-a-test-run.md`
- `2026-11-12-stand-minimal.md`
- `2026-11-12-stand-cleanup.md`
- `2026-11-20-not-measured-well-remainder.md`
- `2026-11-23-climbing-and-illness-signs.md`
- `2026-11-26-leg-index-learns.md`
- `2026-12-02-not-done-stays-short.md`
- `2026-12-24-heart-rate-adjusts-itself.md`
- `2026-12-14-sleep-as-a-pattern.md`
- `2026-12-14-sleep-and-target-time-build-choices.md`
- `2026-12-23-proposal-after-short-sleep.md`
