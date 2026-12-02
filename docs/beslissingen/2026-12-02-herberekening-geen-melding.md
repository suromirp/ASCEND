# Herberekening van de weekplanning is geen melding

Datum: 2026-12-02
Status: aangenomen

## Besluit

Een nieuw trainingsvoorschrift van de weekplanning (`replace` of `reduce`) telt alleen als wijziging van de planning als de geplande rij van die training verandert (dag, training, lengte, status). Blijft de rij gelijk, dan is het herberekening: het voorschrift wordt bijgewerkt, zonder melding, zonder voorstel en zonder regel in het wijzigingslogboek. Wat de rij wel verandert, gaat zoals altijd langs `askBeforeApplying`.

## Reden

I-252 (testpersonen, 1 december): "Weekplanning bijgewerkt, de inhoud van 22 tot 32 trainingen in de komende weken bijgesteld" kwam bijna elke week, zonder Akkoord en zonder te tonen wat. Uitgezocht: die telling bestond alleen uit `replace`-items. Die veranderen nooit een geplande rij (`src/engine/proposalEngine.ts#applyPlanChangeItems`) en niets in de app leest een trainingsvoorschrift terug: geen scherm, geen planningsronde, geen Forge, geen stressprofiel. De gebruiker kon dus niets zien omdat er niets te zien was. Een melding over iets onzichtbaars is misleidend; een voorstel met Akkoord over niets ook. Bij de eerste opbouw gold deze regel al (Doorloop, punt 14); nu altijd.

## Alternatieven

Een voorstel met Akkoord voor elke herberekening (vraagt elke week om iets dat je niet kunt zien); de melding houden met een andere zin ("tempo's herberekend", maar Week toont geen tempo's uit het voorschrift). Niet gekozen.

## Bron

I-252 in `docs/backlog.md`; de rapporten `test-lopen-beginner` en `test-lopen-terugkeer` op de testtakken; `docs/beslissingen/2026-10-23-wijzigingen-doet-wat-het-zegt.md` (een wijziging gaat langs één regel; dit besluit zegt alleen wat geen wijziging is).

## Vervangt

Niets.

## Terugdraaien

In `src/engine/weeklyPrescriptionDiff.ts#realPlanChanges` een `replace` of `reduce` weer altijd laten tellen. Gaat later iets een trainingsvoorschrift tonen of gebruiken, dan hoort een verandering ervan wel gemeld, met wat er verandert.
