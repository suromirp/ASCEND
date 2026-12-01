# Forge spierkaart: trekken en armen (1 december 2026)

Onderdeel van I-240 (onderwerp A4 van `Forge diepteonderzoek plan 2026-12-01.md`). Dit is onderzoek, geen besluit. Elk gewicht hieronder is een voorstel voor een engine-regel. De huidige toekenning staat in `src/data/exercises.ts` (primary telt 1, secondary 0,5). In `docs/onderzoek/` stond over deze familie nog niets (de vijf batches `Bronnen bij de uitleg van oefeningen` noemen deze oefeningen niet), dus dit is nieuw werk.

Labels: [Zeker] is meerdere goede studies of een meta-analyse, of eenduidige standaardanatomie. [Waarschijnlijk] is één studie of afgeleid uit goed bewijs. [Gok] is afleiding of praktijkkennis. Anatomie is afgeleid uit gangbare kinesiologie (Neumann, Kendall). Die boeken heb ik niet zelf kunnen openen, dus dat deel is kennis uit de standaardleer en geen geverifieerde bron.

## Inleiding en algemene regels

- Gewicht 1 is drijver, 0,5 duidelijke helper, 0,25 kleine helper. De app kent nu alleen 1 en 0,5. Een 0,25 bestaat nog niet; waar ik het noem is het een voorstel om te overwegen of anders weg te laten (dan 0).
- Biceps bij trekken: 0,5 is verdedigbaar. In een studie met 29 onervaren mannen groeiden de elleboogbuigers na 10 weken lat pulldown (zonder curls) even veel als na 10 weken curls (zonder pulldown), ongeveer 6 procent bij beide [T9]. Bij getrainde mannen gaf het toevoegen van curls aan compound werk geen extra groei van de elleboogbuigers in 8 weken [T23, T24]. Dat pleit voor 0,5, bij onervaren eventueel hoger, en tegen een gewicht van 0,25. [Waarschijnlijk]
- Armgewrichten: de brachialis kruist alleen de elleboog en werkt dus bij elke curl en elke trekbeweging met gebogen elleboog. In de app valt de brachialis het eenvoudigst onder `biceps`. De brachioradialis valt onder `forearms`. Dit is anatomie [Zeker], hoe de app de groepen indeelt moet de bouwer bevestigen.
- Grijpkracht: `forearms` bij trekoefeningen is meestal grijpwerk. Grijpen is isometrisch en bouwt weinig spier door het volume. Voorstel: 0,25 of niet meetellen voor volume, wel als beperking meenemen (bij zware roeien en pull-ups houdt de greep het eerst op, dan is straps of een machine een gelijkwaardige vervanger). [Gok]
- `upper_back` en `traps` overlappen in de praktijk (middelste en onderste trapezius, rhomboideus versus bovenste trapezius). Om dubbel tellen te voorkomen: `traps` alleen voor de bovenste trapezius, `upper_back` voor middelste/onderste trapezius, rhomboideus en teres major. Als de app de groepen anders bedoelt, moet dat eerst worden vastgelegd. [Gok]
- EMG meet hoe actief een spier is, niet hoeveel hij groeit. Hogere EMG geeft geen betrouwbare voorspelling van meer hypertrofie [T22, Zeker]. Ik gebruik EMG hier alleen om te zien welke spier meewerkt, nooit om groei te claimen. De EMG-studies zijn bovendien klein (7 tot 25 proefpersonen, vaak mannen).
- Groeiverschillen per regio bij trekken (lats, bovenrug) zijn voor zover ik kon vinden niet gemeten. Een MRI-studie lat pulldown tegen roeien staat wel geregistreerd, maar had nog geen resultaten (zie het slot). Alleen voor de elleboogbuigers (curls) is regionale groei gemeten.
- Spierlengte bij curls: de uitkomst is gemengd. Preacher gaf meer groei distaal en incline meer proximaal bij vrouwen [T1], maar een studie met mannen vond geen verschil in regio of tussen lange en korte lengte [T4], en lage belasting met bloedstroombeperking ook niet [T5]. Een betere reden om curls op meer plekken in het bereik te variëren is er dus niet, maar de variatie schaadt ook niet.
- Elleboog bereik: trainen in het deel dicht bij gestrekte elleboog gaf meer groei dan het deel met gebogen elleboog, vooral distaal [T3, T6]. Volledig bereik tegen gedeeltelijk bereik gaf gelijke spierdikte, wel meer kracht bij volledig [T7]. [Waarschijnlijk] voor groei, klein aantal onervaren deelnemers.

## Verticaal trekken

