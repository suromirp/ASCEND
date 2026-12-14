# Bij het ontdubbelen gaat een training eerst naar een vrije dag, pas daarna naar de rustdag

Datum: 2026-12-14
Status: aangenomen door de coördinator, op verzoek van de eigenaar om dit op te pakken (I-443); de eigenaar gaf geen apart antwoord op de details

## Besluit

Als een instelling een dag te vol maakt en `engine/scheduleFit.ts#computeScheduleFit` een training moet verplaatsen, zoekt hij eerst een andere vrije, toegestane dag met ruimte zonder zware regelbreuk (de zoekactie in `candidatePlacement.ts` houdt dat bij als `clean`). Alleen als die er niet is, of als alleen een regelbreuk overblijft terwijl de rustdag schoon is, gaat de training naar de rustdag. Het terugtrekken naar de bedoelde dag in dezelfde functie zet een gewone training nooit op de rustdag. De rustdag is de dag van de instelling Rustdag in die week plus elke dag met een rustrij (ook een die ASCEND opgaf of die is meegeschoven).

Het opsporen van een te volle dag krijgt de hele week mee, niet alleen die ene dag. Zonder dat leek er bij Uit altijd een andere vrije dag, en schoof een dubbele dag naar een andere dubbele dag.

## Reden

Nagespeeld met een nagemaakte week (geen echte gegevens): zaterdag Heuvelsprints en Upper B, donderdag vrij, vrijdag rustdag. De zoekactie weegt alleen belasting per as en dagafstand. De rustdag is voor haar een lege dag (bij Uit heeft hij geen budget, dus "een lege dag mag altijd"), en vrijdag ligt verder van de zware woensdag af dan donderdag. Vrijdag won daarom op score, geen regel 'rust na zware dag' en geen voorkeur voor de rustdag: niets in de keten kent de rustdag. Daarna schoof de weekcontrole de rustdag naar de vrije donderdag, dus donderdag en vrijdag wisselden.

De twee tempoloop-verplaatsingen in januari (maandag naar vrijdag) zijn met dezelfde oorzaak na te spelen: een dubbele maandag met tempoloop, een zware dag op woensdag en een vrije donderdag geeft vrijdag, de rustdag. Met de eigen weken van de eigenaar is het niet gecontroleerd (geen back-up gebruikt).

## Alternatieven

- De rustdag uit de kandidaten halen: verworpen, in een week zonder andere vrije dag blijft hij de uitweg (besluit I-442 laat bij Uit juist geen tweede training toe als er een vrije dag is, en de rustdag telt daar niet als vrije dag).
- Een straf voor de rustdag in de score van `candidatePlacement.ts`: verworpen, dat raakt elke plaatsing in de app en dus de golden scenario's. Een tweede ronde in `scheduleFit` houdt het bij die ene functie.
- `Rustdag schuift mee` (`2026-10-22-rustdag-als-voorstel.md`, `restDayFollows.ts`) aanpassen: niet nodig, dat voorstel verandert niet; alleen de plek waar een training naartoe gaat verandert.

## Bron

Backlog I-443, Lookout bij I-442. `src/engine/scheduleFit.ts`, `src/engine/ontdubbelenVrijeDag.test.ts`.

## Vervangt

Niets. Vult `2026-12-14-trainingstijd-aan-uit.md` aan.

## Terugdraaien

`restDay` niet meer meegeven in `usePlanSettingChange.tsx`: zonder rustdag-voorkeur gedraagt `computeScheduleFit` zich als voorheen, op het opsporen van een te volle dag met de hele week na.
