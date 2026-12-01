OORDEEL: GROEN

# Warden I-261 stap 4 tot 6 (echte lus bij Rondje)

Tak `claude/i261-echte-lus`, commits 248d5dc, c30fa1a en 9ecb912. Besluit `docs/beslissingen/2026-12-01-echte-lus.md` gelezen, inclusief de aanvulling van de coördinator.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen (alleen de bekende waarschuwing in `LegFatigueCard.tsx`, niet uit deze tak).
- `npx vitest run`: groen, 908 bestanden, 13503 tests.
- Golden A en C: `src/storage/__snapshots__/planGolden.test.ts.snap` is niet aangeraakt en `planGolden.test.ts` slaagt. Alleen `instellingen-foto.json` verandert (twee nieuwe instellingen, verwacht).
- Geen gedachtestreepjes, hex, rgba of `uppercase` in de toegevoegde regels. Het minteken in "−0,6 km" is U+2212, bewust.

## Eerdere bevindingen

1. Heuvels en klimdoel bij Rondje: opgelost. `pulledRing` (`src/engine/routePlanner.ts:870`) trekt cirkelpunten naar pad of helling binnen 0,35 r, eerst helling bij een hoogtedoel, nooit bij Vlak; `loopDirections` telt hellingen mee; te weinig stijgen geeft een andere richting (`routePlanner.ts:972`); `betterLoop` weegt `missScore`.
2. 30 m alleen voor lussen: opgelost. `SPUR_MIN_M = 80` en `LOOP_SPUR_MIN_M = 30` (`src/engine/routeGeometry.ts:132-135`). Lus-paden (`loopDeadEnds`, `prunedLine`, `loopMiddle`) geven 30 door; `deadEnds` voor Heen en weer (`routePlanner.ts:343`) en de hellingaanloop (`routePlanner.ts:361`) houden de standaard 80. Vastgelegd in het besluit onder Aanvulling coördinator.
3. Gelijkspel op `loopRepeatedShare`: opgelost (`LoopTry.repeat`, `routePlanner.ts:911`).
4. Dubbelgrens instelbaar en zichtbaar: opgelost. Instellingen Ruimte in de lengte (5/10/15) en Dubbel lopen (5/10/20) in `settingsDefs/vandaag.ts`, waarde in `settingsSummary.ts`, rij in `VandaagGroup.tsx`, advies in `settingsDiff.ts`, opschoning in `backupClean.ts`, optioneel veld zonder migratie (zoals `routeRunOver`). Zichtbaar als "6% dubbel" (`routeSheet.ts#loopMark`) en gestippeld op de kaart (`routeMap.ts`, laag `ascend-route-repeat`).
5. `SPUR_FREE_MARGIN`: weg, net als `REPEAT_OK` en `noRepeat` (geen verwijzing meer in `src`).

## Bevindingen

- **zou** `src/engine/routePlanner.ts:976-979`: bij een lus met eigen punten (boog, Soort, Via een punt) die binnen de band ligt maar niet schoon is, verandert er niets aan schaal of richting. De volgende aanroep stuurt exact dezelfde punten naar BRouter en krijgt hetzelfde antwoord: tot twee verspilde aanroepen. Voorheen schaalde hij nog met gevraagd gedeeld door gekregen. Advies: bij `!ringed && !clean && inBand` stoppen (`break`), want een andere poging bestaat daar niet.
- **klein** `src/engine/routePlanner.ts:1230-1233`: `if (loopNumber) { // niets } else if ...` leest onhandig; `if (!loopNumber && tooShort(...))` zoals in `routeSheet.ts#otherLoopWarn` is helderder.
- **klein** `src/engine/routeSheet.ts#loopMark`: "dubbel gaat voor" betekent dat een lus die 20 procent te kort is en 2 procent dubbel loopt alleen "2% dubbel" toont; het lengteverschil staat dan alleen nog in de afstand zelf. Past bij de keuze van de eigenaar (één getal), maar het is een bewuste ruil die de coördinator kent.
- **klein** `src/components/LoopMark.tsx#BriefingMark`: zonder kaart verdwijnt het afhaakgetal uit de Briefing (hooguit één pictogram). Volgens ontwerp; de zin staat in het blad Route.
- **klein** `docs/beslissingen/2026-12-01-echte-lus.md`: 248d5dc voegt een sectie toe aan een aangenomen besluit. Het is een aanvulling, geen herschrijving, en op verzoek van de coördinator; volgende keer liever een eigen kort besluit of een regel onder Antwoord eigenaar met datum.
- **klein** besluit zegt "Is er niets binnen 25 procent, dan is het voorstel Heen en weer"; de bouw houdt het Rondje gekozen en biedt Heen en weer als knop met één regel (`RoutePanel.tsx#LoopFallback`). Dat volgt antwoord 5 van de eigenaar ("het aanbod Heen en weer") en de regel "nooit stil", dus goed, maar de zin in het besluit leest strenger.

## Niet gecontroleerd

- Geen schermen bekeken (dat is Lookout): de 44 px van de knop Zonder kaart staat in de klassen (`min-h-[44px] min-w-[44px]`), niet op een telefoon gemeten.
- Geen echte BRouter-aanroepen; alleen de tests met nagemaakte antwoorden.
- `npm run kaart:vergelijk` liep bij het schrijven nog; uitslag niet in dit rapport.

OORDEEL: GROEN
