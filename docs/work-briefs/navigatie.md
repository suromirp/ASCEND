# Work brief: a guided run

Following a loop on Android: cues at a turn and its own map. Decision:
`2026-12-24-turn-cues-while-running.md`. In full: `docs/architecture/guided-run.md`.

## Files
- `engine/route/turns/turnRequest.ts#findTurns` the loop with its turns: `guidedLine` from BRouter, else
  `turnTrace.ts#tracedLine` from Valhalla, else another round after a wait; `turnCues.ts#turnCues` the few you hear
- `engine/route/turns/terrain.ts#terrainOf` height, steepness and ground; `cueChoice.ts#resolveCueChoice` what you hear
- `engine/route/turns/guideMap.ts#guideStyle` the look of the map; `guideCamera.ts#zoomFor` how close it stands
- `components/route/guide/`: `GuideScreen.tsx`, `useGuidedRun.ts#useGuidedRun`, `guideMapView.ts`
- `storage/route/foundTurns.ts` the turns kept per loop
- `state/guidedRun.ts` the line kept while you run; `components/route/guide/GuidedRunHost.tsx` brings the map back
- `integrations/routeCues.ts` the bridge; `integrations/cueSounds.ts` the sounds
- `storage/route/testMode.ts`; `components/route/guide/CueLegend.tsx` the cues
- Android app: RouteFollower (your place on the loop), RouteCueService (screen off), CuePlayer, RunLog

## Never
- Store or send the place of the run, except in test mode (off by default): a file on the phone, in no backup, that
  leaves only through the share sheet. Never a real one in the repository or a test.
  The loop is kept until the run stops; wiping the start point also
  wipes the last five loops with their turns, kept a month (`foundTurns.ts`).
- Guide along another round than the chosen loop: a wrong turn is worse than none. The answer of the route planner may cut a
  corner or take the other side of a canal (`sameLine`); you follow and see that answer, never the old line.
- Raise the native level for this: installed apps would stop getting web updates.
- Say unsure metres, or let the log stop a cue.
- Speak for straight on or for a bend without a choice.
- Leave the run on the back button without asking.

## Traps
- Begin and end of a loop are one place: finding it again may never jump to the end.
- A figure eight passes its start halfway: test the first match there, also hours of standing still with 12 m noise.
- At walking pace the phone gives no direction: test each follower rule at 1.4 m/s too.
- A point to pass that lies on a junction makes BRouter go there and back, and that sounds as "turn around": `viasAlong`
  stays off corners and `guidedLine` asks again without the wrong point.
- Valhalla answers in parts and leaves turns out: the loop stays the line, and a change is tried on loops of the planner.
- A saved route is thinned: on a straight piece there is no point near a fork. Put a named turn on the line, not on a
  point, and test with `simplifyTrack`.
- A hairpin is not turning back: only the very same path back is. A hint that makes no sound may never silence a bend.
- Thinning flattens a corner: compare a named turn with its own angle, and know the limit of a path beside the street.
- A cost for a wrong place also counts behind a turn of another part: test a fork on lap 2 after a turn of part 0. Laps can tie:
  the earliest wins by a margin, never by rounding.
- The planner leaves stubs up to 30 m in a loop: test turning back at 12, 15 and 20 m past a junction too; on a thinned
  route a stub under 20 m can still fail.
- A change in turn finding raises `VERSION` in `foundTurns.ts`, or old turns stay.
- BRouter refuses with a 400 (crowded) or a 403 (too many): busy, not "no turns". Never test against it in a loop.
- The heard cue stays the turn on screen until you pass it.
- Up and down one hill stays within 60 m of one place, and near the start: progress along the line is not standing still.
- A missing sound: no run (silence means go on).
- Two turns 46 m apart: the second sounds only clearly past the first corner; test with noise and waiting. Joining (`JOIN_TURNS_M`) and the longest lead (`MAX_LEAD_M`) belong together.
- The wait after a turn may never be longer than half the piece to the next one. After "on" just past a corner that corner
  may not sound again. The way you go does not prove that you took a turn: test coming back across the route just
  before a corner, the way of the piece after it. Coming straight in along that
  piece sounds the turn once too many; that is chosen over silence. Also with drifting noise.
- Never overwrite a cue: after going wrong you may return before it.
- MapLibre adds its own padding to that of `fitBounds`; its style sheet sets `position` on its box.
- With the screen off the web part stands still; back, it asks the status.
- `RouteStartScreen.tsx`: your position is never Thuis; "Vanaf hier" is the first card (`startPlaces.ts`), the ways
  above it (`startWays.ts`).
- A search keeps the last route as a `ghost`; the first loop shows early, never swapped (`earlyLoop.ts`). A test
  calls `forgetSearches()`.
- A failed search gives a loop back only from the marked start (`engine/route/lastShown.ts`), else no run button. A loop
  shown again keeps its height licence and dark line.
- That screen holds every choice: climb only on Akkoord, a map tap is one search, no map before consent. Card: safety
  under the numbers, one message (`cardMessage`). A choice stays on screen after it solved what asked for it, inside
  the card; half panel: one row of two tiles (`placesShown`). Tile and "Over deze route" share `timesUp`.
- Korter, Langer on time: a clear step (`isClearStep`); "Andere route" after it is not held. Climb short:
  `climbTiles.ts`, `placesWithClimb`.
- That map is the Briefing's, grown (`mapShare.ts`, `useMapGrow.ts`): one task per step, check frames, no picture in flow.

## Testing
- `npx vitest run src/engine/route/turns src/components/route/guide src/integrations/cueSounds src/integrations/brouterTurns src/integrations/valhallaTurns`
- In `android/`: `./gradlew :app:testDebugUnitTest`. Sound, screen off, a real log: phone, architecture page.

## Read more
- `docs/architecture/design-and-tokens.md`; `public/sounds/SOURCES.md`
