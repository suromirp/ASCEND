# Halters uit MacroFactor zijn altijd een totaal

Datum: 2026-12-14
Status: aangenomen (I-436)

## Besluit

Bij Dumbbells in je log op Vanzelf herkennen telt een log uit MacroFactor als totaal van twee halters, ook bij een licht gewicht. Dat geldt per sessie: een log die je zelf maakte blijft wat hij was. De gewichtsgrens (boven de zwaarste halter, hoogstens twee keer die) blijft voor logs die je zelf maakte. Per dumbbell zet het terug.

## Gekozen gedrag bij een mix

Heeft een oefening logs uit MacroFactor én eigen logs, dan leest ASCEND alles op de basis van het totaal (`strengthModel.ts#onTotalBasis`, bij het lezen). Een MacroFactor-log blijft zoals hij is. Een eigen log die al een totaal is (boven de zwaarste halter volgens de gewichtsregel) blijft ook. Een eigen log per halter telt dubbel, zodat 10 kg per hand naast 20 kg totaal één lijn is en niemand ongeveer de helft voorgeschreven krijgt. Alleen bij Vanzelf herkennen; bij Per dumbbell of Totaal van twee verandert niets. Er wordt niets opgeslagen.

## Reden

MacroFactor logt het totaal van twee halters. Een lichte oefening (zijwaarts heffen, curl, fly) bleef onder de grens, werd als gewicht per hand gelezen en Forge schreef ongeveer het dubbele voor. Beslissen per bron past bij de regel dat externe bronnen via generieke vormen met een `source` komen: de lezing leidt `logOrigin(log) === 'macrofactor'` af, geen leveranciersveld.

Bewust niet meegenomen: `forgeCalibration.ts#fatigueOf` (regel 167) geeft `totalSource` niet mee en leest dus per gewicht. Het bouwt zijn eigen `SessionInput` voor het geleerde verlies per set en zegt zelf dat het gewicht van de dumbbells daar niet meegaat; het is een lezing, geen rekening.

## Alternatieven

Een nieuwe instelling per bron: niet nodig, Per dumbbell en Totaal van twee bestaan al en gaan voor. Het gewicht in het log herschrijven: kan niet, historie is append-only.

## Bron

Melding van de eigenaar, I-436. Code: `strengthWeights.ts#dumbbellsAsTotal` (parameter `fromTotalSource`), `strengthModel.ts#dumbbellTotalFor`, `strengthHistory.ts#exerciseHistories` (`SessionInput.totalSource`).

## Vervangt

Niets. Vult `2026-10-26-twee-dumbbells-met-lichaamsgewicht.md` aan.

## Terugdraaien

Kies Per dumbbell bij Dumbbells in je log. Er is niets opgeslagen of omgeschreven (`totalSource` wordt bij het lezen afgeleid), dus een oude back-up leest meteen goed en er is geen migratie.
