# Forge zet zwaarder zelf, binnen de training

Datum: 2026-12-12
Status: aangenomen

## Besluit

Ging een afgevinkte werkset beter dan gevraagd, dan zet Forge de open werksets die je niet zelf aanpaste meteen zwaarder, zonder tik. Het rekent precies als `2026-12-12-forge-stelt-zwaarder-voor.md` (de grens van Sets die meetellen, het zwaarste gewicht dat de onderkant haalt). Dit vervangt het "nooit stil" van dat besluit, maar alleen voor gewichten binnen een lopende training. De instelling "Zwaarder voorstellen in de training" heeft drie standen: Zelf zetten (de nieuwe standaard), Eerst vragen (het voorstel met Zwaarder en Liever niet van I-384) en Uit (I-398).

## Hoe het eruitziet

- In de setrijen zelf: het nieuwe gewicht met een korte pijl omhoog, het oude gewicht klein en doorgestreept erboven.
- Bij de oefening een kleine mint markering. Een tik toont de reden in één regel ("Set 1: 18 met 3 over, gevraagd 6 tot 10."); in de training staat verder geen zin.
- Een knop Ongedaan maken met icoon. Eén tik zet elke open set die Forge zwaarder zette en die je niet aanraakte terug zoals hij eerst stond. Daarna zet Forge in die oefening deze training niets meer zelf zwaarder.
- Haalt een zwaardere set de onderkant van het bereik niet, dan gaat de rest terug naar het vorige gewicht, met een korte melding ("Te zwaar. De rest weer op 45 kg."). Ook dan niets meer zelf zwaarder in die oefening, en geen tweede vraag om lichter.

## Grenzen

- Nooit een set die je zelf aanpaste (`edited`), nooit een afgevinkte set, en nooit de set die al bezig is: het veld dat open staat, en bij een later gekozen RIR (Hoeveel over?) de set die aan de beurt is als de rustklok liep en voorbij is. Zonder rustklok (Rust vanzelf uit) weet Forge niet of je al tilt; dan telt die set niet als bezig.
- Hoeveel over? na een stap die op een aangenomen RIR rustte: Forge neemt die stap eerst terug en rekent met jouw RIR opnieuw. Met 0 over blijft het gewicht dan staan.
- Volgorde na het afvinken: eerst terugzetten na een mislukte zwaardere set (dan rekent Forge verder niet), anders meerekenen en daarna zelf zwaarder (`settleAfterTick`). Ook als je daarna bij Hoeveel over? je reserve kiest, rekent Forge voor een mislukte zwaardere set niet opnieuw mee (`settleAfterRir`): de rest blijft op het vorige gewicht. Dat is de strenge keuze; zo zeggen de melding en de rijen altijd hetzelfde.
- In het verloop van de training staat een stap van Forge als meegerekend ("Zwaarder gezet: je vorige set ging beter dan Forge vroeg."), niet als bijgestuurd: je koos niets.
- Na herladen van de training (de app dicht en weer open) zijn de pijl, de markering en Ongedaan maken weg; de gewichten blijven staan. Een geruilde oefening of een nieuwe planning begint weer met Zelf zetten aan.
- Alleen gewichten binnen deze training. Het plan, het programma en het voorschrift voor de volgende keer veranderen hierdoor niet; de regel in CLAUDE.md dat alles wat de planning inhoudelijk verandert een voorstel met Akkoord is, blijft. Wat je met het zwaardere gewicht tilt, komt zoals altijd in je log en telt mee.
- Historie: een `SessionLog` wordt niet herschreven. Wat Forge zette staat in het verloop van de training als meegerekend, Ongedaan maken als eigen.

## Reden

De eigenaar vroeg het op 12 december: Forge moet het zelf doen, innovatief, met zo weinig tekst als kan. Een voorstel dat je eerst moet lezen kost tussen twee sets aandacht die je niet hebt. De risico's die "nooit stil" afdekte (een stille zwaardere set die mislukt kost de rest van de oefening) worden nu op een andere manier gedekt: alles is zichtbaar in de rijen, één tik zet het terug, en een mislukte set zet de rest vanzelf terug.

## Alternatieven

- Eerst vragen houden als standaard: veiliger, maar de eigenaar wil het zonder tik. Blijft als keuze.
- Alleen de eerstvolgende set zwaarder (de oude stille stap): afgewezen in het vorige besluit, één regel voor zwaarder.
- Een zin in de training bij elke stap: afgewezen, de eigenaar wil het visueel. De reden staat achter de markering.

## Bron

Backlog I-398 (12 december, eigenaar); besluit `2026-12-12-forge-stelt-zwaarder-voor.md` (I-384).

## Vervangt

Het "nooit stil" uit `2026-12-12-forge-stelt-zwaarder-voor.md`, alleen voor gewichten binnen een lopende training met de stand Zelf zetten. De rekening van dat besluit blijft, net als het voorstel bij Eerst vragen.

## Terugdraaien

De instelling op Eerst vragen zetten (het gedrag van I-384) of op Uit. Opgeslagen is alleen de keuze (`heavierMode`, optioneel, met `adjustHeavier` als oude schakelaar: false leest als Uit); wat Forge zette leeft alleen in het scherm. In de code: `raiseHeavier`, `undoRaised` en `fallBack` in `engine/forgeHeavier.ts` en hun aanroep in `ForgeWorkout.tsx`.