### pull-up (Pull-Up)
- Spieren: lats 1 (latissimus dorsi, teres major helpt); upper_back 0,5 (onderste en middelste trapezius, rhomboideus: schouderblad omlaag en naar achter); biceps 0,5 (lange en korte kop, brachialis); forearms 0,25 (grip, brachioradialis helpt bij neutrale of pronatiestand); core 0,25 (hollingspanning); rear_delts 0,25.
- Regio: geen meting.
- Lengte: lats zijn lang in de hang (armen boven het hoofd). Het zwaarst is het meestal rond halverwege de opwaartse beweging, waar de elleboog ongeveer 90 graden is [Gok]. Biceps werkt in middelste lengte; de lange kop is langer wanneer de schouder gestrekt en de armen achter het lichaam zijn.
- Beweging: verticale trek, schouderstrekking/adductie plus ellebooghoek-buiging, frontaal-sagittaal vlak, bilateraal, geen axiale belasting maar wel een hang aan de armen; stabiliteit van romp en schouderblad nodig; grijpkracht kan beperkend zijn, vooral met extra gewicht.
- Bewijs: EMG. Pull-up gaf meer onderste trapezius, chin-up meer biceps en pectoralis major [T13]. Pronatie gaf meer middelste trapezius dan neutraal; de concentrische fase was actiever dan de excentrische [T14]. Samenvattend [Waarschijnlijk] voor de spiergroepen (EMG plus anatomie), [Gok] voor de exacte gewichten.
- Bronnen: T13, T14, T22.
- Afwijking van de app: voorstel forearms van 0,5 naar 0,25, rear_delts 0,25 toevoegen mag, de rest klopt. Core staat nu op 0,5; 0,25 past beter bij een stabilisatierol.

### chin-up (Chin-Up)
- Zelfde als pull-up, met onderhandse greep: biceps iets meer bij (hoger EMG dan de pull-up) en pectoralis major meer [T13]. Onderste trapezius iets minder.
- Afwijking: biceps mag 0,5 blijven; een verhoging naar 1 is niet te onderbouwen (alleen EMG, klein). Geen verandering. [Waarschijnlijk]

### weighted-pull-up (Pull-Up With Added Weight)
- Zelfde als pull-up. Grijpkracht en onderrug-/romphold worden vaker beperkend. Core 0,25 en forearms 0,25 blijven staan. Geen eigen bewijs naar spiergroei. Afwijking: dezelfde als bij pull-up.

### chest-to-bar-pull-up (Chest-To-Bar Pull-Up)
- Zelfde als pull-up met een groter bereik: meer schouderstrekking en schouderbladretractie. Upper_back gaat van 0,5 richting 0,5 tot 1 omdat het hogere eindpunt meer rhomboideus en middelste trapezius vraagt [Gok]. Het meer dynamische, explosieve karakter beperkt het aantal herhalingen.
- Afwijking: upper_back 0,5 (zoals in de app), core en forearms 0,25. Geen meting.

### assisted-pull-up (Neutral Grip Machine-Assisted Pull-Up)
- Zelfde spieren als pull-up, neutrale greep. De hulp verlaagt de last, de machine neemt een deel van de stabiliteitseis weg en de grijpkracht beperkt minder. Het lichaamsgewicht in de last is lager dan lichaamsgewicht min hulp. Geen eigen bewijs.
- Afwijking: forearms 0,25. Verder geen.

### negative-chin-up (Negative Chin-Up)
- Zelfde spieren als chin-up, alleen het afdalen. De lats en biceps werken excentrisch; er is geen bewijs dat dit voor groei beter of slechter is dan een volledige herhaling. Zeer lage herhalingen mogelijk door extreem langzaam zakken. [Gok]
- Afwijking: geen, forearms 0,25.

### lat-pulldown (Underhand Grip Cable Lat Pulldown)
- Spieren: lats 1; upper_back 0,5 (onderste trapezius, rhomboideus, teres major); biceps 0,5; forearms 0,25 (grip); rear_delts 0,25.
- Regio: geen meting voor de lats. Voor de elleboogbuigers: groei vergelijkbaar met curls bij onervaren mannen [T9].
- Lengte: lats lang bij de start (armen omhoog); het zwaarste punt valt in het middenbereik. [Gok]
- Beweging: verticale trek, bilateraal, geen axiale last, stabiliteit via de zitting; hoeft geen grip-limitatie bij lichte tot middelzware gewichten.
- Bewijs: EMG. Een pronatiegreep gaf meer lats dan supinatie ongeacht breedte; biceps en middelste trapezius verschilden niet [T10]. Bij verschillende breedtes (1, 1,5 en 2 maal de schouderafstand) was de activatie vrijwel gelijk; de brede greep gaf iets meer lats in de excentrische fase, de middelbrede iets meer biceps in de concentrische fase [T11]. De verhouding lats tegenover biceps was het hoogst bij brede pulldown en zittend roeien, en lager bij de omgekeerde greep [T12]. Gemeten groei: alleen elleboogbuigers [T9]. [Waarschijnlijk] voor de spiergroepen, [Gok] voor greepeffect op groei. Greep en breedte lijken weinig uit te maken; voor de engine is één regel genoeg.
- Bronnen: T9, T10, T11, T12, T22.
- Afwijking: forearms 0,25 in plaats van 0,5. Let op dat de app deze oefening als "Underhand Grip" noemt: de EMG geeft juist iets meer lats bij pronatiegreep, een voordeel dat zo klein is dat de engine er niets mee hoeft.

### single-arm-cable-lat-pulldown (Single Arm Cable Lat Pulldown)
- Zelfde als lat-pulldown, maar eenzijdig: meer romp- en stabiliteitseis (core 0,25), grip beperkt minder, groter bereik door de vrije arm. Geen eigen bewijs. Afwijking: forearms 0,25.

