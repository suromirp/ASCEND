# Connections and data

How data from outside reaches ASCEND, what is stored and sent, and what the app learns from it. The work brief is
`docs/work-briefs/integrations-and-data.md`; it holds the traps.

## Sources

Every source sits behind `src/integrations/types.ts#DataSourceAdapter` and fills general shapes such as
`ExternalActivity` and `RecoveryMetric`, with the source in the field `source`. A screen or engine function never sees
the answer of a vendor. Nothing that comes in makes a log or changes the plan by itself.

**intervals.icu** goes first. The request asks only the fields that `mapIntervalsActivity` reads (`ACTIVITY_FIELDS` in
`integrations/intervals/activities.ts`) and asks once more without the list when it is refused. The header must arrive within
15 seconds, every next piece of the body may take 15 seconds, and a whole call lasts at most 120 seconds, so a large
answer over a slow line still arrives.

**Health Connect** exists in the Android app only and is off by default. One switch on Koppelingen asks for read access.
Trainings, sleep, resting heart rate, HRV, weight and body fat come through `src/integrations/healthConnect.ts` and are
stored by `storage/integrations/healthConnect.ts` in one transaction per round.
`engine/integrations/sourcePrecedence.ts` leaves out what intervals.icu already has. For the
Briefing it counts per sport, once it brought a training of that sport (`engine/integrations/sourceWatch.ts#healthDays`).

**Weight** has two sources beside your own entry. Health Connect gives the first weighing of the day (30 to 250 kg, body
fat 3 to 60 percent). It has its own place per day in `AppSettings.weightEntries`, and on the same day your own or
MacroFactor's goes first (`engine/body/bodyWeight.ts#weightsInUse`). Entries from Health Connect stay a year. The weights
travel in the backup.

**MacroFactor** gives weight only. The stored `macrofactorWorkouts` with `leads` remains for old backups; removing it
needs a decision on migration. `strengthTrackedExternally()` is always false, so strength belongs to Forge.

**Older runs** are fetched on request (`engine/integrations/oldRunsImport.ts#planOldRuns`): running only, up to eight days
ago, over the period in `oldRunsMonths` (advice 12). The result says how many were left out and why.
`components/settings/groups/OldRunsPanel.tsx` only renders.

**The original recording** (`integrations/intervals/originalFile.ts`) is asked once per new run, only for the list of sensors: it
says whether a chest strap or the wrist measured the heart rate (`integrations/activityFile/fitHeartSensor.ts`). It is read and
dropped. It has to come within 5 seconds of the start, because the kilometres
wait for it. When it fails or is no `.fit`, the run goes on without that proof. Fetching older runs asks for no recordings.

**A file** (`integrations/activityFile/`) brings one training from another app without a link: a `.fit` file, also zipped.
The user picks it under Losse training. It takes the same road as an activity of intervals.icu: a proposal for the
planned training, or new numbers for a training filled in by hand, which can be put back. The series and laps come from
the file too. A log from a file has the source `import` and an id that starts with `file:`. It is a secondary source: the
same training from intervals.icu or Health Connect is not offered again. A file can miss its time zone (offset zero): then
the clock of the phone counts. A file with several sports is refused. The file input has no `accept`, because Android does
not know the type and greys out the file. The file itself is not stored and nothing is sent away, except the question for the weather at the start.

**Public holidays** come from Nager.Date: only national public holidays, once per year and country, in December also the
next year. Offline nothing is asked. The store (`storage/week/publicHolidays.ts`) goes through the adapter, is not in the
backup, and tries again at the next opening after a failure.

## The chest strap

In the Android app ASCEND reads a chest strap itself, over the standard heart rate service of Bluetooth (0x180D), so any
strap with Bluetooth works. A strap with ANT+ keeps talking to the watch at the same time. `HeartStrap.java` is the one
connection: it finds the strap, connects, and after a drop looks again by itself, first quickly and then with longer waits.
`HeartReading.java` reads the bytes and `StrapTiming.java` holds the times; both are tested without a phone. Which strap is
yours stays on the phone and is in no backup. The heart rate is shown and changes nothing in the plan. It is kept only in
the test mode of a guided run, in that file on the phone (`guided-run.md`, Test mode).

You pair it in Hartslag, Live hartslag (`components/settings/groups/HeartStrapSheet.tsx`). The row is only there when the
installed app has the plugin. Android 12 and newer asks for nearby devices and no place; an older version needs the place.

