OORDEEL: GROEN

Warden, hercheck I-237 (oefening erbij in een lopende krachttraining), tak claude/i237-oefening-erbij (e64d942, fixes in d89ab3f) tegen origin/main. Maatstaf: het eerdere rapport (claude/warden-i237-rapport), 2026-12-01-oefening-erbij-in-sessie.md en 2026-11-02-forge-herinrichting.md. Niets aan de code gewijzigd.

## Eerdere bevindingen

1. Ruilen van een oefening erbij: opgelost.
   - `src/engine/sessionExtras.ts:485`: de vraag leest eerst `e.exerciseId`, dus na ruilen noemt hij wat je echt deed; Ja zet die oefening in `addedExercises`.
   - `src/engine/sessionExtras.ts:420-426` (`takenIds`, `canPickExtra`): de oefening van de plek blijft bezet, ook na ruilen. `ForgeWorkout.tsx:697` (`addExtra`) en `:933` (het zoekblad) gebruiken beide. Er komt dus geen tweede plek `erbij:X` en geen dubbele React-key.
   - `src/engine/sessionExtras.ts:486`: twee plekken met dezelfde oefening komen één keer in de vraag.
   - Tests in `sessionExtras.test.ts:141-157`.
2. Stap lichter en Stap zwaarder op een oefening erbij: opgelost. `ForgeWorkout.tsx:603-610` zoekt het voorschrift via `stepTarget(sessionSlots, ...)`, dezelfde lijst als `canStep` (`:808`) en `swap` (`:666`). Test in `sessionExtras.test.ts:159-173`, met de oude fout (zonder de oefeningen erbij) als tegenproef.
3. Gedragstests: opgelost. `oefeningErbij.test.ts` leest geen broncode meer; herladen gaat door JSON en `draftFromStore` en plant via `planWithExtras`, de vraag via `questionAfterSave` (niet bij een mislukt log, niet bij alleen kijken). Forge roept dezelfde functies aan (`ForgeWorkout.tsx:281`, `:400`, `ForgeSheets.tsx:255`).
4. Eerlijke tekst bij `MAX_ADDED_TEMPLATES`: opgelost. `sessionExtras.ts:501-502` onderscheidt 'training' en 'trainingen' (klopt met `canAddExercise`: met een eigen lijst blokkeert alleen het maximum per training), tekst en titel in `:526-534`. Test in `sessionExtras.test.ts:175-188`.
5. Oefening die al in het sjabloon zit: opgelost. `sessionExtras.ts:479` gebruikt dezelfde identiteit als `addedSlotsFor` (`addedExercises.ts:59`, eerst id, dan naam) over `planSlots` = `allSlots` (met de ladderstappen van de sessie); zo'n oefening gaat naar `inPlan`, wordt niet opgeslagen en het blad zegt "hoort al bij deze training" met alleen Begrepen. Test in `sessionExtras.test.ts:189-198`.

## Nieuwe bevindingen

Geen moet, geen zou.

Klein:
- `src/engine/sessionExtras.ts:486`: `!seen.has(e.id) && !!seen.add(e.id)` doet een bijwerking binnen een `filter`. Werkt, maar leest lastig; een gewone lus of een dedup na het filter is helderder.
- `src/engine/sessionExtras.ts:534` met `:531`: bij "Hoort er al bij" staan "Je plan blijft zoals het is." en "Je plan houdt hem." onder elkaar. Dubbel, niet onwaar.

## In orde

- Het plan verandert niet tijdens de training: alleen het concept (`extra`, via `draftExtraField` alleen als er iets is) en na Afronden pas een vraag met Ja als Akkoord. Geen nieuwe opgeslagen vorm, geen migratie.
- Planner en `engine/`-planning niet geraakt; golden A en C bewegen niet (alle tests groen).
- Geen test verwijderd of verzwakt: de diff tegen origin/main haalt geen enkele bestaande testregel weg; de vervangen broncode-als-tekst-tests waren van deze tak zelf en zijn door gedragstests vervangen.
- `removeExtra` haalt de id uit `sessionExtras`, dus na weghalen kan dezelfde oefening weer erbij.
- Alleen tokens, geen `uppercase`, vaste woorden (Begrepen, Sluiten), geen persoonsgegevens.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen (één bestaande waarschuwing in LegFatigueCard.tsx, niet van deze tak).
- `npx vitest run`: 911 bestanden, 13540 tests groen.
- `npm run build`: groen.
- `npm run kaart:vergelijk`: 112 schermen gelijk, geen verschil, geen schendingen.

Niet gecontroleerd: het gedrag in de browser (geen Lookout-doorloop); ruilen en de ladderknop zijn met engine-tests en code gelezen, niet in de app nagespeeld.

OORDEEL: GROEN
