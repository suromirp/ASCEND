# Connections and data

What comes from outside (intervals.icu, MacroFactor, Health Connect, weather, maps, location), the backup, the
Android shell and updating it, and what ASCEND learns from that data.

## Files

- `src/integrations/types.ts#DataSourceAdapter` the one shape behind which every source sits.
- `integrations/intervals/activities.ts#ACTIVITY_FIELDS` the fields the request asks for, plus the time limits of the source.
- `src/integrations/healthConnect.ts` the only file that knows the plugin; `storage/integrations/healthConnect.ts` a round.
- `integrations/heartStrap.ts` and `HeartStrap.java` the chest strap over Bluetooth; `state/heartStrap.ts#useHeartStrap` for a screen.
- `engine/integrations/sourcePrecedence.ts#isSameMoment` one training from two sources is one moment.
- `storage/integrations/externalActivities.ts` activities from outside, on this device only.
- `integrations/activityFile/fileAdapter.ts` a `.fit` file; `engine/integrations/activityFilePlan.ts` what it becomes.
- `engine/integrations/oldRunsImport.ts#planOldRuns` and `storage/integrations/oldRuns.ts#addOldRuns` older runs.
- `engine/integrations/backupSince.ts` and `storage/integrations/backupApply.ts` counting and restoring a backup.
- `storage/integrations/manualBackup.ts` and `integrations/backupFolder.ts` the backup file in the Android app.
- `engine/body/morningDouble.ts` and `engine/integrations/morningBackup.ts` one morning per day, and the archive.
- `engine/integrations/watchBrand.ts` which watch: texts and offers only. `storage/integrations/linkCheck.ts` what came through.
- `engine/integrations/watchWorkout.ts` and `storage/integrations/watchWorkouts.ts` the workout to the watch.
- `planner/proposeRoutes.ts` the two loops; `storage/route/routeProposal.ts#findRoutes` the whole search.
- `integrations/routing.ts#routeWithFallback` BRouter, then Valhalla; `integrations/overpass.ts` OpenStreetMap.
- `engine/route/routeStart.ts#planStart` where a loop starts; `components/route/search/useRouteSearch.ts` directs the sheet.
- `engine/route/routeSheet.ts` the texts and numbers of the sheet; `engine/route/routeMap.ts` the map as data.
- `storage/route/places.ts` own places and saved routes; `storage/route/nearbyTerrain.ts` the terrain cache.
- `today/briefing/briefing.ts` what the Briefing shows; `briefing/TrainingBriefing.tsx` only renders.
- `engine/weather/placeWeather.ts` weather at the chosen place.
- `integrations/aerialImagery.ts#aerialSourceFor` source of the aerial photo.
- `utils/liveUpdateRun.ts`, `engine/core/liveUpdate.ts` a new web version, no new APK.
- `engine/settings/signalSettings.ts#SIGNAL_KEYS` the switches of the signals from your data.

## Never

- A field with a vendor's name in the domain (such as garminElevation): sources fill the same shapes with `source`.
- Write to Strava, or send anything to Garmin itself: ASCEND prepares a text to copy and a file to share.
- Let a signal from your data change the planning by itself: every signal has a setting, and only a proposal with
  "Akkoord" may change the plan.
- Paste, use or store a key or API key while working on this repository, or put a backup of the owner in it.
- Put weather, air quality, mountain weather, your current place, the place chosen per training
  (`startPlaceChoices`), the lowered ascent per training (`ascentAsks`) or the terrain cache in a backup. Your own
  places and saved routes do travel along (`places`, `savedRoutes`).
- Put a real location, address or track of the owner in the repository: code, tests, documents or commits. On the
  screen and towards services a location is allowed, within `2026-11-11-location-and-map.md`.
- Rewrite a log because a source says something else: see `docs/architecture/history-and-logs.md`.
- Send a place to a route, map or terrain service before yes on the first question, or repeat a route search automatically.
- Put the exact start point in a log or in the settings.

## Traps

### Sources and time limits

- A field you read from intervals.icu but do not ask for stays empty: add it to `ACTIVITY_FIELDS`.
- A time limit holds until the answer is read, not until the header is in. Read intervals.icu through
  `readBody`, never with `response.json()`, and test with a body that never ends (`intervalsTimeLimit.test.ts`).