Another screen connects here, and nowhere else:

- `state/heartStrap.ts#useHeartStrap` gives the phase, the heart rate, and whether the strap is away or loose. The strap
  is let go after the last screen that follows it.
- `components/running/HeartNow.tsx` draws the heart rate on the bar of your zones; `engine/body/liveZone.ts#zoneBar` is the
  same as data, with the zone borders that also count your time per zone.

Traps:

- Android ignores a sixth search within 30 seconds without an error: every search goes through `StrapTiming.java`.
- A strap that another app holds no longer calls out, so a search misses it: `HeartStrap.java` asks the phone too.
- Reconnect to the search result, never to a bare address: that hangs with a strap that uses a random address.
- In the phase bluetooth or permission nothing tries again by itself: every way that can lift it (radio, permission, turning on)
  calls `HeartStrap.wake()`; back on the screen calls `look()`, which keeps a calm search calm.
- The guided run shows it too; what it may never do there is in `guided-run.md`, Pace.
- Without a listener the strap is let go. With the screen off it stays only while the guided run runs.

## Safety net for the source

`engine/integrations/sourceWatch.ts#sourceSilence` says in one quiet line on Vandaag that nothing comes in from the watch
for three days while the link works (setting `watchSilence`). For activities it also needs trainings you entered by hand,
so a rest week is not reported.

The mornings travel in the backup as `payload.mornings`: date, resting heart rate, HRV, sleep duration and sleep score
(`engine/integrations/morningBackup.ts`, setting `morningInBackup`). A restore only adds mornings the device lacks.
While the setting is on they are an archive that survives unlinking and the limit of 400 days. Switching it off asks first
and offers "Ongedaan maken": without a link the fetched mornings go at once, with a link the next fetch drops the part
older than 400 days (`storage/body/morningArchive.ts`).

There is one morning per day. A morning without a source is read last and goes when a morning with a source has every
number it has (`engine/body/morningDouble.ts`).

## Backup

A backup is readable JSON. `engine/integrations/backupSince.ts` keeps the time of the last backup and the ids of the logs
in it as a pair. On a full restore the newest pair wins, and a time in the future is put right at every start
(`storage/integrations/backupTime.ts`) and before comparing.
On a device without a program, planning, training or goal, a full restore keeps the templates and strength strategies
that the backup does not have (`storage/integrations/backupPreview.ts`), so they do not show as disappearing.

Schema 8 leaves out what the app has already (`storage/core/migrationsLean.ts`): the watch series are deflated per run with
a checksum (`engine/integrations/streamDeflate.ts`), a template equal to the built-in one is only an id, and strength
advice that no screen shows stays out. A file is opened with `storage/integrations/backupOpen.ts#openBackupText`. Why, and
what differs on purpose: `ascend-admin/docs/decisions/2026-12-22-lean-backup.md`.

Replacing the settings joins the lists of answers instead of taking those of the file
(`storage/integrations/backupUndo.ts#joinedAnswers`): morning checks, week checks, threshold answers, strap worn and shelter
asked. On the same answer the device wins. The heart rate history and
the rows of the muscle budgets are joined too; the number that comes back gets a line with its old origin. A maximum of a
source that you put back yourself stays refused; one that was in use may come again
(`engine/integrations/sourceAnchors.ts#appliedAfterRestore`). Undoing works per import with the rows it brought.

What you typed in Forge joins too (`storage/integrations/backupTyped.ts`): notes and rests per exercise, gyms, and per gym
the weights, steps, stands and dated setups of a machine. On the same one the device wins, except where its gym still has
the value every new gym starts with. The copy before an import holds what the import left behind (`typedAfter`), so
undoing takes back exactly what it brought and keeps what was typed since; a gym of the file that you changed stays whole.
A copy of an older version lacks that field: then nothing typed goes. Preferences, the gym you train in, the program,
supersets and added exercises still follow the file.
A typed list, a range and the remembered weights of one machine exclude each other, so they never join apart: typed or
closed beats remembered, and only remembered weights join. When a typed list and yours are more than 40 together, the
list stays alone. Known limit: a gym's id (`gym-2`) is not unique across devices,
so two different gyms with the same id on two devices become one.

On an iPhone Safari refuses the share sheet when making the file took too long after the tap. The file then waits two
minutes for a second tap (`storage/integrations/manualBackup.ts`), as long as this window writes nothing
(`storage/core/databaseSchema.ts#storageWrites`), and its time is that of the data. Refused again, it becomes a download.

