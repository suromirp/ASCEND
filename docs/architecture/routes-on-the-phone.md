# Routes and a map on the phone, without internet

Android only, and only after you ask for it (setting `zonder-internet`, or the button on the large map). Two parts that do not
need each other: routing data of the Netherlands, and the map around a place. Neither is in a backup.

## Routing data

`scripts/phone-routes/make-data.mjs` cuts fourteen squares of one degree out of the files of BRouter: the Netherlands with a strip of
the neighbours, about 107 MB, heights included. The workflow `phone-routes.yml` does that monthly, asks the result eight routes with
the planner of the app (`probe.sh`) and puts it in the release `routes-nl`. That release is never the latest and its tag never starts
with `apk-`: the app finds its updates through the latest release, and the APK number reads those tags.

The list, `index` in JSON, names the files with their size, checksum and date, the squares, and `format`. An app that meets another format leaves the
data alone. The names of the files carry the date, so a phone that is halfway goes on with the version it began.

`PhoneRoutesPlugin.java` fetches, `RouteData.java` keeps: one complete version, and perhaps a newer one coming in. A version counts
once every checksum is right; then it takes the place of the old one in one move. A break keeps what is in. It takes wifi unless you say
otherwise, and checks the room first. The data stands outside the backup of Android. New data comes only by a tap on Vernieuwen.

`RoutePlanner.java` runs BRouter itself (`android/app/libs/`, made by `brouter-jar.sh`, MIT licence), one question at a time beside the
screen. The question is the part of the address after the `?`, and the answer is the text brouter.de would give, so
`integrations/brouter.ts` reads both. The rules and the word list in the app must fit the data: `tagVersion` in the list says which,
and the app checks it before it wipes or uses anything. `phone-routes.yml` makes new data every month and keeps the newest three versions.

## Who is asked

`integrations/phoneRoutes.ts` knows what is there. `brouterTurns` and `phoneFirst` ask the phone when every point lies in a kept
square and you did not choose Online. They ask online when the phone does not know, needs too long (1.5 s, for more than 30 km 6 s)
or ends more than 500 m from where it should: at the border of the data BRouter stops short without a word. Without internet the
reason of the phone holds. A question to the phone waits for
nothing; only what goes online takes its turn at `routeGate`, one per second, to spare a service of volunteers. That is decided inside
`brouterTurns` and nowhere else: a caller that holds the gate around it would wait for itself.

So the search, the turns, another way at a crossing and a new route while running all work without internet, with the same lines as
online. What still comes from outside: hills, woods and water (Overpass) and the heights of tiles. A search on the phone uses the kept
area at once and refreshes it beside it. Without a kept area it says that hills, woods and water were not looked at; a training that asks
for climb shows that in amber.

## The map around a place

`integrations/keptMap.ts` keeps 20 by 20 km down to zoom 14 from OpenFreeMap, 12 to 22 MB, with the styles, letters and signs: at most
four requests at a time and only after a tap, as its owner asks. It lies in the Cache Storage: one cache per area, one shared.
`integrations/mapLibre.ts` gives every map of the app the protocol `kept`: a piece comes from the phone first and else from the network; the
style and the list of pieces come from the network first, for 1.5 s. After one silence they come straight from the phone for 30 s, so on
weak reception, where requests hang, the map is there in time. Without internet a piece just outside the square is empty,
so the map stays a map. The aerial photo and the relief are not kept. Android leaves both the routing data and
the Cache Storage out of its back-up.

## Traps

- Never put `routeGate` around `brouterTurns`: it takes its own turn when it goes online.
- Test for internet with `noWaysHere`, never `isOffline`: the phone may know the way itself.
- Online is not the same as reception: a kept map must also be there when requests hang.

## What to test

- `npx vitest run src/integrations/phoneRoutes.test.ts src/integrations/keptMap.test.ts src/engine/route/keptMap.test.ts src/components/offline`
- In `android/`: `./gradlew :app:testDebugUnitTest` (`RouteDataTest`); the data itself with `scripts/phone-routes/probe.sh`.
- On an emulator: break a download with flight mode, close the app, go on; then flight mode, a search, a guided run off its route.
