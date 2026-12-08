# Ontwerp: het blad Verloop van de training, visueel (I-341)

Status: voorstel van de ontwerper, 8 december 2026. Er is geen code gewijzigd.
Aanleiding: de eigenaar wil in het blad Verloop van de training zo weinig mogelijk tekst en liever tekens. Nu staat onder een set een zin als "Zelf aangepast." of "Doorgevoerd vanuit set 1, herhalingen aangepast aan set 1 en zelf aangepast.", naast kilo's en herhalingen, het RIR-bolletje en de woorden "zwaarste set".
Gelezen: `docs/architectuur/ontwerp-en-tokens.md`, `docs/werkbriefjes/bediening-en-beweging.md`, `docs/werkbriefjes/forge.md`, `docs/beslissingen/2026-11-09-stem-van-ascend.md` en `2026-11-11-forge-verloop.md`, `src/components/ui.tsx`, `forge/ForgeLogSheet.tsx`, `forge/parts.tsx`, `SheetHeader.tsx` en `engine/forgeLog.ts`.

## Hoe het nu is

Per oefening een kop, per set een regel: nummer ("Set 1", of "W1" voor een opwarmset), dan "60 kg × 8", dan het RIR-bolletje, dan de woorden "zwaarste set" (gedimd). Daaronder, als er iets met de set gebeurde, een zin van 12 px met alle redenen (`SetLine.reason`, samengesteld in `engine/forgeLog.ts#reasonPart` en `joinReasons`). Een set die niet is afgevinkt zegt "nog niet afgevinkt" of "niet gedaan", een weggehaalde set zegt "Weggehaald", een open melding "Nog niet opgelost. ...".

De zin is het probleem: de eigenaar leest hem niet, hij wil in een oogopslag zien welke sets anders gingen dan gepland en welke de zwaarste was.

## De keuze in één alinea

Elke zin wordt een klein teken rechts in de regel. Tekens zijn pictogrammen die al in `src/components/icons.tsx` staan, in gedimde inkt; alleen "let op" is amber. Er komt geen nieuwe kleur en geen mintkleur in de regels, want het enige mint van het blad is de gekozen stand van de schakelaar bovenaan. Kleur is nooit het enige signaal: elk teken heeft een vorm. Naast de schakelaar komt een infoknop die de legenda opent, met alleen de tekens die in deze training voorkomen. De zinnen verdwijnen van het scherm, maar blijven als tekst voor de schermlezer, zodat niets aan precisie verloren gaat.

## De regel van boven naar beneden

Het blad zelf blijft zoals het is: greep, kop met eyebrow en titel, schakelaar Alleen wijzigingen of Alle sets, lijst per oefening. Alleen de regel verandert.

```
Bankdrukken
 W1   40 kg × 10                          
 W2   50 kg × 6                           
 1    60 kg × 8   (2)            omlaag-1  
 2    62,5 kg × 8 (1)  vlag   potlood      
 3    62,5 kg × 6 (0)         minrond     
```

Opbouw van één regel, van links naar rechts:

1. Setnummer, alleen het cijfer: "1", "2", of "W1" voor een opwarmset. Het woord "Set" vervalt op het scherm; de schermlezer zegt "Set 1". Vaste breedte 32 px (nu 48 px), tabular-nums, 14 px, gedimde inkt.
2. Het resultaat: "60 kg × 8" (of "30 s" bij een houdoefening), 14 px, tabular-nums, in volle inkt. Dit is de enige tekst die blijft.
3. Het RIR-bolletje (`RirBubble`, ongewijzigd, gedempt als het niet zelf gekozen is).
4. Rechts uitgelijnd, als er iets te zeggen valt, de tekens van de set (zie hieronder), 20 px per teken op een vlak van 24 px, 4 px ertussen. Hoogstens drie tekens naast elkaar, in een vaste volgorde, zodat dezelfde soort altijd op dezelfde plek staat.

De regel blijft minstens 48 px hoog (12 px lucht boven en onder bij 24 px inhoud). De regel is niet te tikken en hoeft dus geen 44 px tikdoel te zijn; de enige knop is de infoknop (zie Legenda).

## Welk teken voor welke soort regel