In the Android app the file goes through the app's cache to a temporary name in the folder, is read back there and then
renamed (`integrations/backupFolder.ts#writeThroughTemp`), and `verifySettled` looks more than once whether it is there.
A write straight into Documents lets Android index the temporary name, and the app can then lose sight of the renamed
file. Read back whole and renamed without an error counts as saved (`Written.proven`). The old file stays until the new
one is checked (`2026-12-24-back-up-read-before-its-name.md`).

Your own places and saved routes are in the backup. Weather, terrain, the place and lowered ascent chosen per training,
and activities from outside stay on the device.

## Weather and its signals

The forecast comes from Open-Meteo. These lines are text only and never change the plan:

- `engine/weather/rainSoon.ts#rainSoonNote` rain within the hour, for a training that starts within two hours.
- `engine/weather/weatherWarnings.ts#warningLines` thunder, gusts from 75 km per hour and heat from 30 degrees, for a trip
  or an outdoor training of 90 minutes or more, today and tomorrow.
- `engine/route/avalanche.ts#avalancheLine` avalanche danger from the EAWS bulletin, for a mountain or snow trip.
- `engine/route/outdoorSun.ts#outdoorSunParts` UV from 3 and altitude from 1000 m.
- `engine/route/moon.ts#moonNote` the moon, computed without a service.

When the start of a training lies more than 10 km from home and from the place of the weather, the Briefing shows the
weather there (`engine/weather/placeWeather.ts#placeWeatherTarget`). It asks with two decimals and no name, at most once an
hour per place, and keeps six places. If it fails, the weather of home stays with one line. Vandaag keeps the weather of
home; "De avond ervoor" and the evening notice follow a remembered place.

### The weather page

The page shows one outdoor training: the next one, one tapped in its week list, or the one the Briefing passes along.
The numbers come from `engine/weather/weatherCourse.ts`; the verdict itself stays with `sessionWeather`, so Vandaag and
the swap proposal agree with the page.

- A thing is said once. The verdict is a bare label (`verdictLabel`), rain, wind and light stand in three tiles
  (`weatherFacts`), and the rules sit behind the info button. No sentence that repeats a tile and no advice a person
  thinks of unasked.
- Rain is the chance the source gives, with the amount in whole millimetres and never finer.
- An hour picked in the graph (`dayCourse`, `startHours`) lives on the screen only: nothing is stored and the plan does
  not move. No hour is pointed at further ahead than `BEST_MOMENT_RULES.horizonDays`; beyond that a row of the week
  shows the lowest and highest temperature of the day.
- Wind on the route (`engine/weather/routeWindParts.ts`) knows one wind for the whole route and hour, so it says three
  kinds per kilometre (against, with, across; the limit of `routeWind.ts`) and never seconds. It only reads the route
  kept for the training: it does not turn, store or search a route. It stays away under `WIND_MIN_KMH`, for a slope
  with repeats and without a route.
  A kept route is thinned to 5 m, so a straight kilometre may have no point of its own: the sketch measures the ends
  of a piece out along the line. The route is found with `routeOfSession`, as everywhere, so a catch-up keeps it.
- A scroll over the graph never picks: a tap picks when the finger lifts where it came down, a drag starts only after
  a clear move sideways.
- Every text, the clothing words included, is in the catalogue in both languages; tiles and rows wrap, so a longer
  word fits at 360 px.

## Signals from your data

The sheet "Signalen uit je gegevens" on Lichaam has one switch per signal, all on by default
(`engine/settings/signalSettings.ts`):

- `engine/body/illnessSigns.ts` early signs of illness, as a question on Vandaag.
- `engine/body/morningRule.ts` two of three: a word under each watch number, and at two of three "Ben je moe?", whose
  answer becomes the energy of the morning check.
- `engine/body/morningProposal.ts` on such a morning a proposal with "Akkoord" to do a hard session later. It moves
  through `engine/body/adviceMorning.ts#laterMoveAdvice`. No other signal makes a proposal by itself.
- `engine/running/heatPace.ts` heat and dew point with the weather of a run.
- `engine/week/weekdayPattern.ts` a weekday on which trainings fall away.
- `engine/weather/airQuality.ts` air quality for a hard training outside, from a European index of 60.
- `engine/running/climbPace.ts` your own climbing pace with a rucksack, from six climbs in three trips. A stage gets a
  band of hours on that pace (switch `stageOwnPace`): a time, never a second percentage.
