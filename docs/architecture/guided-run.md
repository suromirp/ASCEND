# A guided run: test mode, voice and finding turns

The details behind the work brief `docs/work-briefs/navigatie.md`. Decisions: `2026-12-24-turn-cues-while-running.md`,
`2026-12-25-test-mode-keeps-the-run.md` and `2026-12-27-run-screen-and-earlier-cues.md`.

## Test mode

Off until you turn it on (`src/storage/route/testMode.ts`). Then the phone writes the run to a file in the app's own folder, also
with the screen off: places, cues and how they came out, off the route and back, gps lost, start and stop. `RunLog.java` writes
it, `src/integrations/runLogs.ts` and `src/components/route/guide/RunLogs.tsx` list it to share or erase, also under Je plekken in
the settings.

- The file is in no backup, goes after two weeks, and leaves the phone only through the share sheet. The app never reads it.
- A real log never comes into this repository, a test, a commit or a pull request: it shows where somebody lives.
- With a paired chest strap every message of it stands in the same file (`heart`, one a second, 0 without a number, `loose`
  without skin), and `strap …` when it comes, drops out or is searched again. A gap stays a gap. `zones` on top holds the lower
  border of zone 1 to 5; a beat on a border counts in the zone below it, except on that of zone 1. `HeartLog.java` stands between the two: the strap never sees the
  run or its lock. An app from before this leaves `heartLog` out of `check()`, and then the screen does not promise it.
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

## Before the start

The turns come from a free service that takes two to ten seconds and can be busy, so `src/state/routeTurns.ts` begins once you look at a
route for two seconds in the Briefing or on the route screen (`TurnsAhead.tsx`, only in the app that can guide). The start of the run
joins that same search and never asks twice. When you go to another route or close the screen nothing more goes out. While it is
searching the place of Start fills up and says what is fetched (`TurnsLoading.tsx`); the bar slows down and never seems finished. Kept
turns without roundabouts ask only for the roundabouts, for six seconds at most. Without a network it goes on by itself once there is one.
Trap: with a first loop on the screen the stage is `plans` while the search still runs (`model.more`), and nothing else may use the route gate then.
After a refusal nothing is fetched ahead for a minute; the start itself still asks.

## The size of the map

Until you choose, the map finds its own size with the next turn in sight (`zoomFor`). Plus, minus or two fingers choose one: from then on
the map follows and turns but keeps that size, also near a turn, off the route and in the next run (`storage/route/guideZoom.ts`).
One finger looks elsewhere, as before. During a pinch the camera waits, or it would pull against your fingers. The whole loop, with the
graph open, does not touch the choice.

## When a cue sounds

`RouteFollower.java#leadM` starts from the lead you chose and adds up to 30 m: the width of a street, what you run while the
place gets old, and part of how unsure it is. It never reaches back over the turn before it. When places stay away the follower goes on at your last speed, so the
turn still sounds, for eight seconds, because you may have stopped; it says "gps lost" only when there is a turn it could miss, or after two minutes. The log writes how old each
place was and how late the phone handled it, because that is where a late cue comes from.

Off the route comes after ten seconds 35 m away, or after five seconds 25 m away when the place is sure and you run another way than
the route: past a turn you did not take, the line stays near for a long time. Both also hold at walking pace, from 1 m/s.

Run the line from its end to its begin and you hear "wrong way round" after about 60 m (`WRONG_WAY`), or in place of "off the route" when that
comes first. It goes by the way you came, the last places on the line backwards and not forwards, and not by the direction of the phone:
that one is wrong at walking pace, and put you on the last part of the loop. `phase` stays `off`, with `backwards` and how far back the start is
(`homeM`). Turned round within a kilometre of the start that last part is not your finish: you begin at the start, and the loop still ends once. A road
you run there and back fits both ways and says nothing. After it test coming home over that shared piece, unsure places beside the line, and choosing another way: each must come back on, and never end at the start. Test with a direction that is wrong, standing still for hours, a loop with a shared first
piece, a figure eight, and walking to the start along the first piece. An app from before this says "off the route" as it did.

