# Code standard

Valid for every change. Decision: `ascend-admin/docs/decisions/2026-12-22-code-conventions.md`. Everything in the repository is English; only text shown in the app is Dutch, with its English version in `src/text/`. Exception: the generated `docs/app-map/`. "Guarded" means a check fails; the rest is for the reviewer.

**1. Folders.** Every file lives in a domain folder inside its layer, never loose in `engine/`, `components/` or `storage/` (guarded). A new group of related files gets a subfolder at about 25 files. A file split into three or more parts gets its own folder. A new entry in the root, `docs/`, `.claude/` or `.claude/coordinator/` must be listed in `scripts/structure/layout.mjs`; administration goes to the private repository `suromirp/ascend-admin` (guarded).

**2. Size.** Aim for 400 lines, limit 600 (guarded; not for tests, nor for files that hold only a data table). Split by topic, never by line count. A helper with one user stays in the file of that user.

**3. File names.** Logic `camelCase.ts`, component `PascalCase.tsx` named after the component it exports, hook `useSomething.ts`. Tests: `<file>.test.ts`; over several files `<topic>.scenario.test.ts`; rendered `<topic>.render.test.ts`; a guard over source text `<topic>.scan.test.ts`. No file name occurs twice in a layer. Exception: in `src/data/knowledge/` the file name is a stored topic id.

**4. Layers.** `engine` calculates and is pure: no React, storage, network or hidden clock (today comes in as an argument). `storage` reads and writes. `state` joins them with React. `components` and `pages` render. `text` holds the app texts per domain in Dutch and English, read through `<domain>Text`; a text is never compared or stored as a value (counted, the ceiling only goes down). A sentence is one entry, a function when it holds a value, never glued together from words. English is British, with 12.5, kilometres, the 24-hour clock and Monday first. What is stored or leaves the app stays Dutch, through `inDutch`. `utils` knows no domain. `models` holds types and the small rules that belong to a type. A business rule never lives in a component or hook (layer direction guarded).

**5. Imports and exports.** Imports stand at the top, point at the file itself, and form no cycle (guarded). Use `import type` for types. Named exports only; the exceptions are `App.tsx`, `src/data/knowledge/` and modules loaded with `lazy` (guarded). Export only what another file or a test uses (guarded). Never `export let`; export a function (guarded).

**6. Names.** Full English words from the [word list](word-list.md); one word per concept.
- Function: a verb for an action (`saveLog`), a noun for a value it derives (`weekLabel`).
- Boolean: reads as yes or no: `isTestOrRace`, `hasRole`, or a statement such as `planKnows`. Never a negative (`notReady`).
- Module constant that never changes: `UPPER_CASE`, with its unit: `SAVE_LIMIT_MS`, `MIN_CLIMB_M`. A number with a meaning gets a name; 0, 1, 7 days or 60 minutes do not need one.
- Type: `PascalCase` without `I`, `Type` or `Interface`. Units in number fields: `distanceKm`, `durationMinutes`.
- Component prop for an event: `onClose`. The function you pass says what it does (`requestClose`); a `handle` prefix is not needed.
- Stored keys, ids, values, IndexedDB stores, route paths and app text never change in a rename.

```ts
const kortsteHerstel = 48;            // bad: Dutch, no unit
const HEAVY_LEG_GAP_HOURS = 48;       // good
```

**7. Types.** `interface` for an object, `type` for a union or a derived type. A closed set is a union of string literals, never an `enum` (guarded). No `any`; outside data is `unknown` until a type guard has checked it (guarded). `!` and `as` only where the line itself shows why it holds, or with a comment; never on data from storage, a file or the network. `@ts-expect-error` only with a reason (guarded).

**8. Errors.** Every wait has a time limit and every failure a visible outcome. A `catch` handles the error, reports it, or says in one comment why it may be ignored. `throw` only `Error` or a subclass. A pure function returns a result (`undefined` or `{ ok: false, reason }`) for an outcome that is normal.

**9. Comments say why, not what.** First try a better name.
- Keep: the reason, a trap, a unit or range, the source of a formula (name and year), a licence, what may leave the phone, a rule that must not be broken, an order that matters, a workaround with its cause.
- Remove: what the code already says, history ("used to", "since"), backlog numbers, dates, people and helpers, quotes, code in comments, banners, parameter lists that repeat types, a file path where a function name is enough.
- Form: `/** ... */` above an export or a member another file uses, only when name and type do not tell enough; `//` elsewhere, on its own line. Full sentences, present tense, no em or en dash. No `@param` or `@returns` that only repeats the signature.
- Head of a file: none when the name says it, else at most five lines (guarded).
- App text inside a comment stays Dutch, in quotes. A decision is named (file name only) when the code looks wrong without it.

```ts
// bad:  I-173, 11 November: used to be 20, the owner wanted this
// bad:  Loop over the sessions and keep the open ones
// good: The public router is run by volunteers, so never more than three calls per loop.
```

**10. React.** Rules of hooks and purity hold without exception (guarded). A hook uses at least one hook; otherwise it is a plain function. No state that can be calculated from props or state. An effect only synchronises with something outside React. A dependency that is left out on purpose gets a `disable-next-line` for that rule and the reason. Props are typed inline; a named `SomethingProps` only when it is reused or long.

**11. Order in a file.** Imports, types, constants, private helpers, exports; in a component state, derived values, effects, handlers, render. Applies to new and split files; do not reorder an existing file for it.

**12. No duplicates and no dead code.** Rounding, dates and text forms exist once, in `utils` or the domain. Who replaces something removes the old one in the same commit. Nothing "for later" on main.

**13. Tests.** Next to the code. One behaviour per test; the title is an English sentence about behaviour (`it('keeps a log when the plan changes')`), app text in it stays Dutch. Dates are fixed, data is made up. `!` and `as` are fine in tests. Shared builders live in `src/test/`. No `.only` or `.skip` (guarded). A scan test finds code by a name, never by a comment, and proves first that it found something. When you split a file, every scan that reads it reads all its parts (a glob over the folder); check it by putting the banned text in a new part.

**14. CSS.** Colours only as tokens from `@theme` in `src/index.css`. Tailwind utilities in the component; a class in a CSS file only for keyframes, pseudo elements or a pattern used on several screens. Class names English kebab-case with the prefix of their group (`st-` settings, `mx-` motion). `!important` only with its reason.

**15. Scripts and workflows.** Node with built-in modules, `node:` prefix, `.mjs`, `kebab-case.mjs` or one word. At the top at most five lines: what it does and how to run it. It exits non-zero on failure and is named in `package.json` or a README, else it goes. `console` is fine here; in `src/` only `warn` and `error` (guarded).

**16. Commits.** `type(topic): what changed`: feat, fix, refactor, docs, test, chore. One subject per commit; comments, names, moves and splits never share a commit.
