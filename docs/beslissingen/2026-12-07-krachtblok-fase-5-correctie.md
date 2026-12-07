# Krachtblok-wizard fase 5: correctie op de invulling

Datum: 2026-12-07
Status: voorgesteld; aanvulling door de bouwer na de review van Warden en Lookout

## Besluit

Het besluit `2026-12-07-krachtblok-fase-5-invulling.md` belooft op twee punten meer dan er gebouwd is. Dit geldt:

- **Een losse voorkeur vers schrijven.** Via `storage/strengthPatchWrite.ts#writeStrengthPatch` gaan nu Slim of vast in het blad Krachtblok, de schakelaars van Forge in Instellingen, het blad Instellingen in Forge (`ForgeSettingsSheet`) en het blad Lezen (`ForgeReadSheet`). Andere plekken schrijven het krachtmodel nog uit het geheugen, ongeveer twintig, en staan onder I-324 b. Een nieuwe schrijver gaat via `writeStrengthPatch`, `levelOnly` of een change-functie.
- **`forgePlan` per blok samenvoegen.** Binnen een blok neemt het concept van de wizard alleen de velden die het veranderde (zoals `focus`); `lightWeeks` en `lightAsked` komen altijd uit de opslag, ook als het concept het blok weghaalt.
- **Liever niet aan het blokeinde is idempotent.** Het blad geeft het einde mee dat het toonde. Staat het einde in de opslag daar al voorbij, dan schrijft een tweede tik het blok niet nog eens.
- **De uitkomst bij een hangende opslag.** Loopt een stap van Akkoord na de grens nog en volgt het terugzetten pas later, dan zegt het blad niet "Er is niets veranderd" maar "Opslaan lukte niet. Controleer straks of je blok klopt."

## Reden

Het werkbriefje en het besluit moeten zeggen wat geldt; een tweede tik of een trage opslag mag het blok niet dubbel verlengen of iets onwaars laten zien.

## Alternatieven

Alle plekken in één keer omzetten: dat valt buiten fase 5 en hoort bij I-324 b. Wachten met de melding tot het terugzetten klaar is: dat kan langer duren dan de grens, en dan staat het blad weer op Bezig.

## Bron

De tweede review van Warden en Lookout op fase 5; het besluit `2026-12-07-krachtblok-fase-5-invulling.md`.

## Vervangt

Niets; dit vult `2026-12-07-krachtblok-fase-5-invulling.md` aan.

## Terugdraaien

De twee bladen terug naar `updateSettings` met het hele krachtmodel en `shownEnd` weglaten; de rest staat in de invulling.
