# Volumeprofiel en inkorten op rendement

Datum: 2026-12-12
Status: aangenomen

## Besluit

Forge kent per spier en doel een volumeprofiel (kern, extra, ruim, nauwelijks) en kort bij Slim standaard in op rendement per set: eerst wat boven het doel van een spier zit, daarna een set bij de spier die deze week al het meest krijgt. Dat is de instelling Wat eerst weggaat, met het advies Wat het minst oplevert; Wie het volst zit is de oude regel.

## Reden

Volgens het wortelmodel van Pelland e.a. 2026 levert de n-de set ongeveer 1 gedeeld door de wortel van n op. Bij een spier met veel sets kost een set dus het minst. De vulgraad haalde soms een set weg bij een spier met weinig sets omdat zijn doel laag was.

## Alternatieven

- Hoe ver per spier (Kern, Normaal of Ruim) uit het onderzoek is weggelaten. Dat verandert het doel per spier, en een doel verandert alleen als de eigenaar dat vraagt; de niveaus van de Krachtblok-wizard doen dat al.
- Kracht regel 2 uit het onderzoek (de derde set van dezelfde lift in één sessie eerder weg dan de eerste set van een andere spier) is niet gebouwd. Het model telt per spier per week. De kern van een hoofdoefening houdt wel 2 sets.
- Het getal kracht 8 per spier blijft; de uitleg zegt nu dat het deel boven 2 tot 4 sets per oefening vooral groei is.

## Bron

`docs/onderzoek/Setrendement en volumeprofiel 2026-12-11.md`, backlog I-392, uitslag `docs/onderzoek/i392-uitslag.md`.

## Vervangt

Niets. De vulgraad (ontwerp Forge slim, 14.2) blijft als keuze bestaan.

## Terugdraaien

Kies bij Wat eerst weggaat voor Wie het volst zit, of zet `FORGE_TRIM_ORDER_ADVICE` in `src/engine/strengthSettings.ts` op 'vulgraad'.
