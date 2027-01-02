# Body and recovery

How complaints, tired legs, nights, heart rate numbers, body weight and notes about your life reach the training. The traps are in `docs/work-briefs/body-and-recovery.md`.

## The body page

`/lichaam` and `/lichaam/:plek` are the one place for stretching and complaints; `/stretches` and `/blessures` redirect.
Spots, stretches and care are data, read through pure functions in `engine/body/bodyMap.ts`, which also lay out tap areas
of 44 by 44 px that never overlap. "Wat terugkomt" is derived over eight weeks and never stored
(`engine/body/bodyRecurrence.ts#recurringSpots`).

"Hoe voelt je lijf?" is a card on Vandaag that appears only with a reason. You tap "Voel me fris" or a spot, then
soreness, stiffness or pain, and the side. It writes to the same list as the body page. Soreness and stiffness are never
an injury and close after 7 days when read (`engine/body/injuryKind.ts#isSoreness`).

## Pain

- Pain noted in a log that holds you back or stops you becomes an open complaint with a link to that log
  (`painComplaint.ts#complaintsFromLog`, written by `storage/body/painComplaints.ts`). It can raise a complaint that came from
  a log, never one you entered yourself.
- An open complaint of Matig or Ernstig, at most 14 days old, gives PAIN-SPOT for the trainings on that spot in the next
  six days. Serious pain drops strength for that spot; a hard run or test becomes an easy run on the same day; other sessions
  get shorter. Strength at Matig stays, because there is no lighter strength variant per spot.
- In Forge an open complaint on the upper body or back shows a hint with "Ruilen" at exercises that load that spot
  (`painForge.ts#forgeComplaintHint`). It is text only.

Reporting itself changes no plan; every change comes from a proposal with Akkoord.

## A heavy leg day on tired legs

A heavy leg day of today gets one card on Vandaag, and the same question in Forge, with one of these reasons:
- soreness in the legs from the morning check or a note of today or yesterday; the last answer wins
  (`engine/body/legSoreness.ts#legSorenessList`);
- a hard run or test today, logged or still planned, with six hours between when the time is unknown;
- a leg index above 12.

"Lichter" keeps at least 3 repetitions in reserve, drops the last set of exercises with three sets or more and drops
optional extras, only for exercises that load the legs. "A day later" is the proposal LEG-EASE
(`engine/body/adviceMorning.ts#legEaseMoveAdvice`). "Liever niet" is always there. A hard run gets the same card with only
the later day; a test or race gets none. There is no card with open pain on a leg spot or on a quiet morning; MORNING-CHECK
then speaks itself.

The choice is kept per date and training in `legEaseDays` of `AppSettings` (the last 60) and touches no template, plan or
log. A log of an eased training does not count for hitting the target, only on exercises that load the legs. Moving a
heavy leg day or hard run shows a quiet line with the leg index of the new day (`legDayEase.ts#moveLegNote`). The settings
are "Lichter bij vermoeide benen" (propose, rule or off; off also silences that line) and "Hoe licht".

## The leg index

The planner reads the index; cards only show it. A flat version of a hill training counts no descent ahead (`places`, the
way of training per planned row). Only the planning run counts the hill as planned (`scheduler.ts#withHillsAsPlanned`), so
that choosing a way never changes another training by itself. A finding hidden from the week repair that way is still
weighed in `weekRepair.ts` (`judge`), or another repair takes the fresh legs of a test away. The thresholds in `legFatigue.ts#FATIGUE_THRESHOLDS` are 8 and 10 for
a test, 3 and 5 for a race, and 12 for hard work.

A logged test or race counts at a planned RPE of 10. A linked test with a warm-up and cool-down counts in two parts, the
rest as an easy run at RPE 3; a race gets no split. This only lowers the number, never raises it, for placing a test or
race, TEST-FRESH, TEST-MAKE-ROOM, TEST-RETRY and LEG-EASE. HARD-THEN-SPACE reads the logged RPE itself:
8 or higher, or "Slechter" without a rating or with one above easy. It only speaks when the next leg day can move,
never about two trainings that belong back to back, and Week does not ask again about two trainings that got an answer there.

