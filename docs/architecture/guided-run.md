# A guided run: test mode, voice and finding turns

The details behind the work brief `docs/work-briefs/navigatie.md`. Decisions: `2026-12-24-turn-cues-while-running.md` and
`2026-12-25-test-mode-keeps-the-run.md`.

## Test mode

Off until you turn it on (`src/storage/route/testMode.ts`). Then the phone writes the run to a file in the app's own folder, also
with the screen off: places, cues and how they came out, off the route and back, gps lost, start and stop. `RunLog.java` writes
it, `src/integrations/runLogs.ts` and `src/components/route/guide/RunLogs.tsx` list it to share or erase, also under Je plekken in
the settings.

- The file is in no backup, goes after two weeks, and leaves the phone only through the share sheet. The app never reads it.
- A real log never comes into this repository, a test, a commit or a pull request: it shows where somebody lives.
- The log never stops or delays a cue. When it fails the run goes on and the screen says so.
- The file is closed some seconds after the finish, when the last sound is over: until then `open` is true and nobody shares it.
- `stop()` sets the static `state` of `RouteCueService.java` to null on the main thread, without the lock. On the thread of the run
  use the State that `after` gives, never the static field again.
- An installed app from before the test mode leaves `testMode` and `spokenMetres` out of `check()`: then the switch is not there and
  the voice says only the turn. Everything else works as before.

A log runs again with `ASCEND_RUN_LOG=<path> ./gradlew :app:testDebugUnitTest --tests '*RunLogTest*' --rerun` in `android/`. The
report beside it names every cue then and now, the metres before the turn and the turns without a sound. A fault becomes a
made-up test.

## Voice

The voice of the phone says the turn and the metres in tens (`SpokenMetres.java`). An unsure place, a slow voice or a turn that is
too close means only the turn. The first cue of a run never has metres, because the voice has not shown yet how fast it starts.
`src/components/route/guide/CueLegend.tsx` shows what each cue means and `src/components/route/guide/playCue.ts` lets you hear one.

## Height and slope

`src/engine/route/turns/terrain.ts` makes everything from the heights of the line itself; nothing is fetched. Beside the graph stand
the lowest and the highest point (one number when they are less than 10 m apart), above it the average slope of each climb (`climbsOf`: 8 m or more up, 2.5% or more, without the
gentle run-up). The large figure is the slope where you are, or on the flat that of a climb within 500 m (`slopeNow`).
A climb is never simply from the lowest to the highest point: a small bump far away, or a long flat between two walls, dilutes
the average until the climb is gone. Test both. The colours change
at 3, 6 and 10%, and only up: flat and down are calm.

Measured on 26 December 2026 against AHN, the Dutch height survey, on five hilly public routes: the height was mostly within 1 m, and
nine of ten slopes over 80 m were within one per cent. So whole per cents and whole metres, never a decimal. Weak spots: short
steep climbs show too gentle because of the smoothing (10% over 200 m shows about 8 to 9%, 15% over 100 m about 9%), and one route was 17 m off over its last 100 m.

## Finding turns

- Valhalla loses the way on a loop of the planner (at a piece there and back, or a path that is not open to all) and then
  answers in parts, and it leaves out a turn that a second one takes back within some 30 m. So the loop stays the line,
  what Valhalla names is put on it, and a bend is silent only when its paths show no other way there. It accepts ten points
  to pass at most, so the loop itself goes out. Try a change on loops of the planner, not only on loops of Valhalla.
- Thinning flattens a corner: a named turn of 50 degrees can measure 23 on a saved route. Compare with its own angle:
  under a quarter of it you go straight on. A step aside is thinned away too, and then one of its two named turns is
  left. Known limit: leaving a street for a path a few metres beside it can stay silent on a thinned route; then the cue
  for off the route comes.
