# I-392 uitslag: volumeprofiel en inkorten op rendement

Sherpa, 12 december 2026. Bouwt de backlogregel I-392 op het onderzoek *Setrendement en volumeprofiel 2026-12-11*.

## Wat er gebouwd is

- `src/engine/muscleBudget.ts`: `VOLUME_PROFILE` met per doel de grenzen (groei: kern 4, extra 10, ruim 20, daarboven nauwelijks; kracht per hoofdoefening: kern 2, tot 4 extra, vanaf 5 nauwelijks; onderhoud: kern 4, daarboven niet nodig; per sessie 10). `setZone(stand, n)` zegt in welke zone de n-de set valt. `returnLost` is het wortelmodel van Pelland: wat een spier verliest als zijn weekwaarde zakt.
- `trimByBudget` kreeg `order`: 'rendement' haalt de set weg die volgens het wortelmodel het minst oplevert, dus eerst bij de spier die deze week al het meest krijgt. De randen blijven: de kern van een hoofdoefening houdt 2 sets, een hoofdspier zakt niet onder zijn minimum (trede 1), en alleen met Tijd gaat voor mag hij er daarna onder. Nieuwe reden `meeste` met de zin "je biceps krijgt deze week al het meest".
- Zonder `order` blijft de oude regel (vulgraad), zodat elke aanroeper zonder instelling hetzelfde doet.
- Instelling `forgeTrimOrder` (Wat eerst weggaat): Wat het minst oplevert (advies) of Wie het volst zit. Verklaring in `settingsDefs/forge.ts` (`volgordeInkorten`, rij `forge-inkorten` in het blad Rekenmodel), waarde in `settingsSummary.ts`, uitleg in `settingsDefs/uitleg/forge.ts`, blad in `ForgeGroup.tsx`. Doorgegeven via `forgeSlim.ts#slimBudgetFor` naar `forgeTimeCap` en `substitutions`. Overschot gaat ook bij rendement altijd eerst (Warden). Opgeslagen als optioneel veld; staat in `FORGE_SLIM_KEYS`, wordt geschoond in `normalizeStrengthSettings` en telt niet mee in `strengthModelKey`. Een oude back-up krijgt het advies.

## Afwijkingen gecorrigeerd

- "Vanaf 10 sets groeien ze beter" (wizard, `TEN_SETS_LINE`) wordt "Rond 10 sets haal je het meeste uit je tijd." De uitleg op het overzicht (`OverviewStep.tsx`) zegt nu dat elke set boven 10 iets minder oplevert.
- "Kracht 8 per spier": het getal blijft (anders bewegen doelen en scenario's), maar de uitleg zegt nu wat het is. In de code bij `BUDGET_ADVICE`, en voor de gebruiker bij Maximale kracht: "Voor kracht tellen 2 tot 4 zware sets per oefening per week; wat daarboven komt is vooral groei."

## Bewust niet gebouwd

- "Hoe ver per spier" (Kern, Normaal, Ruim) uit het onderzoek: dat verandert het doel per spier, en het doel verandert alleen op verzoek van de eigenaar. Het hoort bij de bestaande niveaus van de Krachtblok-wizard, niet bij inkorten.
- Samenvoegen, gemiste sets inhalen en het opbouwtempo: dat is I-382 of bestaat al (`stepFactor`).
- Kracht regel 2 uit het onderzoek (de derde set van dezelfde lift in één sessie eerder weg dan de eerste van een andere spier): het wortelmodel telt per spier per week, niet per lift per sessie. De kern van 2 sets per hoofdoefening blijft wel staan.
- De schaduwlog (`budgetShadow`) rekent nog op vulgraad; dat is alleen een ontwikkelregel.

## Gedrag dat verandert

Met Slim aan en het advies gaat bij inkorten nu eerst een set weg bij de spier met de meeste sets in absolute zin, niet de spier die naar verhouding het volst zit. Met Vast (het advies voor Forge) verandert niets. Inkorten zelf blijft zoals het was: dit kiest alleen welke set wegvalt.
