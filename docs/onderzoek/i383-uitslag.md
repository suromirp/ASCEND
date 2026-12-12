# I-383 uitslag: apparaten per sportschool

Datum: 2026-12-12. Tak `claude/i383-apparaten`, gestart op `claude/i384-zwaarder`, met `origin/main` erin. Besluit: `docs/beslissingen/2026-12-12-apparaten-per-sportschool.md`.

## Eerst het ongemakkelijke

- Tot nu toe rekende Forge de kracht van een toestel uit alle sportscholen samen, terwijl alleen de gewichten per sportschool waren. Dat is nu anders: voor een kabel, gewichtstapel of machine met schijven telt alleen de actieve sportschool (plus logs zonder sportschool). Wie al in twee sportscholen trainde, ziet bij een toestel in de nieuwe sportschool dus een ander, lager startgewicht dan gisteren. Dat is de bedoeling, maar het is een zichtbare verandering.
- De verhouding tussen sportscholen werkt alleen met logs die hun sportschool kennen. Oude logs zonder `gymProfileId` tellen voor elke sportschool en dus nooit als "andere sportschool".
- Eigen gewicht en laden is alleen in het menu van een oefening in Forge te zetten, niet in de instellingen. Er zat geen machine met schijven in de nagemaakte stand, dus dat blad is niet visueel bekeken (wel getypt en door de engine-tests gedekt).

## Wat er gebouwd is

- `src/engine/strengthRatio.ts` (nieuw, gedeeld met I-236): per training de geschatte kracht (`sessionStrength`), paren binnen 28 dagen, minstens 2, mediaan, tussen een kwart en vier keer. Nooit opgeslagen.
- `src/engine/gymDevice.ts` (nieuw): `gymBound` (kabel, stapel, schijvenmachine), `gymView` (eigen trainingen, startschatting min de marge met meetset, of nieuwer werk elders omgerekend met de verhouding), `gymViewLine` (de zichtbare regel), de regels voor eigen gewicht en laadwijze (`setupAt`, `currentSetup`, `withMachineSetup`, `machineSetupSub`). Zonder iets van sportscholen geeft `gymView` exact de invoer terug.
- `forgeWorkout.ts#planExercise`: het voorschrift leest `gym.sessions`, Vorige en het aantal trainingen lezen `gym.own`. Een startschatting zet geen stap omhoog (`reckon` uit voor die rekening). De eerste werkset krijgt `measure: true` (alleen in het concept), de oefening `gymLine`.
- `forgeReckon.ts#asksReserve`: na een meetset altijd Hoeveel over?. Daarna rekent Forge om met I-384 (Zwaarder) en Lichter; daar is niets aan veranderd.
- Eigen gewicht en laadwijze: `GymProfile.exerciseMachine` (lijst met `since`, `baseKg`, `loading`), `cleanMachineSetups` in `normalizeProfile`. Kandidaten in `strengthWeights.ts` (eigen gewicht plus schijven, per kant van één kant), schijven per kant in `forgeWorkout.ts#plateLoad` zonder het eigen gewicht. Alleen vooruit: een log leest de regel van zijn dag; na een nieuwe regel is set 1 weer een meetset.
- Instelling `strengthModel.gymMarginPct` "Veilige marge in een andere sportschool" (0, 5, 10, 15, 20, advies 10): `settingsDefs/forge.ts` (`forge-marge`, in het blad Je sportschool, niet in de vol geraakte groep), `settingsSummary.ts`, `settingsDiff.ts`, `ForgeGroup.tsx`.
- Scherm: `components/forge/GymDevice.tsx` met de regel Sportschool bovenaan de training en Wisselen (alleen bij meer dan één sportschool, alleen zolang er niets is afgevinkt; eerst bewaren met een tijdsgrens van 8 seconden, dan opnieuw rekenen), het blad om te kiezen, en het blad Eigen gewicht en laden. `ExerciseBlock.tsx` toont de regel in ijsblauw (status) en "meetset" in de kolom Plan.
- Opslag: optionele, additieve velden (`gymMarginPct`, `exerciseMachine`); geen schemastap, oude back-ups importeren zoals eerst (precedent: standen).

## Tests

- `strengthRatio.test.ts`, `gymDevice.test.ts`, `gymDevice.plan.test.ts` (nieuw): één sportschool verandert niets, stang blijft alle sportscholen lezen, startschatting min 10 procent met regel en meetset, marge 0, alleen eigen trainingen, omrekenen met verhouding 0,8, geen verhouding geen omrekening, per kant halveert, alleen vooruit met meetset na een nieuwe regel, kandidaten en schijven met eigen gewicht, opslaan en terug lezen, en in `planWorkout` hetzelfde gewicht in de eigen sportschool en een lichter gewicht met meetset in de nieuwe.
- `settingsDiff.test.ts` en de foto `instellingen-foto.json`: één instelling erbij.

## Controles

Zie onderaan, bijgewerkt na de laatste merge.
