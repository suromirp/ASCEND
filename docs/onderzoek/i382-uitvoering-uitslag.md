# I-382 stap 2 tot 5: uitslag

I-382 af: stap 2 tot 5 staan, met het herstel van Lookout en Warden hieronder. Bijvullen (I-387) blijft open.

Sherpa, 12 december 2026, tak `claude/i382-uitvoering`. Stap 2 tot 5 uit hoofdstuk 12 van `Ontwerp samenvoegen en bijvullen 2026-12-12.md`, alleen voor samenvoegen (I-382). Bijvullen (I-387, `forgeShortfall.ts`, soort `topup`) is niet gebouwd. Een commit per stap.

## Wat er staat

Stap 2, rekenkern (`src/engine/mergeSessions.ts`)
- Alleen samengestelde oefeningen (bewegingspatroon uit `warmup.ts#COMPOUND_PATTERNS`, via `exerciseKey`), eerst de gastheer, dan de gast; dezelfde oefening een keer.
- Tijdsgrens: je tijdsgrens met de beengrens als een van beide zwaar voor de benen is, op geen grens 90; of de eigen keuze 75 of 90. Past het niet, dan `trimByBudget` met het weekdoel (`weekAimTargets`) en de rest van de week (`weekSoFarFor`); blijft het erboven, dan geen voorstel.
- 48 uur: `respectsHeavySpacing` met een rij die de zware assen van beide heeft (`combinedTemplate`).
- Tijdwinst: beide volledig apart (eigen schatting of sjabloon) min een opwarming plus de sets maal de geleerde duur per set.
- `short`: doelspieren die deze week onder hun minimum eindigen (`budgetLine`), voor de prijs in de tekst.
- `bestMerge`: de eerste gastheer op datum waarvoor het lukt. `forgeAddFor`: de hele lijst, per slot sjabloon en sets.
- Opdracht noemde `trim` en `addedExercises`: niet gebruikt, volgens het besluit (punt 1). Het inkorten is `trimByBudget`.

Stap 3, overal dezelfde lijst
- `forgeSlotsFor` krijgt een vierde argument met de rij; een `forgeAdd` soort merge geeft precies de slots van Akkoord. Een slot-id dat de gastheer al heeft wordt bij de gast `samen:<id>`. Topup geeft de gewone lijst.
- Met de rij: `forgeShown` (Forge, Vandaag, Zo train je), `plannedThisWeek` (Slim), Week per spier.
- Per sjabloon, met reden in de scan-test `forgeSlots.merge.test.ts`: StepProposalNotice, useLadderAddProposal, useMountainMuscleProposal, skillGoal, useBlockEnd, `budgetShadow#weekSlots` (alleen console), mergeSessions zelf.

Stap 4, voorstel en uitvoering
- `src/engine/mergeProposal.ts`: tekst, items, voorstel, `withMergeIds`, `mergeNoteFor`, `mergeAdvice`, `mergeInputsOf`.
- Opslag via de bestaande weg: `PlanChangeItem` met `action: 'keep'` en `forgeAdd` of `mergedInto`; `applyPlanChangeItems` zet ze met het slot van het voorstel, `commitPlanChange` schrijft, bewaart het voorstel en maakt de melding met Ongedaan maken (blokkeert zodra de gastheer gelogd is). Nieuwe trigger `sessions_merged` (label Samengevoegd). Geen log geschreven of geraakt.
- Vandaag: vervolg op `missedAdvice` in dezelfde kaart. Een gymkrachttraining die anders vervalt, krijgt de twee keep-items in plaats van remove, hoogstens een per voorstel; zelfde venster van drie dagen.
- Week: rij Samenvoegen in het blad van een gemiste training (zelfde toets als Inhalen), opent het voorstel in ProposalSheet met Akkoord en Liever niet; mislukt het schrijven, dan een melding. Rijregel op de gast ("in benen A van do 12") en de gastheer ("met de lifts van bovenlichaam A"); het blad van de gast zegt waar hij in opging.
- Warden M1: `readiness.ts#computeReadiness` (niet due), `reentry.ts#reentryCatchUp` (niet inhalen), `missedTraining.ts#linkCandidates` (niet koppelen) lezen `mergedGuestIds`; tests met en zonder samenvoeging in `sessionMerge.warden.test.ts`; readiness en reentry staan in de verplichte lijst van de scan.
- Warden M3: `mergedGuests` eist dat de gast voorbij is.

