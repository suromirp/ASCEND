# Minder hoogtemeters voorstellen in het blad Route

Datum: 2026-12-13
Status: aangenomen

## Besluit

Geeft de omgeving de hoogtemeters van een looptraining niet, dan stelt het blad Route voor de vraag voor die ene training te verlagen naar de lus die er is, op tien meter. Akkoord verlaagt, Niet nu laat de vraag staan en het voorstel komt er voor dat getal niet terug. Het voorstel toont ook hoe je de meters toch haalt, in de volgorde van de eigenaar: dezelfde helling herhalen, ernaartoe gaan, de loopband. Instelling Minder hoogtemeters voorstellen, advies aan.

## Reden

De amberregel in het blad Route ("Geen helling dichtbij die 10 m of meer boven je plek ligt. Deze lus stijgt 120 m; de training vraagt 300 m.") klopt en stond er bijna altijd. Een regel zonder uitweg is ruis (I-399, eigenaar 13 december, optie 1).

De 300 komt uit het sjabloon van de Lange duurloop (`outdoorTarget.targetElevationM`, `src/data/defaultProgram.ts`), of uit de stap van de week (`elevationGainM`) als die er is (`routeTarget.ts`). Niet uit het doel en niet uit Forge.

## Hoe het werkt

- Het voorstel komt alleen bij een looptraining met hoogtemeters, als de beste lus onder 75 procent van de vraag blijft (`SHORT_ASCENT`, dezelfde grens als de amberregel) en het verlaagde getal minstens 20 m is. Een wandeling die je zelf plant en een wandeltraining (duur leidend) krijgen het niet.
- Akkoord geldt voor deze ene geplande training, op dit toestel, tot de dag voorbij is, zoals de plek van Start bij (`storage/ascentAsk.ts`, één meta-sleutel, niet in de export, geen migratiestap). Het sjabloon, de stap van de week en het doel veranderen niet. Terugzetten staat in het blad. De amberregel verdwijnt omdat de training dan haalt wat hij vraagt.
- Niet nu bewaart het getal dat bleef staan; vraagt de training later een ander getal, dan mag het voorstel weer komen.
- Dezelfde helling herhalen komt alleen als de kaart een helling met bekende hoogte vond en het binnen 20 keer op en neer kan. Ernaartoe gaan is de bestaande rij Buiten plus een helling of trap (`outdoorPlus`) en alleen als er een plek in de gids binnen de rijtijd ligt.
- Loopband: de meters tellen mee als schatting (`proxy` in `capability.ts`), niet als gemeten hoogtemeters; het voorstel zegt dat eerlijk.

## Alternatieven

De amberregel weghalen: de regel klopt en blijft het droge feit. Het sjabloon of de stap van de week verlagen: dat is een inhoudelijke verandering van de planning voor alle weken, en het doel blijft het doel. Stil verlagen: nooit.

## Bron

Eigenaar, 13 december, I-399, optie 1.

## Vervangt

Niets.

## Terugdraaien

Instelling Minder hoogtemeters voorstellen uit (wist de gekozen verlagingen), of Terugzetten bij één training.
