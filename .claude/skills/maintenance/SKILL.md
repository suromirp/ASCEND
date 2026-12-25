---
name: maintenance
description: Weekly cheap check of the ASCEND code for maintenance (unused code, duplicate helpers, old names, files that are too large, old notes, needless packages, growth of CLAUDE.md) and a targeted audit for faults. Use in the weekly maintenance round or when the owner asks how the code is doing.
---

# Maintenance: the weekly round

Goal: keep the code tidy and cheap to work on, at the lowest possible cost. This round itself changes
only what is safe and small; everything else becomes a proposal.

## Steps

1. Work on a branch `claude/maintenance-<date>` from main. Never directly on main.
2. Have the inventory done by a helper of type `Explore` with model `haiku` (cheapest), read only:
   unused exports and files (without tests), duplicate helpers, old colour names (`--color-gold`,
   `--color-bronze`, `--color-bronze-dark`, `--color-on-gold`, `--color-alpine`, `--color-stone`, `--color-sky`,
   `--color-snow`) outside `src/index.css`, notes with TODO/FIXME/legacy/temporary (also Dutch: tijdelijk), packages in
   `package.json` that are not imported, the 10 largest source files, and the size of CLAUDE.md in bytes.
3. Compare with the previous report in `ascend-admin/background/maintenance/` and note what got better or worse.
4. Do yourself what is safe (at most a short hour of work, one helper `developer` on `sonnet`):
   - remove an export or file that is demonstrably used nowhere (not in tests, not dynamically either);
   - replace an old colour name by its new name (see `docs/architecture/design-and-tokens.md`);
   - remove a needless package.
   Nothing about what the user sees or how the app calculates. Then `npx tsc -p tsconfig.app.json --noEmit`,
   `npm run lint`, `npx vitest run` and `npm run build`; `planGolden.test.ts` may not change. If anything is red,
   turn everything back and put it in the report only.
5. Larger work (splitting a file, joining duplicate code, CLAUDE.md above 25 KB) is never done here:
   put it in the report as a proposal, with an estimate in rounds.
6. Write the report to `ascend-admin/background/maintenance/YYYY-MM-DD.md`: short, without tables and without dash
   characters: what was found, what was safely cleaned up (with the commit), what is proposed. This and the other
   reports go into the private repository `suromirp/ascend-admin` (add_repo, clone to `/home/user/ascend-admin`);
   commit and push them there, never to this repository.
7. Commit (the hook runs the checks) and push the branch. Bring it to main only when all checks are green
   and it holds only safe clean-up, with a squash commit as the working agreements say. Otherwise it stays
   on the branch and the report says why.
8. Write a line in `ascend-admin/costs/log.md` with the tokens of the helpers.

No personal data, never read a backup of the owner, never change `.claude/settings.json`.

## Audit for faults (weekly, after the audit of Ponytail; owner, 14 November)

Beside the inventory a targeted hunt for faults, read only, without a plugin or hook (trial: `ascend-admin/background/research/ponytail-and-graphify.md`). One helper `reviewer` (Warden) on `sonnet`, in its own worktree in the scratchpad, never the coordinator's working folder.

- One part per week, in turn: week 1 `src/engine/`, week 2 `src/storage/` and `src/integrations/`, week 3 `src/state/` and `src/pages/`, week 4 `src/components/`. The report names whose turn it was and which files were really read.
- The assignment: look for faults that touch the user: a time limit that stops too early, an error swallowed silently, writing outside a transaction, two writers on the same row, a log that is rewritten, a date around midnight or summer time, an old backup that no longer reads. No style, no taste.
- Every point with file and line, a concrete path from input to wrong outcome, and must or may. What is not confirmed in the code is called a suspicion.
- The coordinator confirms every must point in the code before it gets into the Inbox of the backlog; a suspicion goes in only with a plan to replay it. This part builds nothing.
- Not taken over from Ponytail: choosing smaller by yourself, one test per change, no settings. There the owner's agreements come first.
- The report goes with the report of the week, as heading Audit; the tokens in the cost log.

## Coherence (Pathfinder, weekly)

In the same weekly round the coordinator starts Pathfinder on Fable for the whole picture (skill `pathfinder`, moment 3). The report goes to `ascend-admin/background/maintenance/YYYY-MM-DD-pathfinder.md`, the points to the heading Samenhang in the backlog.

## Three numbers for messy code (owner, 14 November)

Every Monday, beside the audit, three numbers in the report and in the cost log:
1. Repair rounds per builder in the past week (from `ascend-admin/costs/log.md`).
2. The five files in `src/` that were most often in a commit on main in the past week (`git log --since="7 days ago" --name-only --format= -- src | grep -v test | sort | uniq -c | sort -rn | head -5`).
3. The number of tests that read source code instead of behaviour (`grep -rl "readFileSync" src --include=*.test.ts | wc -l`).
If a number rises two weeks in a row, that part gets a clean-up job in the building queue (Build queue), with the numbers as the reason.

## README and description

Compare `README.md` and its three screenshots with the app as it is now, and `gh api repos/suromirp/ascend --jq .description` with `.github/description.txt`. Different? Fix the README, or give the owner the text to paste under About.
