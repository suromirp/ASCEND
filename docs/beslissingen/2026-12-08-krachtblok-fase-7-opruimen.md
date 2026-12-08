# Krachtblok-wizard fase 7: opruimen en uitleg

Datum: 2026-12-08
Status: aangenomen

## Besluit

Het blad Krachtblok heeft nog één rij die naar de Krachtblok-pagina gaat (Krachtblok aanpassen, of Nieuw blok bij een voorbij blok). De rijen Doel, Trainingen en Focus zijn weg; het blad toont het doel en de nadruk als feit ("Doel: Spiermassa", "Meer: rug en armen. Onderhouden: borst.") en na het afsluiten van een bergdoel bij Sterk voor de berg één regel: "Je bergdoel is afgesloten. Past je Krachtblok nog?". `focusTargets` blijft staan.

## Reden

De wizard doet het kiezen; drie rijen die naar dezelfde pagina wijzen waren dubbel werk en `Focus telt alleen bij Slim.` klopte niet meer (het doel en de niveaus tellen ook bij Vast). `focusTargets` rekent nog voor een blok zonder niveaus per groep. Dat blok kan nog lopen (een oude back-up, of een nadruk uit de tijd van het oude blad) en weghalen verandert dan stil de sets in zijn week, wat tegen "planning verandert alleen met Akkoord" ingaat. Bewijs dat er geen zo'n blok meer actief is staat nergens in de code.

## Alternatieven

- `focusTargets` nu weghalen en een blok zonder niveaus laten rekenen als zonder nadruk: stille verandering van een lopende week, niet gekozen.
- De regel bij Doel afsluiten met een knop die de wizard opent: de rij Krachtblok aanpassen staat er al direct onder.
- `musclePriorities` en `muscleMaintenance` van het afgesloten blok aanbieden als focusvoorstel (I-316, tweede helft): geen code schrijft die velden en geen motor leest ze; niet gebouwd, zie de backlog.

## Bron

`docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (onderdeel 9 en Fase 7), I-313 en I-316 in `docs/backlog.md`.

## Vervangt

Vult `2026-12-03-krachtblok-een-plek.md` aan (het blad verwijst nu met één rij door); niets wordt herschreven.

## Terugdraaien

De drie rijen staan in de git-geschiedenis van `src/components/forge/KrachtblokSheet.tsx`. De regel bij Doel afsluiten verdwijnt met `mountainClosedLine` in `src/engine/blockGoalClosed.ts`.