- A limit does not stop the work behind it: after it or after closing no call may leave.
- An adapter that returns `undefined` for every error hides why. Return kind, status and duration, and let the screen
  say it.
- Remember a negative answer (no area, no place) only when every source answered. An error or timeout is never a no, and a failed attempt for public holidays is never stored as an empty year.
- A slow source must not hold up other rows: its own limit and line in
  `components/settings/settingsFactsParts.ts#settingsParts`.
- Meteoalarm sends no CORS header, so warnings come from thresholds on Open-Meteo. Avalanche services overlap at
  borders: `engine/route/avalanche.ts#regionFilesAt` tries the lightest file first and at most four.
- Quarter-hour rain (`engine/weather/rainSoon.ts`) reads "now" on the clock of the place, silent on old or empty data.
- A repair step at start that throws is not a hang: only that step drops out, the rest runs, and is counted in
  `engine/core/bootFailures.ts#noteBootOutcomes`.

### Activities and the watch

- Compare the same kind of time between sources: moving time against total time counts one trip twice.
- `start` has no time zone and a manual log no reliable start. Compare a log from another source by day and distance or
  duration, not by hour (`oldRunsImport.ts#isSameRun`).
- Between "Zoeken" and "Toevoegen" another tab can write a log: check again inside the write (`addOldRuns`).
- Pace says nothing about the kind on a climb or treadmill: never test on pace alone (`activityFit.ts#isWalkLike`).
- A file and the watch give one training two ids: compare by moment, not id (`sourcePrecedence.ts#isSameMoment`).
- A run at walking pace is no `run` after `proposeImport` and drops out of the older runs.
- Without a plan with zones `isEasyRun` reads the profile: a run template with low intensity counts as easy.
- Templates from storage come in key order: never pick by position; test with the list sorted by id.
- A round on return belongs in `state/boot.ts#useResumeSync`, not on a card.
- A Health Connect round without permission for weight counts as successful and waits 15 minutes.
  `storage/integrations/healthConnect.ts#weightMayBeWaiting` allows a round as soon as the permission is there.
- An own workout per way of training is in `engine/integrations/watchWorkout.ts#OWN_WORKOUT_PLACES` (the
  StairMaster). A new way needs a decision, and the kind counts only when intervals.icu answers the same kind.
- Every round to the calendar goes through `inRow` in `watchWorkouts.ts`; inside it use the `...Now` variants, or it
  waits for itself.
- A walk or Stair Stepper from the watch fits a run with the StairMaster chosen, on that day only
  (`activityImport/plannedMatch.ts#fitsChosenWay`, `engine/history/looseLog.ts#fitsChosenWayLog`). Who links
  activities passes `places` along.

### Chest strap

- Android ignores a sixth search within 30 seconds without an error: every search goes through `StrapTiming.java`.
- A strap that another app holds no longer calls out, so a search misses it: `HeartStrap.java` asks the phone too.
- Reconnect to the search result, never to a bare address: that hangs with a strap that uses a random address.
- In the phase bluetooth or permission nothing tries again by itself: every way that can lift it (radio, permission, turning on,
  back on the screen) calls `HeartStrap.wake()`.
- Without a listener the strap is let go. With the screen off it stays only while the guided run runs.

### Backup

- Own places only grow (`migrationsOwnSpots.ts`): a damaged field never wins; one id can be two places.
- A missing field in a backup: do not touch. An empty list: none, written only by the copy before an import.
- A new setting gets a check in `backupClean/`; an odd value passes, `undefined` empties.
- A copy knows only its own import; an older one also undoes the imports after it (`backupUndo.ts`).
- A missing preference returns to the advice with "Vervangen" for settings, except `NOT_RESET` in
  `backupMerge.ts`: running-plan choices and the strength model (only mode, aim, block preferences reset).
- A damaged part leaves what is there and says so (`backupDamage.ts`). Damage is lost content, never another
  order: compare with `stableJson`.