- `engine/running/paceCurve.ts` the fastest stretch of usual runs next to the test. It changes no pace.
- `engine/body/heatAcclimation.ts` a line in the three weeks before a departure from June up to September.
- `engine/weather/mountainWeather.ts` mountain weather at the highest point of a trip. With a place of its own it shows
  from the day before; without one only on days of the trip, while the weather follows your location.

## What the watch teaches

Real minutes per zone come from the heart rate profile on a log (`engine/body/intensityMinutes.ts`). When the heart rate
covers less than 80 percent, the intensity card falls back to what the training was meant to be.

Sweat loss is your own weighing before and after a log, or the estimate of the watch that you type in
(`AppSettings.sweatEntries`). It gives your own sweat rate by temperature (`engine/body/sweat.ts`) and the water per stage
(`engine/route/stageWater.ts`), always as an approximation and never as medical advice.

New mountain boots count from the date you started wearing them, walks and trips only (`engine/body/bootBreakIn.ts`). The
tasks for boots and sweat in the Reisplanner are done by the data, never by a stored flag
(`engine/goals/journey.ts#withDerivedDone`). The kilometres of running shoes stay with Garmin.

## Text for Strava and fields for the watch

`engine/integrations/activityText.ts#stravaText` prepares a title that says what kind of training it was and at most one
line why. It never names distance, total time or pace, because Strava shows those. The line why appears only when the log
belongs to a planned session. The setting `stravaTextParts` leaves the line out.

`engine/integrations/watchFields.ts#watchAdvice` advises which data fields to put on the watch per kind of training, with
your own versions next to it. It plans nothing.

A run with the StairMaster chosen goes to the watch as a `Walk` workout, because the watch has no own kind for it
(`engine/integrations/watchWorkout.ts#watchPlaceOf`, setting `placeWorkout`). Without that choice the fingerprint of the
workout stays equal, so nothing is sent again.

## Your location

The setting `locationOn` is off by default and stands with the permissions. Someone whose weather already follows
"Mijn locatie" counts as on (`engine/settings/locationSetting.ts#locationEnabled`). The place comes only through
`src/utils/geolocation.ts`, with a limit of ten seconds and always a place or a reason. The app never opens a permission
window by itself. The weather stores at most the last place, on two decimals. The place on a stage
(`engine/route/stagePosition.ts`) stays in memory: no track and no route. A trip can have a place of its own.

## Route proposals

`engine/route/planner/proposeRoutes.ts#proposeRoutes` makes two loops for a training on foot, simple and adventurous, from the hills
and paths of OpenStreetMap and a route planner that is passed in. Distance and ascent come from the training
(`engine/route/routeTarget.ts#routeTarget`), for a walk from its duration. A route plans nothing and is stored only when
you choose that.

**Limits.** `storage/route/routeProposal.ts#findRoutes` never throws and takes at most 30 seconds. Terrain gets at most 10
seconds and the cache 2, after that the search goes on without a map. The planner may work until one second before the
limit, and what is there by then stays. Each kind of loop costs at most three calls. BRouter goes first, then Valhalla,
one at a time with a second between them, through one gate for the whole app.

**Height.** The planner's height is replaced: in the Netherlands by AHN, the bare ground, from the coverage service of PDOK
(`src/integrations/ahnHeights.ts`), elsewhere or when PDOK is silent by the Mapterhorn tiles
(`src/integrations/elevationTiles.ts`). Those count trees as ground and are not checked here, because that would send
points of the route: without AHN a route in the woods can show too much climb. When both fail the
planner's height stays. To PDOK goes a box of whole hundreds of metres around the route, never the line or the start. ASCEND counts the ascent itself
(`engine/route/elevation.ts`), with a threshold per source, not with the totals of a source.

**Ground.** How much of a run was paved comes from the vector tiles of OpenFreeMap (`integrations/groundTiles.ts`), only
after a yes to the first route question and with "Ondergrond van je loop" on. The track is laid along the map on the
phone; the tiles with the start and the finish are never requested, and only two shares are stored.

**A real loop.** The adventurous loop starts from three points on a circle, pulled towards a path or hill nearby. Dead ends
from 30 m are pruned. A loop is clean without a branch and with at most 10 percent repeated outside the approach
(setting `routeLoopRepeat`). `betterLoop` chooses in this order: a real loop (clean, or no branch and at most 25 percent
repeated), within the length band of 10 percent (setting `routeLoopBand`), clean, the smallest difference, the least
repeated. So a loop within the band goes before a cleaner one outside it.

