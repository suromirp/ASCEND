# Work brief: a guided run

Following a chosen loop on Android: short cues at a turn, and a full map of its own. Decision:
`2026-12-24-turn-cues-while-running.md`; the test mode: `2026-12-25-test-mode-keeps-the-run.md`.

## Files
- `engine/route/turns/turnRequest.ts#findTurns` the loop with its turns: `guidedLine` from BRouter, else
  `turnTrace.ts#tracedLine` from Valhalla, else another round after a wait; `turnCues.ts#turnCues` the few you hear
- `engine/route/turns/terrain.ts#terrainOf` height, steepness and ground; `cueChoice.ts#resolveCueChoice` what you hear
- `engine/route/turns/guideMap.ts#guideStyle` the look of the map; `guideCamera.ts#zoomFor` how close it stands
- `components/route/guide/GuideScreen.tsx` the screen; `useGuidedRun.ts#useGuidedRun` its course; `guideMapView.ts` the map
- `storage/route/foundTurns.ts` the turns kept per loop, so a second start asks nobody
- `state/guidedRun.ts` the line kept while you run; `components/route/guide/GuidedRunHost.tsx` brings the map back
- `integrations/routeCues.ts#routeCues` the bridge; `integrations/cueSounds.ts#cueSounds` the sounds
- `components/route/guide/CueLegend.tsx` what each cue means; `playCue.ts` lets you hear one
- `storage/route/testMode.ts` the switch of the test mode; `integrations/runLogs.ts` and `components/route/guide/RunLogs.tsx`
  the kept runs: share, erase (also under Je plekken in the settings)
- In the folder of the Android app: RouteFollower (where you are on the loop), RouteCueService (screen off), CuePlayer,
  SpokenMetres (when the voice says the metres), RunLog (the file of the test mode)

## Never
- Store or send the place of the run, with one exception: in the test mode, off until you turn it on, the phone writes the
  run to a file in its own folder. That file is in no backup, goes after two weeks, and leaves the phone only through the
  share sheet. Never read it into the app, and never put a real one in this repository, a test, a commit or a pull request.
  The loop is kept until the run stops, and the last five loops with
  their turns for a month (`foundTurns.ts`); wiping the start point wipes those too.
- Guide along another round than the chosen loop: a wrong turn is worse than none. The answer of the route planner may cut a
  corner or take the other side of a canal (`sameLine`); you follow and see that answer, never the old line.
- Raise the native level for this: it would stop web updates in the apps that are installed now.
- Say a number of metres that is not sure: then only the turn (`SpokenMetres`). The first cue of a run never has one,
  because the voice has not shown yet how fast it starts.
- Let the log stop or delay the cues: when it fails the run goes on and the screen says so.
- Speak for straight on or for a bend without a choice.
- Leave the run on the back button without asking.

## Traps
- The begin and the end of a loop are one place: finding the loop again may never jump to the end.
- A figure eight passes its start halfway: test the first match there, and standing still for hours with 12 m of noise.
- At walking pace the phone gives no direction: test every rule of the follower at 1.4 m/s too.
- A point to pass that lies on a junction makes BRouter go there and back, and that sounds as "turn around": `viasAlong`
  stays off corners and `guidedLine` asks again without the wrong point.
- Valhalla loses the way on a loop of the planner (at a piece there and back, or a path that is not open to all) and then
  answers in parts, and it leaves out a turn that a second one takes back within some 30 m. So the loop stays the line,
  what Valhalla names is put on it, and a bend is silent only when its paths show no other way there. It accepts ten points
  to pass at most, so the loop itself goes out. Try a change on loops of the planner, not only on loops of Valhalla.
- A saved route is thinned: on a straight piece there is no point near a fork. Put a named turn on the line, not on a
  point, and test with `simplifyTrack`.
- A hairpin is not turning back: only the very same path back is. A hint that makes no sound may never silence a bend.
- Thinning flattens a corner: a named turn of 50 degrees can measure 23 on a saved route. Compare with its own angle:
  under a quarter of it you go straight on. A step aside is thinned away too, and then one of its two named turns is
  left. Known limit: leaving a street for a path a few metres beside it can stay silent on a thinned route; then the cue
  for off the route comes.
- A cost for a wrong place also counts behind a turn of another part of the answer: test a fork on lap 2 with a turn of part 0 before it. Two laps can score the same:
  the earliest wins with a margin, never by rounding.
- The planner leaves stubs up to 30 m in a loop: test turning back at 12, 15 and 20 m past a junction too; on a thinned
  route a stub under 20 m can still fail.
- A change in how turns are found raises `VERSION` in `foundTurns.ts`, or the old turns stay in use.
- BRouter refuses with a 400 and its own words when it is crowded, and with a 403 after many requests: that is busy, not
  "no turns". Never test against it in a loop.
- The cue you heard is still the turn on the screen until you are past it.
- Up and down one hill stays within 60 m of one place, and near the start: progress along the line is not standing still.
- A sound that does not load is a wrong turn, because silence means straight on: then the run does not start.
- Two turns 46 m apart: the second may not sound before you are clearly past the first corner; test it with noise and while
  waiting there. Joining (`JOIN_TURNS_M`) and the longest lead (`MAX_LEAD_M`) belong together.
- The wait after a turn may never be longer than half the piece to the next one. After "on" just past a corner that corner
  may not sound again. The way you go does not prove that you took a turn: test coming back across the route just
  before a corner, the same way as the piece after it. Coming straight in along that
  piece sounds the turn once too many; that is chosen over silence. Test returns with drifting noise too.
- Never overwrite a cue: after going wrong you can come back before it.
- MapLibre adds the space it already keeps to that of `fitBounds`, and its style sheet sets `position` on its own box.
- An installed app from before the test mode leaves `testMode` and `spokenMetres` out of `check()`: then the switch is not
  there and the voice says only the turn. Everything else works as before.
- `stop()` sets the static `state` of RouteCueService to null on the main thread, without the lock. On the thread of the
  run use the State that `after` gives, never the static field again.
- The file is closed some seconds after the finish, when the last sound is over: until then `open` is true and nobody
  shares it.
- With the screen off the web part stands still: it asks for the status when it is back.
- Before the start (`RouteStartScreen.tsx`): where you are is never the route's start, which may be a chosen or
  remembered place. It sits at z-50 so sheets opened from it show.

## Testing
- `npx vitest run src/engine/route/turns src/components/route/guide src/integrations/cueSounds src/integrations/brouterTurns src/integrations/valhallaTurns`
- A log of a real run, kept outside this repository, runs again with
  `ASCEND_RUN_LOG=<path> ./gradlew :app:testDebugUnitTest --tests '*RunLogTest*' --rerun` in `android/`: the report beside it
  names every cue then and now, the metres before the turn and the turns without a sound. A fault becomes a made-up test.
- In `android/`: `./gradlew :app:testDebugUnitTest`. Sound, vibration and the screen off only on a real phone.

## Read more
- `docs/architecture/design-and-tokens.md` for the tokens; `public/sounds/SOURCES.md` for the sounds