- Compare through `backupMerge.ts#sameContent`: the order of fields and of Forge events is no difference.
- `appBackupFolder()` is null outside Android; a closed picker gives only `cancel`.
- "sinds je laatste back-up" counts by id (`logsNotInLastBackup`), never by `completedAt`.
- `lastExportedAt` and `lastBackupLogs` go as a pair, inside the transaction, through
  `backupSince.ts#backupPairAfterRestore` or `newestBackupPair`; reread after an import.
- Read the time of a file from `fileCreatedAt`, never from `createdAt`.
- A time from a file comes from another clock: limit it to now (`straightBackupPair`).
- The preview before "Akkoord" counts only what the import writes: a field that `settingsWrite` decides does not belong
  in `storage/integrations/backupPreview.ts#settingsChanges`.
- An error of the file plugin is no failed backup yet: look for the file, not too early, and never put a number next to
  your own half-written file.
- A time limit does not stop a write. Pass `stillWanted`, false after the limit, and remember the name, or a late answer
  pushes a newer backup aside. New folder: forget them.
- `Filesystem.rename` deletes the target first. A stat error never means free, a read error never means not ours, and a
  fake plugin in a test must delete the target too. The old file goes only after the new one is checked.
- A line in two places (Android folder, browser folder) has a test in both.
- iPhone: `navigator.share` needs the tap: no await before it in `backupFileAdapter.ts`. A prepared file is valid
  while nothing is written.

### Mornings

- Never pick a morning by its position in storage: read through `getRecoveryMetrics`, then `filterRecovery`, because a
  morning without a source keeps the kinds that are switched off.
- A morning without a source (`import:<date>`) belongs to the user. It goes only when a morning with a source has every
  number it has, never on unlinking, at the 400 days or for a switched-off kind. `manual:` always stays.
- Tidying reads only storage; a read error removes nothing.
- On import only `intervals.icu:` and `health-connect:` count as with a source: no link can deliver `manual:`,
  `garmin:` or `macrofactor:` again.
- Switching off the mornings in the backup can delete the only copy: ask first and offer "Ongedaan maken".

### Places and the start point

- Clear Thuis through `storage/route/routeStart.ts#clearRouteStartPoint`, another place through `removePlace`, never by
  writing the key. Only the first also clears the terrain around the exact point.
- A write reads the state first and writes nothing when that fails. A failed read is never "no places", and a
  list of broken rows never empties the device.
- A remembered place is read together with the list of places (`storage/route/startPlaceChoice.ts`,
  `engine/route/startPlaceChoice.ts#restoredStart`): a removed place gives nothing, a renamed one its new name. Who
  removes a place removes what points to it, routes in the same transaction.
- A choice per training holds on the day of the phone and lapses on moving: test midnight and a second time zone.
- A failed place never silently falls back to Thuis, which can be far away: `planStart` gives `ask`. The middle of the
  map without a loop is no start point; only a tap with "Start hier" searches.
- What `useRouteSearch.ts` takes from the plan stands in `engine/route/routeStart.ts#startView` and `maySearch`: do not
  put it back inline. `retryHere` (ask the place again) and `retry` (search again) are two actions on purpose.
- The first fix is often rough: do not reject it, `storage/route/routeStart.ts#locateStartHere` follows until 50 m or
  better. An access question that throws or answers prompt is no refusal.
- Only `location` granted is exact; only `coarseLocation` granted is approximate.
- Your dot on the map is the exact place the search already found, without a second question. Only "Naar mijn plek", a
  tap, may use a rough place.
- An answer to a location question counts only for the attempt that asked it (`locateAnswerCounts`).
- With "Ongeveer" the exact place never leaves the device, also not after a tap on "Waar je nu bent".
- Thuis changes only on purpose, through `saveRouteStartPoint`, and not when Thuis could not be read. A tapped point
  goes through `startFromMap`, which stores nothing.
- A plugin watch can begin after you stopped it. A fix for a stopped handle stops the plugin once more
  (`src/integrations/geolocation.ts`, `geolocationWatch.test.ts`). The 15 seconds include the Android window.
- The place that travels to the weather page can stay in the browser step for days: `readWeatherPageLink` drops a day
  that is past.

### Terrain around you

