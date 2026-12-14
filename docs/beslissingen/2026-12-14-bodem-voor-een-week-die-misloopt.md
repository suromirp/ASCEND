# Een bodem voor een week die misloopt

Datum: 2026-12-14
Status: voorgesteld

## Besluit

Je kiest vooraf een bodem: hoeveel keer kracht en of de lange training blijft. Loopt een week mis, dan stelt ASCEND op jouw vraag voor de rest van de week te laten vervallen, met Akkoord. Wat vervalt telt niet als gemist: het is een aangenomen voorstel dat trainingen weghaalt, dezelfde afleiding als nu (`weekLogs.ts#leftOutOfCount`, `isRemovedByPlan`) met een eigen trigger `week_floor`. Wat voorbij is blijft zoals het was. Niets komt erbij in die week. Een test, wedstrijd, ijktocht, een slot van jou en alles met een log blijft staan. ASCEND begint het nooit zelf; alleen de tweede keuze bij WEEK-FULL mag hem aanbieden, en alleen als er een bodem is ingesteld. Instelling Je bodem, advies een keer kracht en de lange training.

## Reden

Een week die misloopt telt nu als gemist, ook als je bewust alleen het belangrijkste hield. Bronnen in de repo zeggen dat behouden goedkoop is: een keer kracht per week met dezelfde zwaarte houdt kracht maanden vast (Spiering 2021, Bickel 2011, samenvattingen in `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` en `Forge doel lopen en bergen 2026-12-03.md`; Waarschijnlijk). Dat de lange training de drager van duurvermogen is, is een keuze met de eigenaar en geen bevinding. Hergebruik van het bestaande pad voor "door het plan weggehaald" voorkomt een nieuwe opgeslagen vorm en een achtste uitzondering op de append-only regel.

## Alternatieven

- Een afgeleide oorzaak `floor` in `dayRules` met een record per week. Preciezer voor wat later bijkomt, maar zeven lezers van gemist moeten het kennen en het is een nieuwe opgeslagen vorm. Vervolg als dit tekortschiet.
- Een nieuw soort vrije periode. Niet gekozen: de vakantieketen verplaatst en laat rijen vallen op een manier die niet past.
- Ook wat eerder die week al gemist is laten vervallen. Niet gekozen als standaard: een dag vóór de melding blijft gemist (`2026-11-14-vakantie-en-ziek-niet-gemist.md`).
- Automatisch een bodem aanbieden. Niet gekozen: een week afschrijven is een oordeel van jou.

## Bron

Het verzoek van de eigenaar (I-428), `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md`, `docs/beslissingen/2026-11-12-week-na-gemiste-dagen.md`, `docs/beslissingen/2026-11-14-vakantie-en-ziek-niet-gemist.md`, `docs/architectuur/historie-en-logs.md`.

## Vervangt

Niets. Raakt CLAUDE.md op twee punten: historie is append-only (geen log of voorbije rij verandert, dus geen uitzondering nodig) en planning alleen via voorstel met Akkoord.

## Terugdraaien

Ongedaan maken van het voorstel zet de rijen terug. De instelling Je bodem weghalen schakelt de ingang uit; er is geen nieuwe tabel.
