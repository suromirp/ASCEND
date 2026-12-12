# Samenvoegen en bijvullen: opslag, week, telling en scope

Datum: 2026-12-12
Status: aangenomen

## Besluit

De vier vragen uit het ontwerp `docs/onderzoek/Ontwerp samenvoegen en bijvullen 2026-12-12.md` (I-382 en I-387) zijn beantwoord met het advies:

1. Opslag: twee optionele velden op `PlannedSession`, `forgeAdd` op de gastheer en `mergedInto` op de gast. Geen nieuw sjabloon, geen `trim` of `addedExercises`, en geen log wordt geschreven of geraakt.
2. Samenvoegen kan alleen binnen dezelfde week als de gemiste training (maandag tot en met zondag).
3. Een samengevoegde gast telt als niet gemist en niet als extra training: de reeks breekt niet en niets telt dubbel. Het volume zit in het log van de gastheer.
4. Afgekapte trainingen vallen nu buiten scope. Bijvullen kijkt alleen naar gemist; afgekapt meetellen (met een feit `shownSets` op nieuwe logs) vraagt later een eigen besluit.

## Reden

- `trim` is het inkorten van een horlogelog en `addedExercises` een voorkeur per sjabloon; geen van beide draagt een samenvoeging van één dag. Twee velden op de rij zijn plan, geen historie, en hebben net als `catchUp` en `fixed` geen migratiestap nodig.
- Dezelfde weekgrens als het gemist-venster en het weekvolume: wat niet past vervalt zonder schuld.
- Of een gast is opgegaan is nooit een vlag: `engine/sessionMerge.ts#mergedGuestIds` leidt het af (wederkerig, zelfde week, gastheer niet overgeslagen, gedaan of nog niet voorbij). Vervalt de gastheer, dan leest de gast vanzelf weer als gemist. Dat volgt "klaar is nooit een vlag".
- Afgekapt is zonder `shownSets` niet betrouwbaar terug te rekenen; gemist wel.

## Alternatieven

- Een tijdelijk sjabloon: een derde soort gegenereerd sjabloon, vergroot het wezenprobleem. Niet gekozen.
- Een sleutel per rij-id in `strengthModel`: dan heeft de afleiding van de stand instellingen nodig op ongeveer elke plek die gemist telt. Niet gekozen.
- Samenvoegen over de weekgrens: vermengt twee weekdoelen. Niet gekozen.
- De gast als gedaan tellen: telt dubbel met de gastheer. De gast als gemist laten tellen: breekt de reeks voor iets dat wel gedaan is. Beide niet gekozen.

## Bron

Het ontwerp hierboven (hoofdstuk 4 en de vragen aan de eigenaar), de backlog (I-382, I-387) en de opdracht van de coördinator die de antwoorden met het advies doorgaf (besluit `2026-12-08-hoofdchat-geeft-opdrachten-door.md`, antwoorden op open vragen).

## Vervangt

Niets.

## Terugdraaien

Stap 1 schrijft nog niets: zolang er geen voorstel met Akkoord bestaat (stap 4), staan de velden nergens. Terugdraaien is de velden en de afleiding weghalen; een back-up met de velden importeert dan nog, want onbekende optionele velden op een rij doen niets. Na stap 4 zet Ongedaan maken de twee rijen terug zolang de gastheer niet gelogd is.