- Dutch relief: `groundRelief.ts#groundReliefAt`; a Mapterhorn tile counts trees as ground.
- Overpass can answer 200 with a `remark` about a runtime error and an empty list: that is an error, not "nothing here".
  Our limit lies above the `[timeout:..]` of the question.
- Water and wood are known only with `scenery`. An older stored place asks again first (`needScenery`), or the app
  claims there is nothing.
- A cache that is read, filled and written back while something else can clear it goes through one queue
  (`storage/route/nearbyTerrain.ts#inQueue`). Test the clearing without waiting for it.
- An attempt skipped by the cooldown (`onlyCooldown`) is no reason to store, and `stale` belongs in an answer, never in
  the cache.
- "Waar je nu bent" searches hills on three decimals; finer makes every step a new question.
- `engine/route/nearbyTerrain.ts#periodRules` keeps its rule by the identity of the list of periods: never change a
  period or the list in place, make a new list.
- The weight of a search within 75 km for places nearby is not measured. There is no fallback to 25 km: build it only
  after a measurement on a phone.
- The list of places nearby stays away when the advice is home or your place fits
  (`engine/route/placeAdviceUi.ts#nearbyAllowed`).

### Route search

- An estimate that can never exceed the distance always gives short loops, so every next attempt aims further
  (`planInput.ts#SHORT_LIMIT`). Test a length fix with `MAX_VIAS` nearby points: a full list leaves no room for more.
- The route planner starts on the nearest path, not at the asked point: use `anchorLine`.
- A point without height counts nowhere, also not as low: test every height function on a line with a gap. A hill
  without a known height is no hill in choice, title or count.
- Never say there are no hills when slopes lie below your place, and count nothing when there was no network or the
  planner did not answer. A number in a sentence comes from the constant.
- Count a dead end in the line you show, not in the request. The foot of a hill you pass again and the ends of the line
  are none: test with a Y, a loop with a branch, a real loop and six times the same hill.
- Pieces share the climb of the whole line (`hysteresisLine`): counting each with `ascentOf` gives each its own threshold.
- `climbFromM` and `climbToM` belong to the order of `points`: who reverses or cuts takes them along or drops them.
- `bigRoad` on a point is memory only: a saved route and GPX take only place and height.
- A table of a source can have more rows than points: never read past the end, and test with one row too many.
- A loop through an avoided piece does not count, also when the planner returns it: the old loop stays, with one line why.
- In an arc `Via.angle` counts from the start of the arc, not the compass. Fill with `padInArc`, never with `padVias`,
  which fills the skipped side.
- With "Via een punt" the chosen point is never dropped, and a loop counts only within `VIA_TOUCH_M` of it.
- Measure the wind over the first and last third of a loop: both halves give a draw. Without `windDirDeg` do nothing.
- `routing.ts#routeGate` checks again after its second of waiting whether the search was stopped, or one more call leaves.
- A limit that throws everything away also loses the loop already found on a weak signal. Test a slow step with a call
  that never answers; only a timeout sets the stop, another error stays an error (`routeProposal.ts#searchBudget`).
- Answers kept per key: never search again for a key that is there, and keep only successes. The answer of the training
  itself stays (`engine/route/routeSearchState.ts`). Test offline, a timeout and the answer that arrives later.
- A setting that changes the request belongs in the search key once it can change while the sheet is open.
- A field the sentence needs must travel from target to planner (`engine/route/routeAdjust.ts#searchTarget`). A test on
  the engine does not prove that the component passes it (`routeSearchTarget.scan.test.ts`).
- A limit or size that is NaN is no limit: test with `!(x <= limit)` and never let it into a sentence.
- A test that says a value counts must fail when you remove the value.

### Sheet, map and Briefing

- A new amber line belongs in `routeSheet.ts#loopLines` and `otherLoopWarn`. They recognise a line by its start, so share
  that text as a constant with the maker.
- Two lines under the buttons stack and everything jumps: keep one line with room for three, and the fixed
  `ROUTE_MAP_HEIGHT` also while searching and on an error.
- `setStyle` with an address removes the old style at once: fetch the style yourself with a limit and pass it as an object.
- The other loop needs its own token and a dark edge, or it looks like a road; its label moves when the attribution grows.
  The map with loops appears only when the loops are there.
