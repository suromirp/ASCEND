# Sleuteltocht en Langer en rijd

Datum: 2026-11-29
Status: aangenomen

## Besluit

De plekregel (`src/engine/placeAdvice.ts`) herkent een sleuteltocht en laat die voor de buitenklok gaan (regel K, I-186). Houdt alleen regel 0 de rit tegen, dan stelt de Briefing voor die ene training langer te maken: Maak hem Z minuten en rijd (I-185), een voorstel met Akkoord en Liever niet, instelbaar als Langer maken voor de rit (advies Aan).

## Reden

Het onderzoek `docs/onderzoek/Echte heuvels of thuis.md` noemt de generale repetitie en de eerste keer met het tochtgewicht als de wandelingen die de rit waard zijn om wat je test, niet om de afdaling alleen (regel C punt 2). Bij regel 0 wil het een voorstel in plaats van alleen de zin dat de training te kort is.

De regels, deterministisch en zonder AI:

- Generale repetitie (`src/engine/keyHike.ts`): de langste open geplande wandeling van 56 tot 10 dagen voor de tocht, minstens 180 minuten, bij gelijke lengte de eerste, en in dat venster nog geen even lange wandeling gelogd. Zonder planning geen generale repetitie. De 180 minuten zijn een praktijkregel (ongeveer een tochtdag).
- Eerste keer met het tochtgewicht: de rugzak van deze training (de ladder van het programma, anders het sjabloon) is minstens `Program.packTargetKg`, geen log droeg dat al en geen eerdere open geplande wandeling vraagt het. Gaan beide op, dan telt de generale repetitie.
- Pijn (regel E) en de afbouw (de laatste 10 dagen) gaan voor de sleuteltocht. Regel 0 blijft gelden.
- Regel 0 rondt de lengte waarop de rit loont naar boven af op 5 minuten. Dat ene getal staat in de zin, in het voorstel en in het blad Waarom dit advies.
- Langer en rijd (`src/engine/longerForDrive.ts`): alleen bij regel 0, een geplande training die niet gelogd, overgeslagen of voorbij is, zonder een lengte die je zelf vastzette, en nooit langer dan twee keer de huidige lengte. Akkoord schrijft via `commitPlanChange` één wijziging op dezelfde dag met de nieuwe lengte (trigger `place_longer`); de rij krijgt het slot van een aangenomen voorstel en Ongedaan maken zet hem terug.
- Liever niet staat per training in de instellingen (`routeLongerDeclined`, id's van de rijen, hoogstens 200), niet als veld op `PlannedSession`. Een veld op de rij kan stil verdwijnen bij weekDiff of een ander voorstel. Het id blijft gelijk als de training verschuift.
- Geen schemaversie: beide velden zijn optioneel en additief, opgeschoond in `src/storage/backupClean.ts` (`migrateLongerForDrive`) en bij samenvoegen verenigd (`src/storage/backupMerge.ts`).

Drie vragen van Cartographer zijn op advies beslist, omdat de eigenaar niet bereikbaar was: de grens van twee keer, het slot bij Akkoord en een weg terug na Akkoord.

## Alternatieven

- Liever niet als veld op de geplande training: verworpen, zie hierboven.
- Het voorstel ook in het routeblad: verworpen (Pathfinder), één plek om te antwoorden.
- Een back-to-back weekend en de mijlpalen (schoenen, rugzak, stokken) als sleuteltocht: nog niet, de regel herkent ze niet.

## Bron

`docs/onderzoek/Echte heuvels of thuis.md`; ontwerp `docs/visie/Ontwerp langer en rijd.md`; I-185 en I-186 in `docs/backlog.md`.

## Vervangt

Niets. Vult `2026-11-29-advies-eerst.md` aan.

## Terugdraaien

De instelling Langer maken voor de rit op Uit zet het voorstel stil. De sleuteltocht gaat eruit door `keyHikeOf` in `placeAdvice.ts` niet meer aan te roepen; er is niets opgeslagen dat dan weg moet.