### straight-arm-pulldown (Cable Rope Straight Arm Lat Pulldown)
- Spieren: lats 1; teres major en lange kop van de triceps 0,25 (alleen als het gewricht van schouder strekt tegen weerstand); core 0,25; upper_back 0,25 (onderste trapezius houdt het schouderblad). Geen biceps en geen brachialis: de elleboog blijft gestrekt.
- Regio: geen meting.
- Lengte: start met armen voor het lichaam of boven het hoofd, de lats lang; het zwaarste punt valt in het eerste deel van de beweging waar de arm horizontaal is. [Gok]
- Beweging: enkelvoudige schouderstrekking in het sagittale vlak, bilateraal, trunk licht voorovergebogen.
- Bewijs: anatomisch afgeleid. Voor een rechte-arm pullover zagen EMG-studies juist meer pectoralis major dan lats [T21]; voor de kabelversie kon ik geen EMG vinden. [Gok]
- Bronnen: T21 (gerelateerd, niet dezelfde oefening).
- Afwijking: geen. Core 0,5 is wat hoog, 0,25 past beter.

### dumbbell-pullover (Dumbbell Pullover)
- Spieren: lats 0,5; chest 0,5 (pectoralis major, borstbeen-deel); triceps 0,25 (lange kop); core 0,25.
- Regio: geen meting.
- Lengte: spieren staan het langst in de onderste stand (dumbbell achter het hoofd); het zwaarste punt valt rond de horizontale stand van de arm, waar de arm loodrecht op de zwaartekracht staat. [Gok]
- Beweging: schouderstrekking boven het hoofd in het sagittale vlak, bilateraal; romp op de bank stabiliseert; de last reikt ver weg van de schouder.
- Bewijs: EMG bij de barbell pullover (8 mannen, 30 procent van het lichaamsgewicht): pectoralis major actiever dan latissimus dorsi, en de activatie nam toe met de hefboom [T21]. [Waarschijnlijk] dat de pectoralis minstens evenveel bijdraagt als de lats.
- Bronnen: T21, T22.
- Afwijking: lats van 1 naar 0,5 en chest van 0,5 naar 0,5 tot 1 (voorstel 0,5 met een opmerking). Dit is de sterkste afwijking in deze familie. Een lat-slot zou hier niet moeten worden gevuld door een pullover.

### scapular-pull-up (Scapular Pull-Up)
- Spieren: onderste trapezius en serratus anterior (schouderblad omlaag en naar voren), lats helpen licht; biceps niet. Voorstel: upper_back 0,5, lats 0,25, traps 0, forearms 0,25 (grip).
- Regio: geen meting.
- Lengte: korte beweging rond de hang; weinig last.
- Beweging: scapulaire depressie bij gestrekte armen, bilateraal; bewijs voor spiergroei ontbreekt volledig. Dit is voor vaardigheid en schoudercontrole, geen spiervolume.
- Bewijs: EMG voor scapulaire depressie in het algemeen gaf matige onderste trapezius en weinig bovenste trapezius [T18]; geen EMG van de oefening zelf gevonden. [Gok]
- Bronnen: T18.
- Afwijking: de app geeft lats als drijver (1). Dat lijkt te hoog; ik zou de oefening niet als lat-volume laten tellen: lats 0,25, upper_back 0,5 en `skill` als etiket.

### dead-hang (Dead Hang)
- Spieren: forearms (grijpspieren) 1 voor tijd onder spanning; lats en schouderstabilisatoren bijna passief of licht actief, dus 0,25.
- Regio: geen meting.
- Lengte: lange stand van de lats (schouder boven het hoofd); weinig rek met kracht.
- Beweging: isometrisch hangen, bilateraal, geen axiale druk, wel traktie op de schouder; de grijpkracht is de beperking.
- Bewijs: geen onderzoek naar spiergroei gevonden. Dit is vaardigheid en grijpuithoudingsvermogen, niet spiervolume. [Gok]
- Bronnen: geen.
- Afwijking: de app heeft forearms 1, lats 0,5 en upper_back 0,5. Voorstel: forearms 1 behouden (de grijp is de oefening), lats en upper_back 0,25, en niet meetellen voor rug-volume.

## Horizontaal trekken

