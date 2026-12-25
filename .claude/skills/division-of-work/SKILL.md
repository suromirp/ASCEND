---
name: division-of-work
description: Chooses for every task in ASCEND which helper, which model and how much effort, and keeps the cost log. Use before the coordinator starts a helper, and after every finished task for the log.
---

# Division of work: who does what, on which model

The coordinator chooses with this table, not by feeling and not with a separate choosing agent (that costs
tokens itself). Always start a helper as its role (`subagent_type`), never as `general-purpose`:
that one inherits the coordinator's model.

## Order of decision (decision 2026-11-30-work-division-per-task.md, read this first)

1. Is it broken or does the owner ask for it now? No: to the Inbox and the building moment. Yes: say that you are building in between.
2. Does it touch planner, storage, migrations or history? Yes: Sherpa on opus, the plan first past Warden on opus; helper or separate chat: see Separate chat or helper.
3. Is it a text, a label, one line or a small bug? Yes: the coordinator himself, with the checks and one screenshot.
4. Otherwise: one Sherpa on sonnet in the chat, in its own worktree; Lookout on sonnet, never the builder himself (the walk-through and the look, skill `lookout`); Warden on sonnet when the engine is touched; Pathfinder beforehand only for a new screen or a new flow.
5. Never pass a higher `model` than the role in `.claude/agents/` says, unless step 2 applies.
6. Afterwards: one line in the cost log with tokens and duration from the notification (`subagent_tokens`, `duration_ms`). "n/a" is not allowed; a separate chat you measure with `get_session`, or you estimate and write "estimate" with it.
7. Monday: compare the week with the previous one and adjust this order or the table, with the reason in the commit.

## Economical mode (owner, 21 November, comes before everything below)

Decision `ascend-admin/docs/decisions/2026-11-21-economy-mode.md`.

- Coordinator on Opus (decision `2026-12-22-coordinator-on-opus.md`). Builders and Warden on engine, storage or planning on Opus.
- Models: builder and Warden on Sonnet, effort low or medium. Opus only for planner, storage, migrations and history. Fable and higher effort are allowed where the task needs it (owner, 22 December, see The table). Lookout's walk-through and Pathfinder on Haiku where the fixed kit is enough, otherwise Sonnet; Lookout's look on Sonnet or higher, because it judges screenshots.
- Gates by risk. Text, small UI fix or small bug: the coordinator himself, without helpers, with the four checks and one screenshot. UI change: builder plus Lookout (the walk-through and the look: does it look good, does it fit the visuals, is it logical to tap, does it fit the bigger picture; by someone who did not build it), no Warden. Engine, storage, planner: builder plus Warden plus Lookout. Pathfinder only for a new screen or a new flow.
- Bundle: one Warden and one Lookout per building moment, over all features together.
- Rhythm: build only at the building moment (Monday, Wednesday, Friday). In between only what is broken now.
- Prevent repair: a short assignment with hard criteria and the files with it. Repair only must points; may points go to the backlog, not into the same round. After a repair the coordinator looks at the diff himself, no new review.
- The builder runs tsc, lint, vitest, build and app-map:compare himself; no separate tester for those checks.
- Separate chats (`create_session`) by the rule of thumb under Separate chat or helper.
- Coordinator: hand over around 200k context or after three bundles; block Start of the handover at most 3 KB; do not read ascend-admin/coordinator/owner.md and the backlog at the start, only grep for an I-number; every helper assignment ends with "Answer in at most ten lines; details in a file on your branch."; no waiting loops or wake-ups without a reason (a helper reports by itself).
- Cost log: the total per feature (builder plus gates); compare after a week with 18 to 20 November.

## The table

