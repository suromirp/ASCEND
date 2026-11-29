# MacroFactor eruit, deel 2: de Forge-ingangen weg

Datum: 2026-11-29
Status: aangenomen

## Besluit

MacroFactor levert alleen nog je gewicht. Na deel 1 (Vandaag, de importpagina en Koppelingen, I-213) gaan ook de ingangen in Forge en de instellingen weg: de rijen voor de 1RM uit MacroFactor en de vergelijking, de blokkers `inApp` en `mf` in `src/engine/settingsDefs/parts.ts` en de zin bij Lichter in `LegEaseCard`. Zoeken in de instellingen vindt daardoor geen Forge-rij meer die door MacroFactor verborgen blijft (toets in `src/engine/settingsAvailability.test.ts`).

Wat bewust blijft:
- Het gewicht uit MacroFactor (WeightCard, het blad Lichaam, de importpagina voor gewicht, Koppelingen).
- De velden `showMacroFactorOneRm` en `showComparison` in het krachtmodel en de oude bron `macrofactor_workouts` in de wizard, zodat oude back-ups en oude logs leesbaar en importeerbaar blijven. Geen migratiestap: niets aan de opgeslagen vorm verandert.
- Code die onbereikbaar is omdat `strengthTrackedExternally()` altijd false is (StrengthDoneElsewhere, de snelle tak in SessionActionSheet, ProgramProposal). Opruimen is een eigen taak.

## Reden

De eigenaar houdt kracht bij in ASCEND; rijen en zinnen over MacroFactor als bron van kracht verwijzen naar iets wat niet meer bestaat.

## Alternatieven

De rijen laten staan achter een blokker: zoeken vond ze dan wel, maar je kon er niets mee.

## Bron

Opdracht van de eigenaar via de coördinator op 29 november (I-213), branch claude/bouwronde-29nov-q-mf2.

## Vervangt

Vult `2026-10-22-macrofactor-leidend-voor-kracht.md` en `2026-10-25-macrofactor-workouts-tijdelijk.md` aan: kracht komt niet meer uit MacroFactor.

## Terugdraaien

De commits 527d6e2 en 11e722b terugdraaien; geen gegevens geraakt.