### barbell-row (Bent-Over Underhand Grip Barbell Row)
- Spieren: upper_back 1 (middelste en onderste trapezius, rhomboideus, teres major); lats 1 bij onderhandse en ellebogen-dichtbij greep, 0,5 bij pronatiegreep met uitgespreide ellebogen; biceps 0,5; rear_delts 0,5; lower_back 0,25 (isometrisch, de belasting is groot maar de spier groeit vooral door het hoge aandeel andere oefeningen); forearms 0,25; hamstrings/billen houden de hinge vast (valt buiten deze familie).
- Regio: geen meting.
- Lengte: lats en rhomboideus lang aan de onderkant (armen hangend), het zwaarste punt valt meestal aan de bovenkant waar de last de grootste hefboom heeft; per spier [Gok].
- Beweging: horizontale trek, bilateraal, voorovergebogen romp met statische heupscharnier. Axiaal: de onderrug draagt een groot deel van de last. In de studie had de gebogen-voorover roei de grootste belasting en stijfheid van de lendenwervelkolom van de geteste roeivormen [T15]. Hoge stabiliteitseis, grip kan beperkend zijn.
- Bewijs: EMG. De gebogen-voorover roei gaf grote en symmetrische rug-activatie [T15]. De omgekeerde roei gaf de hoogste lats en bovenrug-activatie met de laagste spinale belasting [T15]. Zittend roeien gaf de hoogste middelste trapezius/rhomboideus [T12]. [Waarschijnlijk]
- Bronnen: T12, T15.
- Afwijking: lower_back 0,25 in plaats van 0,5 voor volume (maar wel als herstelkost meetellen, zie onderzoeksonderwerp B), forearms 0,25, traps 0,25 of 0 omdat die in de upper_back vallen. Lats en upper_back beide 1 is verdedigbaar.

### bent-over-barbell-high-row (Bent-Over Barbell High Row)
- Zelfde als barbell-row, maar uitgespreide ellebogen en trek naar de bovenborst: upper_back 1, rear_delts 1 (horizontale abductie is hun hoofdactie), lats 0,25 (minder, ellebogen komen niet naar de heup), biceps 0,5; lower_back 0,25; forearms 0,25. Geen eigen bewijs. [Gok]
- Afwijking: rear_delts van secondary 0,5 naar 1 is hier een voorstel, lats van 0,5 naar 0,25, lower_back 0,25.

### dumbbell-row (Single Arm Dumbbell Row)
- Zelfde als barbell-row, maar eenzijdig met steun van de andere hand op de bank: minder lage-rug-belasting, core als anti-rotatie 0,25, een groter bereik (lats lang onderaan). Lats 1, upper_back 1 (in de app beide 1), biceps 0,5, rear_delts 0,5, forearms 0,25. [Gok]
- Afwijking: forearms 0,25.

### chest-supported-row (Chest-Supported Dumbbell Row)
- Zelfde als barbell-row zonder de onderrug-eis en zonder momentum van het lichaam. Bij ellebogen dichtbij het lichaam werkt de lats meer, bij uitgespreide ellebogen de bovenrug en de achterschouder. Upper_back 1, lats 1 (of 0,5), biceps 0,5, rear_delts 0,5, forearms 0,25. Geen eigen bewijs. [Gok]
- Afwijking: forearms 0,25.

### chest-supported-dumbbell-high-row (Chest-Supported Dumbbell High Row)
- Zelfde als bent-over-barbell-high-row, geen onderrug, geen momentum. Upper_back 1, rear_delts 1, lats 0,25, biceps 0,5, traps 0,25 (alleen bovenste), forearms 0,25. [Gok]
- Afwijking: rear_delts 1 (nu secondary 0,5? app: primary), lats 0,25 (app: secondary 0,5).

### cable-high-row (Cable Rope High Row)
- Zelfde als de high-row: kabel en touw, zittend of staand. Rear_delts 1, upper_back 1, lats 0,25, biceps 0,5, forearms 0,25. Geen eigen bewijs. [Gok]
- Afwijking: lats van 0,5 naar 0,25.

### seated-cable-row (Seated Cable Row)
- Zelfde als barbell-row zonder de heupscharnier-eis: de romp blijft rechtop, lage axiale belasting. Lats 1, upper_back 1, biceps 0,5, rear_delts 0,5, forearms 0,25.
- Bewijs: EMG, zittend roeien gaf de hoogste middelste trapezius/rhomboideus [T12]. Actief terugtrekken van de schouderbladen veranderde de activatie niet significant [T12]. [Waarschijnlijk]
- Afwijking: forearms 0,25.

### inverted-row (Inverted Row)
- Zelfde als seated row met lichaamsgewicht onder een stang. Lats 1, upper_back 1, biceps 0,5, rear_delts 0,5, core 0,25 (plankhouding), forearms 0,25. Lage belasting van de rug, hoge activatie van lats en bovenrug [T15, 7 mannen]. [Waarschijnlijk]
- Het aandeel lichaamsgewicht hangt af van de ligstand; er is geen meting van een vaste fractie gevonden.
- Afwijking: forearms 0,25; de app zet core op 0,5, voorstel 0,25.

### machine-row (Overhand Grip Pin-Loaded Machine Row) en machine-row-plates (Overhand Grip Plate-Loaded Machine Row)
- Zelfde als chest-supported-row. Upper_back 1, lats 1 of 0,5, biceps 0,5, rear_delts 0,5, forearms 0,25. Het verschil tussen pin- en plate-loaded is de weerstandscurve van het apparaat, niet de spier. Geen eigen bewijs. [Gok]
- Afwijking: forearms 0,25.

## Schouderophalen

