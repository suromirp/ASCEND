# Week

How the Week tab works: one picture of the week, warnings with proposals, moving trainings by hand, holidays, missed
trainings and the way back.

None of this changes the planning run by itself: `storage/planning/planGolden.test.ts` does not move for anything on
this page. What changes your week is your own move, or a proposal with Akkoord.

## One picture of the week

`engine/week/dayPlan.ts#weekPlan` works out per day the rows in the order of that day, the mission, the rest day and what
the week strip shows. Vandaag, Week, the strip and the week in review all read it. A done training stays on its planned
day in Week and stands on the day it was done in the strip, and both say so.

A row has one second line. `engine/week/weekRow.ts#rowExtra` picks it in a fixed order: a point of "Let op", adjusted by
ASCEND, missed, lapsed, before the start, still open in Forge, skipped, caught up or moved from another day, another kind,
done on another day, a fixed appointment, heavy legs. Above the days stands at most one box
(`engine/week/weekList.ts#weekBox`): "Let op", else the rest day, else an extra training.

The tap on a day of the strip opens, in the review, the training done that day, or the list when there are more. On
Vandaag today opens its one training or walk there, and another day opens in Week, on the right week and with the sheet of
its training (`components/today/yourDay/useDayTaps.ts`): only that sheet knows about catching up, merging and two leg days
in a row. "Morgen" does the same when there is something to open. "Waarom staat dit hier?" is one answer for Vandaag and Week
(`engine/route/placeReason.ts`): a lock, proposal or period when there is one, else what the training is for and its day.
It never says that something was not saved.

## Warnings

Amber in Week means only that something is wrong; a heavy leg day is the quiet text "zware benen". The week check reads
the shown week with `reportYours`, so that it also reports trainings with your lock. The planning run leaves that option
off. A past week reports nothing.

`engine/week/weekConcerns.ts#CONCERN_RULES` lists what gives a point:

- LEAVE-OFF, ILL and NO-GYM: a training on a day that is away, ill or without a gym. A test or race on a day with fever
  is reported as well.
- REST-DAY: a training on your fixed rest day.
- LEG-SPACING and TWO-HARD-RUNS: heavy work too close together.
- HARD-DAYS: more hard days than the limit, only in a week with a hard sport of your own.
- TEST-DAY, AFTER-TEST, TEST-FRESH and TEST-REST: the room around a test. TEST-REST asks 72 hours after a heavy day, or
  48 with the setting; its repair moves the heavy day or the test and never lets anything go.
  In a full week the test trades days with strength and short runs first, also with three at once, and with the long run
  only when nothing else fits.
- ONE-LONG: two long trainings in one week.
- LONG-APART: two full long trainings of different weeks fewer than four days apart (`weekValidator.ts#LONG_APART_DAYS`),
  only in Week. A done one counts on its own day, also without a planned row, unless it was done short. The number is a
  choice; no study tested it.
- A proposal of Week is judged with the lock Akkoord gives, because TEST-REST and LEG-SPACING read that lock.

The full week (WEEK-FULL) comes on top, first in the list and without a button. Two hard days that the program puts
together on purpose (`pairingOverride`) count as intended only on their own days of the pattern. Elsewhere, with one of
the two yours, LEG-SPACING reports them.

### The proposal for a point

The week check repairs only what the system placed. For a training of yours, `engine/week/weekFixProposal.ts#planWeekFix`
works out the same repair for exactly that training and offers it with Akkoord, only when the week has fewer findings
and no new ones. It does not appear on Vandaag, and Vandaag's own proposal for the same training goes first.

- In a full week the lightest training may go, never a long run, hard run, leg day, test, race or trek. For HARD-DAYS a hard run
  may become an easy one.
- TEST-DAY may offer to remove the other training as the last choice, only when it is yours and the week keeps one with
  the same task. LEG-SPACING may drop the shorter of two long runs in the same way, never a hike or a
  race block training.
- ILL offers to let the training go or to move it to a quiet day of the week; with a cold or while building back, moving
  comes first. A test is only moved, and a race gets no proposal.
- After "Liever niet" the card stays, quieter, with "Toch een voorstel". The setting `weekFixProposal` drops only the
  button.
- After "Benen fris" on Vandaag the point about today's legs says that you chose, and the proposal becomes a text button
  (`weekAfterChoice`). This is derived for today only.

### A week that is too full

`engine/week/fullWeek.ts#fullWeekAdvice` speaks after days were lost, when the rest of the week holds two double days,
two more trainings than days, four running days in a row or three heavy days in a row. It is one proposal per week for
which training goes: first an extra from an earlier proposal, then an easy run, never a test, race, key training or
anything of yours. It gives way to every other proposal for that week. Without a training it may name there
is no card on Vandaag, and the full week stands in Week under "Let op".

