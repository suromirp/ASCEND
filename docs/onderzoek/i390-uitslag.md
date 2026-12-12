# I-390: negatieve helling op de loopband

Wat er nu staat:
- Helling % heeft een keuze Omhoog of Omlaag (`LogFormParts.tsx#InclineField`). Het getal blijft positief omdat een decimaal toetsenbord geen min heeft; intern is `inclinePercent` negatief bij Omlaag.
- `src/engine/treadmillIncline.ts`: `inclineMetres` (stijging of daling uit afstand × helling) en `declineWarning` (dieper dan min 3 procent, of langer dan 20 minuten op een min-stand).
- `manualLog.ts#elevationOf` geeft ook `lossM`; een min-stand slaat `elevationLossM` op met `estimatedElevation: true`, zonder stijging.
- `standing.ts#descentOf` telt die geschatte daling als thuisafdaling. `placeAdvice.ts#outdoorOnPath` blijft een loopband uitsluiten, dus het is nooit een echte afdaling (`REAL_DESCENT_M`).

Opslagvorm: geen migratie nodig. `elevationLossM` en `estimatedElevation` bestonden al op `CardioMetric`; bestaande logs zijn niet aangeraakt. Oude back-ups blijven importeerbaar.

Keuzes om te kennen:
- `HOME_CEILING_M` zelf is niet veranderd. "Meetellen als thuisafdaling" is vertaald naar `descentOf`, dat de weekdaling en de dagrijen leest. Een loopbanddaling telt daar nu mee.
- Grenzen van de waarschuwing (min 3 procent, 20 minuten) staan als constanten in de engine, niet als instelling.

Tests: `treadmillIncline.test.ts`, `standing.test.ts` (descentOf), `manualLog.test.ts` (min-stand).