Your own factor between 0.7 and 1.4 is learned from your morning answers (`legIndexLearning.ts#legLearning`). It arrives
as a proposal with Akkoord, at most once per 28 days and with enough answers. `safe` is never below 1 and serves
everything that decides; `shown` serves words, the chart and prefilled answers. The factor log is only added to
(`legIndexLearning.ts#addLegDecision`); answers count for 180 days and then drop out.

## Nights

A short night is doubtful under 4 hours, or under half your own average once there are 7 days, because the watch may have
been off. It becomes a question in the morning check instead of a warning (setting "Vragen bij een korte nacht").
"Niet goed gemeten" keeps sleep, sleep score and HRV of that night out of your averages and the suggestion; the resting
heart rate still counts. The judgment is tied to the measured minutes, so a later full night makes it lapse, and it is
merged per date when a backup is restored.

Sleep as a pattern looks at 14 mornings with at least 10 nights, against 7 hours or 6 hours 30 (settings "Slaap als patroon"
and "Genoeg slaap voor jou"). It shows on Je stand, on `/stand/slaap` and in the week review; it stores nothing.

While the pattern is short, `engine/today/adviceSleep.ts#sleepAdvice` proposes to make the hardest run of the coming seven
days an easy run of the same length, on the same day. It stays away from a test, a race and the two weeks before one, an
illness, a holiday, the return after a break and a kind you chose, and gives way to any other proposal for those days. It is
quiet for 14 days after Akkoord and 28 after "Liever niet" (setting "Voorstel bij kort slapen"). Meanwhile the app offers no
extra training, no calibration walk and no skipped rest week; the descent before a trip stays, because the legs need it.

## Early signs of illness

The signal is a resting heart rate at least 6 beats above your average together with an HRV below your own range, on two
mornings within seven days. One clear morning is enough after a night of at least 6 hours that is not marked
"Niet goed gemeten" (setting "Vroeg ziek zien: één duidelijke ochtend"). It is a question, never a diagnosis.

## Reporting a fever

With a fever or stomach flu the proposal first says why you do not train (`components/body/FeverWhy.tsx`): the heart,
rare but dangerous, and that you perform less. It promises nothing about a better result later.
`engine/body/feverMove.ts` looks where the first training of today or tomorrow can go: an easy one three days on, a
heavy one five, within the week the sheet shows, on a free training day that raises no other question, not beside a test
or race, not in the week before a race and not within three days of the same training. Otherwise it names the day on
which that training is on the plan again, if you can have built back up by then. "Liever laten vervallen" takes it off
instead. The days are a choice of the app. The card that says you are ill keeps the reasons behind "Waarom nu niet
trainen?".

## Heart rate numbers

Threshold, maximum and resting heart rate each adjust themselves, or stay as you set them (`engine/body/heartMode.ts`, on
the settings `zonesAfterTest`, `ownMaxHr` and `sourceAnchors`; "show" of an older version counts as set yourself).
`storage/integrations/sourceAnchors.ts#syncSourceAnchors` does the round when the app opens:
- the maximum first, because a threshold must fit below it. `ownMaxHr.ts#measuredMaxHr` takes, per run with a chest strap, the
  highest heart rate held for 10 seconds in total, over 24 months, and asks for a second run within 3 beats. It goes down only
  when a test or proven race and every other run stayed below 95 percent of it (`flatOutMax`, `maxTooHigh`);
- the maximum of a source only without own runs, for an empty field or a number that came from it. Its threshold is never
  taken over;
- the threshold (`engine/body/thresholdFromRuns.ts`, see running and tests);
- the resting heart rate is the middle of your mornings over 28 days, at least 14, one per day. It moves from 2 beats, and
  from 3 when you chose the number yourself.

