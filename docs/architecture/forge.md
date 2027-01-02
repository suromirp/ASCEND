# Forge

How the strength part of ASCEND works: comparing, the session, the prescription, the week rules, the strength block and the
pictures.

## Forge on Je stand and the comparison
Forge is the row Kracht in the list on Je stand (`components/goals/standing/StandingList.tsx`), with one line of your own numbers
(`engine/forge/session/forgeEntry.ts#forgeEntryLine`). With the setting "Kracht meerekenen" off the row stays, with
"Aanzetten". With the setting on and no strength at all, planned from this week on or ever logged, the row is left out; the settings row
"Kracht meerekenen (Forge)" still opens Forge. Benen, Belasting and Ritme are the top lines; Kracht, Lopen and Wat speelde er are rows in the list. Their
order is a preference, `AppSettings.cardOrder`, read by `engine/today/cardOrder.ts#resolveCardOrder` and changed in the sheet
"Volgorde aanpassen" (`components/goals/standing/OrderSheet.tsx`).

The page `pages/Forge.tsx` compares each exercise with 4 and 8 weeks back and with the best ever
(`engine/forge/session/forgeHistory.ts`). A moment counts only when a training falls in its window; otherwise the row says
so, or compares with the previous training and its date. An exercise on reps shows reps as the main number. An exercise not
done since the furthest moment stands under "Eerder gedaan".

ASCEND is held against MacroFactor with one measure, raak (`engine/forge/program/prescriptionCheck.ts`): the same function and
the same slack for both sides, on the same set of the same day, never the agreement between the two. For ASCEND it is an
estimate afterwards, except where the weight of Forge itself was used. "Hoe goed kent Forge je"
(`components/forge/session/ForgeKnowsYou.tsx`, `engine/forge/session/forgeCalibration.ts`) reads the same material: which
exercises count, how often the prediction held and how often Forge adjusted. A measuring set (`SetLog.measure`) and a calibration
set are no prediction and stay out of that rate.

## The session
A started strength training stays open until Afronden or Verwijderen. Rows, course, clock and pauses live in the draft
(`components/forge/session/forgeDraft.ts#WorkoutDraft`) and survive closing, reloading and the next day. All later fields are
optional, so an old draft still works.

The clock is a sum, not a timer: now minus start minus the pauses
(`engine/forge/session/forgeSession.ts#activeSeconds`). That active time becomes the duration in the log. Above 240 minutes
the expected duration is proposed, with an amber line. Coming back after a long silence while the clock ran asks once
whether that time counts, and "Nee, als pauze" is the advice. The threshold is "Lange onderbreking vragen na": off, 30, 45
(advice), 60 or 90 minutes.

There is at most one session. A pointer in localStorage (`utils/forgeSessionStore.ts`) lets the pill above the tab bar find
it, also after a reload. The pill shows only while a session exists and the full screen of Forge is closed. Starting another
training while one runs asks "Naar de training" or "Annuleren". A session is recognised as left open
(`engine/forge/session/forgeSession.ts#leftSession`) after your own limit in hours, at midnight after an hour of silence, or
when its training was skipped.

At Afronden the log is made once. Each ticked row carries its moment, which the log keeps per set (`SetLog.at`). A session
whose planned training disappeared becomes a loose training. "Alles verwijderen" and a restore that replaces the planning
clear the open session.

## The screen of a training
With "Oefeningen in een training" on "Een per scherm" (the default) a training is a row of pages, one exercise each, in a CSS
scroll-snap pager without a library. Each page scrolls vertically on its own, and a strip of cards under the clock jumps to an
exercise. Forge never pages by itself. "Onder elkaar" gives one long list.

A set swipes to the left only from its number and prescription (`data-swipe-zone`); everywhere else a sideways swipe belongs
to the pager. The swipe writes transforms through refs and sets no React state while it moves
(`components/forge/session/SwipeRow.tsx`, measures in `components/core/swipeRow.ts`). A removed set can come back for ten
seconds with "Ongedaan maken". A set you added is marked as your own, and a set of the program you removed is told in one line
with "Terugzetten" (`engine/forge/session/forgeRows.ts`).

The three dots open the sheet of the exercise (`components/forge/session/ForgeMenus.tsx`): why this prescription, then the
groups Oefening, Sets, Rust and Toestel. "Oefening erbij" adds one to today only
(`engine/forge/session/sessionExtras.ts`), at most four.