### shrug (Dumbbell Shrug)
- Spieren: traps 1 (bovenste trapezius), levator scapulae 0,5 (valt onder `upper_back` in de app of `traps`); forearms 0,25 (grip).
- Regio: geen meting.
- Lengte: korte, hoge stand is het zwaarst; de onderste stand is het langst gestrekt. [Gok]
- Beweging: schouderbladelevatie in het frontale vlak, bilateraal, axiaal (dumbbell in de handen, geen druk op de wervelkolom door een stang); grijpkracht beperkt het gewicht.
- Bewijs: EMG. Het eenzijdige schouderophalen gaf in een studie de hoogste bovenste-trapezius activatie van tien geteste oefeningen [T18]. Een aangepaste schouderophaal met opwaartse rotatie gaf meer onderste trapezius en serratus anterior [T19]. Armstand beïnvloedt de levator scapulae en rhomboideus maar niet de bovenste trapezius [T20]. [Waarschijnlijk]
- Bronnen: T18, T19, T20.
- Afwijking: forearms 0,25 in plaats van 0,5.

### snatch-grip-shrug (Snatch Grip Shrug)
- Zelfde als shrug, met de stang en brede greep: grotere belasting, axiaal gelijk aan de hang. Upper_back 0,5 (middelste trapezius en rhomboideus werken meer bij brede greep) [Gok], forearms 0,25. De app heeft upper_back 0,5, dat blijft.
- Afwijking: forearms 0,25. Geen eigen bewijs.

### kelso-shrug (Pin-Loaded Row Machine Kelso Shrug)
- Spieren: upper_back 1 (middelste trapezius, rhomboideus, onderste trapezius door het naar achter trekken van de schouderbladen), traps 0,5 (bovenste trapezius), rear_delts 0,25. Lats niet, biceps niet: de armen blijven gestrekt.
- Regio: geen meting.
- Lengte: de schouderbladen zijn aan het begin maximaal naar voren getrokken (lange stand van rhomboideus en middelste trapezius), het zwaarste punt valt aan het begin van de beweging. [Gok]
- Beweging: scapulaire retractie bij gestrekte armen, bilateraal, op een steun, geen axiale belasting.
- Bewijs: anatomisch afgeleid. Overheadretractie liet meer middelste en onderste trapezius en rhomboideus zien dan overhead-shrug [T20], maar de Kelso-shrug zelf is niet gemeten. [Gok]
- Bronnen: T20.
- Afwijking: traps van 1 naar 0,5. De app zet traps nu naast upper_back op 1.

## Spieren van de arm: curls

### barbell-curl (Barbell Curl)
- Spieren: biceps 1 (lange en korte kop, brachialis); forearms 0,5 (brachioradialis helpt altijd bij elleboogbuiging; grip); de voorste schouder (anterior delt) 0,25 als de armen voor het lichaam zweven.
- Regio: geen directe meting voor deze oefening. Preacher-versies gaven distale groei, incline-versies proximale (zie hieronder).
- Lengte: de last is het zwaarst rond 90 graden elleboogbuiging, met de schouder neutraal; de biceps zit in middelste lengte. De lange kop is in deze stand niet gerekt (dat gebeurt bij schouderstrekking). [Gok]
- Beweging: elleboogbuiging in het sagittale vlak, bilateraal, geen axiale belasting maar wel staan; zwaai met het lichaam beperkt de zuiverheid; de pols draagt de last, grijp beperkt niet.
- Bewijs: EMG. De EZ-bar gaf iets hogere biceps en brachioradialis dan dumbbells, het verschil tussen rechte en EZ-stang was klein [T17]. Een supinatiegreep gaf de meeste biceps- en brachioradialisactivatie tijdens het heffen [T16]. Groei: curls als aanvulling op compound pulls gaven geen extra groei [T23, T24]. [Waarschijnlijk]
- Bronnen: T16, T17, T23, T24.
- Afwijking: forearms 0,5 mag blijven als het de brachioradialis bedoelt; als het de grijpspier is, 0,25.

### dumbbell-curl (Dumbbell Curl)
- Zelfde als barbell-curl, eenzijdig of wisselend mogelijk, supinatie tijdens de beweging. EMG liet iets lagere biceps zien dan de EZ-stang [T17]; dat is geen groeibewijs. Geen afwijking.

### hammer-curl (Hammer Curl)
- Spieren: biceps (incl. brachialis) 1, forearms (brachioradialis) 0,5 tot 1. De neutrale greep verschuift het werk naar brachialis en brachioradialis. Dat is anatomisch [Zeker], maar in een EMG-studie bij 10 bodybuilders was de brachioradialis juist het actiefst bij supinatie tijdens het heffen, niet bij neutraal [T16]. Het beeld is dus gemengd, de bijdrage van brachioradialis bij hammer is niet beter te onderbouwen dan 0,5.
- Regio: geen meting.
- Lengte: gelijk aan dumbbell-curl.
- Beweging: elleboogbuiging met neutrale onderarm, bilateraal of wisselend, geen axiale last; grijpbelasting hoger.
- Bewijs: EMG [T16], anatomisch [Zeker]. [Waarschijnlijk] voor brachialis, [Gok] voor het exacte aandeel.
- Bronnen: T16.
- Afwijking: forearms van 1 naar 0,5. Dat is het enige verschil met de curls hierboven.