| Kind of task | Role (`subagent_type`) | Model | Effort |
|---|---|---|---|
| Text, small UI fix, small bug | coordinator himself | (own) | low |
| Building a bounded change | `developer` (Sherpa) | sonnet | low or medium |
| Building on planner, storage, migrations or history | `developer` (Sherpa) | opus | medium |
| Design proposal for a screen | `designer` (Cartographer) | sonnet | medium |
| Idea to issue with criteria | `product-manager` | haiku | low |
| Walk-through in Chromium (skill `lookout`) | `tester` (Lookout) | haiku, sonnet when the kit is not enough | low |
| The look of a changed screen (skill `lookout`, part 2), never by its builder | `tester` (Lookout) | sonnet, fable for a new screen | medium |
| Review (one per building moment) | `reviewer` (Warden) | sonnet | low or medium |
| Review of planner, storage, migrations or history | `reviewer` (Warden) | opus | medium |
| Hard research, formulas in the engine | `sport-scientist` (Scout) | sonnet, opus if needed | medium |
| Finding something in the code | `Explore` | haiku | low |
| Coherence, only for a new screen or a new flow | `pathfinder` (Pathfinder) | haiku, sonnet when the kit is not enough | low |

Model and effort are free (owner, 22 December, for every coordinator): use Fable where it is needed, and set the effort of any model as high as the task needs. The table is the starting point, not a ceiling. Go higher for hard design, a cause that stays unclear, planner, storage, migrations, or work that failed once; stay low for moves, texts and small fixes. This replaces "Fable nooit" of 21 November.

There are tables here because this is a work instruction; texts for the owner and in the app have no tables.

## Rules with it

- Every helper assignment names the knowledge index: first read `docs/knowledge-index/README.md`, and for the decisions `ascend-admin/docs/knowledge-index/README.md` with the file of your topic there; a new document gets a line in the `sources.json` beside it.
- Requirements up front: always tell a builder what will be tested (sizes at 360 and 390 px, what a gesture
  does exactly, which setting, which tests). A round of repair costs more than a paragraph of extra explanation.
- Lookout and Warden may be one helper for a small change; separate for planning or storage.
- Lookout uses the skill `lookout` and writes no new test kit.
- A helper reads no backup of the owner, unless the assignment names the path and says that it is
  read only and never gets into the repository.
- Nothing from a backup of the owner goes into an assignment, a test or the repository: no date, place or number.
  A test makes up its own data that shows the same fault.
- Everything that touches care or health: a warning or emergency text ("bel je huisarts of 112") is never
  behind a tap or in a folded part.
- Storage and history: the assignment names these edge cases as a requirement, with a test per case: a failure halfway
  (all or nothing, Ongedaan maken stays), a connection that has expired or is temporarily broken, the day itself
  (today does not count as past yet), a row of a holiday or trek, and whether it is an exception to
  "never rewrite logs" (then in CLAUDE.md).
- Texts: first look up the existing word (grep) and use it; an example in an assignment is never a
  new fixed word. Proposals have Liever niet on the left and Akkoord on the right.
- A fault in the interface: name the measured symptom, the probable cause as a suspicion ("measure it") and a
  walk-through with the kit as a requirement.
- Repair after a review goes back to the same builder (SendMessage), not to a new one: that costs a fraction.
- The text map always builds itself on a free port; do not set `APP_MAP_PORT`. Only "No difference with
  docs/app-map/." counts as equal, never a filtered output.
- No page or artifact for the owner that the coordinator has not opened and checked himself.
- Everything that touches the planning is opus, even when it seems small; choose by what it touches, not by its size.
- An assignment never names an option that breaks a rule of CLAUDE.md, not as an example either.
- Every explaining sentence in the app is tested against the code in the review; a claim of a review too.
- Every native change (Java, XML, manifest, gradle) first goes through the Android workflow as a trial build on the
  branch (workflow_dispatch); tsc, lint, tests and build catch nothing there.
- Merge conflicts in planning or storage are solved by the builder who knows the code; the coordinator solves only
  conflicts in simple lists and import lines.
- A builder puts every choice of his own outside the assignment in the decision; the coordinator reads that list before the review.
  Bundle small repair points in one message; a very small point the coordinator does himself.
- After a deploy that needs a new APK: first wait until the release of the Android workflow is there, only
  then tell the owner to install. If only the release step fails (a 502 from GitHub), start the
  workflow again.
- Cut large assignments into pieces of at most an hour with a checkable end of their own; an assignment of three
  hours gets stuck and must be resumed.
- Resuming a helper costs a lot because he reads everything again. Small review points the coordinator does
  himself, or a new Sherpa on sonnet with only the list and the brief; resume only for a large repair.
- Opus is for the rule in the engine or the storage. The text, the screen and the setting around that rule can go in
  a separate assignment on sonnet.