The number pad (`components/forge/session/InputDock.tsx`) goes from the weight to the reps of the same set and closes after
them, so that the tick box is free. It stays open with a swipe or a tap on the strip. It closes at a tap outside the fields, with the back button and when Forge closes. What keeps it open carries
`data-dock-keep`.

Once the active time passes the reference (your own cap, else 60 minutes, or 75 on a leg day) and the core is ticked, one dim
line says that stopping is fine (`engine/forge/session/forgeTimeCap.ts#overTimeLine`). The role of an exercise (`priority`)
only steers shortening and never stands on the screen. Finishing with open accessory work is done, never missed: the status
comes from the log.

## The short version
"Verkorte versie" is in the menu of the training, and "Korter" on Vandaag opens it for strength. You pick 15, 30, 45 or 60
minutes and the proposal is there at once (`engine/forge/session/shortVersion.ts#proposeShort`): the number of sets per
exercise, none or at least two, that leaves every muscle of the day as much as possible of what the whole training does for
it. Big muscles weigh more, and a muscle counts with the square root of its share, so that the first sets matter most and no
big muscle is left out. Lifting every muscle above `LOW_SHARE` (below it the bar is amber) comes before more for one that has
enough. The time is your own pace between two ticks (`ownMinutesPerSet`, 2.7 minutes without enough of
them); a round of two exercises in turns is 1.4 times that and the warm-up of a part of the body 1.5 minutes. Those two are
estimates. "Om en om" pairs only exercises that share no muscles, and only as many as the time asks for; your own supersets
always stay. You can drag an exercise to the other side, or tap its handle.

After Akkoord (`shortPlan.ts#withShortVersion`) ticked sets and what you changed stay, and during a training the minutes are
what is left. What was yours and is not done today (a typed number, an added set) waits in `ShortVersion.away` and comes back
with the whole training. Opening the sheet again starts from the rows that are there, not from `ShortVersion.sets`. A pair it
made is for today: loosening it never touches the stored supersets. The choice is only in the draft (`WorkoutDraft.short`); every new plan of the session reads it as
`PlanContext.short`. The planning, the template and the saved supersets do not change. The log gets the variant `short` when you
did less, so that learned durations and left-out exercises are not about it.

## Estimated strength and the prescription
`engine/forge/program/strengthModel/setEstimate.ts` turns each set into an estimated strength with Epley, using reps plus reps in reserve.
The best set of a training counts. The estimate is braked, not the weight, so a wave in the rep range converts freely. After
more than 28 days without strength training the start is 5 percent lighter.

Fatigue is learned per exercise from your own sets (`engine/forge/program/strengthModel/setFatigue.ts#learnFatigue`) and
starts at your own drop over all exercises (`#ownFatigue`), without own sets at 3 percent. After a hard top set (at most one in reserve, or to failure) the first
back-off set costs 6 percent extra, also learned. Every place that counts per set uses
`engine/forge/program/strengthModel/setFatigue.ts#fatigueFactor`.

An earlier exercise in the same training costs strength too (`engine/forge/session/forgeCrossFatigue.ts`): 2 percent per hard
set on the same muscles, at most 10 percent in all, learned from six trainings on. Only what differs from your normal order
counts, because the normal order is already in the estimate.

One function chooses the weight for a target, `engine/forge/program/strengthModel/setEstimate.ts#heaviestReaching`, for the prescription,
Lichter, a coarse step and the back-off sets, so these never disagree. When you reached the top of the range with the asked
reserve, the next training starts one step heavier, with a line and "Terugzetten". On a set whose reserve is only assumed
that takes three reps over the top.

Without a program the first work set gets the reps the prescription works out, and a later set starts at the middle of the
range. It never asks more than the first set promises at its weight: the same weight asks no more reps, a heavier one fewer
(`engine/forge/session/forgeWorkout/laterSets.ts#laterReps`).

A sentence above the sets names reps or a step only when the row asks it: else "Zelfde gewicht als vorige keer", a break
that did not make the weight lighter says "wat minder kracht", and a step that "Terugzetten" cannot take back is not offered.

Warm-up steps follow from the jump: a full ladder when cold, one or two steps when other work warmed the muscles, and after the
same pattern only the steps above what you already did (`engine/forge/program/strengthModel/warmupSets.ts#topSetWarmups`).

