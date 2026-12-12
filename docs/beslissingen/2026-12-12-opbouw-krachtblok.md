# Opbouw van een nieuw Krachtblok

Datum: 2026-12-12
Status: aangenomen

## Besluit

Een nieuw Krachtblok begint bij je echte volume en bouwt per week op naar het volle volume van het blok (I-385). De opbouw is deel van het Akkoord op het blok: in het overzicht kies je Rustig opbouwen (het advies) of Meteen vol. Wat er vastligt:

- Week 1 is per spier de mediaan van de laatste vier weken met krachtlogs (`muscleBudget.ts#currentLevel`), hoogstens het volle volume van de trainingen van het blok. Een spier die je niet trainde begint op 0; Forge geeft dan 1 set per oefening.
- Elke week daarna: hooguit het ingestelde percentage of 1 set erbij (`strengthRamp.ts#rampGrow`, naar beneden afgerond op hele sets), gerekend op wat je de week ervoor echt deed. Het doel zakt nooit onder dat van de week ervoor; een week zonder krachtlog houdt het doel. Nooit boven het volle volume. Zit elke spier vol, dan is de opbouw klaar.
- Het minimum van 4 sets per spier geldt tijdens de opbouw niet, bij Vast en bij Slim.
- Eén rekenregel, twee lezers: het doel per spier gaat door de ene weekdoel-functie (`muscleWeekTargets.ts`, via `forgeSlim.ts#weekAimTargets`), zodat Forge slim en Week per spier hetzelfde getal zien. Forge geeft bij Vast en Slim per oefening het deel van zijn hoofdspier van de werksets (`rampSlot`, minstens 1 set), langs dezelfde weg als de lichte week. Week per spier toont dezelfde sets.
- Boven de training staat "Opbouw, week n." met de knop "Deze week volle volume": die markeert alleen die week (`forgePlan[blok].rampFull`, historie, alleen erbij) en rekent de training opnieuw zolang er niets is afgevinkt.
- Een lichte week of een week van Rustig terug gaat voor: in zo'n week rekent de opbouw niet.
- Instelbaar bij Forge, Rekenmodel: Rustig opbouwen bij een nieuw blok (advies aan; uit is elk blok meteen vol, ook een lopende opbouw stopt) en Hoeveel erbij per week (10, 15 of 20 procent, advies 20).
- De wizard adviseert bij stap 2 het aantal dagen op je echte opkomst (de mediaan van je krachttrainingen per week, zelfde weken), alleen als je minder deed dan je kiest. Het is alleen tekst: het aantal blijft wat je kiest en je doel blijft je doel.

## Reden

Het echte volume van de eigenaar lag ver onder het geplande, en het blok wordt bij Akkoord vastgelegd: week 1 was meteen de eindstand. `currentLevel` en `stepTargets` bestonden al maar draaiden alleen in een schaduwregel (`budgetShadow.ts`). De stap van `stepTargets` (minstens 2 sets, onder het minimum meteen naar 4) is groter dan gevraagd; de opbouw gebruikt daarom een eigen stap van hooguit het percentage of 1 set.

## Alternatieven

- Per week nieuwe trainingen opslaan met oplopende sets: meer gemaakte trainingen per blok, juist wat I-350 en I-393 opruimden. Niet gekozen; de opbouw is een markering op het blok die Forge leest, zoals de lichte week.
- De stap op het geplande volume in plaats van het gedane: dan loopt het doel weg van wat je echt doet. Niet gekozen.
- Een eigen voorstel los van het blok: de eigenaar wilde het deel van het Akkoord op het blok.

## Opgeslagen vorm

`forgePlan[blok].ramp` (`from`, `start`, `full`, `at`) en `forgePlan[blok].rampFull` (maandagen), plus `rampOn` en `rampStep` in het krachtmodel. Alles optioneel en erbij; een oude back-up heeft het niet en blijft precies zoals hij was. `cleanForgePlan` leest het en laat een kapotte opbouw vallen, net als de lichte week van fase 5; daarom geen migratiestap. Bij een Akkoord en bij het samenvoegen van blokken (I-350) komt `rampFull` altijd uit de opslag, nooit uit het concept.

## Bron

Backlog I-385 (eigenaar, 11 december), `docs/onderzoek/Kaart Krachtblok en planner 2026-12-11.md` paragraaf 3, `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` (D2 en D4).

## Vervangt

Niets. Vult `2026-12-07-krachtblok-fase-6-sets-en-geen-gewicht.md` aan (Rustig terug gaat voor de opbouw).

## Terugdraaien

De instelling Rustig opbouwen bij een nieuw blok uit zetten: elk blok is meteen vol. In de code: `rampOn` in `strengthRamp.ts` laten teruggeven dat er geen opbouw is; de opgeslagen velden blijven staan en doen dan niets.
