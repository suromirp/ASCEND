# I-382 stap 0 en 1: uitslag

Sherpa, 12 december 2026, tak `claude/i382-basis`. Alleen stap 0 en 1 uit hoofdstuk 12 van `Ontwerp samenvoegen en bijvullen 2026-12-12.md`. Geen voorstellen, geen schermen, geen rekenkern.

## Wat er staat

Stap 0
- Besluit `docs/beslissingen/2026-12-12-samenvoegen-basis.md` met de vier antwoorden (twee velden, zelfde week, niet gemist en niet extra, afgekapt buiten scope) en het hoofdstuk Plaats in de app uit de aanvulling van de coördinator (Pathfinder vooraf, nog niet gebouwd), regel in `docs/kennisindex/bronnen.json`, kennisindex opnieuw gemaakt.

Stap 1
- `src/models/training.ts`: `PlannedSession.forgeAdd` (gastheer) en `mergedInto` (gast), met de typen `ForgeAdd`, `ForgeAddItem`, `MergedInto` zoals in hoofdstuk 4.
- `src/engine/sessionMerge.ts` (nieuw): `validForgeAdd`, `validMergedInto`, `mergeHostOf` en `mergedGuests` / `mergedGuestIds`. Een gast geldt als samengevoegd als hij zelf geen log heeft en niet overgeslagen is, de gastheer bestaat, een andere rij is, met een merge van hetzelfde voorstel naar hem terugwijst, in dezelfde week ligt, niet overgeslagen is, en gedaan is, nog open in Forge, of vandaag of later. Anders leest de gast weer als gemist. `pending` zegt of de gastheer nog niet gedaan is (voor de tekst in stap 4).
- `src/engine/sessionStatus.ts`: `DisplayStatus` krijgt `merged`; `PauseContext.merged` (de afgeleide set). `deriveSessionStatus` geeft `merged` en `isMissedSession` zegt nee, alleen met die set. Zonder de set leest een gast zoals altijd: nooit op het veld alleen.
- Import: `src/storage/backupClean.ts#cleanPlannedMerge` in de keten van `backupNormalize.ts`. Een kapotte waarde valt weg, de rij en het andere veld blijven. Geen migratiestap: de reden staat in de kop van `src/storage/migrations.ts`.
- Uitsluiting uit gemist en inhalen, per plek:
  - `engine/weekLogs.ts#leftOutOfCount` laat de gast weg. Daarmee kloppen de ring in Week, de weekterugblik (`weekReview.ts`), de reeks (`streak.ts`, `useStandData.ts`) en het seizoensoverzicht zonder eigen wijziging.
  - `engine/missedTraining.ts#planMissed`: geen Niet gedaan?, geen koppelvoorstel, niets vanzelf overgeslagen.
  - `engine/catchUp.ts#catchUpEligibility`: nieuwe weigering `merged` via `pause.merged`; `catchUpPause` rekent de set met `merge: { loggedIds, today }` (gebruikt in `state/moveActions.ts`).
  - `engine/adviceWeek.ts#missedAdvice` (MISSED-CATCH-UP) en `engine/adviceLoad.ts#strengthAdvice` (STRENGTH-REGULARITY) tellen de gast niet.
  - `engine/fullWeek.ts#weekLoss`: geen verlies.
  - `components/forge/useMuscleWeek.ts#weekDaysFor`: de gast geeft geen volume en is niet gemist.
  - Week: `components/useMergedGuests.ts` (nieuwe hook), gebruikt in `WeekPlanner.tsx` (stand, greep om in te halen) en `pages/Week.tsx` (kaart Gemist, Inhalen in het blad).
  - `components/WeekIcons.tsx`: de stand `merged` heeft een ijsblauw teken en het woord Samengevoegd (verplicht door het type). De zichtbare chip met "in Lower van donderdag" is stap 4.

## Het getal 128

De grep `'missed'` geeft 25 treffers in 15 bestanden, niet 128 (het ontwerp telde waarschijnlijk `missed` en `skipped` samen). De scan-test `src/engine/sessionMerge.scan.test.ts` kijkt breder: elk bestand dat `'missed'`, `deriveSessionStatus`, `isMissedSession`, `isDraftOpen`, `leftOutOfCount`, `catchUpEligibility`, `qualifiesForCatchUp`, `catchUpPause`, `missedInWeek` of `planMissed` gebruikt (32 bestanden). Elk bestand leest de samenvoeging (11) of staat met reden op de neutrale lijst (21: telt via `leftOutOfCount`, krijgt de set van de aanroeper, kijkt alleen naar vandaag of later, of `missed` is alleen een naam). Een nieuw bestand zonder keuze laat de test falen.

## Tests

- `src/engine/sessionMerge.test.ts` (21): lezen van de velden, de afleiding (wachtend, gedaan, vervallen, open in Forge, overgeslagen, weg, niet wederkerig, andere week, gast met log), de stand, en per teller dezelfde week met en zonder samenvoeging, zodat elke toets echt iets meet.
- `src/storage/backupSamenvoegen.test.ts` (4): ronde trip door `backupFileText`, oude back-up zonder velden, kapotte waarden, goede rij onaangeroerd.
- `src/engine/sessionMerge.scan.test.ts` (4): de scan, de lijst actueel, de tellers lezen echt, de basis schrijft geen log.

## Wat afwijkt van het ontwerp

- Een `mergedInto` zonder wederkerige `forgeAdd` wordt bij import niet weggegooid; alleen de vorm wordt getoetst. De wederkerigheid toetst de afleiding. Reden: een back-up met een deel van de rijen verliest dan geen spoor, en er is één plek die beslist.
- Een weggevallen veld bij import telt niet in het aantal overgeslagen records, net als `catchUp`, `fixed` en `amount`.
- Geen apart `pending` in `DisplaySessionState`; `mergedGuests().pending` is er voor stap 4.

## Niet aangeraakt

`forgeAdjust.ts`, `muscleBudget.ts`, `forgeSlim.ts`, `forgeSlotsFor` en de planner. Geen log wordt geschreven. Golden A en C: zie de controles.

## Niet gecontroleerd

- Geen screenshot en geen Lookout: er schrijft nog niets de velden, dus geen scherm toont nu iets anders. De stand Samengevoegd in Week is pas te zien na stap 4.
- `useMergedGuests` rekent met de datum van het moment van renderen; over middernacht zonder andere verandering blijft de set tot de volgende verandering van planning of logs staan.
- Een gastheer die je zelf verplaatst naar een andere week laat de samenvoeging vervallen (zelfde-weekregel in de afleiding); bedoeld, maar nog niet met de eigenaar besproken.