## During the training
Forge reckons along with the rule of the prescription, never with a second formula
(`engine/forge/session/forgeReckon.ts`, setting "Forge rekent mee"). A weight you type gives the expected reps. Ticking a set
that went otherwise changes the next open sets you did not touch: reps first, and the weight only down, to stay in the range.
After a top set that went otherwise all untouched back-off sets follow together.

A heavier weight inside a training has its own path (`engine/forge/session/forgeHeavier.ts`). The setting behind it,
`heavierMode`, puts it there itself by default; it can also propose, or be off. Lichter
(`engine/forge/session/forgeAdjust.ts`) is a proposal after a set below the range. "Wijzigingen doorvoeren" decides what a
changed weight does to the later sets: equal sets, the same difference, or nothing.

"Hoeveel over na een set" asks for the reps in reserve, 0 to 5 and more. The advice asks after a hard set, a measuring set or
doubt (`engine/forge/session/forgeReckon.ts#asksReserve`). "Vaker vragen" adds the first and the last set. Without an answer the
goal is stored as an assumed RIR. What such a set may still say is decided in `engine/forge/session/assumedSets.ts`: whether it
confirms the prescription, and whether a goal left in place counts as an answer. To make that possible the log keeps what was
asked: reps, weight and RIR.

On a barbell exercise where failure is dangerous (`failureRisk` in `models/exercise.ts`) Forge prescribes at least one rep in
reserve (`engine/forge/session/spotter.ts`), unless the gym has "Veiligheidsarmen" or the setting is off. It never blocks:
typing 0 is possible and is stored as typed. The check afterwards judges Forge against its own raised target.

Once every 28 days a calibration set (`engine/forge/session/calibration.ts`) may measure one exercise with one rep in reserve,
from three trainings on, and not in or just before a trip. The advice is to ask first.

Rest depends on the kind of exercise and the reps, from three minutes on a heavy barbell exercise to one on a small muscle
(`engine/forge/session/forgeWorkout/workoutRest.ts`). Your own rest per exercise goes first. The signal is a sound made in the app
(`engine/settings/restSounds.ts`, `utils/restBell.ts`), a vibration, or both.

### A superset

You link two exercises in the menu of one of them, and then do them in turns, set by set. `superset.ts` works out whose
turn it is and the rest: none after the first, the longer of the two after both. The two stand next to each other. Forge
remembers the pair per training (`supersetStore.ts`); a running training keeps its own. Decision
`2026-12-22-superset-in-forge.md`.

### An exercise you left out

The log of a finished training names the exercises without one ticked work set (`SessionLog.leftOut`,
`engine/forge/session/leftOutFacts.ts`). `leftOutExercise.ts#planLeftOut` then looks for a later strength training of the same
week, with the limits of topping up. `state/leftOutBack.ts` puts it on that planned row as `forgeAdd` of the kind `catchup`,
tied to the log: undo the log and it lapses. While you have pain there it waits
(`leftOutPain.ts`). Its minutes come on top of the length Week shows (`engine/history/sessionMerge.ts#leftOutMinutes`). Decision `2026-12-23-left-out-exercise-comes-back.md`.

### Above the lock screen and in a notification

In the Android app your training stands above the lock screen when Forge was in front as the phone locked. `ForgeLockPlugin.java`
lets the app stand there and says when the phone locks. `lock/ForgeLock.tsx` then covers everything with a screen of its own:
your set, your rest with "Hoeveel had je over?", and your whole training in a sheet. What it says comes from `lockScreen.ts`.

- Without the code you can tick a set, change its weight and reps, answer what was left, change the rest and choose
  another exercise. Finishing, swapping and the rest of ASCEND ask for the code (`PhoneLock.java`), and so does
  "Open ASCEND" at the top. Back closes the sheet, and then gives way to the lock screen of the phone (`aside` in
  `ForgeLockPlugin.java`): Forge stands above the lock again after the phone was unlocked. An older app stays where it is.
- It calls the same `tick`, `stepField` and settling of "Hoeveel had je over?" as the table. Never a second way to log a set.
- What opens by itself in Forge waits while the phone is locked, because nobody sees it there and back would close it. The
  question about a long break keeps its own start and end (`useForgeClock.ts`), or a set done on the lock screen hides the break.
- An answer about what was left can change there. It is reckoned from the rows before the first answer (`answerLeft` in
  `tickActions.ts`), or the steps add up.