- A report with real data is first replayed with the skill `replay`, before a helper comes in.
- Bundle small fixes: one commit and once to main for a handful of points, not a push per point.
- Start a new session per topic or per day; the cost per turn grows with the length of the conversation.

## Scaling up and down

Begin as light as the table says and scale up as soon as there is a reason, not out of habit:
- Up to opus: a builder or review on sonnet that needs a second repair round; a
  change that turns out to touch planning, storage, migrations or history; a suspicion of a fault that
  the tests do not catch (data that differs between screens, a date around midnight or a
  week boundary); a finding of a review that the builder does not understand.
- Down: a review of a small engine change with a test and without planning or
  storage may go on sonnet. A text, label or one line the coordinator does himself, without a helper.
- No helper when the coordinator can check it himself in a few minutes (a grep, a probe test
  that goes away at once). Starting a helper costs context too.
- Real data only when it adds something (a report of the owner that made-up data cannot
  show); then a cheap check first (a script with `python3 -I`) and only then a helper.

## Text or screenshot

The map of the app (`npm run app-map`, `docs/app-map/`) is what every helper reads first instead
of clicking through the app. After a change `npm run app-map:compare` runs: it reports which
screens differ and checks the invariants (numbers that must be equal everywhere).
- Data, counts, texts, dates: the text map is enough.
- Something visual (layout, colour, motion, tap targets, overflow at 360 px): a screenshot or a
  walk-through by Lookout.
- In doubt, or a difference in the map that may be visual: always a screenshot with it
  (`--capture <screen>`), and the coordinator looks at it himself.
- Every inconsistency that a helper or the owner finds becomes an invariant, so it is
  caught by itself next time.
- Several helpers at once is fine when their files do not touch each other; each in its own worktree.

## What every assignment holds

- Which work brief the helper reads first (`docs/work-briefs/<topic>.md`), and if needed which traps from that
  brief apply here. Then he does not have to search.
- The goal and the checkable criteria, the files as a guide, what may not move
  (`planGolden.test.ts`, scheduler, history).
- The code of the Inbox point (`I-<n>`, from `ascend-admin/docs/backlog.md`): the helper puts `Done: I-<n>` (several codes on one line are allowed) in his commit. Before the start check with `git log origin/main --grep "I-<n>"` whether the point has already been built.
- What the helper delivers: short, per point done or why not, the result of the
  checks and what was not checked.
- A helper does not know tokens and duration himself: the coordinator takes them from the notification afterwards
  (`subagent_tokens`, `duration_ms`) for the log.

## The assignment template

Every assignment to Sherpa (and if needed Cartographer) follows these headings, short, in this order. What stays empty
you say ("no setting needed: no choice for the user").

1. **Goal**: one or two sentences, with the owner's symptom when it is a fault (measured, not suspected).
2. **Brief**: `docs/work-briefs/<topic>.md`, and which traps from it apply here.
2b. **Place** (for everything visible, skill `pathfinder`, moment 1): at which moment of the day and for which session do you need this and when not; where does it live and how many taps from Vandaag; what is already there that says the same and what happens to it; what disappears or moves.
3. **Requirements**: checkable, as points (what the user sees, which text, which size at 360 and 390 px).
4. **Edge cases, each with a test**: choose from the fixed list what applies: the day itself (today does not count as
   past yet), a week or month boundary and midnight in Europe/Amsterdam, a holiday or trek in the week, a row
   the user fixed himself, a test or race, a failure halfway (all or nothing, Ongedaan maken stays),
   a connection that is broken or expired, an old backup without the new field (migration or defensive reading),
   Rustig and Uit for Beweging. Name which do not apply and why.
5. **May not move**: `planGolden.test.ts`, history, the scheduler, and what the brief names under Never.
6. **Setting**: which, with the advice as the default, as a declaration in engine/settings/settingsDefs/<group>.ts, in settings/summary/ and the group.
7. **Delivery**: begin with a block **Evidence**: what you saw yourself (screenshots at 412 px when a screen changes, the differences of the text map, for planning the real example week per day). Then short, per requirement done or why not; every choice of your own outside the assignment; the result
   of tsc, lint, the targeted tests and the full set; what was not checked; the branch.

## Testing faster during the work