Power saving can slow down gps with the screen off (`getLocationPowerSaveMode`). `check()` tells the page, which warns before the
start and during the run and opens the setting of the phone. The app never changes that setting itself.
When the gps is silent for five seconds the service asks for it again, every half minute, and also takes the phone's own mix of sources
until the gps is back, only a fresh and sure place that keeps up with you (`SparePlaces.java`): one that stands still would hide that the gps is gone. Close to a turn
"gps lost" comes as soon as the eight seconds are over. The log writes this down (`src`), with the screen going on and off.

Asking again does not help on a phone that stops the gps as long as it sleeps: Android then waits until the phone is awake, whatever an
app asks. So a sleeping phone with a silent gps is woken (`StayAwake.java`). It stays awake when power saving is the cause, or when the gps
falls silent again as soon as it sleeps; one recovery proves nothing, because after an underpass the gps comes back by itself.
Its own sensor keeps the screen dark in a pocket, and dark by that sensor it still counts as awake. It stays locked. Put it to sleep yourself and
it is woken again some seconds later when the gps stops again. Without gps in half a minute, as in a tunnel, it may sleep and is tried again after three
minutes, one with power saving. In a pocket it sleeps only once it is out of it: until then it stays awake with a dark screen, which costs little.
The log says when it woke, whether that helped, and how many satellites there were: none for some seconds is a tunnel, no word at all a gps that was stopped.

The phone can go on on another way during a run (`goOn` in `RouteCuesPlugin.java`, `goOnFrom` in `RouteFollower.java`): the new line is the
same up to the crossing, so the place, the pace and the word you just heard stay. Past the crossing already, the places decide.
On the map the other ways at the next two crossings stand as grey lines with what they cost in minutes (`engine/route/turns/otherWays.ts`,
`useOtherWays.ts`); a tap takes one, after the code of the phone when it is locked, and the route you left is then the other way there.
One request per crossing, only with the screen on, a network and an app that has `otherWay`. A way comes back on your own route within
700 m and is at most a kilometre longer. Only at a turn of your route, not at every side street. The phone goes first: the map never
shows a line that you do not hear.
The planner's answer has no direction at its ends and names no turn there. So the lines are joined where neither has a turn, a way that begins or
ends over your own route is refused, and the turn where the two part or meet is added when the planner leaves it out. Test with a crossing passed twice, a
roundabout across the cut, and a planner that puts its points a little aside. The label (`wayLabel.ts`) stands on its own line, clear of your route and the buttons.
Test choosing one past its crossing while you keep to the old way: you must hear "off". And test waking with a slow first place and with two
underpasses on a phone that keeps its gps: a gps that comes back proves nothing.

## A new route when you left yours

Off your route, more than 35 m from it and with a sure place, `useNewRoute.ts` asks the route planner a way from where you are to a piece of
your route further on, and the run goes on on that line by itself. `newRoute.ts#placesToJoin` picks that piece: near you, not behind you, and
so that the run stays about as long as it was; the end of the route is the last way out. An answer that turns back halfway or comes onto
your route the wrong way round is refused; one that begins behind you says "turn around" at once (`say` of `goOn`),
judged by the way you run at that moment. Before you began, the end is never the way out: that would throw the run away. Only an app that reports `newRoute` gets this. For two minutes "Oude route" and "Naar start" stand under it. After "Oude route" nothing is asked until you are
on it again. After an answer without a way it asks again in half a minute, after a new route in 25 seconds, each time twice as long until you are on a route, at most
60 requests a run, and after the service shuts the app out only two minutes later, each time twice as late (a tap on Naar start still asks, and leaves that wait as it is). An answer counts only for the place it was asked from: 60 m further, or half a minute later,
it is asked again. With two new routes in a row "Oude route" is still your own.
The new line is the old one up to where you left it, then a straight piece to where you were, then the answer. Nobody runs that straight
piece: it is a `jump` of the line, not drawn, and no place to come back to, also not for the phone (`jumps` of `goOn`). Each other line made from it must keep its jumps.
You are on the new route only after 25 m of it (`atSeam`): standing on its first point says nothing, and "on" while you run on would mean straight on. Test an answer
that begins at 90, 120 and 180 degrees, crossing a jump, and starting beside one.
A way that makes the run more than 500 m longer (`isLong`), over a bridge far off for example, is not taken at once: within nine seconds turning back to where
you left (`placeBack`) and a few other places are asked, and the one that changes your run least is taken. Turning round has to save 300 m. The way home and a cut of more than
500 m never win from a long way round: home is only for when no other place has a way. The phone says in words with the metres that the route is long or why you
turn round, with a tone chosen too (`longer`, `aroundLonger`, `aroundBack`; only an app that reports `saysLonger`).
With the screen off the phone sends "off" to the page (`toldOff` in `RouteCuesPlugin.java`), so that a new route also comes in your pocket. On
the emulator the page then got its answer in 25 seconds; on a real phone that is not proven.
Your place goes out for this, once per request and never to anyone but the route planner; the setting `route-opnieuw` stops it, and so does "Ongeveer" as your start,
because then the exact place never leaves the phone. Then the arrow shows
the nearest piece you still have to run, not the place where you left.