- With every set done "Je training" is only its edge, without a line of text; it still opens.
- After "Set gedaan" the middle of the screen ignores a second tap for a moment: undoing a set asks for the code.
- The screen is not held on while locked, so it goes dark in your pocket.
- What was left is filled in with the plan (`rirAssumed`) and shown with an outline; what you choose yourself is solid. No line of
  text explains it (the owner, 2 January 2027); a screen reader hears it on the button.
- The screen going dark covers Forge at once, because many phones lock some seconds later.
- The notification is only to look at: whether a tap on a button in it wakes the page of a sleeping phone is not proven. The
  phone itself counts the rest down. It comes once you train and goes when you leave, pause or finish Forge, or after three hours.
- `forgeOnLock` has three choices (`engine/settings/forgeLockSetting.ts`): your own screen with the notification, only the
  notification, or nothing. On a Samsung the Now Bar is on the normal lock screen, so the own screen covers it. The stored
  key is the old switch: absent or true is the own screen, false is nothing. An older app and the browser do nothing.
- The number of a set is a wheel (`LockWheel.tsx`) that the phone itself scrolls. Forge hears it only once it stands still,
  because every change reckons the whole training. "Set gedaan" and choosing another
  exercise wait until a swiped wheel stands still (`useSettled.ts`), or the number that passes by would be logged. The wheel and the plus and minus take the same steps (`forgeSteps.ts`).
- The wheel holds only what your gym has, so a tap on the number opens the number pad of Forge (`InputDock.tsx`) for any
  other weight. Above the lock it stays with the set you see, shows no plates and closes when the phone locks or unlocks and when
  you choose another exercise.
  While it is open the pad says the number and the wheel only follows, without rolling.
- Less and more go from dumbbell to dumbbell of the rack, also where the rack changes its step. From a weight you typed that
  is not in the series they keep the step, so 8 goes on to 10; in a rack with a missing or loose dumbbell they go to the next one.
- During the rest the next set is a picture (`NextSet.tsx`, `nextPicture` in `lockScreen.ts`): a round per set, the weight with the
  plates of your gym on one side, and a dot per rep with open ones for what you keep. It takes the room that is left: on a
  short phone the drawing goes first, then the plates and the dots. A screen reader hears the old sentence. Plates that do
  not make the weight are not drawn.
- After a rest the clock counts on until your next set, on the screen (`useRestOver`) and in the notification.
- Nothing on this screen redraws on a timer of its own. The clock counts on the second and only the clock (`useSecondsLeft`);
  the ring is one movement to the end of the rest, put right each second because it stands still while the phone sleeps.

Decisions `2026-12-29-forge-above-the-lock-screen.md`, `2026-12-29-forge-lock-screen-choice-and-wheel.md`,
`2026-12-29-forge-lock-screen-back-and-overtime.md`,
`2026-12-29-forge-any-weight-on-the-lock-screen.md` and `2027-01-02-forge-next-set-as-a-picture.md`.

## The course of a training
The course (`engine/forge/session/forgeLog/`, shape in `models/forgeLog.ts`) shows per moment which set went from what to
what, and why. It is derived: after every change `deriveChanges` compares the rows before and after, and the action only
gives the reason. Ticking, a new plan and a swap are no event, and typing is one event per minute and set. It lives in the
draft and goes onto the log when that is made (`SessionLog.forgeLog`, optional).

The button beside the clock has a dot only for what Forge did or saw and you have not opened yet, never for your own changes or
a solved message. The same sheet (`components/forge/session/ForgeLogSheet.tsx`) opens from the log in the history.

## Machines, gyms and weights
Which weights exist follows from the gym profile. Per machine you can give a list, a range with a step, or both, and a loose
add-on weight of at most three pieces that lies over every weight (`engine/forge/exercises/machineWeights.ts`). Besides that
Forge learns a machine weight when you tick a set with a weight you typed (`engine/forge/exercises/learnedWeights.ts`);
a weight it filled in itself teaches nothing. "Alleen wat je gebruikte" also offers those from your logs (`readBasis.ts#usedBefore`). The first time, the weights in your logs are read in. The setting "Gewichten
van toestellen" chooses between learned, only what you used, and the steps of the profile. A stack typed in converted pounds
gets a proposal to store it as a pound range (`engine/forge/exercises/poundStack.ts`).

A strength log knows its gym. `engine/forge/exercises/gymDevice.ts` says per exercise whether the machine is the same one
elsewhere, converts where it can, and splits the history where it cannot. Bodyweight exercises count the measured share of
your body weight (`data/bodyweightShares.ts`). Dumbbells can be read as each or as the total of two.