**What it says.** Ascent of more than double gets an amber line, big roads from 300 m too. Length and repetition of a loop
are one number beside the distance (`engine/route/routeSheet.ts#loopMark`), and the repeated part is dashed on the map. When
no clean loop fits, "Heen en weer" is a button, never a silent change. A proposal under 70 percent of the distance is hidden
when the other one fits, except the loop of a training without hill repeats.

**Adjusting.** Reversing costs no call. Longer, shorter, avoiding a piece (at most three) and every other choice of
`engine/route/routeOtherLoop.ts#proposeOtherLoop` is one new search. With a wind of 12 km per hour or more you start
into the wind (`engine/route/routeWind.ts`, setting `routeWind`); no extra service is asked. An adjustment lasts as long as
the sheet is open.

## Where a loop starts

`engine/route/routeStart.ts#planStart` decides. The default is "Waar je nu bent"; the others are "Thuis" and every saved
place, and a search field for the rest. Without a town in the settings the chosen start is the place, so a saved "Werk"
or "Vanaf hier" needs no home town. A failed place becomes a question with a map, on which you can tap a start;
meanwhile the weather row says "Weer thuis:".

What leaves the device depends on that choice. The route planner gets the exact start. OpenStreetMap gets three decimals
for your current place and four for Thuis, a tap or a saved place. With "Ongeveer" everything gets two decimals. All of it
waits for yes on the first question.

Places and saved routes are two keys in storage (`storage/route/places.ts`), each write one transaction. A place keeps at
most ten routes and a track at most 800 points. Whether a route is a loop or has been run is derived, not stored. A
remembered place per training stays until its day is past.

