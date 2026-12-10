# Vervangen trainingen gaan echt weg: ook de keten van een inhaal

Datum: 2026-12-10
Status: aangenomen

## Besluit

Aanvulling op `docs/beslissingen/2026-12-10-vervangen-trainingen-weg.md` (I-374). Een inhaal die het plan aan beide kanten verving, gaat in zijn geheel weg: de bronrij en de inhaalrij samen, nooit één van de twee. Dat geldt alleen als alles hieronder klopt:

- beide rijen zijn overgeslagen, zonder log, zonder open concept in Forge, en geen Herstel, test, wedstrijd, Minder, vaste sport of rij van een periode;
- voor elk van de twee is het laatste aangenomen voorstel dat de rij noemt een `remove` die de telling al als "door het plan weggehaald" leest (`src/engine/weekLogs.ts#isRemovedByPlan`), niet ongedaan gemaakt, zonder discard of periode, en niet over je eigen situatie;
- beide rijen dragen jouw slot van dat ene moment van de inhaal (de inhaal schrijft beide met hetzelfde slot);
- dat moment ligt na het voorstel dat de bronrij weghaalde (de rij was al weg, het slot is geen eigen keuze om over te slaan) en voor het voorstel dat de inhaalrij liet vervallen;
- geen andere rij wijst naar dezelfde bronrij (`catchUp.fromId`), anders wordt die een wees en toont Week hem weer.

De keten gaat alleen weg bij een voorstel dat zonder slot toepast, zoals een nieuw krachtblok. Een voorstel met slot zet `wasYours` op de inhaalrij en laat de keten bewust staan: dan is niet meer te zien of je de inhaalrij daarvoor zelf oversloeg.

## Reden

Na I-351 stond in Week nog een grijze rij "Benen A (zwaar) · Wo 9 · overgeslagen". Een nieuw krachtblok haalde de training weg, daarna kreeg hij met Verplaatsen een inhaal op de dag erna (`src/state/moveActions.ts#applyProposal`, `src/storage/catchUpApply.ts#writeCatchUp`: beide rijen jouw slot, de nieuwe rij `catchUp`), en het volgende krachtblok haalde de inhaalrij weg. Een krachtblok past toe zonder slot (`src/state/strengthAndReplan.ts`), dus beide rijen hielden jouw slot en de opruimstap liet ze staan.

Beide rijen telden al niet mee in "x van n", de reeks en de terugblik (via `isRemovedByPlan`), dus weghalen verandert geen telling achteraf.

## Alternatieven

Elke rij met een slot van jou dat later is dan het voorstel weghalen, ook zonder inhaal: dan zou Ongedaan maken van de opruiming niet werken (dat zet de rijen terug met een nieuw slot van jou), en een rij die je na een voorstel zelf oversloeg zou verdwijnen. Alleen de inhaalrij weghalen: dan staat de bronrij weer als gemiste training in Week (`src/engine/catchUp.ts#droppedCatchUps`).

## Bron

Melding van de eigenaar, 10 december (I-374), nagespeeld met zijn back-up in de scratchpad (alleen gelezen) en met nagemaakte gegevens in `src/engine/replacedRows.test.ts`.

## Vervangt

Niets. Het besluit van 10 december blijft gelden; dit vult de regel "een inhaalrij blijft staan" aan voor deze ene keten. Historie blijft append-only.

## Terugdraaien

De melding met Ongedaan maken komt alleen bij de eerste opruiming, als er nog geen kopie in meta was. Bij de eigenaar bestond die kopie al, dus deze rijen gaan zonder melding weg en staan alleen in `replacedRowsArchive` (in meta en in de back-up, leesbare JSON); er is geen knop om ze terug te zetten. De regel zelf weghalen is het laatste blok in `src/engine/replacedRows.ts#replacedByPlanRows`.
