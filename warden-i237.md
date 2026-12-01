OORDEEL: ROOD

Warden, I-237 (oefening erbij in een lopende krachttraining), tak claude/i237-oefening-erbij (ee47422) tegen origin/main. Maatstaf: 2026-12-01-oefening-erbij-in-sessie.md en 2026-11-02-forge-herinrichting.md. Niets aan de code gewijzigd.

## Moet

1. Ruilen van een oefening erbij breekt twee dingen. `src/engine/sessionExtras.ts:113`, `src/components/forge/ForgeWorkout.tsx:704` en `:939`.
   Ruilen houdt de plek `erbij:X` en zet `exerciseId` op Y. Daarna:
   - De vraag na Afronden leest eerst de id uit de plek (`exerciseIdOfSlot(e.slot)`), dus vraagt hij "X vaker?" terwijl je Y deed; Ja zet X in `addedExercises`. Dat is een planwijziging voor een oefening die je niet deed.
   - Het zoekblad kijkt alleen naar `exerciseId`, dus X staat weer in de lijst. Kies je X, dan komt er een tweede plek `erbij:X`: dubbele React-key, `setExercise` en `removeExtra` raken beide, de conceptlijst dedupt naar [X], en de vraag kan "X en X" noemen.
   Advies: in `moreQuestion` eerst `e.exerciseId`; in `addExtra` en voor `inWorkout` ook de id's uit `sessionExtras` (of de plek `extraSlotId(id)`) als bezet tellen. Een test met ruilen erbij.

2. Stap lichter en Stap zwaarder doen niets op een oefening erbij. `src/components/forge/ForgeWorkout.tsx:611` tegen `:815`.
   `canStep` rekent met `sessionSlots` (knop zichtbaar), maar `stepTo` zoekt het voorschrift in `effSlots`; `sessionPrescription` vindt `erbij:` daar niet (alleen het voorvoegsel van een toevoeging telt), dus de tik doet niets. Dat breekt "elke knop heeft een zichtbare uitkomst". Advies: `sessionSlots` in `stepTo`. Raakt alleen een oefening erbij die op een ladder staat.

## Zou

3. `src/components/forge/oefeningErbij.test.ts:19-28` toetst broncode als tekst (`toContain('planWorkout([...slots, ...extraSlots], ctx)')`). Dat zegt niets over gedrag en breekt bij elke opmaakwijziging. Het herladen en de vraag na een gelukt log verdienen een gedragstest. Geen test overgeslagen of verzwakt.

## Klein

4. `src/engine/sessionExtras.ts:139`: is het maximum van 20 sjablonen met toevoegingen bereikt (`MAX_ADDED_TEMPLATES`), dan zegt het blad "Deze training heeft al 3 toevoegingen", wat niet klopt. Zeldzaam.
5. Een oefening uit het sjabloon die door de tijdsgrens wegviel staat niet in de training en kan dus erbij. Ja zet hem in `addedExercises`, maar `addedSlotsFor` filtert hem weg omdat het sjabloon hem al heeft: hij neemt een van de drie plekken in zonder effect. Zeldzaam.

## In orde

- Het plan verandert niet tijdens de training: alleen het concept (`WorkoutDraft.extra`, optioneel, genormaliseerd, hoogstens vier) en het log van vandaag. Geen nieuwe opgeslagen vorm, geen migratie nodig. Planner en `engine/`-planning niet geraakt; golden A en C bewegen niet (alle tests groen).
- Herladen: het concept draagt de lijst en het openen plant hem achter de training (`planWorkout([...slots, ...extraSlots])`); Lichter opnieuw rekenen neemt hem mee.
- Zoeken: familie, dan hoofdspier, dan de rest, steeds op naam; wat er al staat niet (behalve na ruilen, zie 1).
- Vermoeidheid en warming-up via `planStateBefore`; de tijdsgrens rekent bewust niet mee, zoals het besluit zegt.
- Afronden logt via het gewone pad (`toStrengthData` op `exerciseId`), dus sets, gewichten, historie en PR's lopen zoals elke oefening.
- Vraag alleen na een gelukt log en minstens één afgevinkte werkset; Ja via `withAddedExercise` (max drie, geen dubbele), met tijdsgrens van tien seconden en eerlijke uitkomst; Nee en sluiten doen niets; vol: alleen Begrepen. Een Akkoord op een bergspiervoorstel in dezelfde sessie voorkomt een tweede vraag voor dezelfde oefening.
- Weghalen alleen zonder afgevinkte set; afbreken gooit het concept weg en daarmee de extra's. Niet bij alleen kijken of MacroFactor (`readOnly`).
- Knop 44 px, pictogram en één woord, geen `uppercase`, alleen tokens. Geen persoonsgegevens in de diff.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen (één bestaande waarschuwing in LegFatigueCard.tsx, niet van deze tak).
- `npx vitest run`: 911 bestanden, 13532 tests groen.
- `npm run build`: groen.
- `npm run kaart:vergelijk`: 112 schermen gelijk, geen verschil, geen schendingen.

Niet gecontroleerd: het gedrag in de browser (geen Lookout-doorloop), en ruilen en de ladderknop zijn uit de code afgeleid, niet nagespeeld.

OORDEEL: ROOD
