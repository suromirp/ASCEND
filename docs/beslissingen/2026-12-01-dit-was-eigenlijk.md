# Dit was eigenlijk: een oefening achteraf corrigeren

Datum: 2026-12-01
Status: voorgesteld (de eigenaar moet nog akkoord geven op de zesde uitzondering; tot dan lopen `CLAUDE.md`, het werkbriefje en de architectuur van historie en logs hierop achter)

## Besluit

Een oefening in een krachtlog die achteraf een andere bleek, kun je corrigeren met "Dit was eigenlijk" in het blad van het log. Dat is de zesde uitzondering op append-only historie, op verzoek van de eigenaar (I-235, 30 november), en terug te zetten. `strengthData` blijft zoals het was; de correctie ligt erover in `SessionLog.exerciseCorrections` (`entryIndex`, `wasExerciseId`, `nowExerciseId`, `at`).

- Lezen: elke berekening leest de oefeningen via `src/engine/exerciseCorrection.ts#effectiveStrengthData` (krachtmodel, Forge, raak, spiervolume, vermogen, bergspieren, kracht voor een doel, ijken, toestelstanden, ladders, het icoon in het logboek). Zonder correctie geeft hij dezelfde array terug. De nieuwe oefening krijgt id en naam uit de lijst.
- Vingerafdruk: een correctie geldt alleen als op `entryIndex` nog `wasExerciseId` staat en de nieuwe oefening bestaat. Neemt MacroFactor de sets over, zet Terugzetten handwerk terug of vult een import aan, dan wordt de correctie zonder fout genegeerd en blijft ze terug te zetten. Hoogstens één correctie per plek; opnieuw corrigeren vervangt de vorige in dezelfde schrijfactie.
- Schrijven en terugzetten: `src/storage/exerciseCorrection.ts#correctExerciseNow` en `undoExerciseCorrectionNow`, elk in één readwrite-transactie over de logs (lezen, vingerafdruk toetsen, schrijven; alles of niets). De terugzetfunctie is `undoExerciseCorrection` in de engine: ze haalt alleen de correctie met die plek en dat moment weg, en zonder correcties verdwijnt het veld, zodat het log precies is zoals het was.
- Niets blijvends: de gehaalde stappen van het doel Vaardigheid (`skillGoal.ts#newSkillStepProgress`) lezen bewust rauw (keuze b van Warden), zodat een correctie nooit een `SkillStepProgress` achterlaat die Terugzetten niet weghaalt. Wat je ziet (stand van een ladder, de mijlpalen van een doel) volgt de correctie wel. Toestelstanden die `seedStandsNow` al eenmalig zaaide veranderen niet door een correctie.
- Bewust rauw blijven ook: het verloop in Forge (`forgeLog`, zegt wat er in Forge gebeurde), de MacroFactor-routes die het bestand tegen het log houden, `restoreManual`, de importschoonmaak en de tellers van sets. De lijst staat in `src/engine/exerciseCorrection.scan.test.ts`; een nieuw bestand dat `strengthData` leest moet daar of via de selector.
- Planning: een correctie verandert de invoer van de weekprescriptie zoals een nieuw log dat doet; de bestaande route (voorstel of toepassen in `weeklyPrescriptionStep.ts`) blijft de enige. Er is geen nieuwe stille route.
- Opslag: een optioneel veld, zonder hoger `schemaVersion` en zonder IndexedDB-versie, zoals `linkedLater` en `forgeLog`. Een import schoont het op met `migrateLogExerciseCorrections`: een kapotte regel valt weg, een lege lijst laat het veld vallen, het log blijft. Vervangen neemt de correctie mee. Samenvoegen schrijft logs met `onlyNew`: een log dat al op het toestel staat wordt niet overschreven, dus een correctie uit een back-up komt bij samenvoegen niet aan op een toestel dat dat log al heeft (zoals bij `trim` en `linkedLater`).

Daarbij, deel B: onder de geschiedenis van een oefening in Forge staat "Ook op een ander toestel": dezelfde beweging (familie) op een ander toestel, per toestel de laatste training met de zwaarste set zoals gelogd (`src/engine/otherDevice.ts`). Nooit een verhouding, een verschil in kilo, een lijn of een sortering op gewicht. Eigen gewicht en ladderstappen staan er niet in. Een verhouding tussen toestellen is I-236, later.

## Reden

De eigenaar logt soms op het verkeerde toestel of een MacroFactor-naam valt op de verkeerde oefening. Dan rekent Forge door op een verkeerde geschiedenis. Een nieuw log kan dat niet rechtzetten zonder de training dubbel te tellen; een laag over het log wel, en hij is terug te zetten.

## Alternatieven

- `strengthData` zelf herschrijven, met het oude ernaast (zoals `manualMeasured`): meer lezers zouden het oude en het nieuwe door elkaar halen, en een MacroFactor-overname zou het oude opnieuw overschrijven.
- Alleen `entryIndex` zonder vingerafdruk: broos, want drie routes vervangen `strengthData` (Warden, Moet 1).
- Gehaalde stappen laten vastleggen via de correctie en bij terugzetten weghalen (keuze a): kan niet in dezelfde transactie, want de stappen staan in de meta-opslag en worden later door een scherm vastgelegd. Rauw lezen is eenvoudiger en laat niets achter.

## Bron

Backlog I-235 (30 november), plan van Pathfinder, oordeel van Warden `docs/onderhoud/i235-warden-plan.md`, verslag van de bouwer `docs/onderhoud/i235-sherpa.md`.

## Vervangt

Niets. Vult de vijf uitzonderingen in `docs/architectuur/historie-en-logs.md` aan met een zesde, na akkoord van de eigenaar.

## Terugdraaien

Per log: Terugzetten in het blad Dit was eigenlijk (`undoExerciseCorrectionNow`). Helemaal: de knop weghalen uit `LogDetailSheet.tsx`; een log met een correctie leest dan nog steeds de correctie tot die is teruggezet, of laat `effectiveStrengthData` de laag negeren, dan leest alles weer `strengthData` zoals het was.
