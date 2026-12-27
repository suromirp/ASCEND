# Controls and motion

The back button and sheets, scrolling, the tab bar and sky, settings, haptics, motion and the Android shell.

## Files
- `utils/useSheetClose.ts#useSheetClose` every sheet, dialog and overlay goes through this; it gives `sheetRef` and `requestClose`
- `utils/backLayers.ts#openBackLayer` the layers of the back button, one history step per layer
- `utils/useBackToClose.ts#useBackToClose` for a menu or view that is not a sheet
- `components/core/usePageState.ts#usePageState` state that survives leaving the page
- `components/core/useScrollRestoration.ts#useScrollRestoration` the scroll height per history step
- `utils/sheetGrowDom.ts#installSheetOrigin` a sheet grows out of a row with `data-sheet-from`
- `utils/flipDom.ts#armFlip` a moved training slides to its day
- `utils/haptics.ts#haptics` the tap (setting "Trillen")
- `components/core/SkyBand.tsx#SkyBand` the sky at the top of every tab
- `components/core/stage/Stage.tsx#Stage` a full-screen proposal ("The stage" in `design-and-tokens.md`)
- `engine/settings/settingsSummary.ts#rowSummary` the value and line of a settings row
- `engine/today/yourDay.ts#arrangeYourDay` the rows of Je dag, with `components/today/yourDay/yourDayRows.ts`
- `integrations/deviceShell.ts` what the Android app and a phone can do; `utils/applePhone.ts` the iPhone

## Never
- A sheet, dialog or overlay without `useSheetClose`.
- Rewriting the address (`navigate(..., { replace: true })`, `setSearchParams`) while a layer is open.
- Hex or rgba colours in a component: only the tokens from `src/index.css` and `.on-light`.
- A setting without a definition in `engine/settings/settingsDefs/<group>.ts` (title, sentence, keywords, place,
  conditions) or without a branch in `engine/settings/summary/`.
- Motion as a loop, apart from the reasoned list in `components/core/loops.scan.test.ts`; an animation that plays on every
  render.
- Motion outside 150 to 400 ms. The search bar of Route is the one exception: it runs to 90 percent within its time limit,
  without repeating, and stands still on its step in Rustig and Uit (`components/route/RouteSearching.tsx`).
- Text under 12 px or a tap target under 44 by 44 px; an extra tab, or Meer as a tab.
- `env(safe-area-inset-bottom)` by itself: everything at the bottom counts on `--edge-bottom`.

## Traps

### Sheets and layers
- Every sheet with `animate-sheet-in` or `forge-down` has `ref={sheetRef}` and `<SheetGrip />`; otherwise
  `components/core/sheetDrag.scan.test.ts` fails, unless the exception is listed there with a reason.
- A sheet that may not close while it is busy passes `canClose` to `useSheetClose`. Every button that then calculates goes
  through `utils/withTimeout.ts#withTimeout` with an outcome, otherwise you are locked in.
- A row with a page inside a sheet above the training screen first closes the sheet and the screen through `closeSheet`,
  then navigates. `requestClose` throws away the draft.
- A new layer without `useBackToClose` is not counted in `utils/openLayers.ts`: the bottom notice folds under it.
- A new row that opens a sheet gets `data-sheet-from`.

### Motion
- A new animation stands at its end state in Rustig, Uit and `prefers-reduced-motion` (`data-motion`). A heavy new
  screen eats one begun at mount: play later.
- Never put a CSS transition on a value that changes with every pointer move: the element lags behind the finger and springs
  back. Only for a value that jumps per step, such as `engine/week/weekDrag.ts#ghostTop`.

### Waiting and failing
- A failed action has a visible outcome and a time limit; a fallback never claims something that did not happen.
  `components/core/silentCatch.scan.test.ts` finds a silent catch.
- A sentence that completes a proposal and arrives later than the card never appears above buttons you can already tap.
  Keep the buttons off until the reading is done or its limit is reached (`components/running/useLinkShortTest.ts`).
- A failed `import()` stays failed in Chromium until the page reloads. Do not promise "try again" after a failed lazy chunk
  without a reload.

### Vandaag and Briefing
- Je dag has at most four rows. The question about a painful spot never hides behind the rest, and the training of the big
  card never appears twice.
- A new card on Vandaag with a `PrimaryButton` picks its place in `pages/todayOneMint.scan.test.ts`: the mission, only in a
  sheet, or quiet. Sheets are checked by `components/core/oneMintPerLayer.scan.test.ts`.
- The quiet map in the Briefing (`onOpen` of `components/route/RouteMap.tsx`) has no buttons; new controls belong on the
  big map. The loop stays clear of the source credit (`components/route/routeMapView.ts#QUIET_FIT_PADDING`).
- The Briefing is a map with a panel over it (`route/MapPanel.tsx`): it scrolls. Its height is
  chosen once per `moment` (what you did), never by a search.
- The stop rules stand whole. What a search brings goes below what you can tap,
  offers only when it is done. The bar holds at most two buttons.
- "Zonder route" (`engine/route/withoutRoute.ts`, per template) means no map and no request: `searchOn` stays false.
  Except while the route screen is open: that one always needs a running search.

### Text
- When you shorten text, never remove a sentence that explains what a number or line on the screen means.
- Before you drop a line from a sheet because a screen already shows it, check per kind of training which screen opens and
  whether the line is there. Weather, clothing, hills and places are for outside only
  (`engine/route/trainingPlace.ts#placeIsOutdoor`).
- A component that shows a warning only at a worse verdict (`onlyWarning`, `onlyFailed`) must also keep the side lines that
  warn apart from the verdict (rain, air, heat). Test it with a real side line.
- Write a time of day with `utils/clock.ts#formatClock`.

### Settings
- An on/off switch of a card, question or proposal goes only on "Laat zien en vraagt": `page: 'laat-zien'`, its id in
  `engine/settings/shownSettings.ts#SHOWN_IDS`, its write in `useShownSwitches.ts`. Sends something: group page. Weather: no reset.
- A vibrating choice has `vibrates: true`. A race is `facts.raceGoal`, never `mainGoal`.
- Every settings source loads apart with its own limit (`components/settings/settingsFactsParts.ts`); none
  holds up another.
- The registry `settingsDefs/` is in the start load: never import long text there that only the settings need, and after a
  change compare the chunks in the built index page with main.
- A setting's choices are in its group file, its explanation in `engine/settings/settingsDefs/help/` (`help: true`);
  `engine/settings/settingsDefs.parity.test.ts` names what does not match.

## Testing
- While working: `npx vitest run components/core src/utils engine/settings/settingsSummary`
- A new setting or text changes the snapshot: `npx vitest run engine/settings/settingsSnapshot.test.ts -u` (`-u` last,
  or all runs). Read the difference; renew again after a merge.
- Always along: `npx vitest run components/core/sheetDrag pages/todayOneMint`
- Never let this move: `storage/planning/planGolden.test.ts`.
- Run `npm run app-map:compare` when a screen changes, and look at it at 360 and 390 px.

## Read more
- `docs/architecture/controls-and-motion.md`
- `docs/architecture/design-and-tokens.md`
- `2026-10-22-back-button-and-resume.md`
- `2026-10-22-settings-in-groups.md`
- `2026-10-28-smooth-transitions.md`
- `2026-10-28-smooth-transitions-grow-out.md`
- `2026-11-01-android-app.md`
- `2026-11-02-bottom-edge.md`
- `2026-11-11-route-start.md`
- `2026-11-12-briefing-per-way-of-training.md`
- `2026-11-12-mission-card.md`
- `2026-11-15-settings-in-one-place.md`