A route that runs over the same road out and back has two places for each spot. Turning round on it is not the way on: `RouteFollower.java#runsBack`
needs 60 m backwards on the line before it says so, and coming back onto the way out is allowed only when you skipped a long piece.

The dot stands on the line while you are on it. Three places in a row clearly beside it, or a little beside it while you run another way,
and it stands on your own place (`ownPlace.ts`). The cues do not hear of this.

A cue stays on the screen for a moment after it sounded ("Net gehoord"), because off the route and gps lost sound alike.

## Roundabouts

A roundabout is one choice for a runner. `src/engine/route/turns/roundabouts.ts` lays the rings of the map on the line and compares
the way of the line before the ring with that after it; the small bends in between go away. A real turn may never go away: straight
on only when the bends undo each other and you go on in line with where you came from, one bend keeps its own side. Two directions cannot tell 200
degrees right from 160 left, so the angles of the bends decide. Test one bend, two to one side, and a crossing with a step in it. You hear left, right or straight on
ahead of it, and a second short cue where you leave it when that is another bend. Straight on has no tone, only a word when the voice is on.

- The planner's own angle for a roundabout adds up the bends on the ring only: a right turn at the first exit comes as about -81.
  `src/integrations/brouter.ts#acrossRing` makes the real turn of it. Read as it stands, right sounds as left.
- On foot the planner mostly takes the path beside the road and names no roundabout, so the rings come from Overpass. Only the
  rounded corners of the area go out, never the loop. No answer in some seconds: the loop goes on with its separate bends, and the next start asks again.
- An app that does not know these cues (`roundabouts` missing in `check()`) gets plain left and right (`withoutRounds`).

## Sounds

Each turn has its own tone, and it is louder in the ear of its side. The ear is an extra: left and right differ by the sound itself too
(left falls, right rises, and the vibration is one long or two short), so one earbud is enough.
The sound can be changed during the run and that choice stays; silence is for this run only (`useRunSound.ts`).

## Above the lock screen

The map of the run shows above the lock screen when the app was in front (`MainActivity.java`). Stopping asks to unlock. When the run ends
while locked the app goes to the back, or it would stay on top. Forge uses the same way above the lock (`docs/architecture/forge.md`). Otherwise the ongoing notification shows the turn, the metres and the way still to go.

## Pace

`src/engine/route/turns/paceBand.ts` puts your pace now in the band of the training. Without a training that has a pace there is only the pace.

With a paired chest strap and a heart rate of now the same bar shows the five zones (`engine/body/liveZone.ts#zoneBar`): lit is
the zone you are in, the rim is the zone of the training. Every other moment it is the bar of the pace (`PaceNow.tsx`);
without a pace to aim for a strap that dropped out keeps its place with an empty bar, so that the map does not jump.

- The strap may never touch a cue, the gps or the start: the sheet of a running run asks for it, so never before the start, and
  `RouteCueService.java` only says which log is open (`HeartLog.java`). An exception in the same app would stop the cues too, so `HeartStrap.java` lets none out.