### Only what matters most

The row "Alleen het belangrijkste deze week" brings the running week back to what you chose beforehand: a number of strength
trainings (advice: two when the week holds three or more, otherwise one) and the long training. The key training that Ascend names stays as well when it is another run or hike and not done yet. `engine/week/weekFloor.ts#planWeekFloor` counts what is done, keeps a test, a
race, the calibration walk, a training open in Forge and everything of yours, and lets the rest lapse after Akkoord. What
lapses was taken away by the plan (trigger `week_floor`), so it reads Vervallen and is not missed; what is past stays as it
was. In such a week nothing asks to catch up, to add or to repeat, Meer and Minder leave it alone, and it earns no extra run.
`engine/week/floorWeeks.ts` knows such a week from the accepted proposal and the rows that still carry its lock; undo and an
accepted Week opnieuw plannen end it, which also returns lapsed trainings of the strength block to their own day. On Vandaag the reason "Geen tijd" under "Niet fit" offers the same proposal. The row is absent when nothing
would lapse, while you are ill, in the week before a race and in the recovery after a goal. ASCEND never starts it itself.

Week opnieuw plannen (`storage/week/weekReplan.ts`, `engine/week/replanWeek.ts`) lays the pattern of the week again. In the test week
of a race the test is the easy run of the pattern, so that run does not come back beside it. A week nobody touched stays as it
stands, and a test only goes to another day for a problem of its own, such as another run on its day.

## Moving and dragging

The handle in the row moves a training to another day of the shown week. It is a faster hand and no new rule: letting go
follows the same road as Verplaatsen in the action sheet, with your lock, `movedFromDate` and "Ongedaan maken". Back on
its own day the row belongs to the plan again. A run the race block gave the Saturday (`blockQuiet`) has the place of the hills,
also when it is done, skipped or carries `raceEase` as well. A week that misses a training is not an untouched week.

A clean move is applied at once. A clash, a second training that has to shift, your rest day, a day without enough time,
a day without a gym, a day of a holiday or trek, a light day around a trek, any test and any training of a holiday ask first. Two heavy leg days in a row ask "Twee zware
beendagen achter elkaar. Toch hier?". Logged, past, skipped, rest and race rows cannot be dragged. While you drag,
`engine/week/weekDrag.ts#dayVerdicts` colours each day: mint fits, amber asks, muted cannot.

Your own hand may always choose a holiday: one question, then your lock keeps the training there at every opening, and Let op
does not repeat it. That also holds on the way back to its own day, when that day is a holiday by now
(`engine/week/leave.ts#needsYourLock`). What ASCEND moves or suggests itself never lands on a holiday, also not the
training that shifts along. Fever, and the days after your goal, stay closed.

What closes a day or makes it ask comes from one table, `engine/week/dayRules.ts`, with the texts in `DAY_CAUSE_TEXT`.
`engine/week/moveSuggestions.ts#suggestMoveDates` offers at most three days up to the end of next week, free days first.

Setting: `dragWeek`.

### Swapping

Two trainings of the same week trade days through Ruilen in the action sheet, or by letting go on a day with exactly one
training that may move (setting `dropOnTraining`). Who may swap is who may drag. `engine/week/weekSwap.ts#checkSwap`
judges the week after the swap in both directions: 48 hours, closed days, your rest day, the time, and two heavy leg days
in a row.

A clash makes "Liever niet" the main button. Only a test or a training of a holiday asks for plain Akkoord. Two trainings
that go badly together get the quiet "Beter niet op één dag", which asks nothing.
`storage/week/weekSwap.ts#writeSwap` writes both rows or neither; undo works only while both are still as the swap left
them.

### The rest day follows

When your move or swap lands on the day of your rest day, `engine/week/restDayFollows.ts#restDayFollowProposal` proposes
to move the rest day to the vacated day, else to the nearest free day of that week, never beside a test or race. It
shares one sheet and one undo with your move (setting `restDayFollows`).

### Another kind of run

`engine/week/kindChoice.ts` changes an open run into another kind on the same day, at once and with your lock. `kindFrom`
remembers what the plan had, for the way back. Tests, races, the long training and strength cannot change, and neither
can a training with a log.

### Why it stands there, and less time today

`engine/route/placeReason.ts` reads why a training stands on its day from what is already stored: the lock and its
proposal, a catch-up, a holiday, the race block or the pattern. When nothing is known it says so.
`engine/today/shorterToday.ts` proposes the same training of today in 30, 45 or 60 minutes, never for a test or race
(setting `shorterToday`). Strength in Forge opens the short version there instead.

## Missed trainings

A training is missed when it is past, has no log and nothing excuses it. A holiday, trek, illness or the taper before a
race excuses it; without a gym only what needs the gym is excused. An excused training lapses. The week after a race is
not caught up.