Alle tekens komen uit `Icon` (`src/components/icons.tsx`), 16 px getekend op een vlak van 24 px, in `--color-ink-dim` tenzij anders gezegd. Alle woorden hieronder in de tabel van betekenissen staan in de legenda; niets op de regel zelf.

Opwarmset
- Geen teken. Het nummer "W1" en het volledig gedimde resultaat (`--color-ink-dim`) zeggen het al. Opwarmsets hebben geen RIR-bolletje, zoals nu.

Werkset
- Geen teken. Het nummer "1" en het resultaat in volle inkt (`--color-ink`). Een gewone set zonder wijziging is stil; dat is de rust waartegen de tekens opvallen. In Alleen wijzigingen staat hij er niet eens.

Aangepast (je veranderde de set zelf; engine-soort `eigen`)
- Teken: een potlood. Dit teken bestaat nog niet in `icons.tsx`; zie de vraag. Zonder akkoord op een nieuw teken is de terugval een gevulde stip van 8 px in `--color-ink-dim` (geen nieuwe kleur, wel een nieuwe vorm in de legenda).
- Betekenis in de legenda: "Zelf aangepast". Dat de herhalingen door Forge zijn meegerekend (`RECKONED_REPS_FACT`) is detail dat op het scherm vervalt; het staat nog in de tekst voor de schermlezer.

Doorgevoerd (jouw wijziging van een andere set ging hierheen; engine-soort `doorgevoerd`)
- Teken: `omlaag` (het chevron naar beneden) met direct rechts het nummer van de bronset in 12 px, bijvoorbeeld omlaag met "1". Lees: "komt van set 1". Het nummer is wat "vanuit set 1" zei, in één teken. Zonder bronset (oude verloopregel) alleen het chevron.
- Legenda: "Doorgevoerd vanuit de set met het nummer erbij".

Zwaarste set
- Teken: `vlag` (de top), in volle inkt `--color-ink`, met het resultaat daarnaast vet zoals nu. Waarom vlag en geen mint: het besluit van 11 november zegt "geen tweede mint accent", en de vlag past bij de berg zonder aan een beloning te lijken. Geen kroon, geen ster, geen gouden randje.
- Alleen bij minstens twee gedane werksets in de oefening, zoals nu in `linesPerSet`.
- Legenda: "Zwaarste set van deze oefening".

Forge stelde bij (engine-soorten `meegerekend` en `bijgestuurd`)
- Teken: `pijlrechts` in gedimde inkt. De richting (lichter of zwaarder) is al te zien aan de kilo's die er staan en komt niet in het teken.
- Legenda: "Forge stelde deze set bij".

Let op (engine-soorten `onder` en `past-niet`)
- Teken: `minrond` in `--color-warning` (amber, de bestaande kleur voor let op). Het resultaat in de regel blijft in volle inkt; alleen het teken is amber, zodat amber niet over de hele lijst uitsmeert.
- Legenda: "Let op: onder het bereik, of geen gewicht van het toestel past". Het precieze bereik ("8 tot 10 herhalingen") komt niet op de regel; het staat in de legenda niet, het staat voor de schermlezer, en op het Forge-scherm zelf staat het voorschrift per set al.
- Alleen een open melding `past-niet` (nog niet opgelost, alleen tijdens de training, `SetLine.open`) houdt één korte regel tekst onder de set, 12 px, amber: "Past niet op dit toestel". Dat is de enige zin die blijft, omdat het een open vraag aan jou is en geen afgehandeld feit. Zodra je de set aanpast, afvinkt of weghaalt verdwijnt de regel en blijft het teken.

Spotter (`spotter`)
- Teken: `schild`, hetzelfde als op het Forge-scherm (`ExerciseBlock.tsx`), gedimd. Alleen in Alle sets, want de spotterregel telt niet als wijziging.
- Legenda: "Zonder spotter minstens 1 over".

Zelf toegevoegd (`toegevoegd`)
- Teken: `plus`, gedimd. Legenda: "Zelf toegevoegd".

Zelf weggehaald (`weggehaald`, zonder terugkeer)
- Teken: `minrond` is al amber, dus hier `wissen`, gedimd, met het setnummer doorgestreept en zonder resultaat. De zin "Weggehaald" vervalt. Een set die weggehaald en weer toegevoegd werd krijgt `plus` en geen aparte zin meer ("weggehaald en weer toegevoegd" vervalt).
- Legenda: "Zelf weggehaald".

