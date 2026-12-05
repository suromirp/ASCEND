# Krachtblok-wizard fase 1: waar de invulling van het ontwerp afwijkt

Datum: 2026-12-05
Status: aangenomen, door de coördinator

## Besluit

Fase 1 van de Krachtblok-wizard (`src/engine/focusPlan.ts`, `aimBudget.ts`, `forgeSlim.ts`) volgt het ontwerp op de punten hieronder niet letterlijk. Elke afwijking is bewust, staat in code en test, en is terug te draaien.

- Kuit, bodem 3: regel R5 (een kleine groep op Onderhouden of op de bodem komt met halve sets erbij op minstens 4) geldt niet voor de kuit. Die krijgt van geen grote oefening iets erbij en blijft op zijn bodem van 3. Hoger maken breekt voorbeeld 1 uit 3.7 (3 keer 60 minuten, borst op Meer): dat blijft 47 van 48 en zou 48 van 48 worden. Terug te draaien met `FLOOR.kuit` op 4 en voorbeeld 1 aan te passen.
- Schouders op Onderhouden is 4 in plaats van 3. De schouders opzij krijgen van geen grote oefening iets erbij, dus R5 eist 4 op de spier zelf.
- Romp met halve sets: pallof press en plank gaan op 4 sets bij doel 2, ongeveer 8 minuten per week.
- Armen op 6 bij de berg met niveaus. Fase 2 (van niveaus naar de week) bevestigt hoogstens 2 sets verschil met 3.7; meer verschil betekent dat de waarde fout is en wordt gemeld.
- Kleine groepen bij Maximale kracht en Algemene fitheid gebruiken de waarden van Spiermassa (kuit 4, schouders opzij 6 bij kracht). Dat is een merkbare daling ten opzichte van de oude doelen; wie daar last van heeft ziet het bij Week per spier.
- Een vast aantal plekken heeft geen grens: de grens van hoogstens een minder dan je trainingen geldt alleen voor Automatisch. Een vast aantal negeert ook Minder nadruk bij veel lopen.
- Benen sparen bij veel lopen weigert alleen Meer voor benen en bil; de beenregel bij drie of meer zware loopdagen blijft apart gelden.
- Is de vorm van de week onbekend, dan rekent `blockShape` met 3 keer 60 minuten.
- De vijf nieuwe Rekenmodel-instellingen (Plekken voor nadruk, Sets per training, Benen sparen bij veel lopen, Minder nadruk bij veel lopen, Herhalingen volgen je doel) doen op main nog niets en zijn verborgen tot fase 3: `PHASE3_SETTINGS_SHOWN` in `src/engine/settingsDefs/parts.ts` staat op false. Definities, waarden en opslag blijven; op true komen ze terug.

## Reden

De afwijkingen houden de vier voorbeelden uit 3.7 en de test van E1.6 kloppend, en laten niets staan dat de gebruiker nog niet kan veranderen. De verborgen instellingen voorkomen een knop die niets doet.

## Alternatieven

Kuit op 4 zetten (voorbeeld 1 wordt 48 van 48 en laat geen ruimte meer over). De vijf instellingen laten staan zonder werking (een knop die niets doet, tegen de regel dat elke instelling iets doet).

## Bron

`docs/beslissingen/2026-12-05-krachtblok-wizard.md`, het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (3.4, 3.7, R5) en de review van Warden en Lookout op fase 1.

Open voor vóór fase 3:

- Eén bron voor de week-invoer van `aimTargets`: `useMuscleWeek.ts` (rond regel 104) mist `legHeavyDays` en `phaseId`, en `blockShape` vult `phaseId` nooit.
- `blockShape` moet `strategy.minutesPerSession` laten voorgaan.

Beide staan als valkuil in `docs/werkbriefjes/forge.md`.

## Vervangt

Niets. Vult het besluit `2026-12-05-krachtblok-wizard.md` aan.

## Terugdraaien

Per punt: de waarde in `focusPlan.ts` of `aimBudget.ts` terugzetten en de bijbehorende test aanpassen. De instellingen laat je terugkomen met `PHASE3_SETTINGS_SHOWN = true` (en dan wordt de foto `instellingen-foto.json` met `vitest -u` bijgewerkt).
