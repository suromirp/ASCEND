# I-390: negatieve helling op de loopband

Wat er nu staat:
- Helling % heeft een keuze Omhoog of Omlaag (`LogFormParts.tsx#InclineField`). Het getal blijft positief omdat een decimaal toetsenbord geen min heeft; intern is `inclinePercent` negatief bij Omlaag.
- `src/engine/treadmillIncline.ts`: `inclineMetres` (stijging of daling uit afstand × helling) en `declineWarning` (dieper dan min 3 procent, of langer dan 20 minuten op een min-stand).
- `manualLog.ts#elevationOf` geeft ook `lossM`; een min-stand slaat `elevationLossM` op met `estimatedElevation: true`, zonder stijging.
- `standing.ts#descentOf` telt die geschatte daling als thuisafdaling. `placeAdvice.ts#outdoorOnPath` blijft een loopband uitsluiten, dus het is nooit een echte afdaling (`REAL_DESCENT_M`).

Opslagvorm: geen migratie nodig. `elevationLossM` en `estimatedElevation` bestonden al op `CardioMetric`; bestaande logs zijn niet aangeraakt. Oude back-ups blijven importeerbaar.

Keuzes om te kennen:
- `HOME_CEILING_M` zelf is niet veranderd. "Meetellen als thuisafdaling" is vertaald naar `descentOf`, dat de weekdaling en de dagrijen leest. Een loopbanddaling telt daar nu mee.
- `descentOf` telt de geschatte daling alleen bij `source === 'manual'`; een import (`activityImport.ts` zet `estimatedElevation` voor een loopband) houdt 0, zodat afgeleide waarden van bestaande logs en back-ups niet bewegen (Warden). Test: geïmporteerde loopband met daling blijft 0.
- Uitzondering op de regel Instelbaar (bewust, nu geen instelling): de grenzen van de waarschuwing (min 3 procent, 20 minuten) staan als constanten in `treadmillIncline.ts`.
- Grenzen van de waarschuwing (min 3 procent, 20 minuten) staan als constanten in de engine, niet als instelling.

Tests: `treadmillIncline.test.ts`, `standing.test.ts` (descentOf), `manualLog.test.ts` (min-stand).

## Controles
- `npx tsc -p tsconfig.app.json --noEmit`: schoon.
- `npm run lint`: geen fouten (één bestaande waarschuwing in `LegFatigueCard.tsx`).
- `npx vitest run`: 1008 bestanden, 14800 tests groen.
- `npm run build`: groen.
- `npm run kaart:vergelijk`: gelijk, 119 schermen, geen schendingen.
- `npm run kennisindex:vergelijk`: geen verschil.
- Lookout op 360, 390 en 412 px (blad Hoe ging het?, Loopband, Omlaag, 5 km, 4 procent): geen overloop, geen tikdoel onder 44 px, geen tekst onder 12 px, geen consolefouten. De waarschuwing staat onder het veld, in de amberkleur van let op.

Niet gecontroleerd: een echt toestel, en de onderkant van de waarschuwing bij lang lopen op een lichte min-stand (alleen getest in de engine).
