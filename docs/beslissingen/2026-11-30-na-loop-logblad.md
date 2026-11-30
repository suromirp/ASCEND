# Het logblad en het moment: dezelfde kaart Wat het betekent

Datum: 2026-11-30
Status: aangenomen

## Besluit

Stap 3 van het ontwerp `docs/visie/Ontwerp Na een loop één moment.md` (deel van I-34, op het besluit `2026-11-29-na-een-loop-een-moment.md`). De kaart Wat het betekent is één lijst van hoogstens vijf rijen, gemaakt door één pure functie (`src/engine/meaningCard.ts#meaningCard`) uit wat `completionSummary`, `afterRunMoment` en `runInsight` al zeggen. Er wordt niets nieuws gerekend.

- Het moment en het logblad (`LogDetailSheet`) tekenen dezelfde kaart (`MeaningCard.tsx`). Het logblad begint met de feitenregel (tijd, afstand, tempo, stijging) en de kaart. De regel week valt daar weg, de regel benen alleen als de training niet van vandaag is (hij gaat over morgen), en er staan geen rijen van wat je test betekent (het testoordeel staat in het blad) en geen advies (dat staat op Vandaag).
- Beter en Let op van het loopinzicht zijn rijen van deze kaart; de losse kaart `RunInsightCard` is weg. `RunInsightSheet` (Waarom) blijft, ook voor Stand.
- Boven de vijf rijen valt eerst het advies weg, dan benen, week, de rijen van wat je test betekent en Telt mee voor. Het doel, het testoordeel en Beter en Let op blijven.
- `useRunInsight` heeft een tijdsgrens van 8 seconden (`INSIGHT_LIMIT_MS`). Tijdens het lezen houdt de kaart de plek van twee rijen vrij met Je loop wordt gelezen. Bij een fout of de grens staat er één regel in `--color-ink-dim`: Vergelijken lukte nu niet. Je ziet het later in je logboek. Alleen bij een loop of tocht met gegevens van het horloge (`readsInsight`); andere trainingen krijgen nooit een leesrij.
- Op het moment staat onder de kaart een stille `TextButton` Run in detail, onder dezelfde voorwaarde als de rij in het logblad (`runDetailAvailable`: schakelaar aan, loop, horlogegegevens). Hij opent `RunDetailScreen`; terug is het moment.

## Reden

Een tweede kaart onder de eerste maakte het moment lang en liet Beter en Let op los staan van doel en week. Eén opbouw betekent dat een oud log hetzelfde zegt als het moment toen, zonder tweede code.

## Gevolg

Alles is afgeleid en alleen lezen: `runDetail`, `bestEffort` en `detail` worden niet omgeschreven, `planGolden` beweegt niet, geen nieuwe token, kleur of animatie. Het moment toont het inzicht nog steeds met de rem (wat getoond is wordt onthouden); het logblad zonder. Het blad Waarom ligt boven het logblad en boven het moment (z-70) en Escape of terug sluit één laag tegelijk (`meaningCard.layers.scan.test.ts`).
