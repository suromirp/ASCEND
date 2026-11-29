# Hoogte ijken: een kaartlijn in het profiel en een marge bij de lus

Datum: 2026-11-29
Status: aangenomen (Sherpa Hoogtemeters namens de coördinator; open punten bij de eigenaar onderaan)

## Besluit

Stap 3 van Hoogtemeters met precisie, naast het besluit van 23 november (één getal per loop).

- Bij het importeren van een loop met spoor legt ASCEND de hoogtekaart van Mapterhorn langs dat spoor (om de 25 m een punt, dezelfde teller als een lus) en bewaart een ijkpaar op het log: de stijging van het horloge, die van de kaart, en de kaarthoogte op de punten van de lijn van de loop (`SessionLog.heightCheck`, `models/heightCheck.ts`). Alleen na je ja op de eerste routevraag, waar die aanvraag ook genoemd wordt; zonder dat ja gaat er na een loop niets de deur uit (Pathfinder, doorloop). Het spoor zelf wordt nooit bewaard. Bij deze aanvraag gaat er niets naar PDOK, want die zou twee precieze punten van je echte spoor krijgen.
- Het paar is afgeleid en append-only zoals `runDetail`: één keer toegevoegd, gebonden aan de totalen, nooit een verandering van een gemeten getal. Een beschadigd paar valt bij het inlezen van een back-up als geheel weg (`migrateLogHeightCheck`); het schemanummer schuift niet.
- Het getal van de loop blijft dat van het horloge. Het paar verschijnt nergens als getal.
- Loopdetail: in het hoogteprofiel een dunne lijn in inkt over het gedempte vlak van het horloge, vanaf hetzelfde beginpunt. Eronder één tikbare regel: "Vlak is horloge, lijn is kaart." Een tik zet de lijn uit ("Kaartlijn tonen") en weer aan. De stand geldt zolang het scherm open is.
- Routeblad: achter de hoogtemeters van een lus "± 25 m". Tot vijf paren een vaste marge uit het onderzoek (Lidar de grootste van 10 m en 10 procent, een model van 30 m of de hoogte van de routeplanner de grootste van 20 m en 20 procent), met vijf kleine punten die tonen hoeveel lopen al geijkt zijn. Vanaf vijf paren schuift je eigen afwijking (de scheefstand van horloge tegen kaart plus de spreiding) er langzaam in, volledig bij tien paren, begrensd tussen 5 en 30 procent. Vrijwel vlak: geen marge.
- De ijking verandert alleen de marge, niet het getal van de lus, de keuze van de lus, een doel of een planning. Er is dus geen voorstel met Akkoord nodig.
- Instelling "Hoogte ijken" in de route-bundel naast "Hoogtemeters bij twijfel", één rij met drie keuzes: Aan (advies), Zonder marge, Uit. Uit haalt na een loop geen tegels op; de tegels voor een lus (stap 2) blijven.

## Reden

De wens van de eigenaar van 29 november: laten zien in plaats van uitleggen, en "het verschil tussen model en tegel zichtbaar in het profiel zelf". Pathfinder adviseerde vooraf geen modelgetal in het loopdetail; dat blijft zo: een lijn zonder getal. Cartographer wilde de instelling onder Koppelingen en data; Pathfinder in de route-bundel, omdat het een keuze over routes is en daar ook "Hoogtemeters bij twijfel" staat. De route-bundel wint; de drie keuzes zijn die van Cartographer omdat ze zeggen wat je ziet.

Het getal van de lus blijft ongemoeid, ook na vijf paren: een gecorrigeerd getal zou afwijken van wat de planner zocht (Hoogtemeters bij twijfel, de grens van Langer voor hoogtemeters) en van de regels die erover gaan. De scheefstand zit daarom in de marge.

## Alternatieven

- Het gecorrigeerde getal tonen (horloge gedeeld door kaart maal de lus). Afgewezen om de reden hierboven; kan later als de planner er zelf mee rekent.
- De marge pas vanaf vijf paren tonen (Pathfinder). Afgewezen: de vaste marge is eerlijk vanaf de eerste lus, en de punten laten zien dat het leert.
- Een tikdoel op de punten dat de uitleg opent. Kan niet: de lus is zelf al een knop. De uitleg staat bij de instelling.
- Stap 4 (plekken rangschikken met één tegel) in dezelfde ronde. Uitgesteld: het advies voor een plek wordt zonder tik berekend, dus een tegel per kandidaat zou je omgeving de deur uit sturen zonder dat je iets vroeg. Dat is een keuze voor de eigenaar, en het zichtbare deel wacht op de plekkaart.

## Bron

`docs/onderzoek/Hoogtemeters met precisie.md` punt 5, `docs/visie/Ontwerp Hoogtemeters ijken en plekken.md`, het besluit van 23 november over één getal per loop, `docs/beslissingen/2026-11-29-hoogte-uit-tegels.md`, de wens van de eigenaar van 29 november (via de coördinator).

## Vervangt

Niets. Vult het besluit van 23 november aan.

## Terugdraaien

De instelling op Uit zet het voor één gebruiker uit. In de code: de aanroep `heightCheckOf` in `storage/activityDetail.ts` weghalen, `pairs` uit `LoopRow` en `mapLine` uit `DistanceCharts`. Bestaande paren blijven onschadelijk op de logs staan en reizen mee in een back-up.

## Open bij de eigenaar

- De kaartlijn staat standaard aan (advies van Cartographer). Liever pas na een tik?
- "± 25 m" op het scherm (advies) of alleen achter de i?
- Stap 4: mag ASCEND voor het advies van een plek zonder tik één hoogtetegel per kandidaat ophalen? Advies: ja, alleen bij een heuveltraining, met een zin in de privacytekst. Zonder antwoord blijft stap 4 liggen.
