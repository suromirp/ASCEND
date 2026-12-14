# Sherpa I-430 stap 2 en 3 (14 december)

Tak `claude/forge-voorstellen-niveau`. Besluit `docs/beslissingen/2026-12-14-opbouw-voorstellen.md` (aangenomen door de coördinator met het advies, keuze 4 van het ontwerp).

## Stap 2: Opbouw starten en Vastzetten
- `src/engine/strengthDoneWeeks.ts`: gedaan tegenover gepland per week voor de trainingen van een blok. Uitval alleen via `weekLogs.ts#leftOutOfCount` (de aanroeper geeft het mee); een lichte week, een rustweek van het loopprogramma en een week zonder krachtlog tellen niet. Voor I-426 en I-428 bedoeld.
- `src/engine/rampProposal.ts`: het voorstel (drie weken met krachtlogs onder 70 procent, en per training minder dan gevraagd), Akkoord, Liever niet (`rampAsked`, vier weken), Opbouw stoppen en Opbouw hervatten (`undoneAt`). Hoogstens één per vier weken per blok, nooit tegelijk, geen eigen schakelaar (valt onder Rustig opbouwen).
- `src/engine/strengthRamp.ts`: `rampEntryOf` en `activeRampRow`; `rampOn` leest een gestarte opbouw en een vastzetting (doel per spier van de week van vastzetten, elke training hooguit `sets`). Forge en Week per spier lezen dus vanzelf hetzelfde.
- Opslag: `forgePlan[blok].rampRows`, `rampAsked`, `level`, optioneel, via `cleanForgePlan`; geen migratiestap. `rampRows` en `rampAsked` staan in de historielijsten van `krachtblokAccept.ts` en `strengthBlockMerge.ts`.
- UI: `src/components/forge/RampProposalEntry.tsx` en `useRampProposal.ts`; rij op Forge onder het Krachtblok, alleen zonder voorstel aan het blokeinde of lichte week. Na Akkoord een regel met één tekstknop terug. Elke knop schrijft vers via `writeLightChange` met tijdsgrens en zichtbare uitkomst.
- Keuze van mij: alleen trainingen overslaan en per training doen wat er staat geeft geen voorstel (vastzetten op dat aantal verandert niets).
- Teksten: zin en uitleg van Rustig opbouwen bij een nieuw blok.

## Stap 3: het niveau lezen
- De wizard geeft `levelsByPart` van vandaag als `DraftContext.blockLevel` mee aan `focusPlan` (`groupLevelsFor`); Akkoord legt het vast in `forgePlan[blok].level`; `forgeSlim.ts#aimTargets` leest het alleen bij een blok met dat veld. Alleen Beginner verandert iets.
- Teksten van Je niveau, Niveau bijhouden en Krachttraining ervaring: "geldt vanaf je volgende blok".

## Voor Warden
- `useWizard.ts`: ctx hangt nu ook af van `sessionLogs` (voor het niveau).
- Een blok dat opnieuw Akkoord krijgt via de wizard krijgt ook `level`.
- `plannedSetsFor` rekent het gepland aantal voor voorbije dagen met `rampOn` op die dag, zonder Slim-inkorten.

## Niet gecontroleerd
- Geen screenshot of Lookout; geen echte back-up nagespeeld. Golden A en C en `setsInvarianten.test.ts` liepen mee in de volle vitest.
- I-426 stap 3 en 4 niet aangeraakt.