Niet gedaan of nog niet afgevinkt (`done === false`)
- Teken: `gepland` (het lege rondje; in de stemgids is gepland gestippeld en gedaan vol), gedimd, en de hele regel in gedimde inkt zoals nu. De woorden "niet gedaan" en "nog niet afgevinkt" vervallen op het scherm; de schermlezer houdt ze.
- Legenda: "Niet afgevinkt, of niet gedaan".

Meerdere tekens bij één set komen naast elkaar, in deze volgorde van links naar rechts: zwaarste (vlag), dan let op, dan Forge stelde bij, dan aangepast of doorgevoerd, dan toegevoegd of weggehaald, dan spotter. Een set kan zo "vlag, potlood" zijn. Een opwarmset krijgt alleen niet-gedaan of toegevoegd of weggehaald.

## De legenda

- Plek: naast de schakelaar Verloop toont, op dezelfde regel rechts, de `InfoButton` uit `ui.tsx` (44 bij 44 px, het rondje van 24 px, label "Uitleg van de tekens"). De schakelaar krijgt de rest van de breedte. Op 360 px blijft ruim 280 px voor de schakelaar over.
- Opent een blad, door `Sheet` uit `src/components/settings/Sheet.tsx` (zoals het uitlegblad van een training, besluit 10 november): greep, eyebrow "Verloop", titel "De tekens", sluitknop 44 px, `useSheetClose`, `ref={sheetRef}` en `SheetGrip` zitten daar al in. Een blad boven een blad is een bestaand patroon, de terugknop sluit eerst de legenda.
- Inhoud: één regel per teken dat in dit verloop voorkomt, het teken links op dezelfde maat en in dezelfde kleur als in de lijst (hetzelfde onderdeel, zodat ze nooit uit elkaar lopen), rechts de uitleg van hoogstens een zin, 14 px. Volgorde zoals de volgorde van tekens op de regel. Voorbeeld van de woorden:
  - Vlag: Zwaarste set van deze oefening.
  - Rondje met min (amber): Let op, onder het bereik of geen gewicht past.
  - Pijl naar rechts: Forge stelde deze set bij.
  - Potlood: Zelf aangepast.
  - Chevron met nummer: Doorgevoerd vanuit die set.
  - Plus: Zelf toegevoegd.
  - Kruis: Zelf weggehaald.
  - Schild: Zonder spotter minstens 1 over.
  - Open rondje: Niet afgevinkt, of niet gedaan.
  - Bolletje met cijfer: Herhalingen die je overhoud (RIR). Een omlijnd bolletje is het doel, niet zelf gekozen.
- Een legenda met tekens die er niet staan is ruis: alleen wat in de huidige lijst voorkomt, en altijd het RIR-bolletje als er een staat. Zo is de legenda bij een rustige training twee of drie regels.
- Stemgids: elke uitleg is korter dan 40 woorden, hoogstens drie korte punten per onderwerp (hier zijn het regels van een lijst, geen onderwerpen), droog feit eerst, zonder gedachtestreepjes.

## Staten

