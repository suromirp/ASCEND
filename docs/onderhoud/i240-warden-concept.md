# Warden: review concept I-240 Forge zonder vast schema

Warden Forge, 1 december 2026. Getoetst: `docs/visie/Forge zonder vast schema.md` en `docs/beslissingen/2026-12-01-forge-zonder-vast-schema.md` op tak `claude/i240-concept` (commit 3806c58), tegen de code op die tak. Gelezen, niet gedraaid, behalve `npm run kennisindex:vergelijk` (groen: "Geen verschil met docs/kennisindex/."). Geen gedachtestreepjes in beide documenten.

Eindoordeel vooraf: **eerst herzien.** Het idee in drie lagen is goed en de regels over Akkoord, determinisme en MacroFactor kloppen. Maar het concept kent een groot deel van de code niet die al over krachtblokken en indelingen gaat, en de naad die het voor regel 1 kiest is te smal. Stap 1 kan pas nadat punt M5 is opgelost; stap 3 pas na M1 tot en met M4.

## Moet (blokkerend)

**M1. Er bestaat al een krachtblok met een indeling, en het concept noemt het niet.** `src/models/strengthProgram.ts:24` (`StrengthProgramStrategy`) heeft `splitType` ('upper_lower', 'full_body', 'push_pull_legs'), `sessionsPerWeek`, `plannedBlockWeeks`, `sessionTemplateIds`, `musclePriorities` en `muscleMaintenance`. Elke bestaande gebruiker heeft er een (`src/engine/goalMigration.ts:125-137`, met de drie vaste id's). De planner zet krachtsessies uit `strategy.sessionTemplateIds` (`src/engine/strengthScheduling.ts:50`), de evaluatie loopt via `computeStrengthReviewTriggers` (`src/engine/strengthProgram.ts:58`, `src/state/strengthAndReplan.ts:311`) en de gebruiker ziet het als "Krachtblok starten", "Volgend blok bekijken" en "Huidig blok herhalen" op Ascend (`src/components/StrengthProgramCard.tsx:84-127`, `src/pages/Ascend.tsx:508`). Het concept zet daar een tweede indeling (`forgeLayouts`, `strengthSlotsFor`) en een tweede blok (`forgePlan`) naast. Dan zijn er twee bronnen voor welke krachtdagen er in de week staan en twee dingen die "blok" heten, met verschillende lengtes. Voorstel: de indeling wordt een uitbreiding van `StrengthProgramStrategy` (die heeft de velden al), `strengthSlotsFor` leest `activeStrengthStrategy`, en `forgePlan` bewaart alleen de bezetting (oefening per patroonslot) met een verwijzing naar de strategie. Het concept moet zeggen wat er met de bestaande kaart en de wizard (`src/components/StrengthProgramWizard.tsx`) gebeurt.

**M2. De naad voor regel 1 is te smal: `withProgramExercises` moet mee.** Concept regel 460: "`forgeSlots.ts#baseSlotsFor` krijgt één bron ervoor". Maar de lijst `templates` die de hele app leest wordt al in `src/state/AppDataProvider.tsx:125-127` overschreven met `withProgramExercises(storedTemplates, strengthProgram, todayISO())`. Wie niet via `forgeSlotsFor` leest, krijgt dan het sjabloon in plaats van het blok: `src/engine/sessionBrief.ts:151` (aantal oefeningen in de Briefing), `src/engine/shorterToday.ts:51` (Korter vandaag), `src/engine/substitutions.ts:18-21` (korte en minimale variant), `src/engine/sportKind.ts:36`, `src/engine/macrofactorSets.ts:36` (koppelt sets uit MacroFactor aan plek-id's van het sjabloon), `src/engine/strengthHistory.ts:411` en `src/components/useExerciseArtPrefetch.ts:18`. Forge zou dan andere oefeningen tonen dan de Briefing en Korter vandaag. Voorstel: één functie die voor een sjabloon en een datum de plekken geeft (blok, dan programma, dan sjabloon), gebruikt door zowel `baseSlotsFor` als `withProgramExercises`, met een test dat beide voor dezelfde invoer hetzelfde geven. Let op: `withProgramExercises` rekent met één datum (vandaag) voor alle sessies; bij een blok dat volgende maandag begint toont de week van volgende week dan het oude blok. Dat moet het concept benoemen of oplossen.

**M3. Nieuwe sjablonen in de ingebouwde lijst raken gebruikers zonder blok.** Stap 3 voegt elf sjablonen toe aan de ingebouwde set. `ensureDefaultTemplates` (`src/storage/databaseSeed.ts:157-161`, een verplichte opstartstap, `src/engine/bootWatch.ts:86`) schrijft die bij de volgende start in elke database. Daarna lezen ze mee in elke lijst over `templates`, ook zonder blok:
- `src/engine/mountainMuscles.ts:257-260` kiest als doel voor Spieren voor de berg het krachtsjabloon met het meeste beenwerk uit alle krachtsjablonen, ongeacht of het in je week staat. Een `tpl_full_a` met meer beenoefeningen kan dan winnen en het voorstel zet een oefening in een training die je nooit doet. (Dit risico bestaat nu al met `tpl_lower_b`; het concept maakt het groter.)
- `src/engine/adHocGroups.ts:44` (losse training loggen), `src/engine/activityImport.ts:158` (een ingelezen krachtactiviteit aan een sjabloon koppelen), `src/engine/macrofactorNames.ts:93`, `src/engine/macrofactorContent.ts:155` en `src/components/settings/groups/ForgeSheets.tsx:79` krijgen allemaal elf keuzes meer.

Voorstel: maak de dagslots van een indeling afgeleide sjablonen zoals `src/engine/sportTemplate.ts` dat doet voor sporten die meetellen ("wordt nooit opgeslagen en staat alleen in de lijst zolang de sport meetelt"). Zonder blok bestaan ze dan niet; met blok staan ze er alleen voor die gebruiker. Dat lost ook M4 op.

**M4. `tpl_own_1` tot `tpl_own_5` breken regel 2 en worden bij elke start teruggezet.** Op scherm C kiest de gebruiker per eigen dag de beenbelasting (zwaar, licht, geen). Staat die op een vast id `tpl_own_n` in de ingebouwde lijst, dan zet `ensureDefaultTemplates` hem bij de volgende start terug naar de definitie (`databaseSeed.ts:159`), en `syncTemplateAndScheduleDefinitions` (`databaseSeed.ts:171-172`) doet hetzelfde bij een nieuwe inhoudsversie. En een tweede eigen indeling geeft hetzelfde id een andere lading, precies wat regel 2 verbiedt. Voorstel: eigen dagslots krijgen een id dat de lading draagt of per blok uniek is (bijvoorbeeld `fd_<blok>_<n>`), en zijn afgeleid zoals in M3. Het concept zegt zelf (regel 576) dat dit niet nagelopen is; het is nu nagelopen en het klopt niet.

**M5. Stap 1 laat de figuur en de telling uit elkaar lopen.** `src/engine/muscleMap.ts` bestaat al: het tekent het spierkaartje uit `primary` en `secondary` (`muscleMarks`, gebruikt door `MuscleFigure.tsx`, `ExerciseArtSheet.tsx`, `ExerciseArtButton.tsx`). Het concept wil daar `weightsOf` bij en een nieuw `src/data/muscleMap.ts` met eigen gewichten, terwijl `primary` en `secondary` in `src/data/exercises.ts` blijven. De bijlagen verlagen hoofdspieren (deadlift: hamstrings 1 naar 0,5; pullover: lats 1 naar 0,5; scapular pull-up: lats 1 naar 0,25). Dan licht op scherm F de hamstring op als hoofdspier terwijl de regel eronder "telt als halve set" zegt. Ook `src/engine/forgeCrossFatigue.ts:55-59` en `src/engine/forgeWorkout.ts` (doneBefore, swapOptions) rekenen verder met 1 en 0,5 uit `primary` en `secondary`. Voorstel: één bron. Of de gewichten vervangen `primary` en `secondary` (en die worden afgeleid: 1 is hoofdspier, de rest helper), of er komt een test die zegt dat gewicht 1 precies `primary` is. Kies ook een andere bestandsnaam voor het gewichtenrecord; twee `muscleMap.ts` in `data/` en `engine/` met een ander onderwerp is een valkuil.

**M6. Een overgang van sjabloon naar blok laat aangenomen voorstellen stil vallen.** Ladderstappen (`StrengthSettings.stepSwaps`) gelden per sjabloon-id per plek-id (`ex1`, `ex8`) en "alleen zolang de plek in het sjabloon nog `from` is" (`src/engine/stepSwaps.ts:1-10`). Het blok krijgt plek-id's `fp-<sjabloon>-<patroonslot>` (concept regel 458). Bij het eerste blok vervallen dus alle stappen die de gebruiker na Akkoord koos; toevoegingen (`addedExercises`, per sjabloon-id) blijven alleen als het sjabloon-id gelijk blijft. Dat is een inhoudelijke wijziging zonder dat het voorstel hem noemt. Voorstel: de generator neemt een stap (`to`) en een toevoeging mee als vastgezette oefening in het eerste blok, en het voorstel D noemt ze ("Je ladderstap Pistol squat blijft staan"). Test: na Akkoord op het eerste blok geeft `forgeSlotsFor` dezelfde oefeningen voor elke plek met een stap.

**M7. De test "geen code herkent een krachttraining aan een id" faalt op de code van vandaag.** Concept regel 468. Id-herkenning staat nu in `src/engine/stressProfile.ts:22` (terugval voor beenzwaar), `src/engine/coach.ts:104` (`case 'tpl_lower_a'`: "Zware beendag"), `src/data/templateRoles.ts:16,22` (`before_race_out` en `strength` als lijsten van id's) en `src/engine/weekShape.ts:64-71`. Een `tpl_full_a` (benen zwaar) zonder rol `before_race_out` valt stil buiten de regel voor de dagen voor een wedstrijd; zonder rol `strength` ziet `mountainMuscles` hem niet. Voorstel: de test wordt "elk dagslot heeft een `baseStressProfile` en zijn rollen in het veld `roles`, en een beenzware dag heeft `before_race_out`", plus een lijst van de vier bestaande plekken die stap 3 aanpast of bewust laat staan.

## Zou (belangrijk, niet blokkerend)

**Z1. De golden bewijst minder dan het concept zegt.** `src/storage/__snapshots__/planGolden.test.ts.snap` bevat datum, sjabloon-id, status en minuten, geen enkele oefening. "planGolden beweegt niet" bewijst dus niets over de inhoud van Forge, en ook niets over stap 1. Voeg in stap 3 een golden toe met `forgeSlotsFor` voor elk krachtsjabloon in scenario A en D, zonder blok. Dat is de echte toets voor regel 1.

**Z2. Golden B is ook een nieuwe gebruiker met kracht aan.** Stap 6 noemt alleen C. `firstPlan.ts` raakt B en C. Zet beide in de tekst.

**Z3. Stap 9 zegt "nieuw golden scenario F", de inleiding zegt "geen enkele stap zegt dat" de snapshot beweegt.** Een nieuw scenario verandert het snapshotbestand. Schrijf: A tot en met E blijven gelijk; F komt erbij in stap 9.

**Z4. Het ingelezen programma is niet meer in te lezen.** Nagelopen: `ProgramProposalSheet` wordt nergens geïmporteerd en geen code schrijft `strengthModel.program` (alleen `buildStoredProgram` in `ProgramProposal.tsx:58`). Een opgeslagen programma komt alleen nog uit oude opslag of een oude back-up, en werkt dan via `withProgramExercises` en `baseSlotsFor`. Stap 9 bouwt dus een omzetting voor een pad dat dood is. Bovendien heeft een programma een cyclus per week (`day.cycles[cycle]`, `macrofactorProgram.ts:294-300`); een blok met één oefening per patroonslot kan dat niet dragen, dus de omzetting verandert de inhoud. Voorstel: vraag 4 aan de eigenaar wordt "laten uitlopen (lezen zolang het er is, niets omzetten) of weghalen"; geen omzetting naar een blok. Dat past ook beter bij het besluit van 25 oktober, regel 14: het workoutdeel moet in één keer weg kunnen "zonder dat de engine of de schermen van Forge ervan afhangen". Een bron "eigen programma" in `forgePlan` met een omzetting uit `macrofactorProgram.ts` maakt Forge er juist van afhankelijk.

**Z5. Stap 1 verandert gedrag voor wie niets kiest, verder dan het concept zegt.** De melding Spieren voor de berg (drempel 4 sets voor kuit, tibialis, bil) gaat vaker af als helpers van 0,5 naar 0,25 gaan. Ook de tekst in die melding klopt dan niet meer: "Helpt de spier alleen mee, dan half." (`src/engine/mountainMuscles.ts:356`). En `src/data/exercises.ts:12` en `src/data/goalKinds.ts:713` beschrijven de oude telling. Neem die drie teksten mee in stap 1, en zet in de tests een vaste week waarin te zien is welke melding voor en na de omzetting komt.

**Z6. Het bericht van stap 1 verwijst naar cijfers die je nog niet kunt zien.** "Je weekcijfers wel" verschijnt in stap 1, het blad met weekcijfers komt in stap 2. Bundel 1 en 2 in één bouwmoment, of laat het bericht met stap 2 komen.

**Z7. De bijlagen zijn geen tabel om over te tikken.** Ze geven "0,5 tot 1 (voorstel 0,5 met een opmerking)", "0,25 of 0", "niet meetellen voor rug-volume" en "skill als etiket" (spierkaart trekken en armen, regels 77, 86, 95, 106), en ze tellen samen ongeveer 150 kopjes voor 161 oefeningen. Elke twijfel is een inhoudelijke keuze. Stap 1 moet eerst een lijst van open keuzes opleveren die de coördinator beslist; pas dan kan Sherpa op sonnet overtikken. Het concept laat dat aan de bouwer.

**Z8. "Een lijst blokken die alleen groeit" botst met Vastzetten, Houden en Deze niet meer.** Die veranderen een lopend blok. Dat mag (het is planning, geen historie), maar schrijf dan niet "niets wordt herschreven". Zeg welke velden van een lopend blok mogen veranderen, en houd de redencode van de oorspronkelijke keuze. `forgePlan` in `AppSettings` groeit ook onbegrensd; zet er een grens of een samenvatting voor oude blokken bij.

**Z9. Plafond per sessie: 10 of 11.** Regel 8 en deel 5 zeggen hoogstens 10 sets per spier per sessie; scherm C meldt pas "Meer dan 11 sets voor borst op dinsdag". Kies één getal en één instelling. Het getal 11 komt uit de preprint van Remmert 2025; zie hieronder.

**Z10. Stap 3 is te groot voor één Sherpa.** Hij bevat de catalogus, elf sjablonen, opslag en migratie, `strengthSlotsFor` door vier modules, rollen en de seed. Na M1 tot en met M4 splits ik hem in 3a (opslag van de bezetting, migratie, de ene naad uit M2, de inhoudsgolden uit Z1; geen nieuwe sjablonen) en 3b (indelingen als afgeleide sjablonen, rollen, `strengthSlotsFor` via de strategie).

**Z11. Een nieuwe dagslot heeft ook tekstdata nodig.** `src/data/trainingGuide.ts`, `sessionStyle.ts` en `workoutStructure.ts` zijn per sjabloon-id gevuld (`tpl_lower_b` staat er in alle drie). Zeg in stap 3 wat een afgeleid dagslot daar krijgt, anders valt de Briefing terug op niets.

## Mag (klein)

- Regel 576 en deel 7 ("niet nagelopen") kunnen weg na deze review; vervang ze door de uitkomst van Z4 en M4.
- `src/engine/sports.ts#parseWeekShape` laat alleen `WEEK_SHAPE_TEMPLATE_IDS` door en houdt per sjabloon-id één dag. Een indeling met twee keer hetzelfde slot in de week past daar niet in; dat is goed zolang elke dag een eigen id heeft, maar zet het als Nooit in het werkbriefje Planning.
- `mergeDraft` (`src/engine/forgeInput.ts:481`) is deterministisch en sleutelt op plek-id. Een concept dat openstaat op het moment van Akkoord op een blok krijgt andere plek-id's: aangeraakte oefeningen blijven als "gone", de nieuwe komen erbij. Geen fout, wel een test waard in stap 6: Akkoord op een blok terwijl een training openstaat.
- Stap 8 laat de keuze tussen `mountainMuscles.ts` opheffen of laten staan aan bouwer en Warden. Liever vooraf beslissen in het concept: het is gedrag voor de gebruiker.
- Deel 6: "Lichte helpers meetellen: aan (een kwart set)". Een instelling die de telling verandert, verandert ook de weekwoorden achteraf. Eén zin daarover in de uitleg.

## Bekende fouten in bestaande documenten

- Remmert-preprint bij Pelland: het concept noemt geen bron bij het plafond per sessie en neemt de fout dus niet over. Het getal 11 op scherm C komt wel uit die preprint (een [Gok] zonder peer review); de uitleg in de app mag het niet aan Pelland toeschrijven. De fout in `docs/onderzoek/Kracht loggen en progressie.md` staat er nog; die hoort in de Inbox.
- Bickel (39 tegenover 70 deelnemers): het concept noemt Bickel niet. Geen overname.
- Bosquet in `src/engine/strengthModel.ts:55`: het concept raakt `strengthModel.ts` niet en noemt de vierwekengrens niet. Geen overname. De afbouw in deel 5 (40 tot 60 procent, 14 dagen) volgt Bosquet 2007 zoals het onderzoek het noemt; dat klopt.
- Die drie correcties staan alleen in de onderzoeksdocumenten van 1 december. Voorstel: één Inbox-regel voor het herstel van `Kracht loggen en progressie.md` en het commentaar in `strengthModel.ts`, los van I-240.

## CLAUDE.md-regels

- Deterministisch zonder AI: in orde. Vaste volgorde bij gelijke stand, geen toeval, eigenschapstests in stap 5.
- Inhoudelijke planwijziging alleen als voorstel: in orde voor indeling, blok, wissel en fase. Niet in orde bij M6 (ladderstappen vallen stil) en bij Z5 (de telling verandert de meldingen, al gaat de melding zelf wel via Akkoord).
- Historie append-only: logs worden nergens herschreven; in orde. Zie Z8 voor de woordkeuze over blokken.
- Migratie bij een nieuwe opgeslagen vorm: genoemd in stap 3 en 4. Na M1 is het een uitbreiding van `StrengthProgramStrategy` en die heeft een eigen store; de migratie moet dan daar, niet alleen in `migrationsSettings.ts`.
- Alles instelbaar met advies: in orde, deel 6 is volledig.
- MacroFactor-besluit van 25 oktober: de regel "geen gegevens of rekenregels" klopt. De omzetting in stap 9 botst met regel 14 van dat besluit; zie Z4.
- Ontwerp: één mint per scherm, bestaande onderdelen, zinsletters, vaste woorden: in orde in de schetsen. Ijsblauw voor "hier ben je in het blok" is status en mag.

## Per bouwstap

1. **De spierkaart als data.** Herzien. Eerst M5 (één bron voor figuur en telling) en Z7 (lijst van open keuzes). Tests zijn goed gekozen, maar voeg Z1 en de meldingtest uit Z5 toe. Klein genoeg als het overtikken pas na de keuzes komt.
2. **Je spieren deze week.** Goed, alleen lezen. Bundelen met 1 (Z6). Tests en grootte in orde.
3. **Indelingen en dagslots.** Herzien. M1, M2, M3, M4, M7 en Z10, Z11. Na herziening twee stappen. De invariant "zonder blok verandert niets" moet ook op `withProgramExercises` en op de inhoudsgolden staan.
4. **Wat staat er en Deze niet.** Goed en los te bouwen; kan zelfs voor stap 3. De migratie is klein. Test erbij: een sportschoolprofiel uit een oude back-up heeft na de migratie alles aan.
5. **De generator.** Goed. Puur, niet aangesloten, sterke eigenschapstests. Voeg toe: ladderstappen en toevoegingen komen als vastgezet mee (M6).
6. **Kiezen en Akkoord.** Herzien na M1: de bestaande kaart Krachtblok en de wizard moeten hier op of af. Golden B en C (Z2). Test met een openstaande training (Mag).
7. **Waarom deze en de dag.** Goed. De test "na een dagvoorstel is `forgePlan` byte voor byte gelijk" is precies goed.
8. **Wisselen als voorstel.** Goed, mits het concept vooraf beslist over `mountainMuscles.ts` (Mag) en de koppeling met `computeStrengthReviewTriggers` na M1 opnieuw beschrijft: die triggers horen nu bij de strategie.
9. **Fase en eigen programma.** Herzien. Het fasedeel is goed. Het programmadeel vervalt of wordt "laten uitlopen" (Z4). Scenario F als bewuste nieuwe golden (Z3).
10. **Eigen indeling.** Herzien na M4: eigen dagslots met een id per blok, afgeleid. De toets en "Forge vult aan" zijn goed.

Volgorde: los te squashen, ja, met twee aanpassingen: 1 en 2 samen, 4 mag voor 3. Elke stap noemt zijn tests; alleen stap 1 en 3 noemen een golden die niets over de inhoud zegt (Z1).

## Verslag

- Gelezen: concept, besluitvoorstel, de bijlagen over de spierkaart (steekproef), de correcties in het diepteonderzoek, en de code rond `forgeSlots`, `AppDataProvider`, `databaseSeed`, `macrofactorProgram`, `muscleVolume`, `muscleMap`, `mountainMuscles`, `stepSwaps`, `forgeInput#mergeDraft`, `sports#parseWeekShape`, `stressProfile`, `templateRoles`, `strengthProgram` en `strengthScheduling`.
- Gedraaid: `npm run kennisindex:vergelijk`, groen. Niet gedraaid: tsc, lint, vitest, build en `kaart:vergelijk`; deze tak verandert alleen documenten.
- Niet gecontroleerd: of `weeklyPrescriptionEngine` en `strengthAndReplan` bij een tweede bron voor krachtdagen nog iets anders breken dan M1 noemt; de UI-schetsen op een telefoon.
- Nieuwe valkuil voor het werkbriefje Forge: "Een krachtblok en zijn indeling hebben één bron, `StrengthProgramStrategy`. Wie oefeningen per sjabloon leest, leest ze via één functie die ook `withProgramExercises` gebruikt."

Eindoordeel: **eerst herzien.** Zeven Moet-punten, waarvan M1 (het bestaande krachtblok) en M2 (de smalle naad) de richting van stap 3 veranderen. Na herziening is stap 1 klein en veilig te bouwen.
