# De avond ervoor staat direct onder de missie

Datum: 2026-11-29
Status: aangenomen

## Besluit

De kaart De avond ervoor staat op Vandaag direct onder de missie, boven de meldingen en Je dag. Verder verandert er niets aan de kaart: alleen tekst, geen knop, geen accent.

## Reden

De kaart verschijnt pas vanaf de gekozen tijd op de avond. Dan is de training van vandaag meestal gedaan en is morgen de vraag; onderaan de pagina, onder Je dag en de meldingen, zag je hem pas na scrollen. De ochtendvraag, de andere kaart die direct onder de missie staat, verschijnt niet op de avond, dus ze staan nooit samen.

## Alternatieven

Een plek in `TODAY_CARD_RANK` boven de missie. Niet gekozen: daar staan kaarten die iets van vandaag vragen, en de missie van vandaag blijft het eerste wat je ziet. Onderaan laten staan. Niet gekozen: het advies van Sherpa op 14 november was de plek direct onder de missie.

## Bron

Advies Sherpa 14 november (backlog, Bouwrij), besluit van de coördinator 29 november; `docs/beslissingen/2026-11-11-avond-ervoor.md`.

## Vervangt

Alleen de plek uit `2026-11-11-avond-ervoor.md` (onder Je dag); de rest geldt.

## Terugdraaien

Zet `<EveningBeforeCard />` in `src/pages/Today.tsx` terug onder `<MorningDeepLink />`.