### dumbbell-preacher-curl (Dumbbell Preacher Curl) en machine-preacher-curl (Pin-Loaded Machine Preacher Curl)
- Spieren: biceps 1 (de lange kop wordt bij gebogen schouder minder gerekt, de brachialis maakt een groter deel van het werk), forearms 0,5.
- Regio: distaal (richting de elleboog). Preacher gaf meer distale groei dan incline in 63 vrouwen (8 weken) [T1], de 70-procent-regio groeide in de preacher-groep bij 38 vrouwen terwijl er geen regionaal verschil tussen groepen was [T2], en het begin van de beweging (dicht bij gestrekt) gaf meer groei bij 70 procent van de bovenarm dan het eind (19 vrouwen, ongelijkheid binnen één persoon) [T3]. In 15 mannen gaf preacher geen regionaal verschil, en de groei was gelijk aan die van een Bayesian curl (schouder gestrekt) [T4]. [Waarschijnlijk] voor distaal bij vrouwen, [Gok] voor mannen.
- Lengte: het zwaarste punt valt bij de preacher dicht bij de gestrekte elleboog, tenzij de machine een ander weerstandsprofiel heeft; de biceps staat korter doordat de schouder gebogen is. Training dichter bij gestrekte elleboog gaf meer groei en kracht in een kleine studie [T6]. [Waarschijnlijk]
- Beweging: elleboogbuiging op een schuine steun, het lichaam stabiel, bilateraal (machine) of eenzijdig (dumbbell); geen axiale belasting.
- Bronnen: T1, T2, T3, T4, T5, T6, T7.
- Afwijking: geen, behalve forearms 0,5 houden en grijp niet extra tellen. De regio als label "distaal" is nu niet aanwezig in de app.

### incline-hammer-curl (Incline Hammer Curl)
- Spieren: zoals hammer-curl; de schouder gestrekt (op een schuine bank) rekt de lange kop van de biceps.
- Regio: proximaal voor de incline-curl met supinatie bij 63 vrouwen [T1]; voor de hammer-variant op de incline: geen meting.
- Lengte: de biceps lange kop is lang; de brachialis hangt niet af van de schouderstand. Zwaarste punt aan het begin van de beweging. Dit is de enige curl waarbij de biceps echt op lange lengte werkt [Gok]. Een directe test van groei bij gestrekte schouder tegen gebogen schouder in de elleboogbuigers vond geen verschil [T4, T5].
- Beweging: zoals hammer-curl met de rug op de bank, meer schouderstrekking; beperkter in gewicht.
- Bewijs: afgeleid van T1 en anatomie [Gok].
- Bronnen: T1, T4, T5.
- Afwijking: forearms van 1 naar 0,5.

## Bronnen

Alle bronnen zijn zelf opgezocht in deze sessie (zoekactie, samenvatting en metadata via Europe PMC of de PMC-pagina). Van geen enkele bron heb ik het volledige artikel gelezen; ik zag de samenvatting of een korte weergave van de volledige tekst. Ik heb geen resultaten overgenomen die ik niet kon controleren.