### Catching up

`engine/week/catchUp.ts#catchUpEligibility` allows a missed training of this week or last week to go to today or later.
Tests, races, rest, fixed sports, trainings of a holiday and what was merged or topped up are refused. The old row stays
on its day as skipped, and a new row with the same training and length stands on the chosen day. The new
row says "verplaatst van wo 28" and Week hides the old one. When the new day lies in another week, the old day keeps one
line instead, "verplaatst naar zo 10 jan", and a tap opens that week (`components/week/MovedAwayRow.tsx`). Missed and
moved more than once, every old row points at the last one (`engine/history/sessionMerge.ts#caughtUpRows`). Verplaatsen
puts the days under "Deze week" and "Volgende week", and the question and the notice name the new week
(`engine/week/weekName.ts`). An exercise that came back in the training goes along within its own week only, and
Verplaatsen says so. The advice on Vandaag looks three days back, and not within seven days
before a race.

### The question on Vandaag

`engine/week/missedTraining.ts` shows one card at a time, the oldest training first.

- "Hoort die bij elkaar?" comes first: a loose log from the watch or MacroFactor of the same kind, within two days of a
  training of the last seven days. A calibration training matches only on its own day. Akkoord links the two. While this
  is open there is no catch-up; after "Liever niet" the three days of the catch-up count from that day.
- "Niet gedaan?" comes after the chosen number of days (2 as advice) and stays for two days, unless the same training has
  already come round again. "Niet nu" silences it for that day.
- With "Zelf overslaan" the app skips a row by itself, with a notice and undo, and only rows the system placed. It never
  invents a log.

All of this waits while you are ill and stays quiet on the day of a race. What was already open before an illness or a
holiday gets no question afterwards. Settings: `missedTraining`, `missedTrainingDays`, `missedLink`.

### Merging and topping up

A missed strength training can go along in a later one of the same week (merged) or give it some sets (topped up), both
with Akkoord. The host row points back at its guest; whether the guest is absorbed is derived in
`engine/history/sessionMerge.ts` and never stored as a flag. A topped up row says "+4 sets bijgevuld".

## An empty day

`engine/week/emptyDay.ts` says what an empty day is, for its picture and word only: `ill` (a fever or stomach flu you
reported), `free` (a holiday, a trek, a free day or a public holiday) or `rest` (any other). Vandaag, Week and the week
review read it through `state/usePublicHolidays.ts#useEmptyDays`.

"Toch trainen" stands on the card of an empty day on Vandaag and behind the plus of today in Week.
`engine/today/trainAnyway.ts` offers at most three trainings of the rest of this week that fit today, each with the week
after the move. It offers only a move of one training on its own, because a resolved proposal can still push a test
aside. It leaves out a test, a fixed appointment, a row of a period, two heavy leg days in a row and anything heavy while
you are ill. Your rest day goes along to the freed day, in the same Akkoord. When nothing fits there is no button, and
the plus logs a training at once. Nothing moves before "Zet op vandaag".

## Your training days

"Trainingsdagen" under Instellingen, Mijn week asks on which days you train (`components/settings/groups/TrainingDaysSheet.tsx`).
`engine/week/trainingDays.ts#trainingDaysNow` gives the days of now: the allowed days without the fixed rest day.
`changeTrainingDays` keeps your trainings and moves as few as it can; a training leaves only when there are fewer days
than trainings. `trainingDayItems` turns that into rows of one proposal with Akkoord, week by week:
- What you locked, moved, skipped or did stays, and so do a test, a race and the training open in Forge. Their days are
  taken, and the sheet names how many stay on a day you switched off.
- A training goes to the day of its kind, else to the nearest free training day. Only what finds no day goes.
- A training that comes back gets no lock, so the planning run gives it the form of its phase.

The run of the planning that follows may still take out a run that the weekly prescription had added, when the new days
give it no room. The proposal lists it as gone.

Under the picture stand three guidelines (`dayGuide`, `GUIDE`): two empty days a week, at most five in a row, one day
between two trainings that are heavy for the legs. They never block a choice. What research says about each, and whether
it is backed or a choice, comes from `data/scheduleRules.ts`.

## The rest day

An empty day on your fixed rest day reads "Rust" with "je vaste rustdag". When that day is taken by a training,
`engine/week/restDayThisWeek.ts` names the first free day of the week the rest day, preferably not before a heavy day.
Both are display only.
A planned rest row says nothing about resting on purpose beside a training that is done or still open that day
(`engine/forge/session/restRow.ts#restRowText`).

`engine/week/restDayBack.ts` proposes to bring back a rest row that a proposal let go, once its day is empty again. It
stays quiet when the two days before had no load, when a missed test or key training fits there, and when another proposal
puts something on that day (setting `restDayBack`). After Akkoord the row stays among the rows the plan once removed, so
a rule that reads that set also checks the status of the row.