Strap or wrist comes from the best proof there is (`engine/history/activityDetail.ts#strapSeen`): the list of sensors in the
recording (`heartSensor`), then heartbeats over 90 percent of the run, then the balance between left and right. Without proof it
is the wrist. A change of a number asks for the strap over the whole stretch (`thresholdEstimate.ts#strapDuring`).

A run of the past is read with the numbers of its own day: `heartAnchors.ts#runHeartRate` for one run, `heartRateByDay` for a view
over many, also past a test or a lab; only a number you typed yourself holds for the runs before it. What counts towards the plan uses `heartRateOn`, which gives nothing for a day before the first number. A line over
months keeps the numbers of now, so that all its runs lie on one scale.

Without a maximum a year of birth gives an estimate (`engine/body/ageMax.ts`), worked out each time and never stored. It only
explains zones in the sheets Hartslag and Live hartslag. Decision: `ascend-admin/docs/decisions/2027-01-02-strap-or-wrist-and-zones-of-then.md`.

`components/body/HeartAnchorNotice.tsx` shows one quiet card on Vandaag after a change of the threshold or the maximum. The
sheet (`components/settings/groups/HeartRateSheet.tsx`) draws the year with `engine/body/heartPicture.ts` and takes its words from
`engine/body/heartSheet.ts`. Decision: `ascend-admin/docs/decisions/2026-12-24-heart-rate-adjusts-itself.md`.

## Body weight

`weightsInUse` merges your own weighings, MacroFactor and Health Connect. From three real weighings there is a trend. The
row Gewicht on Je stand opens the overview (`components/goals/standing/WeightOverviewSheet.tsx`); row, overview and the
weighings in the logbook share one line and one list.

## Je stand

`pages/Standing.tsx` has three blocks: three lines, "Tempo bij zone 2", and a list. `pages/StandingDetail.tsx` holds the screens
`/stand/benen`, `/stand/belasting`, `/stand/ritme`, `/stand/lopen`, `/stand/invloed` and `/stand/slaap`.
`engine/goals/standingPage.ts` decides what goes where; line and screen share `useStandingData.ts`, so they always show the same
number. Every chart on these screens goes through `components/goals/standing/StandingLineChart.tsx`: one line, a label that follows
your finger, and choices from `engine/goals/standingChart.ts`. The name of a screen and its explanation are on the sky only.

## What was going on

A note about a training or a day (alcohol with its amount, cannabis, illness, short sleep, stress, or your own word) is
entered in the logbook only. A note on a training touches the morning of that day, a note on a calendar day the morning
after (`engine/planning/influence.ts#affectedMorning`). The list travels in the backup and is merged per id.

- An easy run with a heart rate outside 1.5 times the noise gets a sign in the logbook and on Week.
- "Niet meetellen voor hartslag" keeps a run out of pace in zone 2 and later comparisons. "Deze nacht niet meetellen" keeps
  a morning out of the averages of resting heart rate and HRV. Load, leg index and the trek meters always count.
- Heat counts only for heart rate at pace and for effort. Only your own notes leave the bands.
- "Wat doet dit met je?" appears from 3 times per reason. "lijkt op" is only for your own notes, with 4 times on each side
  and bands that do not touch (`engine/planning/influenceEffects.ts#looksLike`).
- A test today after 3 or more glasses or cannabis that day, and a test tomorrow after 6 or more glasses, gets a proposal
  with Akkoord (`engine/planning/influenceProposal.ts#influenceMove`, setting "Test verschuiven").
- Morning numbers from intervals.icu are kept for 400 days (`engine/integrations/wellnessRange.ts`). With the morning
  numbers in the backup on, the date and the four backup numbers stay after that and after unlinking.
- "Voorbeelden bij naam noemen" decides only whether explanations name alcohol and cannabis or describe them; the chips stay.