- T1: Kassiano W, Costa B, Kunevaliki G, Lisboa F, Stavinski N, Prado A, Tricoli I, Francsuel J, Lima L, Nunes J, Ribeiro AS, Cyrino ES. Distinct muscle growth and strength adaptations after preacher and incline biceps curls. Int J Sports Med 2025;46:334-343. DOI 10.1055/a-2517-0509. PMID 39809454. Alleen samenvatting gezien.
- T2: Zabaleta-Korta A, Fernández-Peña E, Torres-Unda J, Francés M, Zubillaga A, Santos-Concejero J. Regional Hypertrophy: The Effect of Exercises at Long and Short Muscle Lengths in Recreationally Trained Women. J Hum Kinet 2023;87:259-270. DOI 10.5114/jhk/163561. PMID 37559762. Alleen samenvatting.
- T3: Pedrosa GF, Simões MG, Figueiredo MOC, Lacerda LT, Schoenfeld BJ, Lima FV, Chagas MH, Diniz RCR. Training in the Initial Range of Motion Promotes Greater Muscle Adaptations Than at Final in the Arm Curl. Sports (Basel) 2023;11:39. DOI 10.3390/sports11020039. PMID 36828324. Alleen samenvatting en zoekweergave.
- T4: Attarieh P, Nunes JP, Khani S, Negahdar S, Goli A, Nazarirad H, Nazarirad S, Mojtahedi S, Nosaka K, Soori R. Comparison Between Shoulder Flexed and Extended Positions in Elbow Flexion Resistance Training on Regional Hypertrophy and Maximum Strength: Preacher versus Bayesian Cable Curls. Eur J Sport Sci 2025;25(4):e12279. DOI 10.1002/ejsc.12279. PMC11906226. Weergave van de PMC-volledige tekst (via samenvattende tool), niet zelf regel voor regel gelezen.
- T5: Vendruscolo LS, Brendon H, Hevia-Larraín V, Aihara AY, Painelli VS. Similar Regional Hypertrophy of the Elbow Flexor Muscles in Response to Low-Load Training With Vascular Occlusion at Short Versus Long Muscle Lengths. Sports Health 2024 (online; nummer 2025). DOI 10.1177/19417381241287522. PMC11556575. Weergave van volledige tekst.
- T6: Sato S, Yoshida R, Kiyono R, Yahata K, Yasaka K, Nunes JP, Nosaka K, Nakamura M. Elbow Joint Angles in Elbow Flexor Unilateral Resistance Exercise Training Determine Its Effects on Muscle Strength and Thickness of Trained and Non-trained Arms. Front Physiol 2021;12:734509. DOI 10.3389/fphys.2021.734509. Weergave van volledige tekst.
- T7: Pinto RS, Gomes N, Radaelli R, Botton CE, Brown LE, Bottaro M. Effect of range of motion on muscle strength and thickness. J Strength Cond Res 2012;26:2140-2145. DOI 10.1519/JSC.0b013e31823a3b15. PMID 22027847. Alleen samenvatting.
- T23: Gentil P, Soares SR, Pereira MC, da Cunha RR, Martorelli SS, Martorelli AS, Bottaro M. Effect of adding single-joint exercises to a multi-joint exercise resistance-training program on strength and hypertrophy in untrained subjects. Appl Physiol Nutr Metab 2013;38:341-344. DOI 10.1139/apnm-2012-0176. PMID 23537028. Alleen samenvatting; de titel hier is de gangbare titel, de bron die ik zag gaf een parafrase.
- T24 (getrainde mannen): de França HS, Branco PA, Guedes Junior DP, Gentil P, Steele J, Teixeira CV. The effects of adding single-joint exercises to a multi-joint exercise resistance training program on upper body muscle strength and size in trained men. Appl Physiol Nutr Metab 2015;40:822-826. DOI 10.1139/apnm-2015-0109. PMID 26244600. Alleen samenvatting; titel als parafrase.
- T9: Gentil P, Soares S, Bottaro M. Single vs. Multi-Joint Resistance Exercises: Effects on Muscle Strength and Hypertrophy. Asian J Sports Med 2015;6(2):e24057. DOI 10.5812/asjsm.24057. PMC4592763. Weergave van de PMC-tekst.
- T10: Lusk SJ, Hale BD, Russell DM. Grip width and forearm orientation effects on muscle activity during the lat pull-down. J Strength Cond Res 2010;24:1895-1900. DOI 10.1519/JSC.0b013e3181ddb0ab. PMID 20543740. Alleen samenvatting.
- T11: Andersen V, Fimland MS, Wiik E, Skoglund A, Saeterbakken AH. Effects of grip width on muscle strength and activation in the lat pull-down. J Strength Cond Res 2014;28:1135-1142. DOI 10.1097/JSC.0000000000000232. PMID 24662157. Alleen samenvatting.
- T12: Lehman GJ, Buchan DD, Lundy A, Myers N, Nalborczyk A. Variations in muscle activation levels during traditional latissimus dorsi weight training exercises: An experimental study. Dyn Med 2004;3:4. DOI 10.1186/1476-5918-3-4. PMC449729. Weergave van volledige tekst.
- T13: Youdas JW, Amundson CL, Cicero KS, Hahn JJ, Harezlak DT, Hollman JH. Surface electromyographic activation patterns and elbow joint motion during a pull-up, chin-up, or perfect-pullup rotational exercise. J Strength Cond Res 2010;24:3404-3414. DOI 10.1519/JSC.0b013e3181f1598c. PMID 21068680. Alleen samenvatting. Latere bronnen beschrijven de uitkomst inconsistent; ik volg de PubMed-samenvatting.
- T14: Dickie JA, Faulkner JA, Barnes MJ, Lark SD. Electromyographic analysis of muscle activation during pull-up variations. J Electromyogr Kinesiol 2017;32:30-36. DOI 10.1016/j.jelekin.2016.11.004. PMID 28011412. Alleen samenvatting.
- T15: Fenwick CMJ, Brown SH, McGill SM. Comparison of different rowing exercises: trunk muscle activation and lumbar spine motion, load, and stiffness. J Strength Cond Res 2009;23:350-358. DOI 10.1519/JSC.0b013e3181942019. PMID 19197209. Alleen samenvatting.
- T16: Coratella G, Tornatore G, Longo S, Toninelli N, Padovan R, Esposito F, Cè E. Biceps Brachii and Brachioradialis Excitation in Biceps Curl Exercise: Different Handgrips, Different Synergy. Sports (Basel) 2023;11:64. DOI 10.3390/sports11030064. PMID 36976950. Alleen samenvatting.
- T17: Marcolin G, Panizzolo FA, Petrone N, Moro T, Grigoletto D, Piccolo D, Paoli A. Differences in electromyographic activity of biceps brachii and brachioradialis while performing three variants of curl. PeerJ 2018;6:e5165. DOI 10.7717/peerj.5165. PMID 30013836. Alleen samenvatting.
- T18: Ekstrom RA, Donatelli RA, Soderberg GL. Surface electromyographic analysis of exercises for the trapezius and serratus anterior muscles. J Orthop Sports Phys Ther 2003;33:247-258. DOI 10.2519/jospt.2003.33.5.247. PMID 12774999. Alleen samenvatting.
- T19: Pizzari T, Wickham J, Balster S, Ganderton C, Watson L. Modifying a shrug exercise can facilitate the upward rotator muscles of the scapula. Clin Biomech 2014;29:201-205. DOI 10.1016/j.clinbiomech.2013.11.011. PMID 24342452. Alleen samenvatting.
- T20: Castelein B, Cools A, Parlevliet T, Cagnie B. Modifying the shoulder joint position during shrugging and retraction exercises alters the activation of the medial scapular muscles. Man Ther 2016;21:250-255. DOI 10.1016/j.math.2015.09.005. PMID 26409441. Alleen samenvatting.
- T21: Marchetti PH, Uchida MC. Effects of the pullover exercise on the pectoralis major and latissimus dorsi muscles as evaluated by EMG. J Appl Biomech 2011;27:380-384. DOI 10.1123/jab.27.4.380. PMID 21975179. Alleen samenvatting.
- T22: Vigotsky AD, Halperin I, Lehman GJ, Trajano GS, Vieira TM. Interpreting Signal Amplitudes in Surface Electromyography Studies in Sport and Rehabilitation Sciences. Front Physiol 2017;8:985 (online januari 2018). DOI 10.3389/fphys.2017.00985. PMID 29354060. Alleen samenvatting en zoekweergave.

