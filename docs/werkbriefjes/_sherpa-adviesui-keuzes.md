# Sherpa Advies eerst: eigen keuzes (I-173, I-174, UI-deel)

Tijdelijk: de keuzes van de bouwer voor de coördinator. Na de squash gaat wat blijft naar een besluit en mag dit bestand weg.

## Bestanden
- Engine: `src/engine/placeAdviceUi.ts` met test (adviesregel, `showsLoop`, `splitLoopNotes`, `anotherRows`, `adviceLoopState`); `src/engine/routeSheet.ts#routeSheetParts` kent `adviceFirst`.
- Componenten: `PlaceAdviceLine.tsx` (regel en blad Waarom dit advies), `AnotherChoiceSheet.tsx`, `usePlaceAdvice.ts`; aangepast `TrainingBriefing.tsx`, `RoutePanel.tsx`, `useRouteSearch.ts`.
- Opslag: `clearTrainingPlace` (`src/storage/trainingPlace.ts`) en `clearTrainingPlaceChoice` (`src/storage/watchWorkouts.ts`) voor Terug naar het advies.
- Tests: `src/components/adviesEerst.render.test.ts` (drie standen, doe het hier, zoeken, terugval, mislukte plek, Anders kiezen) en bijgewerkte render- en scantests van de Briefing.

## Nooit
- De adviesregel plant niets en verplaatst niets; er is geen nieuwe instelling, geen schakelaar en geen nieuwe kleur. Historie en opgeslagen vorm blijven zoals ze zijn (geen migratie).

## Lees verder
- Keuzes die de opdracht openliet:
  - Binnen als advies (`home`) en je koos niet zelf: de adviesregel plus de kaartplek van de geadviseerde binnenmanier (`placeLine`), horloge en hoofdknop volgen die manier, weer, Plekken en de buurtregel staan er niet. Zonder binnenmanier om te kiezen (`usableAdvice`) is er geen thuisadvies. Kies je buiten, dan staat er "Je koos zelf" en Terug naar het advies.
  - "Zelf gekozen" is: een bewaarde manier die niet het advies is (ook de standaard buiten onder thuisadvies). Het advies zelf kiezen of Terug naar het advies wist de keuze (`clearTrainingPlace`) en synchroniseert het horloge opnieuw.
  - Standaardmanier binnen (bergop wandelen) zonder eigen keuze: geen lus, dus geen advies; een stille zin wijst op Anders kiezen.
  - Zonder advies (vlak, geen startpunt, geen kaart of hoogte) blijft de bestaande indeling met de chips Start bij. Bij een mislukte plek (`ask`) staan de chips Start bij en de vraag op de hoofdpagina (besluit 2026-11-14-geen-stille-thuis.md). Bij geen netwerk of een te lange zoektocht staat alleen de foutregel met Opnieuw zoeken.
  - Anders kiezen is ook bereikbaar zonder lus zodra er meerdere manieren zijn, omdat de chips Waar train je? weg zijn. De rij Start bij staat er alleen als er een lus wordt gezocht.
  - Amber blijft voor een stuk langs een grote weg (altijd) en een niet gehaald doel (niet als de adviesregel het zegt), hoogstens twee regels. Een stuk heen en terug en een langere wandeling zijn gedempt en staan in Anders kiezen.
  - GPX downloaden als tekstknop staat alleen in Anders kiezen en alleen met een koppeling; zonder koppeling is het de hoofdknop. `useSendRoute.go` kreeg daarvoor een vierde stand (`file`).
  - Het blad Route (Groter) toont de adviesregel, de kaart, de hoofdknop, Anders kiezen en de bronnen; de rijen met lussen, Bijsturen en Andere lus staan alleen in Anders kiezen.

## Valkuilen
- `placeLine` (wat je op de band of de trap instelt) staat nu in de Briefing onder de kaartplek en niet meer onder de chips; de scantest `trainingScreen.scan.test.ts` bewaakt dat.
- Een test op de Briefing met `date` gebruikt `RouteInfo`, dus `useAppData`: mock `../state/AppDataContext` en wikkel Anders kiezen in een router.

## Testen
- `npx vitest run src/components/adviesEerst src/engine/placeAdviceUi src/storage/trainingPlace`

## Niet gecontroleerd
- Geen echte kaarttegels of locatie in de test; de telling van tikdoelen en lijnbreedte volgt uit de opmaak en de Playwright-meting.
