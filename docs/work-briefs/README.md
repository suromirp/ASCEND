# Work briefs

One short brief per topic for whoever builds, reviews or tests there. A helper or a new chat reads the brief of the topic
first and starts from it, instead of searching the code. The long story with the reasons is in `docs/architecture/`; the
brief is the work sheet.

Form of every brief (aim: at most 6,000 characters and 200 per line; each brief has a ceiling that only goes down; no tables):

- `# <topic>` and one sentence on what it covers.
- `## Files`: the files that matter, as `folder/file.ts#function` with a few words behind them.
- `## Never`: the rules of `CLAUDE.md` and the decisions that hold here, in short.
- `## Traps`: what goes wrong here, with what to do instead.
- `## Testing`: which tests you run during the work, as `npx vitest run` with folder filters, and which may never move.
- `## Read more`: the page in `docs/architecture/` and the decisions that matter.

`src/workBriefs.scan.test.ts` checks this for the briefs, and the references for the architecture pages too:

- a reference names exactly one existing file. The folder may be cut short from the left (`forge/session/workSets.ts`), but
  not so far that two files fit;
- the function behind `#` exists in that file;
- every test filter selects tests, and a brief never selects more than a quarter of the suite.

A decision in a brief is only a file name; the file is in the private repository. Named or changed one, here or in the code?
Run `node scripts/knowledge-index/pointers.mjs` (with a clone of ascend-admin beside this repository) before the merge: the
checks on GitHub cannot see whether it exists.

Keeping them: whoever renames a function or moves a file that a brief names updates the brief. A new trap from a review is
added. A trap that no longer holds goes out. The weekly maintenance round looks whether a brief gets too long.

The briefs: `planning.md`, `week.md`, `forge.md`, `goals.md` (goals), `body-and-recovery.md` (body and recovery),
`running-and-tests.md` (running and tests), `navigatie.md` (a guided run), `integrations-and-data.md` (connections and data), `history-and-logs.md` (history and
logs), `controls-and-motion.md` (controls and motion). The knowledge index uses these file names.

Shared helpers: `src/utils/stats.ts` (mean, stdev, median) and `src/utils/joinNL.ts`; do not make a copy in an engine file.
