# Halters uit MacroFactor zijn altijd een totaal

Datum: 2026-12-14
Status: aangenomen (I-436)

## Besluit

Bij Dumbbells in je log op Vanzelf herkennen telt een oefening als totaal van twee halters zodra één log ervan uit MacroFactor komt, ook bij een licht gewicht. De gewichtsgrens (boven de zwaarste halter, hoogstens twee keer die) blijft voor logs die je zelf maakte. Per dumbbell zet het terug.

## Reden

MacroFactor logt het totaal van twee halters. Een lichte oefening (zijwaarts heffen, curl, fly) bleef onder de grens, werd als gewicht per hand gelezen en Forge schreef ongeveer het dubbele voor. Beslissen per bron past bij de regel dat externe bronnen via generieke vormen met een `source` komen: de lezing leidt `logOrigin(log) === 'macrofactor'` af, geen leveranciersveld.

## Alternatieven

Een nieuwe instelling per bron: niet nodig, Per dumbbell en Totaal van twee bestaan al en gaan voor. Het gewicht in het log herschrijven: kan niet, historie is append-only.

## Bron

Melding van de eigenaar, I-436. Code: `strengthWeights.ts#dumbbellsAsTotal` (parameter `fromTotalSource`), `strengthModel.ts#dumbbellTotalFor`, `strengthHistory.ts#exerciseHistories` (`SessionInput.totalSource`).

## Vervangt

Niets. Vult `2026-10-26-twee-dumbbells-met-lichaamsgewicht.md` aan.

## Terugdraaien

Kies Per dumbbell bij Dumbbells in je log. Er is niets opgeslagen of omgeschreven (`totalSource` wordt bij het lezen afgeleid), dus een oude back-up leest meteen goed en er is geen migratie.
