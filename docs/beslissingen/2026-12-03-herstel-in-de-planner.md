# Het herstel na een afgesloten doel staat in de planner

Datum: 2026-12-03
Status: aangenomen

## Besluit

Na Akkoord op het afsluiten van een doel plant de planner het herstel uit `closing.recovery`: dag 1 en 2 rust (alleen een hersteltraining of wandelen), rustig tot en met `noHardUntil` (niets hards, geen zware beenkracht), en terug tot en met `until` (korte versies, niets erbij, geen inhaal, geen testloop). Daarna kies je weer: Nieuw doel, Fit blijven (vanaf de maandag na het herstel, met de golven in hetzelfde Akkoord) of Niets plannen (het plan eindigt op `until`).

Eenmalig en klein: een afsluiting met Niet nu (`later`) uit fase 1 (live sinds 3 december, dus hoogstens 14 dagen herstel) krijgt bij deze update zonder voorstel het herstel via de gewone planningsronde. De einddag blijft zoals hij was. Dat is aanvaard (Warden, Mag): het gaat om weinig dagen, en het herstel stond al als advies in het blad.

Het herstel in de planner loopt tot en met de zondag van de week van `until`: een richting of nieuw doel begint de maandag erna, dus de dagen daartussen horen bij het stuk Terug (korte versies, niets zwaars). Kracht die op een rustdag staat valt weg in plaats van te schuiven, en niets schuift naar een rustdag.

## Reden

Fase 1 gaf het herstel alleen als advies, terwijl de planner gewoon doorplande. Met het herstel als oorzaak `recovery` in `dayRules` (na de afbouw) zegt één regel wat er op een hersteldag mag; de weekcontrole (AFTER-GOAL) en het raceblok lezen hetzelfde venster. Fit blijven en Niets plannen kunnen terug, omdat het blad nu laat zien wat er verandert.

## Alternatieven

- Een eigen toets op de herstelperiode in de weekcontrole: verboden, `dayRulesScan.test.ts` laat alleen `dayRules` toe.
- Ook de opbouw van een nieuw doel in `layoutPhases` laten wachten tot na `until`: niet gedaan; de regels van het herstelvenster houden die dagen al licht, en de golden scenario's A tot E blijven zo gelijk.
- Zware beenkracht in het rustige stuk kort laten staan: te zwaar volgens het ontwerp (4.4, I-308); ze valt weg, alleen in het stuk Terug mag de korte versie.

## Bron

`docs/ontwerp/Doel afsluiten 2026-12-03.md` (4.4, 5.4, 8 fase 2), backlog I-253, I-306, I-307, I-308.

## Vervangt

De tijdelijke regel uit fase 1 dat een afgesloten hoofddoel voor de planner nog als einddag gold (`asBeforeClosing`, vervallen).

## Terugdraaien

`afterGoalWindows` het venster zonder `closing.recovery` laten berekenen en `closingChoices` weer alleen Nieuw doel en Niet nu laten bieden; de opgeslagen vorm is niet veranderd, dus geen migratie.