- The sheet reads the strap and not the screen: a beat every second would draw the map again.
- After three failed searches it searches calmly, because the same radio brings the cues to the earbuds.
- An emulator has virtual Bluetooth (netsim): a made-up strap in Python (bumble) shows that a drop with the screen off is
  repaired and the cues go on. How a watch takes it only a real run can show.

## Up and down a hill

The route holds the hill once, or as often as the climb asks; the training says how often you really run it. So during a hill step (`hills` in `start`, only for an app that reports `hills` in `check()`) `RouteFollower.hill(true)` holds:

- Your place on the route goes back with you, from 200 m before where the first climb began up to 100 m past the top of the route. Nothing is said about it, and no new route is looked for.
- Further away than that, leaving the route and the wrong way round are heard as ever. In every other step nothing changed.
- A turn just past the top or at the foot sounds the first time you run up to it, and after that only when you are almost at it: you may turn round there, or go home. The word for up or down does not wait for such a turn. After the hill every turn sounds as ever. The places where the route itself turns round on the hill are not said.
- After the last hill step, or when you go home earlier, what the route still had of the same hill is skipped (`lastPass`): only a piece that comes back over its own line, within 600 m.
- A short hill is no standing still, so the run does not stop by itself there.
- Starting the climb more than 200 m up the hill and then walking down to the foot does sound as the wrong way: the phone knows where the step began, not where the hill does.
- A route that ends within 200 m of the foot does not end while you still go up. The log of the test mode holds `hill` and `hill done`, and the replay follows them.

A long run over a hill (`planner/hillRoute.ts`) is another thing: there the line itself holds every time up, so it is followed as it is drawn and nothing is skipped (`HillRouteTest`).

Tried with made-up hills only (`HillRepeatsTest`, and once 400 random ones), never on a real one.

## The steps of your training

`src/engine/running/runSteps.ts` makes the steps from the same plan as the watch (`buildWorkoutPlan`, `carriedShortTest`); never a second list.
The phone keeps their clock (`StepClock.java`), so they go on with the screen off. It begins with Start. Only an app that reports `steps` in `check()` gets them.

- At each step you hear a word, with a tone chosen too, because a tone cannot say what to do; silence stays silence. The keys are `step0` and on, the last one for the end.
- A turn goes first: the word never comes over a turn that just sounded, and waits for one that comes close (or for the voice of the phone to start), at most 15 seconds and a quarter of the step. After a clock that stood still only the step you are in is said.
- "Nu beginnen" goes to the next step before its time; a second tap does not skip one. A distance (the test run) has no time and waits for that tap. After the last step the run goes on until you stop it.
- The run ends where the route ends, also when the training is not over yet: then the last steps are not said.
- A block that comes back says which time it is ("3 van 9", `turn`), on the screen in every step and aloud only where it begins again. Two equal pieces after each other without anything between them are one step.
- On a hill (the roles `hills` and `descent`, not in the flat version) the steps are up and down. The clock leads: after the minute you turn round where you are, and "Ik ben boven" ends the climb sooner. The rest down keeps its own time.
- A hard piece in zone 4 without a pace has the rim on that zone. A piece of at most 30 seconds (the strides) goes by feel: heart rate and the pace of the gps both come too late for it.
- In the test over a distance the phone also says how far you came along the route in this step (`stepM`), so the screen counts down. It is the route and not your watch that is measured, and you still tap when you are done.
- The steps stand with the kept line, so that they come back with the map, and are fixed from Start on. A new route or another sound leaves the clock alone.
- A step with a pace has the bar of your pace, also with a chest strap. An easy step, or a training in one piece, has one heart rate to steer on: the middle of the zone
  (`zoneAim`), as a small number and a mark on the bar. The edges of the zone never stand there as numbers. Without a strap or without zones it is the bar of the pace.
- Warming up, recovering, walking and standing have no goal, as on the watch. Zone 3 is "stevig", never "snel".
- The height is in the sheet you pull up, and on a short phone what comes next stands beside Stoppen when it is near. That sheet has then no legend, because the next turn stays in sight.
- Nothing that appears may move Stoppen. Going on to the next step needs no code above the lock screen, as looking does; stopping and another route do.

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