- MapLibre is loaded only dynamically and stays out of the precache. Map tiles never go in the service worker, except
  the bounded cache of the aerial photo.
- A failed map source only moves forward to the next step, never back.
- An interactive map needs `data-no-sheet-drag` and `touch-action: none`; the still map in a page needs `pan-y` and no
  `overscroll-behavior: contain`, or a swipe does not scroll the page.
- "Hele kaart" is no sheet, and every way of closing it puts the app upright again.
- Every service that gets your place, map tiles and spare sources too, stands in the first question, the
  explanation and the search line of the settings.
- Outside their country PDOK, IGN and DGT give a white tile and no error, PNOA a plain one: in doubt use EOX. The 8 cm
  layer of PDOK is white on water, the 25 cm layer is not.
- An area is not convex: four corners inside say nothing about the sides, so test points along the edge of the view.
  Check a country area against real border data and real tiles (`scripts/measure/aerial-photo/`).
- A new tile host goes in `AERIAL_HOSTS`. Workbox writes the pattern as text: look in `dist/sw.js` that it is literal.
- Every new outgoing call in the Briefing goes behind `enabled` (`searchOn`); only your tap may go around it. The one
  exception is the weather of a remembered place. Test "Na een tik", treadmill, "Liever niet" and a day after tomorrow.
- `briefingEntry`, `entryAction` and `missionButton` belong together: change one, test the other two.
- The Briefing reads intervals.icu and, per sport, Health Connect (`sourceForSport`). A stored link is from
  today; in doubt "Gedaan".
- The weather with a saved route comes from the start of that route
  (`engine/weather/placeWeather.ts#savedRouteWeatherPlace`), not from `model.placeStart`.
- A failed place, or a link without a place, shows the weather of home: leave out `elevationM`, which belongs to the place.
- The chosen way (`trainingPlaces`) is read everywhere a route appears with `engine/route/trainingPlace.ts#routeShownFor`.
  A draft with only the default never displaces it.
- A new optional field without a schema version is read in the reader of that shape, and a screen that needs it skips
  records without it.

### Android and sharing

- A Capacitor plugin is a proxy with a `then`: never return it as the value of a promise
  (`pluginPattern.scan.test.ts`).
- A higher `DB_VERSION`, a new plugin or a changed one raises `android/native-level.txt` and asks for a new APK
  (`nativeLevel.test.ts`).
- An own native part (`registerPlugin` in MainActivity) is not in the fixed plugin list: ask
  `Capacitor.isPluginAvailable` and fall back, then the level can stay.
- The APK is built only for a native change (`scripts/android-needed.mjs`): try one on a pull request first.
- The Android web view cannot share from the browser and Chrome refuses an unknown type: ask `canShare` and keep the GPX
  download next to it. Closing the chooser is no error, and after the limit it does not open any more.

## Testing

- Sources, backup, update: `npx vitest run src/integrations engine/integrations storage/integrations engine/core/liveUpdate nativeLevel`
- Route, places and weather: `npx vitest run engine/route storage/route components/route engine/weather storage/weather`
- Mornings, holidays: `npx vitest run morningDuplicate morningDouble storage/week/publicHolidays holidaysBackup`
- `storage/planning/planGolden.test.ts` never moves.
- `npm run app-map:compare` when a screen changes. Test native work on a device.

## Read more

- `docs/architecture/integrations-and-data.md`
- `2026-10-31-data-opportunities-step-0.md`
- `2026-11-01-android-app.md`
- `2026-11-02-location.md`
- `2026-11-09-route-planner.md`
- `2026-11-11-location-and-map.md`
- `2026-11-11-aerial-photo.md`
- `2026-11-11-places-storage.md`
- `2026-11-15-backup-first-time.md`
- `2026-11-15-route-time-limit-per-step.md`
- `2026-11-20-backup-restore.md`
- `2026-11-20-morning-without-source.md`
- `2026-11-28-map-of-surroundings.md`
- `2026-12-02-loop-within-the-band.md`
- `2026-12-07-fetching-older-runs.md`
- `2026-12-22-which-watch.md`