- Leeg: ongewijzigd. De tekst "Nog niets veranderd." of "Geen wijzigingen, alles volgens schema." (`forgeLogEmptyText`) blijft; het is een lege lijst waar één zin op zijn plaats is. De infoknop verdwijnt dan (geen tekens om uit te leggen).
- Laden: er is niets te laden; de regels komen uit `workout` of `logged` en worden meteen berekend. De legenda gaat alleen over wat al op het scherm staat, dus ook daar geen wachttijd en geen tijdsgrens nodig.
- Fout: een kapotte regel (geen kilo's, geen herhalingen) toont alleen setnummer en tekens; een set zonder tekst om te tonen blijft staan zoals nu (niets weggooien). Een onbekende soort wijziging krijgt geen teken en geen legenda-regel.
- Tijdens de training en in het logboek is de regel hetzelfde (`ForgeLogSheet` heeft beide voeders); in het logboek is niets "nog niet afgevinkt", alleen "niet gedaan".

## Beweging

Geen nieuwe beweging. De legenda opent met de bestaande `animate-sheet-in` en sluit met `animate-sheet-out`, 200 ms, ease-out, geen lus; in Rustig en Uit staat hij meteen op de eindstand (de klassen regelen dat). De tekens verschijnen op de eindstand, zonder inschuiven.

## Hergebruik

- `Icon` (`vinkje` niet nodig; `vlag`, `pijlrechts`, `minrond`, `omlaag`, `plus`, `wissen`, `schild`, `gepland`; eventueel nieuw `potlood`).
- `RirBubble` uit `forge/parts.tsx` (ongewijzigd).
- `InfoButton` uit `ui.tsx` voor de infoknop; `Segmented` en `Card`, `SheetGrip` blijven.
- `Sheet` uit `settings/Sheet.tsx` voor de legenda.
- Tokens: `--color-ink`, `--color-ink-dim`, `--color-warning`, `--color-card-border`. Geen nieuwe tokens, geen hex.

## Wat dit bewust niet doet

- Geen nieuwe kleur, token, letter of indeling buiten dit blad. De schakelaar, de oefeningskoppen, het kaartvlak en het blad zelf blijven.
- Geen mint op de regels, geen goud of brons, geen sterretjes of badges voor de zwaarste set.
- Geen tekens kleiner dan 16 px getekend en niets onder 12 px; het bronnummer bij doorgevoerd is 12 px.
- Geen uitklapblokjes. De uitleg staat in een eigen blad achter de infoknop.
- Geen wijziging in het verloop zelf (`ForgeEvent[]` blijft append-only) of in de opslag; geen migratie.
- Geen tik op een regel die een zin of detailblad opent (zie de vraag); de zinnen zijn alleen nog voor de schermlezer.
- De instelling Verloop toont (Alleen wijzigingen of Alle sets) en de stip bij het verloop blijven zoals ze zijn.

## Voor de bouwer

Engine (`src/engine/forgeLog.ts`, logica hoort daar, niet in de component):
- Voeg aan `SetLine` een veld `marks` toe: een lijst van soorten uit `'eigen' | 'doorgevoerd' | 'forge' | 'let-op' | 'spotter' | 'toegevoegd' | 'weggehaald'`, elk met voor `doorgevoerd` het optionele bronnummer (het bestaande `ForgeEvent.via`). Afleiden in `linesPerSet` uit dezelfde gebeurtenissen als `reason`: `eigen` naar eigen; `doorgevoerd` naar doorgevoerd met `via`; `meegerekend` en `bijgestuurd` naar forge; `onder` en `past-niet` naar let-op; `spotter` naar spotter; `toegevoegd` en `weggehaald` naar toegevoegd en weggehaald (een weggehaalde set die terugkwam krijgt alleen toegevoegd). Ontdubbeld, in de vaste volgorde hierboven.
- `reason` blijft bestaan en blijft de bron voor de tekst van de schermlezer en voor de tests; verwijder hem niet. `reasonPart` en `joinReasons` blijven.

Component (`src/components/forge/ForgeLogSheet.tsx`, hoogstens een klein nieuw bestand ernaast, bijvoorbeeld `ForgeLogMarks.tsx`, dat door de regel en de legenda wordt gedeeld):
- `Line` toont: nummer, resultaat, `RirBubble`, tekens. De `<p>` met `reason` wordt een `aria-label` (of een visueel verborgen tekst) op de regel zodat de schermlezer de zin houdt, plus het setnummer als "Set 1".
- Eén onderdeel `SetMark` per soort, hergebruikt in de regel en de legenda.
- Infoknop naast `Segmented`, alleen als er regels zijn; de legenda toont alleen de tekens die voorkomen.
- Alleen een open `past-niet` houdt een tekstregel.

Tekenreeksen die op het scherm vervallen (in `ForgeLogSheet.tsx`, de regel zelf):
- `Set ${l.set}` (wordt `l.set`; aria-label houdt "Set 1")
- `Weggehaald` (wordt teken `wissen` met het doorgestreepte nummer)
- `zwaarste set` (wordt teken `vlag`)
- `niet gedaan` en `nog niet afgevinkt` (wordt teken `gepland` en gedimde regel)
- `Nog niet opgelost. ${l.reason}` (wordt het amber teken plus de ene regel "Past niet op dit toestel")
- De hele `l.reason`-alinea onder de regel, dus alle zinnen die `reasonPart` bouwt: "bijgestuurd met Lichter", "doorgevoerd vanuit set N", "doorgevoerd uit je eigen wijziging", "gewicht zelf aangepast", "zelf aangepast", "lichter gezet omdat set N zwaarder ging dan Forge vroeg", "zwaarder gezet omdat set N beter ging dan Forge vroeg", "herhalingen aangepast aan set N", "herhalingen aangepast aan je vorige set", "onder het bereik van X tot Y herhalingen met Z over", "geen gewicht van dit toestel past", "zonder spotter minstens 1 over", "zelf toegevoegd", "zelf weggehaald", "weggehaald en weer toegevoegd", en `RECKONED_REPS_FACT` ("Herhalingen door Forge meegerekend.").

Tekenreeksen die blijven: "Verloop van de training" (titel), "Verloop toont" (schakelaarlabel), "Alleen wijzigingen", "Alle sets", `forgeLogEmptyText`, de oefeningsnamen, het resultaat (`stateText`), "s" bij tijd, het `aria-label` van `RirBubble` ("2 over", "2 over, het doel, niet zelf gekozen").

Nieuw: "Uitleg van de tekens" (label infoknop), "Verloop" (eyebrow) en "De tekens" (titel) van de legenda, de legendawoorden hierboven, "Past niet op dit toestel" (open past-niet). Alle zonder gedachtestreepjes.

Let op bij de bouw:
- `src/engine/forgeLogLines.test.ts` en `forgeLog.test.ts` toetsen `reason` en blijven groen; voeg een test toe voor `marks` per soort en de volgorde, en dat `reason` gelijk blijft.
- De tekstkaart (`npm run kaart:vergelijk`) verandert: de woorden verdwijnen uit het blad. Verklaar elk verschil.
- Sheet-scan: `sheetDrag.scan.test.ts`; de legenda gaat door `Sheet` en voldoet vanzelf.
- Lookout: 360 en 390 px, de drie tekens naast elkaar in één regel (vlag, let op, aangepast) mogen de resultaatkolom niet breken, schermlezertekst, Rustig en Uit, en het contrast van `--color-warning` op de kaart (ook in het lichte thema van `src/index.css`).
- `docs/kennisindex/bronnen.json` krijgt een regel voor dit document, daarna `npm run kennisindex` en `npm run kennisindex:vergelijk` ("Geen verschil met docs/kennisindex/.").
- Een besluit in `docs/beslissingen/` dat `2026-11-11-forge-verloop.md` aanvult (niet herschrijven): de zinnen zijn tekens geworden, de zwaarste set is een vlag.

## Samenvatting

De zinnen onder elke set worden kleine tekens rechts in de regel: een vlag voor de zwaarste set, een potlood voor zelf aangepast, een chevron met het bronnummer voor doorgevoerd, een pijl voor door Forge bijgesteld, een amber rondje met min voor let op, een plus of kruisje voor toegevoegd of weggehaald, een schild voor de spotter en een leeg rondje voor niet gedaan. De uitleg staat in een legenda achter een infoknop naast de schakelaar, met alleen de tekens die in de training voorkomen. Er komt geen nieuwe kleur of token bij, mint blijft voor de schakelaar alleen, en de zinnen blijven alleen over als tekst voor de schermlezer. Eén zin blijft zichtbaar: een open melding dat geen gewicht past.

## Vragen aan de eigenaar

1. Mag er één nieuw teken bij in `icons.tsx`, een potlood voor "zelf aangepast"? Advies: ja. Zonder antwoord gebruikt de bouwer een gevulde stip van 8 px in gedimde inkt.
2. Wil je dat een tik op een regel met tekens de volledige zin toont (de oude tekst, in een klein blad per set), of is de legenda genoeg? Advies: alleen de legenda. Zonder antwoord komt er geen tik op de regel.
3. Is de vlag goed voor de zwaarste set? Alternatief is vet met een streepje links in volle inkt, zonder pictogram. Advies: vlag. Zonder antwoord wordt het de vlag.
