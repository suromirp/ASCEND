# Een loopdoel houdt zijn lange duurloop, geen bergtocht op zondag

Datum: 2026-12-01
Status: aangenomen (besloten door de coördinator op advies; de eigenaar is op 1 december ingelicht)

## Besluit

Bij een loopdoel (5 km, 10 km, halve marathon) zet de planning op zondag geen bergtocht meer, maar de lange duurloop (I-244). Bergtochten en de wandeldag komen alleen bij een berg- of tochtdoel, of bij een hoofddoel of lopend doel zonder soort (de oude tocht); de regel staat in `src/engine/mountainMuscles.ts#plansHikes`.

Daardoor beweegt golden scenario C, een loopdoel, op precies acht zondagen: 27 december tot en met 14 februari wordt `tpl_mountain_hike` daar `tpl_long_run`, zonder rugzak. Alle andere regels van C blijven gelijk (81 sessies), en de scenario's A, B, D en E bewegen niet.

## Reden

Testrapporten van 1 december: wie voor een wedstrijd traint kreeg vanaf de fase Bergcapaciteit elke zondag een bergtocht met een rugzak die zwaarder werd, en verloor zo zijn lange duurloop, de belangrijkste training voor een race. Een loopdoel vraagt om lopen.

## Verhouding tot eerdere besluiten

`2026-10-31-zonder-doel-stap-4.md` en `2026-10-31-richting-en-weekbudget.md` zeggen dat de golden scenario's met een doel (A en C) precies gelijk blijven. Die regel gaat over wijzigingen voor plannen zonder doel: zo'n wijziging mag een plan met een doel niet raken. Hij blijft daarvoor onverkort staan. Dit besluit is een bewuste wijziging voor plannen met een loopdoel en is de enige reden dat C beweegt. Een volgende wijziging zonder doel moet A en C weer precies laten zoals ze nu zijn.

## Alternatieven

- Golden C laten staan en de bergtocht houden: dan blijft de fout uit de testrapporten.
- De keuze De lange zondag op Duurloop als standaard voor iedereen: dat raakt ook bergdoelen (scenario A), waar de bergtocht juist de kern is.

## Bron

Backlog I-244 en de testrapporten van 1 december 2026 (`docs/backlog.md`); Warden, `docs/onderhoud/warden-i242-i243-i244.md` (punt M4) op de tak `claude/warden-i242-i244`.

## Vervangt

Niets. Vult `2026-10-31-zonder-doel-stap-4.md` en `2026-10-31-richting-en-weekbudget.md` aan.

## Terugdraaien

In `plansHikes` een loopdoel weer als tocht tellen en de acht zondagen in de snapshot van `src/engine/planGolden.test.ts` terugzetten.