A machine with plates has a way of loading per exercise and gym, dated from the day you chose it (`MachineSetup` in
`strengthSettings/gymProfile.ts`). With "2 kanten" both sides carry the same, and you write the two together or one of them.
With "Totaal" the plates hang anywhere and the number is all of them, so weights, rounding and the plus and minus go one plate
at a time. The switch stands under the keys of the number pad (`PlateLoadingSwitch.tsx`), and with the own weight of the machine
in the sheet behind the three dots.
- The switch never touches a number and plans nothing again. It remembers whether you wrote one side (`twoSides`), so "2 kanten"
  gives that back.
- For the history "Totaal" is a total like the two sides together: nothing is converted and no measuring set is asked. Only
  between one side and a total an older number is read twice or half, by the entry of its day; the log itself stays.
- A way of loading holds for a whole day. Where one side is written down, the switch is off once a set of that exercise is
  ticked, today or in an earlier training of the day (`loadingHeld`, `writtenThatDay`), or those sets would read half or
  double. The sheet then does not save a change of that factor; the pad says what the number means.
- An exercise done on another machine (`HOST_MACHINE` in `data/exercises.ts`) gets that own weight filled in its sheet while it has no
  rule of its own (`hostBaseKg`); only saving stores it, so no training changes by itself. Its plate picture goes on from the plates the exercise just
  before left there (`leftOnMachine`).
- There is one entry per day. Above twelve only an entry goes that reads like the one before it (`withinLimit`), so switching
  often never changes how an older training is read. Switching back on the same day leaves nothing behind.
- A new reader of the list asks `loadFactor` or `platesInNumber`, never `loading === 'per_side'`.

An exercise in `ONLY_BY_CHOICE` (`data/exerciseFamilies.ts`), such as the calf raise with plates on a hack squat, stands in Ruilen
and "Oefening erbij" but no planner and no topping up picks it, because it takes a machine that is not made for it;
"Andere oefeningen" offers it only once you have logged it. A new place that
picks from `EXERCISES` by itself has to ask that list too.

A press, squat or deadlift with a bar or dumbbells that you never logged starts from the most alike one you did
(`engine/forge/exercises/relatedStart.ts`, shares in `data/relatedLifts.ts`), a fifth lighter and with a measuring set.

## Shortening a training
"Hoogstens per krachttraining" is off by advice: the whole training stays and Forge only shows the time. With a cap, one for
strength and one for a leg day, Forge uses the minutes per work set learned from your logs
(`engine/history/durationLearning.ts#learnedMinutesPerSet`), or else the expected duration of the template.

With Vast it takes sets off the extra work, then the accessory work, down to two per exercise, then whole exercises from the
back; the core stays (`engine/forge/session/forgeTimeCap.ts#capSlots`). With a mountain goal an exercise for a mountain muscle
goes last. With Slim the weekly goal per muscle decides, and the core gives up sets too
(`engine/forge/muscles/muscleBudget.ts#trimByBudget`). Only the screen of this session changes. One line says what fell away.

## Slim and the week per muscle
`forgeMode` chooses between Vast, the advice, which follows the template, and Slim, which steers on hard sets per muscle per
week. Every muscle has a minimum, a goal and a ceiling (`engine/forge/muscles/muscleWeekTargets.ts`) from the aim, the level,
the emphasis, heavy running days, the phase, a light week and the ramp. A set counts fully for the main muscle and half for a
helper, the way you do them (`engine/forge/muscles/muscleVolume.ts`).

"Week per spier" shows the same numbers. A missed strength training can be topped up (`engine/forge/session/forgeShortfall.ts`):
a later training that week takes over sets, at most 10, 20 or 30 percent extra, only after Akkoord.

## The strength block
A block is a strategy with an aim, a number of trainings, minutes, an emphasis and a length. The aims are stored as
`hypertrofie`, `kracht`, `lopen_bergen` and `fitheid`. One screen (`components/forge/strengthBlock/BlockScreen.tsx`,
state in `useWizard.ts`) shows the proposal and keeps the draft until Akkoord (`utils/strengthBlockConcept.ts`).
`engine/forge/program/strengthBlockDraft.ts` calculates the example.