## Holidays

A period is one band per week above its first day; the trainings in it stay ordinary rows with a line beside them. A tap
on a period in the list opens it for editing. Other days or another kind is one proposal: first everything the period
moved, dropped or placed goes back, then the planning runs with the new period. Only a change of the note is stored at
once.

A training that must move for a holiday or a trek does not land close to its own next time: less than half the usual
distance means it is dropped (`engine/week/leaveSpacing.ts`), unless `leaveCrowding` says shift. A training you moved
yourself keeps your lock and loses the mark of a period that is removed.

## Planning the week again

The row under the days lays the pattern over what stays, for a week that still has today or later.
`engine/week/replanWeek.ts#replanWeek` keeps logged and past rows, fixed sports, races, tests, trainings of a holiday,
what you skipped, days held by an illness and a training open in Forge. In the evening it starts tomorrow: today stays as it
is. Everything else goes back to how the plan makes
it, including what you moved.

The same pass as the planning run then checks the result, and a test moves only to a day where the week has fewer
findings. `storage/week/weekReplan.ts#writeWeekReplan` writes this week and the next in one transaction, or nothing when
a row changed in the meantime. The sheet never shows Akkoord beside an empty list
(`engine/planning/proposalPreview.ts#sheetAnswer`); without a difference it says "Je week staat al zoals het plan hem
maakt.".

Moving a test that got a new attempt brings back what was dropped only to keep the legs fresh for it, in the same
proposal (`engine/running/testMoveRestore.ts#withTestRestores`). A swap brings nothing back.

## What ASCEND changed

`engine/history/changeLog.ts#weekAdjustments` lists what an accepted change of the last 14 days left visible in the shown
week: added, dropped, moved or lighter. Your own lock, planning the week again, the first plan and the weekly content of
the trainings give no line, and neither does a change that later cancelled itself out.

## The week in review

`engine/week/weekReview.ts#buildWeekReview` counts trainings on the day they were done and names what went to another
week: "1 in de week erna" or "1 uit de week ervoor". Judgements read the planned week instead (`plannedWeek`), with the count of
`engine/week/plannedWeek.ts` that Ritme and the screen after a training show too. The sum
closes with the skipped and lapsed trainings, from the same rows as Week.

## Cards around the mission on Vandaag

`engine/today/todayCards.ts#arrangeToday` ranks every card that wants the top of Vandaag:

- Being ill, a sign of illness and a weather warning are safety. They always stand above the mission and count toward the
  maximum.
- The setting `cardsAboveMission` sets that maximum: one as advice, at most two.
- A proposal about the whole plan that waits for Akkoord (`engine/today/adviceFirst.ts#planProposal`) may stand above the
  mission, as one row that opens the proposal. It counts toward the maximum, after safety. The card further down leaves
  that proposal out.
- The morning card stands directly under the mission. Any other advice, the missed training and the quiet lines never
  stand above it.
- What does not fit goes under Je dag, in the order safety, decision, notice, tip.

The mission itself never moves when a card appears. Whether a card exists comes from its own hook, so that Vandaag knows
it before drawing.

## Undo

Every notice about changed rows carries the rows as they were just after writing.
`storage/history/undoPlanChange.ts#undoPlanChangeNow` checks and restores in one transaction, only when every row is
still exactly so and nothing was logged on it. Otherwise nothing changes and the notice says why: a log or a later change
of yours, or a planning run that moved on. A log that the change itself linked does not block it. When the planning run
touches such a row, the notice takes over the new state only if the row still was what the notice recorded
(`engine/history/undoGuard.ts#refreshWritten`).

The settings and goals behind the change go back as they were, without that check. The program goes back only when it is
still what the change wrote.

## "Niet fit" on the mission card

- The mission card has two equal outlined buttons under the main button: Verplaatsen and Niet fit. Neither is ever a
  filled button. Niet fit is absent while an illness is reported.
- Niet fit asks one reason in one tap (`engine/today/notFit.ts`, `NOT_FIT_REASONS`) and the person starts it: no rule
  speaks here by itself. The reason is not stored.
- Tired and no time show the first move of Verplaatsen that needs no further question (`bestMove`: the same list
  and order, so the same day rules; never for a test or a race, which the person moves himself) with every touched day and its date before and after (`movePreview`), and it happens only
  after Akkoord. A day that asks a question stays with "Andere dag kiezen".
- Pain leads to Lichaam and illness keeps its own choices and words: the safety paths are never replaced by a move.
- The rule file holds no sentence: every text is in `src/text/notFit/`, Dutch and English in the same change.
- The line above the mission (`coachLineForToday`) speaks only on a test day, a race day and after pain yesterday.
  An ordinary day has no tip.
