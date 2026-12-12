# I-389 Loopbandkaartje: uitslag

Bij een intervalsessie op de loopband staat onder de stappen in het blad Zo doe je het het kaartje Voor de band: warming-up, Herhaal n×, per interval Hard en Rust met duur, helling en tempo, en Uitlopen. Eén knop Kopieer; daarna staat er drie seconden Gekopieerd. Lukt kopiëren niet of duurt het langer dan 4 seconden, dan staat er een melding.

## Wat er is
- `src/engine/treadmillCard.ts#treadmillCard`: pure functie uit het plan van de week (`buildWorkoutPlan`) en de sleutel van de manier. Tests in `treadmillCard.test.ts`.
- `src/components/TreadmillCardView.tsx`: lijst en knop (TextButton, `copyText`, `withTimeout`, alleen tokens).
- `TrainingBriefing.tsx`: het kaartje onder `StepList` in het blad Zo doe je het.
- `placeAdvice.ts`, LogFormParts en planner zijn niet aangeraakt.

## Welke manieren
- `incline_treadmill_intervals` (Heuvelintervallen en Heuvelsprints en afdalen): Hard op 4 tot 5% helling (uit modalities.ts), Rust op 0 tot 1%.
- `run_treadmill` (Intervallen met blokken van 4 min): zelfde lijst zonder helling.

## Keuzes om na te kijken
- Het tempo is een inspanning (RPE 8-9, rustig, wandelen), geen km/u. ASCEND heeft geen betrouwbaar bandtempo per gebruiker; een getal zou verzonnen zijn. Een volgende stap kan het tempo uit de testtempo's halen (`pacesFromLogs`).
- De helling van de rust (0 tot 1%) is nieuw; modalities.ts zegt alleen "flink omlaag".
- Het kaartje staat alleen in de Briefing, niet in het trainingsscherm.

## Controles
- tsc, lint (één bestaande waarschuwing in LegFatigueCard), vitest (1008 bestanden, 14796 tests) en build: groen.
- Lookout op 360, 390 en 412 px (Chromium, touch, 4x vertraagd), stand `heuvel`, Heuvelintervallen, Anders kiezen, loopband op helling, blad Zo doe je het: geen overloop, geen tikdoel onder 44 px, geen tekst onder 12 px, geen console-fouten. Kopieer geeft Gekopieerd en zet de verwachte tekst op het klembord. Afdrukken staan in de scratchpad, niet in de repo.
- Het keuzeblad Anders kiezen blijft na een keuze open (bestaand gedrag, niet aangepast).