`engine/forge/program/focusPlan.ts` turns the emphasis per muscle into sets, with no more muscles in front than fit.
`engine/forge/program/weekFromRules.ts` builds the trainings, by day kinds from `engine/forge/program/focusAdvice.ts` and
`engine/forge/program/blockLayout.ts`, with a short and a minimum version. Two baselines guard this:
`engine/forge/program/setsInvariants.test.ts` over every scenario, and the snapshots of `weekFromRules`.

The template holds the exercises by importance, because shortening takes from the back. What you do after what is a layer on
top (`engine/forge/program/exerciseOrder.ts`): the first big exercise opens, no two big exercises for the same muscle stand side
by side while something else fits between them, and no small muscle comes before a big exercise that needs it. It holds for
every training a block made, also a running one. An open session keeps the order it opened with (`order` in the draft).
A merged training and an imported program keep their own order. `orderNotice.ts` gives one line above the first
changed training you did before in the old order; it is gone once you finished one.

With 3 or 5 trainings push and pull can have days of their own; Automatisch never picks that
(decision `2026-12-23-push-pull-lower.md`).

`storage/forge/strengthBlockAccept.ts#acceptStrengthBlock` writes templates, strategy and planning in one path with a time limit, and
puts back what it made when it is refused. Everything that shows the block reads
`engine/forge/program/strengthBlock.ts#strengthBlockView`. At the end `engine/planning/blockEnd.ts` proposes what comes next;
declining keeps the block four weeks longer. That proposal is a full-screen story (`components/forge/program/BlockEndStory.tsx`,
decision `2026-12-23-the-end-of-a-block-as-a-story.md`): `engine/forge/program/blockReview.ts` works out what the block
brought, `engine/forge/program/blockStory.ts` puts it in words, and `engine/planning/blockNext.ts` makes the next block
from the emphasis you choose. The same Akkoord can give a later training other exercises than the first
(`engine/forge/program/blockVariety.ts`, decision `2026-12-23-other-exercises-per-block.md`). They are not in the template:
`engine/forge/session/exerciseSwaps.ts` lays them over it from a date on.

A block promises only what the plan holds: `engine/forge/program/strengthBlockWizard/blockRoom.ts` asks the planner itself
whether a number of trainings fits, for the screen and for the end of a block. A week without room for all of them gets the
legs first (`strengthScheduling.ts#mostTrainedFirst`, decision `2026-12-24-a-block-promises-only-what-fits.md`).

After Akkoord one tap in the notice undoes the block, the choices that went along and the planning, all or nothing
(`engine/forge/program/strengthBlockUndo.ts`, decision `2026-12-23-undo-a-strength-block.md`).

## The end of a block
- Strength after the end of a block stays in the plan on purpose, so no week falls empty before you choose the next one;
  the sheet Krachtblok and the road after a training say it (`strengthBlock.ts#strengthAfterEnd`). After a block with new
  trainings those are the earlier ones, with other ids: never recognise them by `sessionTemplateIds` alone, and count from
  the first week with `weekStartDate >= end`.
- The review of a block counts from its `startDate`, not from the start of the program: a goal chosen halfway starts a new
  program, and the missed weeks before it would disappear. Its verdict comes from the smoothed estimate and its numbers
  from real sets; when those point in different directions the verdict is level.
- The end of a block comes from `engine/forge/program/strengthBlock.ts#blockEndDate`, never from `plannedEndDate` alone: older
  blocks have only a number of weeks.
- A failed Akkoord takes a new block id before the next attempt, or the late clean-up deletes a training of the retry.
- The proposal of a new block names every training that goes or moves, also a run: the headline names only strength.
- Judge the light week, the first training, the days and the build-up against `next.startDate`, not against today: a new
  block can start two weeks later and is the active one at once, so a build-up from today cuts the old trainings that are
  still planned.
- But a build-up that already runs may not stop until then, or those trainings get all their sets at once
  (`strengthRamp.ts#withRampKept`, for every Akkoord on a block). `rampEntryOf` and `activeRampRow` do not see it.
  What waits for the start moves in one write with "Nu al laten ingaan": swaps, build-up and
  the light week of the block end (`strengthBlockWrite.ts#writePlacementRows`); a week of a return after a pause stays.
- A number of sets you fixed stays when you adjust the block and its trainings stay the same
  (`engine/forge/program/strengthRamp.ts#fixedSetsStay`). It lives in `rampRows` and in `rampKept.fixed`: who keeps the
  row stores no `rampKept`, or Hervatten does nothing until the new trainings start.