The loops found at a start are kept so a place you know opens at once, without a call
(`engine/route/searchMemory.ts`, `storage/route/searchMemory.ts`): per start (within 40 m) and question, at most twelve,
for three days, under one key on this device and never in the backup of ASCEND (a backup of the whole phone by Android
takes the app's storage along, as it does "Thuis"). Only a whole answer made with a current area map is kept, with the
app version and language it was made in; another version or language drops it. The end date also holds in storage: the
start of the app removes what is past its days. They carry the exact start, so they go with "Alles verwijderen", with
removing or moving "Thuis" and with removing a place, and "Opnieuw" drops the answer of that place. The first search of
a visit waits until they were read, with a time limit. Tests and pictures use a made-up start.

A cache kept in `meta` needs four things: an end date that also removes it from storage, a stamp of what made it, an
`afterWipe` that empties its copy in memory, and removal together with the place it belongs to.

The search field takes an address or a name (`src/integrations/placeSearchSession.ts#createPlaceSearch`), and the whole
text leaves the device, without who asks. PDOK (`src/integrations/pdok.ts`, the address register of the Dutch government)
answers an address, Photon (OpenStreetMap) a name, a summit and everything abroad. With a number in the text Photon is
only asked when no hit of PDOK holds every word; without one both are asked at once, and the second gets 2.5
seconds more. When PDOK is silent for four seconds, Photon is asked as well, and the first answer with hits counts.
An i beside the close button says where the text goes; there is no line about it on the screen.

A hit opens the map (`src/components/route/spot/SpotScreen.tsx`), where a tap moves the start away from the front door.
For the name of that spot its point goes to PDOK, only inside the
Netherlands (a rough outline, drawn inside the border) and never with "Ongeveer"; without an answer
in three seconds it is called a point on the map. What the panel says and what is kept is `engine/route/startSpot.ts`. A
kept place may carry an `address`, a line for the eye: nothing reads a position from it. "Thuis" moves through
`saveRouteStartPoint`, which also forgets the hills and loops found around the old point; routes you kept stay.

The screen that shows a start and the code that takes it over ask the same question for "this is already your place"
(`placeSearch.ts#sameWithin`: 20 m for an address, a street or a tap, 100 m for a town or a summit). A yes to the map
services alone keeps the setting `routeStart` as it was.

Advice on a place looks within 75 km (setting), and within 25 km for a training under 90 minutes.

## Terrain around you

`src/integrations/overpass.ts` asks hills, stairs and paths, and water and wood as a second question. It has a spare server
and returns kind, status and duration per server. After a 429 it asks nothing for 30 seconds. The cache
(`storage/route/nearbyTerrain.ts`) keeps 30 places for 90 days and is not in the backup. An older map that covers the place
is used when a new one fails, and the sheet says how old it is. `storage/route/terrainPrefetch.ts` fetches the map of a
place ahead, only after consent and with the setting `terrainPrefetch` on.

## The map

`engine/route/routeMap.ts` holds the styles in tokens and the loops as GeoJSON; `components/route/routeMapView.ts` drives
MapLibre. The steps are OpenFreeMap, the raster of OpenStreetMap and a plain area; the aerial photo stands before them when
chosen. A step gets six seconds, the photo four.

The photo uses one source per map: PDOK, IGN, PNOA, DGT, swisstopo or basemap.at when the whole view, with a margin, lies in
that country, otherwise EOX. Seen tiles stay in a cache per host of at most 300 tiles and 30 days.

The setting Ondergrond is stored in two fields, `routeMapBase` and `routeMapPhoto`, so the switch on the map can return to
the map you chose. With "Geen" no tile is fetched.

## GPX

`engine/route/gpx.ts#routeGpx` writes only the points and their height: no place name and no time. With an exact start the
file holds that point. The name in the file is the kind of loop and the distance, never the name of the training.
`storage/route/routeSend.ts#sendRouteGpx` offers the file through the chooser of Android or the share window of the browser.
`storage/route/routeFile.ts#saveRouteGpx` saves it: the app folder on Android, the share sheet on an iPhone, else a download.
On an iPhone a download link can hang in a home screen app, so it is only the fallback there. A second share while one is still
pending gives InvalidStateError: that is an open sheet, no reason to download. The address of a download is revoked a minute
later, never at once.

A permission is asked only where it leads to something. `browserPort` says 'unavailable' for notifications in a browser that
cannot wake the app (`utils/morningNotice.ts#canWakeInBackground`), such as on an iPhone; the row, the count and the dot
follow.

## Briefing

`engine/today/briefing/briefing.ts#briefing` says what the Briefing shows and `briefingEntry` which training opens it: every training
on foot. It searches a route only when the route belongs on the map, was not declined, and the setting or your tap says so.

The screen is a map with the training as a panel over it. `components/today/briefing/BriefingGround.tsx` draws what lies
behind the panel: the map with the route, a quiet pattern as long as nothing may be asked, or what to set on the machine
indoors. The panel gets its parts from the engine: `briefingFigures.ts` divides the key numbers, `briefingTiles.ts` makes
tiles of the rows, `briefingOutside.ts` gives the weather and the clothes with the same functions as the card "De avond
ervoor", and `panelRest.ts` says how high the panel rests. A tap on the map, or on the place on it, opens the route screen
over the same map (`components/route/mapShare.ts`). Its texts are in `src/text/briefing/`.

## The Android app

`src/integrations/deviceShell.ts` is the one place for what the app does differently from the browser. A new web version
arrives without a new APK: the build writes `app-versie.json` (`scripts/app-version.mjs`) with the version, its checksum and
the lowest native level it needs. `engine/core/liveUpdate.ts#updateDecision` accepts only GitHub Pages over https, never
tries a version again that failed at start, and asks for a new APK when the level of the installed app is too low.
`utils/liveUpdateRun.ts` picks the moments: it looks at a start and on a return, at most once an hour (five minutes
after a look that failed), and switches at the quiet moment of `utils/updatePolicy.ts`, never during a training. The page then starts at the bare address, so
`App.tsx` brings you back to where you were. A reload loses what lives only in React state, such as a tapped answer or a
notice with Ongedaan maken: hold the app with `utils/useAppHold.ts` as long as that stands there. The same for what
goes on in the phone, on every screen that shows it, also the bar without a map (`route/guide/GuidedRunHost.tsx`).

"Zoeken naar update" in the sheet Versie looks at once, also with Automatisch bijwerken off
(`integrations/liveUpdate.ts#search`, `components/settings/groups/AppUpdateSearch.tsx`). It shares a look that is already
running, shows how much is in, and ends with one outcome above the button. "Nu gebruiken" restarts the app, never during a
training; with only a notice with Ongedaan maken open it first says that you lose that. GitHub Pages keeps `app-versie.json` for up to ten minutes, so a version that has only just gone live
can be missed. In the browser the button still asks the service worker (`utils/appUpdate.ts`).
