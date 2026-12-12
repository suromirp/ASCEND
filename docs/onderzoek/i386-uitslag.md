# I-386 uitslag: Uiterlijk heet Hypertrofie

Datum 12 december 2026, tak `claude/i386-namen-doelen`.

## Wat er veranderd is
- Het krachtdoel heet in de app nu Hypertrofie (spieropbouw), kort Hypertrofie. Het id `uiterlijk` is `hypertrofie` (`StrengthAim`, `STRENGTH_AIM_ADVICE`, de opties van `krachtDoel`, `focusPlan`, `aimPrescription`, `aimBudget`, de wizard). Kracht, lopen_bergen en fitheid heten nog zo.
- Lezen: `strengthSettings.ts#readStrengthAim` maakt van `uiterlijk` hypertrofie. Het staat in `normalizeStrengthSettings` (en daarmee in de back-upimport via `migrateForgeSlim` en `cleanSettings`) en in `parseConcept` (concept van de Krachtblok-wizard in sessionStorage).
- Schrijven: alleen `hypertrofie`. De export bevat `uiterlijk` nergens meer.
- Geen migratiestap en geen hogere `schemaVersion`: `strengthAim` is een optionele waarde. Een regel in de kop van `src/storage/migrations.ts` legt het vast.
- Zoeken in Instellingen vindt het doel ook op "uiterlijk", "spiermassa" en "spieropbouw" (`keywords`).

## Wat niet aangeraakt is
- Logs, planningen en opgeslagen historie. Een opgeslagen planning of log bevat het doel niet.
- `forgeAdjust`, `muscleBudget`, `krachtblok` en de planner. Golden A en C bewegen niet (`planGolden.test.ts` groen).

## Een oudere app-versie
Een nieuwe export met `hypertrofie` leest een oudere versie niet kapot: die kent de waarde niet, laat hem vallen en valt terug op het advies, en dat was daar `uiterlijk`. Zelfde doel. Een oude versie die een gekozen `kracht` of `fitheid` leest, ziet die ongewijzigd. Wie in de oude versie een ander doel koos en de back-up nieuw terugzet, houdt dat doel.

## Tests
- Nieuw `src/storage/strengthAimAlias.test.ts`: beide namen lezen, oude back-up met `uiterlijk` geeft hypertrofie zonder dat het telt als kapot, back-up heen en terug (export bevat alleen hypertrofie), concept met `uiterlijk` en met een onbekend doel, oudere app-versie.
- Bestaande tests en snapshots volgen de nieuwe naam. De snapshots van `weekFromRulesFase1` en `weekFromRulesRomp` hebben alleen andere sleutels en een andere volgorde; de inhoud is regel voor regel gelijk (gecontroleerd met een gesorteerde vergelijking). `instellingen-foto.json` toont het nieuwe label en de nieuwe zoekwoorden.

## Controles
Zie het commitbericht en het rapport: tsc, lint, volledige vitest (1009 bestanden, 14802 tests), build en kaart:vergelijk.