Stap 5, instelbaar (M4)
- `strengthModel.mergeMissed` (aan, het advies) en `mergeCap` (`'grens'`, 75, 90), met normalisatie en terugval.
- Gemiste training samenvoegen staat in Planning, Training die niet doorging (naast Log koppelen): Forge zit op zijn plafond van zes rijen onder Geavanceerd (`settingsLayout.test.ts`). Hoogstens bij samenvoegen staat in het blad Hoogstens per krachttraining. Samenvatting, advies-overzicht en instellingenfoto bijgewerkt.

## Herstel na Lookout en Warden

Lookout
- Het blad Samenvoegen in Week toont het feit, de tijdwinst, de prijs en waarom het kan (`summary`, `notes`).
- Een getal overal: de gastheer krijgt bij Akkoord de samengevoegde lengte als `plannedMinutes`, en Forge rekent met de duur uit `forgeAdd` zonder tweede snede op de tijdsgrens (ook Warden M4).
- Kortere regels: titel "Bovenlichaam A samengevoegd", rij in het blad "Samen met benen A (zwaar), do 12", rij in Week "samen op do 12" en "met bovenlichaam A", melding "Benen A (zwaar) do 12 november: samen met Bovenlichaam A".
- Forge-intro en de missiekaart op Vandaag: "Samengevoegd met Bovenlichaam A van di 10 november" (`mergeHostLine`), alleen zolang de samenvoeging geldt.

Warden
- M1: de 48 uur toetst de samengevoegde rij en elk sjabloon apart, plus de beenregel rond een harde loop of tocht (`leavesNextHardFresh`) en de afbouw voor een race (de zeven dagen ervoor). Tests met een race, een test en intervallen de dag erna.
- M2: `missedAdvice` doet eerst de inhaal, dan samenvoegen met de planning na die inhaal. Test: duurloop ingehaald op woensdag, samenvoegen gaat dan naar zaterdag in plaats van donderdag.
- M3: de samengevoegde lijst geldt alleen zolang de gast samengevoegd leest (`SlotRow.merged`, in Forge, Slim en Week per spier); een gast met `mergedInto` wordt niet opnieuw samengevoegd.
- M4: zie Lookout hierboven.
- Mag, gedaan: een melding als het opslaan van de schakelaar mislukt; de valkuil in het werkbriefje planning.
- Mag, niet gedaan: `linkCandidates` krijgt het open concept niet mee; bij Akkoord geen aparte controle of de gastheer intussen gelogd is (het slot en de afleiding vangen het; de melding volgt de commit); een sleuteltraining zonder inhaaldag blijft zoals hij was. Een gastheer houdt na een vervallen samenvoeging de samengevoegde lengte als `plannedMinutes` (Ongedaan maken zet hem terug; vervalt hij anders, dan toont Week die lengte nog).

## Wat afwijkt van het ontwerp

- Instellingen niet in de Forge-groep zelf (plafond), zie hierboven. Pathfinder kan de plek herzien.
- Geen eigen opslagbestand `storage/mergeSessions.ts`: de bestaande commit doet het in een keer met Ongedaan maken.
- Geen regel "Samengevoegd met je Upper" in Forge zelf; Forge toont wel de samengevoegde lijst.
- Een gastheer houdt zijn samengevoegde lijst ook als je de gast daarna zelf overslaat; de afleiding van de gast klopt dan wel.

## Niet gecontroleerd

- Geen screenshot en geen Lookout (coordinator). Rijregel, blad en voorstel alleen in tests, niet op een telefoon bekeken.
- Geen echte data: of een gemiste Upper meestal een gastheer heeft is onbekend.
- De 48 uur na het zelf verplaatsen van een gastheer wordt niet opnieuw getoetst (bekende beperking ontwerp hoofdstuk 10).
