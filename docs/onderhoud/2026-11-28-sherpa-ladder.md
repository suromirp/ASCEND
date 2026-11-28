# Sherpa ladder en beenindex, bouwmoment 28 november

Branch `claude/bouwmoment-28nov-ladder`, vanaf `claude/bouwmoment-28nov`. Code-punten van I-167 en I-171; wat "niet op een scherm gezien" is, blijft voor Lookout. De eigenaar beantwoordt geen vragen: bij elke keuze het advies.

## I-167 voorstel squat op één been en L-sit

1. Welke training (`src/engine/ladderAddProposal.ts`). De sortering is nu: geplande training eerst, dan voor de squat op één been een zware beendag (`isLegHeavyTemplate`) en voor de L-sit juist geen zware beendag, dan het beenwerk, dan de naam. Keuze: de geplande training blijft voorgaan op de zware beendag, want een stap in een training die je niet meer doet helpt niemand. De regel van 48 uur: er is geen betere bron. De planner (`scheduler.ts`) leest alleen `baseStressProfile` van het sjabloon en krijgt de krachtinstellingen met `addedExercises` niet mee; een toevoeging staat bewust buiten het sjabloon. Daarom gaat de stap eerst naar een zware beendag, die de 48 uur al beschermt; zonder zware beendag komt hij als lichte toevoeging (3 keer 5 per been, eigen gewicht). Vastgelegd in een commentaar bij de sortering. Test: een lichte training met meer beenwerk verliest van een zware beendag, de L-sit gaat niet naar de zware beendag, zonder zware beendag geldt het beenwerk, een geplande training gaat nog steeds voor. Nagegaan dat de test faalt zonder de nieuwe regel.
2. Spieren voor de berg kiest geen ladderoefening. Bleek nodig: `assisted-pistol-squat` heeft de bilspieren als hoofdspier en stond tussen de kandidaten (alleen de sortering hield hem nu weg). De keuze staat nu in `mountainPickFor` in `src/engine/mountainMuscles.ts` en sluit `Exercise.ladder` uit. Test: voor elke bergspier alle kandidaten één voor één uitputten, nooit een ladderstap; en een tekort aan bilspieren geeft een bereik, geen 3 keer 5.
3. Ongedaan maken (`withLadderAddUndone`). Zet geen momentopname meer terug maar haalt alleen de toegevoegde stap weg met `withoutAddedSlot` op het model van nu. Stond de stap er voor Akkoord al, dan doet Ongedaan maken niets. De hook `src/components/ascend/useLadderAddProposal.ts` hoefde alleen een ander commentaar; `before` dient nog om dat geval te zien. Test met een tussentijdse wijziging in dezelfde training en in een andere. Valkuil erbij in `docs/werkbriefjes/doelen.md`.
4. Geen stapvoorstel voor een `plus:`-plek: bewust. `forgeSlotsFor` past `stepSwaps` alleen toe op de plekken van het sjabloon, dus een stap op een toegevoegde plek zou nooit landen; het besluit van 26 november noemt een voorstel dat de id in `addedExercises` vervangt een eigen stap (Open). Alleen commentaar in `src/engine/skillStepProposal.ts`, geen codewijziging.
5. Catalogus (`src/data/exercises.ts`, `src/data/exerciseGuides.ts`). `side-lying-hip-abduction`: de aliassen Clamshell en Clamshells weg. `farmers-carry`: blijft dumbbell; de teksten zeggen nu een dumbbell in elke hand en twee zware dumbbells in plaats van "gewichten", en de alias Suitcase Carry is weg (één gewicht aan één kant, een andere beweging, dezelfde reden als Clamshell). Keuze: de soort laten staan en de tekst erop laten aansluiten, want de oefening wordt zo in Forge gedaan en de gewichtsstappen rekenen met dumbbells. Gevolg: een import uit MacroFactor met de naam Clamshell of Suitcase Carry valt niet meer op deze oefeningen. Test in `src/engine/exerciseMatch.test.ts`.

Bleef liggen: de mint rand van het hoofddoel naast de getinte Akkoord, de uitleg van batch 5, Rustiger instap en Pallof Press en Close Grip Bench op het scherm (Lookout).

## I-171 beenindex

1. `src/engine/legIndexSafety.test.ts`, langdurig eenzijdig. De historie dekt nu alle twaalf rondes (`learnInput` kreeg `allAnswers`; legLearning kijkt zelf 90 dagen terug) en de rondes beginnen zo dat elke ronde genoeg antwoorden heeft: elke ronde moet `klaar` zijn. Verwacht: zwaar 1,15, 1,3, 1,4 (drie Akkoord-rijen, de laatste stap 0,1 tegen de rand), fris 0,85, 0,7, daarna stil, en de eindfactor precies op de rand.
2. `src/storage/migrationsLegIndex.ts`. `at` moet de vorm van `toISOString()` hebben (JJJJ-MM-DDTUU:MM:SS.mmmZ) en een echt moment zijn (`isIsoInstant`); een tijdzone, een tijd zonder milliseconden of een losse datum telt als overgeslagen. Keuze: streng op de vorm van de app, want alleen die sorteert als tekst op tijd en `currentLegFactor` sorteert op tekst. De app schrijft `at` alleen met `new Date().toISOString()`, dus een oude back-up importeert zoals eerst; getest, ook via de hele import.
3. `SettingsRepo.set` (`src/storage/databaseSettings.ts`). Opgelost in plaats van een assert: bevat een patch beide, dan komt wat vooraan uit de ochtendchecks valt bij de `legAnswers` van de patch; rijen van de patch blijven zoals ze zijn. Dat kan geen ochtend verliezen. Net als eerst valt een antwoord ouder dan 180 dagen weg (het bewaarbeleid van `archiveLegAnswers`). Test met een echte wijziging: een import-achtige patch die twee ochtenden laat afvallen.

Bleef liggen: Akkoord, Uit of Standaard dat de planning echt verandert en het voorstelblad geeft, op een scherm (Lookout).

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen, één bestaande waarschuwing in `src/components/LegFatigueCard.tsx` (niet aangeraakt).
- `npx vitest run`: 848 bestanden, 12866 tests, groen.
- `npm run build`: groen.
- `npm run kaart:vergelijk`: 109 schermen gelijk, geen schending van een invariant, twee verschillen die niet uit deze tak komen. `week-voorstel-wacht` mist de rij "Eerste Kerstdag · vr 25 dec, Als vrije dag zetten?": de feestdagen komen van buiten (`storage/publicHolidays.ts`) en die aanroep lukt in deze omgeving niet. `instellingen-vandaag` toont bij Meldingen "Bezig…" in plaats van "Uit": de kaart las de rij terwijl de stand nog werd opgehaald. Deze tak raakt Week, feestdagen en Meldingen niet; de kaart is daarom niet bijgewerkt.

## Niet gecontroleerd

- Niets op een scherm; geen screenshot. De woorden van het ladder-voorstel veranderen niet, alleen de training die het noemt kan bij een eigen programma een andere zijn.
- Geen echte back-up nagespeeld voor het strengere `at`.
