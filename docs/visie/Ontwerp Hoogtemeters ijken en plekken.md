# Ontwerp Hoogtemeters ijken en plekken (stap 3 en 4)

Status: voorstel, 29 november. Alleen tokens uit `src/index.css`, geen nieuwe kleur. Wens: laten zien, niet uitleggen.
Bronnen: `docs/onderzoek/Hoogtemeters met precisie.md` (punt 5 en 6), besluiten 23 en 29 november.

## Grondregel
Eén getal per loop (besluit 23 nov). De tegelstijging verschijnt nergens als getal. Ze is een lijn, een marge en een stip.

## 1. Loopdetail, het hoogteprofiel (`RunDetailCharts.tsx`)
- Het gedempte vlak van `altitudeM` blijft het horloge. Er komt een dunne lijn bij (1 px, `--color-ink`, geen vulling) die de tegels volgt, vanaf hetzelfde beginpunt getekend. Je ziet dus waar het model hoger of lager klimt, zonder getal.
- Alleen als de loop ijkdata heeft. Anders verandert er niets aan het scherm.
- Direct aanraken: tik op het profiel zet de lijn aan of uit (de stand blijft bewaard). Het profiel bevat al `onPointerUp`; dit is dezelfde handeling. Geen blad.
- Onder het profiel één regel in `text-xs`, `--color-ink-dim`, alleen als de lijn aan staat: "Vlak is horloge, lijn is kaart." (7 woorden). Standaard staat de lijn aan en de regel is er dan ook; uit staat de regel weg.
- Achter de i bij het profiel (max 40 woorden): "De lijn rekent de stijging uit de hoogtekaart langs jouw spoor. Daaruit leert ASCEND hoeveel jouw horloge afwijkt. Het getal van de loop blijft dat van je horloge."
- Geen paren of geen posities: niets. Geen foutmelding; een ontbrekende ijking is geen fout.

## 2. Routeblad (`RoutePanel.tsx`, `RouteInfo.tsx`)
- De stijging van een voorstel staat als "ca. 240 m" (`Num` voor het getal, `--color-ink`). Daarachter, kleiner, `--color-ink-dim`: "± 25". Twee tekens, geen zin.
- Leren zie je aan vijf kleine punten achter de marge: gevuld `--color-ink` per paar, leeg als omtrek `--color-control-border`. Bij 3 paren staan er 3 gevuld en 2 leeg; bij 5 of meer verdwijnen ze en blijft alleen de marge. Een lege reeks (0 paren) toont vijf lege punten en de vaste marge. Elk punt 8 px in een rij met een tikdoel van 44 bij 44 px dat de i opent (`aria-label`: "3 van 5 lopen geijkt").
- Achter de i (38 woorden): "Je horloge telt anders dan de hoogtekaart. Na vijf lopen met spoor kent ASCEND dat verschil en wordt de marge smaller. Tot dan geldt een vaste marge." Eén regel op het scherm, verder niets.
- Eerste lus zonder ijkdata: "ca. 240 m ± 50" met vijf lege punten. Geen amber, het is geen waarschuwing.
- Laadstand: de bestaande stand van de routeplanner. Het getal verschijnt pas als de hoogte klaar is, zonder zijsprong (vaste hoogte van de regel). Fout of time-out: de lus zonder marge, getal zoals de routeplanner gaf, en de punten weg.
- Een marge kleiner dan 5 procent bestaat niet (onderzoek). Bijna vlak (onder ongeveer 40 m) staat er "vrijwel vlak" in plaats van een getal.

## 3. Plekken met heuvels, kandidaat zonder route (stap 4)
- Elke kandidaat krijgt rechts een staafje van 4 px breed en 24 px hoog (relatief tot de beste in de lijst, `--color-action`; dit is voortgang, dus mint, en op dit scherm de enige) met eronder een klein getal in `text-xs`, `--color-ink-dim`: "ca. 80 m". Eén getal, afgerond op 10.
- De volgorde is de boodschap: de echte heuvels staan bovenaan. Geen kopje "gerangschikt op reliëf".
- Vlakke kandidaat (onder ongeveer 30 m): geen staafje, alleen "vlak" in `--color-warning`, onderaan de lijst.
- Tegel nog onderweg: staafje als `--color-track` met het getal weg. Mislukt of geweigerd: geen staafje en geen getal, de kandidaat behoudt zijn plek op afstand. Niets meldt zich.
- Achter de i bij de lijst (30 woorden): "Het getal is het hoogteverschil in de buurt, uit één kaarttegel. Het zegt waar heuvels liggen, niet wat je er loopt. De lus rekent dat uit zodra je kiest."
- Een echte lus met marge volgt pas bij de beste twee of drie (stap 6 van het onderzoek), in het routeblad van punt 2.

## 4. Instelling
Eén rij onder Koppelingen en data: "Hoogte ijken", drie keuzes, waarde uit `engine/settingsSummary.ts`, uitleg achter de i.
- Aan (standaard): ijken, lijn en marge tonen.
- Zonder marge: ijken, maar het routeblad toont alleen "ca. 240 m".
- Uit: niet ijken en geen lijn. De tegels voor routes blijven (ander besluit).
- Zin (13 woorden): "ASCEND vergelijkt je horloge met de hoogtekaart om routes eerlijker te schatten."
Waarom deze rij: wie de marge als ruis ervaart heeft een uitweg, en wie niets wil delen met een kaartdienst ook. Een tweede rij is niet nodig. Een knop "ijking wissen" ontbreekt bewust: de paren zijn afgeleide ijkdata en terug te rekenen.

## Woordtelling
Regel profiel 7. Uitleg profiel 33. Marge 2 tekens. Uitleg marge 38. Kandidaat 2 per stip. Uitleg lijst 30. Instelling 13. Geen tekst op een scherm boven de 8 woorden.

## Beweging
De tegellijn tekent zich in 250 ms, `ease-out`, door de opacity van 0 naar 1 (geen lus). De punten en het staafje komen in 150 ms met opacity. In Rustig 150 ms zonder verschuiving, in Uit direct op de eindstand. `mx-chart-in` is al de bestaande klasse en wordt hergebruikt.

## Hergebruik
`Num`, de `InfoButton`, `SettingsRow` en `Card` uit `ui.tsx`, `TextButton` waar een tekstknop nodig is, `mx-chart-in`, `useSheetClose` bij het routeblad dat al bestaat. Geen nieuw blad, geen nieuw token.

## Bewust weggelaten
Een tweede getal (ook niet in een kleine letter). Een tabel of kaart met paren. Een vergelijking horloge-tegel in procenten. Een voortgangsbalk of "level" voor het leren. Een uitklapblok. IJsblauw (het is geen status). Goud of brons. Een melding of voorstel Akkoord: de ijking verandert nooit een doel of planning, alleen het getoonde getal en de marge. Een band "150 tot 250" op de kandidaat (schijnprecisie).

## Vragen
1. Staat de tegellijn standaard aan, of pas na een tik? Advies: aan.
2. Is "ca. 240 m ± 25" goed, of liever alleen "ca. 240 m" met de marge achter de i?
3. Akkoord met één rij met drie keuzes?
