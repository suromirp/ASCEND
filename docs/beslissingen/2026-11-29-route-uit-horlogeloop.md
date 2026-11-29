# Route uit een horlogeloop bewaren

Datum: 2026-11-29
Status: aangenomen (advies, de eigenaar gaf geen antwoord; via de coördinator)

## Besluit

In het blad van een gedane loop of wandeling buiten van je horloge staat Bewaar deze route. Het spoor van een loop wordt nooit bewaard. Pas na jouw tik haalt ASCEND het spoor van die ene loop opnieuw op bij de bron (intervals.icu), met een grens van 15 seconden en alleen tijd, afstand, hoogte en spoor. Daarvan maakt de app een route van hoogstens 800 punten bij de plek waar de loop begint, en laat het spoor dan los. Alleen de route wordt bewaard, net als bij een lus uit de Briefing.

- Ligt er bij de start geen plek van je, dan wordt er niets bewaard en staat er Bewaar als plek. Die tik haalt het spoor nog een keer en bewaart plek en route samen; de plek heet "Start van je loop" met de datum en is aan te passen bij Je plekken.
- Dezelfde route twee keer geeft er één. Hoort de loop bij een geplande training, dan telt hij mee in `chosenFor`.
- Weet het toestel dat de activiteit geen spoor heeft, dan is er geen rij. Zonder tik geen aanroep.
- Code: `storage/watchRoute.ts`, `engine/placeRoutes.ts#keepWatchTrack`, `components/WatchRouteRow.tsx`.

## Reden

Vraag 3 van `2026-11-11-plekken-antwoorden.md` (advies: ja, alleen op jouw tik) en I-210. Het spoor blijft buiten de opgeslagen reeksen (`models/activityStreams.ts`); de route is wat je wilt houden.

## Alternatieven

- Het spoor bij de import bewaren: botst met de regel dat een spoor nooit bewaard wordt.
- Een blad met een naam bij Bewaar als plek: een extra stap; de naam is achteraf aan te passen.

## Bron

`docs/visie/Ontwerp Plekken en routes.md` (Route bewaren uit een buitenloop met spoor), backlog I-210.

## Vervangt

Niets. Vult `2026-11-11-plekken-antwoorden.md` punt 3 in.

## Terugdraaien

De rij weghalen uit `LogDetailSheet`; bewaarde routes met `source: 'watch'` blijven gewone routes die je kunt wissen.
