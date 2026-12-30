# Work brief: a guided run

Following a loop on Android: cues at a turn and its own map. Decision:
`2026-12-24-turn-cues-while-running.md`. In full: `docs/architecture/guided-run.md`.

## Files
- `engine/route/turns/turnRequest.ts#findTurns` the loop with its turns: `guidedLine` from BRouter, else
  `turnTrace.ts#tracedLine` from Valhalla, else another round after a wait; `turnCues.ts#turnCues` the few you hear
- `engine/route/turns/terrain.ts#terrainOf` height, steepness and ground; `cueChoice.ts#resolveCueChoice` what you hear
- `engine/route/turns/guideMap.ts#guideStyle` the look of the map; `guideCamera.ts#zoomFor` how close it stands
- `components/route/guide/`: `GuideScreen.tsx`, `useGuidedRun.ts#useGuidedRun`, `guideMapView.ts`
- `state/routeTurns.ts` one search, begun while you look; `storage/route/foundTurns.ts` keeps it
- `state/guidedRun.ts` the kept line; `components/route/guide/GuidedRunHost.tsx` brings the map back
- `integrations/routeCues.ts` the bridge; `cueSounds.ts`
- `engine/route/turns/newRoute.ts`, `useNewRoute.ts` a new route when you left yours; `ownPlace.ts` when the dot leaves the line
- `engine/route/turns/roundabouts.ts` one cue per roundabout; `paceBand.ts` your pace; `PaceNow.tsx` it or zones
- `integrations/phoneRoutes.ts`, `keptMap.ts` route and map from the phone; `components/offline/`, `state/offline.ts` keeping them
- `engine/running/runSteps.ts` the steps; `StepClock.java` their clock
- `storage/route/testMode.ts`; `components/route/guide/CueLegend.tsx` the cues; `useRunSound.ts` another sound on the way
- Android app: RouteFollower (your place on the loop), RouteCueService (screen off), CuePlayer, RunLog

## Never
- Store or send the place or heart rate of the run. Two exceptions: test mode (off by default), a file on the phone, in no backup,
  that leaves only through the share sheet; and off the route the place goes to the route planner for a new one (setting
  `routeNewWay`, never with "Ongeveer"). Never a real one in the repository or a test. For roundabouts only the rounded corners of the area go out.
  Wiping the start point wipes the last eight loops too (`foundTurns.ts`).
- Guide along another round than the chosen loop while you are on it. The planner may cut a corner or take the other side of a
  canal (`sameLine`); you follow and see that answer.
- Raise the native level for this: installed apps would stop getting web updates.
- Say unsure metres, let the log or the chest strap stop a cue, or let the ear alone tell left from right.
- Speak for straight on (except over a roundabout) or for a bend without a choice.
- Leave the run on back without asking.

## Traps
- Begin and end of a loop are one place: finding it may never jump to the end.
- A figure eight passes its start halfway: test it, also hours of standing still with 12 m noise.
- At walking pace the phone gives no direction: test each follower rule at 1.4 m/s too.
- A point to pass that lies on a junction makes BRouter go there and back, and that sounds as "turn around": `viasAlong`
  stays off corners and `guidedLine` asks again without the wrong point.
- Valhalla answers in parts and leaves turns out: the loop stays the line, and a change is tried on loops of the planner.
- A saved route is thinned: on a straight piece there is no point near a fork. Put a named turn on the line, not on a
  point, and test with `simplifyTrack`.
- A hairpin is not turning back. A hint that makes no sound may never silence a bend.
- A cost for a wrong place also counts behind a turn of another part: test a fork on lap 2 after a turn of part 0. Laps can tie:
  the earliest wins by a margin, never by rounding.
- The planner leaves stubs up to 30 m in a loop: test turning back at 12, 15 and 20 m past a junction too.
- A change in how turns are found raises `VERSION` in `foundTurns.ts`, or the old turns stay in use.
- Never put `routeGate` around `brouterTurns`: it takes its own turn when it goes online. Test for internet with `noWaysHere`, never
  `isOffline`: the phone may know the way itself.
- Online is not the same as reception: a kept map must also be there when requests hang.
- BRouter's 400 (crowded) and 403 (too many) are busy, not "no turns". Never test against it in a loop.
- Up and down one hill stays within 60 m of one place, and near the start: progress along the line is not standing still.
- A sound that does not load: no run.
- BRouter's roundabout angle is the ring only (`acrossRing`): read as it stands, right sounds as left.
- Two turns 46 m apart: the second never sounds before you are past the first; test it with noise.
- The wait after a turn may never be longer than half the piece to the next one. After "on" just past a corner that corner
  may not sound again. The way you go does not prove that you took a turn: test coming back across the route just
  before a corner, the way of the piece after it. Test with drifting noise too.
- Never overwrite a cue: after going wrong you can come back before it.
- With the screen off the page hears only "off", and asks the status when back.
- Turning round where a route runs twice: `runsBack`. A `jump`: no road.
- Before the start (`RouteStartScreen.tsx`): your position is never Thuis; "Vanaf hier" is the
  first card (`startPlaces.ts`). Ways above them (`startWays.ts`). A kept route: `route/start/KeptRoute.tsx`.
- A search keeps a last route beside it as a `ghost` (`routeMap.ts#besideSearch`). The first loop shows early and is
  never swapped (`earlyLoop.ts`). Kept 3 days; a test calls `forgetSearches()`.
- A failed search gives a loop back only if asked from the marked start (`engine/route/lastShown.ts`), else no run button.
  A loop shown again keeps its height licence and dark line.
- That screen holds every choice; climb only on your tap. One message (`cardMessage`).
- Korter, Langer on time: a clear step (`isClearStep`). Climb short: `climbTiles.ts`.
- That map is the Briefing's, grown (`mapShare.ts`, `useMapGrow.ts`): one task per step, check frames, no picture in flow.

## Testing
- `npx vitest run src/engine/route/turns src/components/route/guide src/integrations/cueSounds src/integrations/brouterTurns src/integrations/valhallaTurns`
- In `android/`: `./gradlew :app:testDebugUnitTest`. Sound, screen off, a real log: phone, architecture page.

## Read more
- `docs/architecture/routes-on-the-phone.md`; `docs/architecture/design-and-tokens.md`; `public/sounds/SOURCES.md`
