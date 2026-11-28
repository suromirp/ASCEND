# Sherpa melding, 28 november

Branch `claude/bouwmoment-28nov-melding`.

## I-166
- Nieuw `src/utils/openLayers.ts`: teller van open lagen, gevoed door `openBackLayer` (dus elk blad via `useSheetClose`).
- `ChangeNotice.tsx`: de 6 seconden tellen pas als de teller op nul staat. Beweging en tijden ongewijzigd.
- Valkuil toegevoegd aan `docs/werkbriefjes/bediening-en-beweging.md`.
- Keuze: elke laag telt mee, niet alleen bladen; dat is veiliger dan een melding die wegvouwt onder een dialoog.
- Niet op een scherm gezien (Lookout).

## I-169
- `StepProposalNotice.tsx`: `full` geldt alleen bij de stand van voorstel en `stepSwaps` waarmee het gezet is; daarna geldt weer `open` (afgeleid tijdens renderen, geen effect, vanwege de lintregel).
- Zoekwoorden ziek, ziek zijn, per week, weg, geen sportschool, tocht, wedstrijd bij `forge-ijkset` in `settingsDefs/forge.ts`; foto bewust vernieuwd (ook "gee" vindt de IJkset nu, via geen sportschool).
- Niet op een scherm gezien (Lookout).