- Never promise more sets for a group without comparing the trainings (`strengthBlockDraft.ts#groupSetsPerWeek`): the rules
  keep the sets a group on Meer had, but it can still get no more than that.

## Level, light weeks and the ramp
The level is a dated list, for everything or per part (`engine/forge/program/strengthLevel.ts`,
`engine/forge/program/levelParts.ts`). The strength ratio to body weight (`engine/forge/program/strengthRatio.ts`) gives
milestones, and a milestone can propose a higher level. A light week (`engine/forge/program/lightWeek.ts`) keeps the weight,
takes half of the sets and asks two more in reserve. By default it is due after eight weeks, and it is always a proposal.
A restore does not merge `forgePlan`, so the light weeks come back as the file has them.

With `lightWithPlan` every rest week of the plan from that date is a light week too. It has no row: `lightWeekOn` works it out
from the program, so every reader passes the program, and a skipped rest week drops out by itself. A row with `undoneAt` takes
back one week. In the sheet Krachtblok you take a light week yourself, or a week without strength
(`engine/week/strengthFreePlan.ts`), which is a period without a gym in which strength lapses and the amount stays normal
(decision `2026-12-23-light-week-with-your-plan.md`).

After 28 days without strength training by advice, and after at most 14 above the age of 65, a restart with fewer sets is
proposed (`engine/forge/program/restartAfterBreak.ts`). A new block builds up from what you did, by a fifth per week
(`engine/forge/program/strengthRamp.ts`), per muscle and per training. When you are ready for more,
`engine/forge/program/rampProposal.ts` asks, at most once in 28 days.

## Mountain muscles
With a mountain goal the week review shows one quiet notice when calves, shins or glutes got fewer than four hard sets
a week on average over four weeks (`engine/forge/muscles/mountainMuscles.ts`). Rest weeks, weeks before the program
and weeks away without strength work are left out. It proposes one exercise in the strength training with the most leg
work. After Akkoord the exercise lives in `addedExercises` of the strength model, at most three per training, because
built-in templates are reset at every start.

Before that, and with every goal, comes the second leg moment (`engine/forge/muscles/secondLegMoment.ts`). When the only leg day
in the planning did not happen in two of the last four weeks, it proposes one single-leg exercise in an upper body
training without a hard leg day after it. It is silent with a leg complaint and in the three weeks before a race.

Balance work has its own count. In Ruilen an exercise for a muscle that is short comes first, only at an equal match. Forge
never swaps by itself, and there is no score, no colour per muscle and no heat map.

## Swapping and calisthenics
Ruilen lists at most eight exercises (`engine/forge/session/forgeWorkout/exerciseSwap.ts#swapGroups`), first from the same family
(`data/exerciseFamilies.ts`), then by muscles and pattern, limited to what the gym has. An exercise with a ticked set cannot be
swapped.

A calisthenics ladder is a row of steps (`data/skillLadders.ts`, `engine/goals/skillLadder.ts`). A step goes on when you held
its goal, and `engine/goals/skillStepProposal.ts` proposes the next one after Akkoord. `engine/goals/stepSwaps.ts` lays your
step over the template. Per training you can choose strength or calisthenics (`engine/planning/trainingStyle.ts`), which is also
stored as steps.

## Pictures and instructions
The card in front of an exercise opens its sheet (`components/forge/exercises/ExerciseArtSheet.tsx`): a drawing in three steps,
the muscle card with 19 muscle groups, and the instructions from `data/exerciseGuides.ts`. The drawings are in
`public/exercise-art/`, one JSON file each, without colour, under CC BY-SA 4.0. The credit in the sheet links to the licence.

Which drawing belongs to which exercise is data (`data/exerciseArt.ts`), as is the order of its three images. An exercise
without a drawing shows the muscle card as the main picture. Purple is used only for muscle data.

Drawings are not in the precache. They load when a sheet opens or an exercise comes into view, stay in the runtime cache
`exercise-art`, and those of your own trainings are fetched in the background
(`components/forge/exercises/useExerciseArtPrefetch.ts`). The small card shows the middle image only when it is already there,
and the muscle card until then. The movement plays once on opening, half as long in Rustig and not at all in Uit. A changed
file needs a higher `DRAWING_VERSION`.

The form for typing a log (`components/history/logForm/useLogForm.ts`) counts sets without a budget, because strength
always opens the Forge screen. When strength ever uses that form, it needs `forgeShown` or `slimBudgetFor`.