- While building: only the tests that belong to your change, `npx vitest related --run <changed files>`
  or the filter from the brief (`npx vitest run src/engine/forge`). That takes seconds instead of more than a minute.
- The commit hook runs the full set itself (`.claude/hooks/commit-check.sh`); before the squash to main the
  coordinator runs it once more after the last merge, because `git commit-tree` does not go through the hook.
- The text map only when a screen changes, and read the summary first (`npm run app-map:compare`
  reports per screen "gelijk" or the number of changed lines); the details per screen only when you need them.

## Long sessions

A session that runs long gets more expensive with every turn. Start a new session after a large topic or after a
few days; put what the next session must know in the task list or in
`ascend-admin/background/maintenance/`, not only in the conversation.

## Lowering cost (decision 2026-11-20-long-chat-and-costs.md)

- Planner, storage and migrations: Warden first judges the builder's plan, only then is it built. Every assignment follows the template with requirements and edge cases up front.
- Model by what the work touches: planner, storage and migrations on Opus or Fable; texts, screens and small fixes on Sonnet. Effort as high as the task needs (owner, 22 December).
- Bundle small points: one builder, once to main. A small change gets one combined Warden and Lookout.
- Repair by the same builder only within a few minutes; otherwise a fresh Sherpa with only the list and the brief.
- In the log per coordinator session the context at the handover and the cost; weekly per kind of work cost, repair rounds and what the owner notices.

## The cost log

After every finished helper the coordinator writes one line in `ascend-admin/costs/log.md`:
date, topic, role, model, tokens and duration (from the helper's notification), and the number of
repair rounds after review. No personal data.

Every Monday (together with the week briefing) the coordinator looks at the log of the week:
- which kind of task was the most expensive and whether a lighter model could have done it;
- where repair rounds came from and which requirement up front would have prevented them;
- adjusts the table above when the log shows it, with the reason in the commit.

## Lessons from the research on autonomous agents (`ascend-admin/background/research/way-of-working-autonomous-agents.md`)

- A builder may never silently change an existing test, `planGolden.test.ts` or an invariant to get green: then he stops and reports it, with the reason. A test that deliberately moves along is named in the report. Put this in every assignment under May not move.
- Every finding "blocking" or "must" of Warden, Pathfinder or Lookout's look becomes a test, invariant, lint rule or trap in a brief after the repair, so no reviewer has to catch it again. The coordinator checks that at the merge.
- Cut small: an assignment preferably touches one screen or one rule in the engine. Small changes get through the review in one go more often.
- Three numbers per week in the cost log, at the Monday round: the share of builders that Warden approves in one go, the cost per function (builder plus reviews), and the number of points the owner still finds afterwards. That last one is the real measure for "green but wrong".
- Do not: go live without a human, use an AI as a blocking gate for UX (Pathfinder and Lookout's look point out, they do not decide alone), run a trial version at the same address as the real app (IndexedDB and the service worker are per origin), start more builders or reviewers at once than the coordinator can check.

## Separate chat or helper (owner, 20 November)

- Choose per task (decision `2026-12-09-helper-or-separate-chat.md`). Helper: a short job, research, Warden and Lookout. Separate chat (`create_session`): a builder who is busy for hours, runs his own gates, or when there are two or more builders at once. Whoever waits for a background process sets an alarm with `send_later`. The builder in a separate chat reports with `create_trigger` to the coordinator of that moment (see below).
- A helper in the coordinator's chat (Agent, `isolation: worktree`) for small jobs.
- The model follows what the work touches, as in the table. The coordinator never starts his own successor (skill `coordinator-handover`), so the chain of sessions does not fill up.

## Archiving finished builders (owner, 9 November)

When the message "Bouwer klaar" comes in and the work is on main, the coordinator archives that session at once with `archive_session` (claude-code-remote). A builder who got stuck or still has a question stays open until that is solved. Never archive: the fixed session of the building moment and the maintenance, the coordinator's own session and the main chat ASCEND (id in `.claude/coordinator/main-chat.txt`).

## Builders and main

A builder pushes only his own branch and puts the commit and the result of the checks in his last message; the coordinator looks himself, does the squash to main and archives a separate chat as soon as the work is on main. A planner builder closes with the real week layout of his example, per day.
