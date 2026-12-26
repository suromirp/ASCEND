# Work brief: a guided run

Following a loop on Android: cues at a turn and its own map. Decision:
`2026-12-24-turn-cues-while-running.md`. Test mode, voice and turn finding in full: `docs/architecture/guided-run.md`.

## Files
- `engine/route/turns/turnRequest.ts#findTurns` the loop with its turns: `guidedLine` from BRouter, else
  `turnTrace.ts#tracedLine` from Valhalla, else another round after a wait; `turnCues.ts#turnCues` the few you hear
- `engine/route/turns/terrain.ts#terrainOf` height, steepness and ground; `cueChoice.ts#resolveCueChoice` what you hear
- `engine/route/turns/guideMap.ts#guideStyle` the look of the map; `guideCamera.ts#zoomFor` how close it stands
- `components/route/guide/GuideScreen.tsx` the screen; `useGuidedRun.ts#useGuidedRun` its course; `guideMapView.ts` the map
- `storage/route/foundTurns.ts` the turns kept per loop
- `state/guidedRun.ts` the line kept while you run; `components/route/guide/GuidedRunHost.tsx` brings the map back
- `integrations/routeCues.ts` the bridge; `integrations/cueSounds.ts` the sounds
- `storage/route/testMode.ts` test mode; `components/route/guide/CueLegend.tsx` the cues
- In the folder of the Android app: RouteFollower (where you are on the loop), RouteCueService (screen off), CuePlayer, RunLog

## Never
- Store or send the place of the run, except in the test mode (off by default): a file on the phone, in no backup, that
  leaves it only through the share sheet. Never a real one in the repository or a test.
  The loop is kept until the run stops, the last five loops with
  their turns for a month (`foundTurns.ts`); wiping the start point wipes those too.
- Guide along another round than the chosen loop: a wrong turn is worse than none. The answer of the route planner may cut a
  corner or take the other side of a canal (`sameLine`); you follow and see that answer, never the old line.
- Raise the native level for this: it would stop web updates in the apps that are installed now.
- Say metres that are not sure, or let the log stop a cue.
- Speak for straight on or for a bend without a choice.
- Leave the run on the back button without asking.

## Traps
- The begin and the end of a loop are one place: finding the loop again may never jump to the end.
- A figure eight passes its start halfway: test the first match there, and standing still for hours with 12 m of noise.
- At walking pace the phone gives no direction: test every rule of the follower at 1.4 m/s too.
- A point to pass that lies on a junction makes BRouter go there and back, and that sounds as "turn around": `viasAlong`
  stays off corners and `guidedLine` asks again without the wrong point.
- Valhalla answers in parts and leaves turns out: the loop stays the line, and a change is tried on loops of the planner.
- A saved route is thinned: on a straight piece there is no point near a fork. Put a named turn on the line, not on a
  point, and test with `simplifyTrack`.
- A hairpin is not turning back: only the very same path back is. A hint that makes no sound may never silence a bend.
- Thinning flattens a corner: compare a named turn with its own angle, and know the limit of a path beside the street.
- A cost for a wrong place also counts behind a turn of another part of the answer: test a fork on lap 2 with a turn of part 0 before it. Two laps can score the same:
  the earliest wins with a margin, never by rounding.
- The planner leaves stubs up to 30 m in a loop: test turning back at 12, 15 and 20 m past a junction too; on a thinned
  route a stub under 20 m can still fail.
- A change in how turns are found raises `VERSION` in `foundTurns.ts`, or the old turns stay in use.
- BRouter refuses with a 400 and its own words when it is crowded, and with a 403 after many requests: that is busy, not
  "no turns". Never test against it in a loop.
- The cue you heard is still the turn on the screen until you are past it.
- Up and down one hill stays within 60 m of one place, and near the start: progress along the line is not standing still.
- A sound that does not load: the run does not start (silence means straight on).
- Two turns 46 m apart: the second may not sound before you are clearly past the first corner; test it with noise and while
  waiting there. Joining (`JOIN_TURNS_M`) and the longest lead (`MAX_LEAD_M`) belong together.
- The wait after a turn may never be longer than half the piece to the next one. After "on" just past a corner that corner
  may not sound again. The way you go does not prove that you took a turn: test coming back across the route just
  before a corner, the same way as the piece after it. Coming straight in along that
  piece sounds the turn once too many; that is chosen over silence. Test returns with drifting noise too.
- Never overwrite a cue: after going wrong you can come back before it.
- MapLibre adds the space it already keeps to that of `fitBounds`, and its style sheet sets `position` on its own box.
- With the screen off the web part stands still; it asks the status when back.
- Before the start (`RouteStartScreen.tsx`): your position is never Thuis or a fallback to it; "Vanaf hier" is the
  first card (`startPlaces.ts`). Ways: a switch above the places, list order (`startWays.ts`). A kept route: `route/start/KeptRoute.tsx`.
- A search keeps a last route beside it as a `ghost` (`routeMap.ts#besideSearch`). The first loop shows early and is
  never swapped (`earlyLoop.ts`). Memory only; a test calls `forgetSearches()`.
- A failed search hands a loop back only when it was asked from the marked start (`engine/route/lastShown.ts`), else no
  loop and no run button: a loop from another place would run, send and export as this one.
- That map is the Briefing's, grown (`mapShare.ts`, `useMapGrow.ts`): one task per step, check frames, no picture in flow.

## Testing
- `npx vitest run src/engine/route/turns src/components/route/guide src/integrations/cueSounds src/integrations/brouterTurns src/integrations/valhallaTurns`
- In `android/`: `./gradlew :app:testDebugUnitTest`. Sound, vibration and screen off only on a real phone. Replaying a real
  log: see the architecture page.

## Read more
- `docs/architecture/design-and-tokens.md` tokens; `public/sounds/SOURCES.md` sounds
