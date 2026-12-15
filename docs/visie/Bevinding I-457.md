# Bevinding I-457: waarom het tempowerk pas negen weken voor de race begint

Datum: 15 december 2026. Alleen onderzoek, niets gebouwd. Nagespeeld met nagemaakte data in een tijdelijke vitest-probe (verwijderd): een nieuwe start met een 10 km op 13 maart 2027, nu 12 weken weg, zonder ladder en zonder hoofddoel, `planRole` ongezet (dat is `secondary`, zie hieronder), 4, 5 en 6 dagen per week.

## Oorzaak [Zeker, uitgelezen uit de planning]

Er is geen tempowerk buiten het wedstrijdblok. `src/engine/raceBlock.ts` doet alles:

- `RACE_BLOCK_WEEKS = 8` en `raceBlocks()` zet `blockStart` op de maandag acht weken voor de wedstrijdweek. De lengte hangt niet af van de afstand, de doeltijd of het aantal weken dat er nog is.
- `templateForRaceBlock()` laat de rustige loop alleen een tempoloop worden binnen dat blok. Daarbuiten geeft hij `tpl_easy_run` terug ("Outside a block a tempo run goes back to an easy run"), dus ook een tempoloop die je er zelf neerzet via het systeem wordt teruggezet.
- De testloop staat op `TEST_WEEKS_BEFORE_RACE = [20, 9, 4]`: week 9 is de testloop, het eerste tempo komt in week 8. Dat is wat de eigenaar als "negen weken" ziet.
- `goalPlanRole()` (`src/engine/goalLabels.ts`) geeft zonder gezette rol `secondary` voor elke hardloopwedstrijd, dus een expliciete `secondary` doet niets anders. Zonder hoofddoel (`mainGoal()` leeg, geen ladder) is er ook geen programmafase die intensiteit zet: het hele plan voor de loopweken komt uit het raceblok. In de weken ervoor blijft over: rustige loop, lange duurloop, en bij vijf of meer dagen de zaterdag heuvels (`saturdayTemplate`).
- Het blok is geschreven voor een race als tussendoel binnen een plan naar een tocht (kop van `raceBlock.ts`). Voor een race die zelf het plan stuurt bestaat geen aanloopdeel.

Probe bij 4 dagen (twee loopjes buiten kracht), week voor week tot de race: weken 12 tot 9 `easy_run` en `long_run`; week 9 `test_run`; weken 8 en 7 `tempo_run`; weken 6 en 5 weer `easy_run`; week 4 `test_run`; weken 2 en 1 `tempo_run`. Bij 5 en 6 dagen komen daar de heuvels (weken 12 tot 10), de `strides_run` en in het blok intervallen bij, maar nog steeds geen tempo voor week 8. Twee van de acht blokweken (6 en 5) hebben bovendien geen tempo, omdat `KEY_BY_BLOCK_WEEK` bij minder dan vier loopjes (`TWO_QUALITY_MIN_RUNS`) één stevige training per week toestaat en die op de zaterdag legt.

Dat het hardlopen naar de achtergrond raakt is dus geen fout in een regel maar het ontbreken van een regel: vier krachtdagen vullen de week, de loopjes zijn wat overblijft, en alleen het blok geeft ze inhoud.

## Minimale fix, als voorstel met Akkoord (nooit stil)

Dit is deel C van `docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd 2026-12-14.md` (I-450), en zou ik als eerste bouwen:

- Is een hardloopwedstrijd met doeltijd het doel dat het plan stuurt (geen hoofddoel met ladder) en liggen er meer dan twee weken tussen vandaag en `blockStart`, dan komt een voorstel op Vandaag: "Tot je wedstrijdblok op ma 11 januari: twee weken drempel, een week heuvels, een lichte week. Je rustige en je lange loop blijven." Eén id per doel en aanleiding (`aanloop:<doel-id>`).
- Akkoord schrijft een register `raceLeadIn` in de instellingen (zoals `calmStart`), dat `applyRaceBlocks` leest. Zonder dat register zet dezelfde functie een tempoloop buiten het blok in elke ronde terug naar een rustige loop en schuiven voorstel en ronde bij elke opening.
- Eén stevige training per week blijft de regel bij drie loopjes of minder. Met twee loopjes (het 4-dagen-profiel hierboven) komt het voorstel niet: de bodem (I-428) of een derde rustige loop levert dan meer op.
- Wil de eigenaar nu al beginnen, dan is het kleinste pad zonder bouw: de eigen keuze Andere soort (I-451, gebouwd, `src/engine/kindChoice.ts`) op de rustige loop, die telt als de stevige training van de week en blijft staan.
- Horizonkey, opschoonstap en instelling "Aanloop naar een wedstrijd" volgens het ontwerp. De doeltijd wordt niet beoordeeld.

## Wat golden A en C raken

- A (tocht als hoofddoel, 10 km tussendoel): beweegt niet. De race stuurt niet, dus geen voorstel en geen register.
- C (alleen een 10 km, 4 dagen, race 13 maart 2027, vandaag 26 oktober): beweegt niet zolang er geen Akkoord in het scenario zit, want zonder register doet `applyRaceBlocks` wat hij deed. Het voorstel zou in C ook niet komen (twee loopjes). De aanloop test je als apart scenario, niet als wijziging van C.
- B, D, E, F, G: geen wedstrijd die stuurt, bewegen niet.

## Wat ik niet kon controleren

- De back-up van de eigenaar zelf; de probe is een nagemaakte start, niet zijn exacte registers (`primePlanningRegisters` was wel aan).
- Of zijn `planRole` expliciet gezet is; uit de code volgt dat `secondary` en ongezet hetzelfde doen.
- De vraag of zone 2 zijn tempo helpt is hier niet beantwoord (apart antwoord uit `docs/onderzoek/`, begin bij `Tempo bij zone 2, stabiele stukken.md`).
