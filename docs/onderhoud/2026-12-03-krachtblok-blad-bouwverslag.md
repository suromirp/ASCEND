# Krachtblok, stap 1 tot en met 3: bouwverslag (I-309)

Sherpa, 3 december 2026. Besluit: `docs/beslissingen/2026-12-03-krachtblok-een-plek.md`. Bouwvolgorde: `docs/ontwerp/Kracht in de app inventaris 2026-12-03.md`, paragraaf 4. Branch `claude/krachtblok-blad`.

## Wat er al stond

`git log origin/main --grep "I-309"` gaf alleen het besluit, de inventaris en de backlogregel. Geen van de stappen 1 tot en met 3 was gebouwd. Forge slim stap 4 (ronde 9b) is live: `forgeMode`, `strengthAim` en `forgePlan[strategyId].focus` bestonden al in de opslag.

## Gebouwd

- Stap 1: `src/engine/strengthBlock.ts` met `strengthBlockView` (leesmodel: dagen, trainingen, doel, focus, modus, week n van m, voorbij sinds, feitregel) en `blockWithDays` (de vorm van het blok na het kiezen van dagen). Test: `src/engine/strengthBlock.test.ts`.
- Stap 2: `src/components/forge/KrachtblokSheet.tsx`, het ene blad. Dagen en focus tonen eerst het gevolg met Liever niet links en Akkoord rechts; Doel en Slim of vast gelden meteen. Ingangen: `KrachtblokEntry.tsx` op Forge, de rij Krachtblok in `settings/groups/ForgeGroup.tsx`. De titel Inkorten is Slim of vast geworden (`settingsDefs/forge.ts`, `settingsDefs/uitleg/forge.ts`, `ForgeGroup.tsx`).
- Stap 3: de rij op Ascend heet Kracht en zegt de feitregel; hij opent hetzelfde blad. `strengthBlockRowLine` kreeg de feitregel als vierde argument. Invariant herschreven (rij Kracht, kracht uit en zonder blok) en een nieuwe: de feitregel op Ascend is gelijk aan die in het blad en in Instellingen.
- Weg: `StrengthProgramCard.tsx` en `StrengthProgramWizard.tsx`, omdat niets er nog naar wijst. Hun "Nu al toepassen" voor deze en volgende week zit nu in het blad (stap Applied).

## Eigen keuzes buiten de opdracht

- De rij op Ascend heet Kracht (zoals de inventaris zegt), het blad Krachtblok.
- Zonder blok zegt de rij "Nog geen krachtblok" en het blad "Kies je dagen". Een nieuw blok loopt 8 weken (`BLOCK_WEEKS`), de indeling (`splitType`) wordt niet meer gevraagd; een nieuw blok krijgt boven en onder, een voorbij blok houdt zijn indeling.
- Een voorbij blok dat je opnieuw dagen geeft, wordt een nieuw blok met een nieuw id (dat is al het voorstel Nieuw blok, maar dan op jouw initiatief en met Akkoord). Een lopend blok houdt id, begin en einde.
- Op de laatste dag loopt het blok nog; de dag erna is het voorbij (feitregel in amber: "blok voorbij sinds 28 december").
- De focus kiest uit de zeven groepen van Forge slim en hangt aan het blok. Akkoord schrijft `forgePlan[id].focus` met de dag van kiezen; Geen focus haalt alleen die focus weg. De fasebeperking voor benen en bil (F6) is nog niet aangesloten (geen `phaseId` meegegeven).
- Met kracht uit toont het blad "Kracht staat uit in je planning" en alleen Doel, Slim of vast en Week per spier; Dagen en Focus zijn dan weg.
- Geen nieuwe instelling: Doel en Slim of vast zijn `strengthAim` en `forgeMode`.

## Wat nog open is (stap 4 en 5)

- De evaluatie (`runStrengthReviewCheck`, `strengthRecommendation`, `reportStrengthSchemaEnded`) werkt nog in de staat, maar heeft nu geen scherm meer: Volgend blok bekijken, Huidig blok herhalen en Schema is afgelopen zijn weg met het oude blad. Stap 4 geeft hem één voorstel Nieuw blok.
- Prioriteit en Onderhoud worden niet meer getoond of gevraagd; ze blijven in het model en in back-ups leesbaar (stap 5: een bestaande Prioriteit wordt eenmalig een focusvoorstel).
- `MUSCLE_GROUP_OPTIONS` en `reportStrengthSchemaEnded` liggen nog in de code (stap 5).
- Een ingelezen programma (MacroFactor) telt nog niet mee in het leesmodel.
- Met kracht uit en een lopend blok kun je dat blok niet meer beëindigen (de knop Schema is afgelopen is weg); stap 4 lost het einde op.