Opmerking: T23 is Gentil 2013 (onervaren mannen), T24 de França 2015 (getrainde mannen), T9 is Gentil 2015 (pulldown tegen curl), T7 is Pinto 2012.

## Niet gevonden of twijfelachtig

- Brandão 2020: de studie die ik vond onder die naam (J Strength Cond Res 2020) gaat over pectoralis major bij multi- tegen enkelvoudige oefeningen, niet over lats of biceps bij pulldown en roeien. Niet gebruikt.
- Snyder 2009 (pulldown EMG): niet gevonden. Niet gebruikt.
- Oliveira of Nunes incline curl als losse studie: niet als zodanig gevonden. Nunes is wel coauteur van T1, T4 en T6. Niet apart gebruikt.
- Pedrosa 2022 (partial ROM op lange spierlengte) gaat bij mijn weten over een andere spier; niet gebruikt voor curls.
- Gemeten regionale groei van lats, teres major of bovenrug door pulldown, roeien of pull-ups: niet gevonden. Alleen een geregistreerde MRI-studie lat pulldown tegen lat row (clinicaltrials.gov NCT07360236) zonder resultaten. Daar zijn dus alleen EMG en anatomie.
- Eigen spiergroei bij dead hang, scapular pull-up, muscle-up, negatieve varianten en de Kelso-shrug: geen studies gevonden. Alles is [Gok].
- Muscle-up en negative-muscle-up: ik heb hier geen apart kopje gemaakt. Voorstel: zelfde als chest-to-bar-pull-up voor de trekfase, plus triceps en borst in de overgang (0,5 elk) en `skill` als etiket. Het aantal herhalingen is klein door de vaardigheidseis; tel alleen mee als volumeset met toestemming van de eigenaar. [Gok]
- Wolf et al. (meta-analyse volledig tegen gedeeltelijk bereik): zoekopdracht liep af, niet geverifieerd, niet gebruikt.
- Een zoekweergave noemde een EMG-studie uit 2018 (J Appl Biomech) die dumbbell-shrugs boven barbell-shrugs zou zetten: niet teruggevonden, niet gebruikt.
- Neumann en Kendall: niet geopend, de anatomie in dit rapport is gangbare standaardkennis en geen geverifieerde bronverwijzing.
- Gewichtsverdeling in de app voor `forearms`, `traps` en `upper_back` (welke deelspieren erin vallen) is niet gecontroleerd.

## Wat het onderzoek zegt

- Gemeten groei is er alleen voor de elleboogbuigers: pulldown en curls gaven bij onervaren mannen gelijke groei, en curls toevoegen aan compound werk gaf geen extra groei. Preacher gaf distale groei, incline proximale (vrouwen), mannen toonden geen regionaal verschil.
- Voor lats, bovenrug en schouderbladspieren is er alleen EMG en anatomie. EMG voorspelt groei niet.

## Wat het betekent voor de app

- Voorstel voor engine-regels: grijp-forearms 0,25 (of niet tellen) bij trekken; biceps 0,5 bij alle trekken; lats 0,5 en chest 0,5 bij pullover; high-rows met rear_delts 1 en lats 0,25; scapular pull-up en dead hang niet als rugvolume; hammer-curl forearms 0,5; Kelso-shrug traps 0,5; lower_back bij voorovergebogen roeien als herstelkost, niet als spiervolume. Dit zijn voorstellen, geen besluit.

## Wat nog onzeker is

- Of curl-variatie (preacher, incline, hammer) de regionale groei bij mannen of getrainden verandert; het bewijs is gemengd en klein.
- Hoeveel de lats bij horizontaal roeien tegenover verticaal trekken bijdraagt en of een regio groeit; alleen EMG.
- De exacte grens tussen 0,25 en 0,5 voor stabilisatoren en grijp: dat is een keuze, geen meting.
