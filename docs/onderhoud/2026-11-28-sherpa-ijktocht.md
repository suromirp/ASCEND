# Sherpa ijktocht en feestdagen, 28 november

Bouwmoment 28 november, tak `claude/bouwmoment-28nov-ijktocht` vanaf `claude/bouwmoment-28nov`. De eigenaar beantwoordde geen vragen: overal is het advies gekozen.

## I-170 IJktocht

1. Ongeplande ijktocht van het horloge. Gekozen regel: een ijktocht telt alleen op het sjabloon IJktocht (gelogd, gekoppeld aan een geplande ijktocht van dezelfde dag, of bij Andere training zelf als IJktocht opgeslagen). Een losse tocht op Wandeling of Bergtocht telt nooit en houdt het voorstel niet tegen; de uitleg van het voorstel zegt nu hoe je hem wel laat tellen. Vastgelegd in `docs/beslissingen/2026-11-28-ijktocht-telt-alleen-aangewezen.md`. Waarom niet "het voorstel stilhouden bij een lijkende tocht": bij iemand die vaak een uur wandelt komt de meting dan nooit meer.
2. Koppelen aan een ijktocht (rol `calibration`) alleen op de dag zelf, bij de import en bij Andere training (`src/engine/activityImport.ts#candidatePlanned`) en ook bij koppelen achteraf (`src/engine/missedTraining.ts#linkCandidates`, venster van twee dagen). Die tweede plek viel niet letterlijk onder het punt, maar had dezelfde fout.
3. Voorbehoud kort tegen volledig in `calibrationView`: de variant beslist, bij een tocht van het horloge (variant `custom`) de duur, grens 52,5 minuten.
4. Klimtempo over de hele tocht: `readCalibration` geeft bij `geheel` nu `time` (beweging of totaal) en `perTotal`; de vergelijking gebruikt de tijd in beweging alleen als beide die hebben, anders allebei de duur met pauzes, met de zin "Allebei over de hele tijd, met pauzes."
5. Zichtbaarheid: nieuwe voorwaarde `B.goalTrekOrMountain` (hoofddoel, tocht, of `RowContext.mountain` uit `descentClockContext('advies', ...)`), voor IJktocht en Afdaalklok samen. Geen rij verdwijnt; bij een bergdoel dat geen hoofddoel is staan ze er nu ook.

Niet gedaan (Lookout): hartslag en benen met echte waarden en het temperatuurvoorbehoud op een scherm.

## I-168 Feestdagen en Forge

1. `failure` niet meer in de meta-opslag: niets las hem. De mislukking staat in de uitkomst van de poging. Een oud veld wordt niet gelezen en valt bij de volgende keer schrijven weg. Geen migratiestap nodig: de sleutel staat niet in de back-up.
2. De opslag haalt de feestdagen via de adapter (`makePublicHolidaysAdapter`, `publicHolidaysAdapter`, of `adapter` in de opties).
3. Nieuwe render-test in `src/components/forge/forgeRest.render.test.ts`: een oud concept met `column` (beide waarden) via JSON, `draftFromStore` (uit `ForgeWorkout.tsx` naar `forgeDraft.ts` gehaald) en `resumeDraft`; afgevinkte en getypte sets blijven staan.
4. Regel in `docs/werkbriefjes/planning.md`, Testen: wie een rij in een kaartscherm zet, commit de bijgewerkte app-kaart in dezelfde commit.

Niet gedaan (Lookout): de kolom Vorige keer gevuld en met lange waarden op 360 px, terug van Uitleg naar Ruilen.

## Bestanden

- `src/engine/ijktocht.ts`, `src/engine/activityImport.ts`, `src/engine/missedTraining.ts`
- `src/engine/settingsDefs/parts.ts`, `src/engine/settingsDefs/doel.ts`, `src/engine/settingsDefs/types.ts`, `src/engine/settingsSummary.ts`, `src/components/settings/useSettingsFacts.ts`
- `src/storage/publicHolidays.ts`, `src/integrations/publicHolidays.ts`
- `src/components/forge/forgeDraft.ts`, `src/components/forge/ForgeWorkout.tsx`
- Tests: `src/engine/ijktochtImport.test.ts` (nieuw), `src/engine/ijktocht.test.ts`, `src/storage/publicHolidays.test.ts`, `src/components/forge/forgeRest.render.test.ts`
- Foto: `src/engine/__snapshots__/instellingen-foto.json`, alleen de reden van IJktocht en Afdaalklok ("Zichtbaar zodra je een hoofddoel, bergdoel of tocht hebt").
- Docs: besluit hierboven, `docs/kennisindex/bronnen.json` en de gemaakte index, `docs/werkbriefjes/planning.md`, `docs/werkbriefjes/koppelingen-en-data.md`, `.claude/kosten/logboek.md`.

## Valkuilen erbij (in het briefje planning)

- Een meting (rol `calibration`) koppel je alleen op zijn eigen dag; elke nieuwe plek die koppelt krijgt dezelfde uitzondering.
- Een getal per uur vergelijk je gelijk met gelijk: tijd in beweging nooit tegen de duur met pauzes.
- Een instelling staat er zodra haar voorstel kan komen: de zichtbaarheid leest dezelfde vraag als het advies.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen, één bestaande waarschuwing in `src/components/LegFatigueCard.tsx` (niet aangeraakt).
- `npx vitest run`: 849 bestanden, 12876 tests groen. In de eerste volle ronde viel `leavePlanAround.test.ts` (snelheidstest) om door de belasting; los opnieuw groen, in de tweede volle ronde ook. De instellingenfoto is bijgewerkt: alleen de reden van IJktocht en Afdaalklok.
- `npm run build`: groen.
- `npm run kaart:vergelijk`: 111 schermen gelijk, geen verschil, geen schendingen.
- `npm run kennisindex:vergelijk`: geen verschil.
- Golden scenario's A en C onaangeroerd (`src/storage/planGolden.test.ts` groen).

Niet gecontroleerd: niets op een scherm (dat doet Lookout); de nieuwe zin in de uitleg van het voorstel en de twee nieuwe regels in het blad IJktocht in Je stand zijn alleen in tests gezien.
