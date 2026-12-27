# The reasons with a training

"Waarom deze training" answers the questions a person has about a training: why these minutes, why easy or hard, why these
blocks, why this day, and for a hike why the descent and the kilos. Each answer is one picture with their own numbers and at
most two sentences.

## Where it stands

- `src/data/scheduleRules.ts` is the register: per rule the verdict, whether a second reader checked it, and the sources.
  `markOf` turns that into the mark. The words of a rule are in `src/text/why/`.
- `src/engine/today/why/whyTraining.ts` picks the rule that holds for this training on this day and makes the picture.
  `whyMore.ts` makes the kinds of runs in the week and two goals together; `raceEasing.ts` says in which race's last days a
  day lies.
- `src/components/today/why/` draws. `WhyMinutes` is the large number on the mission card, `WhyRows` the questions in the sheet
  "Waarom deze training", and both open `WhyScreen`.
- `src/components/planning/AdviceSource.tsx` says where a proposal comes from, in the sheet on opening, behind "Waarom?" on the
  advice card and in the proposal itself. An advice with a `rule` gets it; now only the calmer return after a break. It calls
  the proposal advice of ASCEND, says what its first source does and does not say, and links that source. It never says that
  research recommends the steps: the guideline behind it is the agreement of experts. The words
  hold for every reason the proposal can appear (a short break, quiet weeks, illness), not only the case the source is about.

## The three marks

- Full peak, "Onderbouwd": the verdict is supported, a second reader agreed and there is a source.
- Half peak, "Past bij onderzoek": the rule stays inside the range that research used.
- Open peak, "Een keuze": coaching practice or a number of ASCEND itself. No source makes it more than that.

## Rules

- A mark is never set by hand in a screen or an engine file, except downwards: when this training does not keep to the rule,
  the mark becomes a choice and the sentence says what is so (a run above the limit, a week that is not mostly easy).
- A sentence claims only what the numbers of that day show. No run in 30 days, no comparison. A planned run that is still to
  come is named as such.
- The reasons change nothing. A length, a day or a goal changes only through the planner and its proposals.
- When the planner gets another number or rule, the register, the words and the tests here change in the same pull request.
  The limit of a tenth is `SESSION_SPIKE_LIMIT` in `engine/planning/substitutions.ts`.
- A rule moves to "Onderbouwd" only after somebody who did not see the verdict read the sources. `scheduleRules.test.ts` names
  the ones that are.
- A text that speaks of an illness, a break or pain names when to stop and when to call a doctor.
- Texts in `src/text/why/` import no date or number helper: those read the chosen language before it is loaded.
- No reasons for rest, a test, a race, a plain walk or a bike ride, and none for a day that passed or is done.
