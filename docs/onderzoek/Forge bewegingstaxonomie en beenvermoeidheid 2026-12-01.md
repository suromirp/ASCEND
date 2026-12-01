# Forge bewegingstaxonomie en beenvermoeidheid

Onderzoek voor I-240, onderwerp B van `Forge diepteonderzoek plan 2026-12-01.md`. Scout, 1 december 2026. Doel: een taxonomie waarmee een deterministische generator in `src/engine/` per dagslot zelf oefeningen kan kiezen en ruilen, een onderbouwde rangorde van beenvermoeidheid per patroon, en een regel voor uitwisselbaarheid. Dit is achtergrond voor een ontwerp, geen besluit. Geen medisch advies: bij pijn of klachten naar een arts of fysiotherapeut.

Labels: [Zeker] is meerdere goede studies of een meta-analyse met eenduidige uitkomst, [Waarschijnlijk] is één studie of afgeleid uit goed bewijs, [Gok] is expertmening, praktijk of eigen afleiding. Bijna alle bronnen zijn hier via de samenvatting (abstract) gelezen, niet via de volledige tekst; wat dat voor een bron betekent staat onder `## Alleen samenvatting of preprint`. De webzoekfunctie was halverwege opgebruikt, dus een paar zoekvragen (stimulus-vermoeidheidsratio, hamstringschade bij lange lengte, ExRx) zijn niet afgemaakt; dat staat erbij waar het telt.

## Wat er al staat en wat ik niet herhaal

`Spierbelasting en beenvermoeidheid.md` heeft het herstelverloop na zware beenkracht, afdalen, het herhaalde-inspanningseffect en een index met drie bakken. Dat herhaal ik niet. `Echte vervangers bij ruilen in Forge.md` heeft het model met familie en nuance en de afstandsregel; `src/data/exerciseFamilies.ts` is daar de uitvoering van. In `src/models/exercise.ts` zit een grof `MovementPattern` (squat, hinge, lunge_step, calf, shin, hip, isolation_leg, balance en de bovenlichaamspatronen) en een vlag `loadsLegs`. Wat ontbrak: een reden waarom een familie een familie is (welke gewrichtsacties, welke spierlengte) en een kostenkant (hoeveel herstel een oefening de benen kost). Dit rapport vult die twee gaten.

## 1. Hoe delen anderen oefeningen in

Open-source en naslagwerk. Alle drie hieronder zijn alleen als structuur bekeken, geen code overgenomen.

free-exercise-db (licentie Unlicense, publiek domein) geeft per oefening de velden `force` (voorbeeld: pull), `mechanic` (voorbeeld: isolation), `level`, `equipment`, `category`, `primaryMuscles` en `secondaryMuscles`. Dat is een grove indeling: duwen of trekken, samengesteld of isolatie. Er staat geen gewricht, vlak, spierlengte of belasting bij. [Zeker] voor wat de repo zegt; zie bron 1.

wger (code AGPL-3.0-of-later, oefengegevens Creative Commons per oefening) heeft in zijn openbare API per oefening `category`, `muscles`, `muscles_secondary`, `equipment` en een `variation_group`. Dat laatste is de dichtstbijzijnde tegenhanger van onze `family`: oefeningen die elkaars variant zijn. Ook hier geen gewrichtsacties of lengte. [Zeker] voor de veldnamen, ik las alleen de API-uitvoer, geen code; bronnen 2.

Liftosaur (AGPL-3.0) noemt in zijn README "exercise substitution based on similar activated muscles". Dat is spierovereenkomst alleen, precies het model dat bij ons de fout gaf (Dips naast Dumbbell Bench Press). Ik las alleen de README, geen code. [Waarschijnlijk]; bron 3.

ExRx kon ik niet openen (geweigerd). Uit algemene kennis deelt ExRx in naar spiergroep en geeft per oefening nut (basis of hulp), mechanica (samengesteld of isolatie) en kracht (duw, trek, statisch), plus kinesiologiepagina's met agonist, synergist en stabilisator. Dat is niet geverifieerd. [Gok].

Leerboeken. NSCA Essentials of Strength Training and Conditioning (Haff en Triplett, 4e druk 2016) en Neumann, Kinesiology of the Musculoskeletal System (3e druk 2017) heb ik niet kunnen openen. Uit geheugen: NSCA deelt in naar kernoefening of hulpoefening, bewegingspatroon en of het meer- of eengewrichts is; Neumann beschrijft spieren per gewricht, vlak en bewegingsas, en laat zien dat de interne hefboom van een spier verandert met de gewrichtshoek. [Gok], op geheugen, niet nagelezen.

Onderzoek zelf kent geen vaste taxonomie. Het meet per oefening wat er verandert. Drie dingen die wel gemeten zijn en die een indeling moet kunnen uitdrukken, zie hierna.

## 2. Wat maakt twee oefeningen echt uitwisselbaar voor een spier

Per kenmerk wat de literatuur zegt.

Gewrichtsacties per gewricht. Bij de squat verschuift het werk met diepte: de kniestrekkers werden zwaarder belast naarmate de squat dieper ging, de heupstrekkers werden zwaarder met zowel diepte als last ([Bryanton e.a. 2012](https://doi.org/10.1519/JSC.0b013e31826791a7)) (tien getrainde vrouwen, [Waarschijnlijk]). Squat tegenover leg press: de squat gaf meer activiteit van quadriceps en hamstrings en meer kniebelasting ([Escamilla e.a. 2001](https://doi.org/10.1097/00005768-200109000-00020)) (tien ervaren mannen, [Waarschijnlijk]). Wat dit zegt: hoeveel heup en hoeveel knie een oefening vraagt is een eigenschap die per oefening verschilt en een vaste "squat" of "hinge" slecht vangt. Een veld per gewricht is nauwkeuriger dan één patroonwoord.

Lengte waarin de spier het zwaarst werkt. Dit is het sterkste argument tegen uitwisselen op spier alleen. Zittend hamstrings curlen (heup gebogen, hamstring lang) gaf in twaalf weken 14% groei van de hele hamstringgroep tegen 9% bij liggend curlen; de biarticulaire spieren groeiden meer (8 tot 24% tegen 4 tot 19%), de monoarticulaire hetzelfde (10% tegen 9%) ([Maeo e.a. 2021](https://doi.org/10.1249/mss.0000000000002523)) ([Waarschijnlijk], één studie, jonge mannen). Kuitheffen met gestrekte knie gaf veel meer groei van de gastrocnemius dan met gebogen knie (lateraal 12,4% tegen 1,7%, mediaal 9,2% tegen 0,6%), de soleus groeide in beide gelijk ([Kinoshita e.a. 2023](https://doi.org/10.3389/fphys.2023.1272106)) ([Waarschijnlijk], 14 ongetrainden). Nordic curl tegenover excentrisch trainen in gestrekte, lange stand: het lange-stand-werk gaf 18% tegen 11% groei van de hamstrings als geheel en 19% tegen 5% voor de biceps femoris lange kop, terwijl de nordic juist de knieflexoren zonder heupstrekking sterker liet groeien (1,9 keer zoveel) ([Maeo e.a. 2024](https://doi.org/10.1249/mss.0000000000003490)) ([Waarschijnlijk], 42 jonge mannen, 12 weken). Dus: twee oefeningen voor "de hamstring" zijn pas uitwisselbaar als ook het deel van de spier en de lengte kloppen. Bredere context: volledig bereik gaf meer kracht (effectgrootte 0,56) en meer beengroei (0,88) dan gedeeltelijk bereik in een meta-analyse van 16 studies ([Pallarés e.a. 2021](https://doi.org/10.1111/sms.14006)) ([Waarschijnlijk]; de groepen zijn klein en het bewijs gaat vooral over bereik, niet over oefenkeuze).

Unilateraal en stabiliteit. Uit het bestaande rapport: bij bankdrukken met stang, dumbbells of Smith was de borstactiviteit gelijk, en een split squat gaf in vijf weken evenveel kracht als de back squat (Saeterbakken 2011, Speirs 2016; hier niet opnieuw nagekeken, zie onderaan). Voor groei van de benen is er geen vergelijking die ik heb gevonden die eenbenig en tweebenig netjes scheidt. Behandel unilateraal daarom als een zachte afstand, niet als een harde grens, en als echte verandering van het evenwichts- en stabiliteitswerk. [Gok].

Axiale belasting. Een stang op de rug of in de handen drukt op de wervelkolom en vermoeit de rugstrekkers; een leg press of hack squat niet. Ik vond geen studie die dat als uitwisselkosten voor een been­spier meet. [Gok]. Wel relevant voor de generator: twee zware axiale oefeningen op één dag vermoeien de onderrug, wat een eigen spiergroep in de app is (`lower_back`).

Technische eis. Te vaak wisselen kost vooral winst bij technische oefeningen als de squat ([Kassiano e.a. 2022](https://pubmed.ncbi.nlm.nih.gov/35438660/), uit het bestaande rapport, niet opnieuw nagekeken). Een hoge technische eis is dus een reden om een hoofdoefening te laten staan. [Waarschijnlijk].

Belastingsprofiel over het bereik. Bij de squat neemt de kniestrekkersinspanning toe met diepte (Bryanton 2012 hierboven), dus de zwaarste plek ligt onderin, waar de spier lang is. Een leg extension of hip thrust is op een machine of met een stang juist zwaarder aan de verkorte kant. Dit is afgeleid uit de hefboomfysica, niet apart per oefening gemeten. [Gok].

Gevolg: de bestaande indeling in `family` is goed voor beweging en hoek, maar legt niet vast waarom. De velden hieronder maken dat expliciet.

## 3. Voorstel voor taxonomievelden

Alle velden zijn statische data naast de bestaande kaarten, net als `family`/`nuance`, en dus zonder migratie. Een voorstel voor een engine-regel, geen besluit.

`joints`: een korte lijst "gewricht:actie" van wat de oefening echt belast. Waarden voor de benen: `heup:strekken`, `heup:buigen`, `heup:abductie`, `heup:adductie`, `knie:strekken`, `knie:buigen`, `enkel:plantairflexie`, `enkel:dorsiflexie`. Voor de romp: `romp:anti-extensie`, `romp:anti-rotatie`, `romp:buigen`, `romp:zijbuigen`. Een squat is `heup:strekken, knie:strekken, enkel:plantairflexie`; een leg extension alleen `knie:strekken`; een RDL `heup:strekken` (de knie blijft vrijwel stil). Dit vervangt "dominant" in het grove patroon en maakt "knie- of heupgedreven" afleidbaar: alleen knie is knie-gedreven, alleen heup is heup-gedreven, beide is gemengd.

`plane`: `sagittaal`, `frontaal`, `transversaal`, het hoofdvlak. De meeste beenoefeningen zijn sagittaal; abductie, adductie en zijwaartse lunges frontaal; anti-rotatie en rotaties transversaal. Waarom: zonder dit zijn Copenhagen plank en leg press beide "voor de bovenbeen". [Gok], uit leerboekindeling.

`loadedLength`: per hoofdspier één van `lang`, `midden`, `kort`, de stand waarin de spier het zwaarst werkt. Bij een biarticulaire spier hoort de stand van het andere gewricht erbij. Voorbeelden: zittend leg curl `hamstrings:lang`, liggend leg curl `hamstrings:midden`, RDL `hamstrings:lang`, hip thrust `glutes:kort`, diepe squat `quadriceps:lang, glutes:lang`, staande kuitheffing `gastrocnemius:lang`, zittende `soleus:midden`. Onderbouwd voor hamstrings en kuit (Maeo 2021, Kinoshita 2023, Maeo 2024), voor de rest afgeleid. [Waarschijnlijk] voor de drie gemeten gevallen, [Gok] voor de rest.

`laterality`: `bilateraal`, `unilateraal_split` (achterste voet blijft staan: split squat, Bulgarian), `unilateraal_alternerend` (lunge, step-up, wandelen), `unilateraal_enkel` (pistol, eenbenige RDL). Waarom vier: de stabiliteitseis en het eccentrische deel verschillen. [Gok].

`axialLoad`: `geen`, `laag`, `matig`, `hoog`. Hoog is een stang op rug of voor, een zware trap bar of deadlift, een zwaar gewicht in de hand bij een lunge. Geen is een machine met rugsteun of liggend. [Gok].

`stability`: `ondersteund` (machine, bank, steun), `vrij` (staand met gewicht), `onstabiel` (eenbenig, kussen, ogen dicht). Aansluiting bij het bestaande `balance`-patroon en de bestaande `FAMILY_ONLY`. [Gok].

`technique`: `laag`, `middel`, `hoog`. Hoog: back en front squat, deadlift, eenbenige RDL, pistol, nordic curl op techniek. Laag: machines, leg press, kuitheffing. Bepaalt hoe voorzichtig de generator ruilt (Kassiano 2022). [Gok] voor de indeling per oefening.

`resistanceProfile`: `zwaarst_lang`, `zwaarst_midden`, `zwaarst_kort`, `vlak`. Squat, split squat en RDL zwaarst lang; hip thrust, glute bridge, leg extension op een standaardmachine zwaarst kort; kabels en bandjes vaak vlak. Dit staat dicht bij `loadedLength` en kan daar vaak uit volgen; houd het apart voor machines met een nok. [Gok].

`eccentricEmphasis`: `normaal`, `bewust` (traag zakken, step-down, nordic, Spanish squat, eccentrische squat), `hoog` (een eccentrisch doel met meer last dan je concentrisch tilt, reverse nordic). Dit is de sterkste voorspeller van lange spierschade en staat daarom als eigen veld, los van het patroon. Zie sectie 4.

`legDamageClass`: een afgeleid getal van 1 tot 4, de beenvermoeidheidsklasse uit sectie 4. Niet met de hand ingevuld per oefening maar berekend uit `eccentricEmphasis`, `loadedLength`, `laterality` en de ingestelde nabijheid tot falen, zodat de generator ook voor een nog niet bekende oefening een klasse heeft.

Het bestaande `family` blijft het hoofdwoord. Voorstel voor een paar families die volgens deze velden te breed zijn (Gok, door mij nagekeken tegen `exerciseFamilies.ts`):

- `knee_flexion` (zittend leg curl, liggend leg curl, nordic curl, glute-ham raise) mengt twee werelden: een machinebeweging met gekozen last en een lichaamsgewicht-eccentrisch werk met veel meer spierschade. Zittend en liggend verschillen in lengte (Maeo 2021). Overweeg `leg_curl_machine` en `curl_eccentric_bodyweight`.
- `knee_extension` bevat `leg-extension` en `reverse-nordic-curl`. Dat tweede is eccentrisch en lang; zet het in een eigen familie of geef het `eccentricEmphasis: hoog`.
- `split_squat` bevat `walking-lunge` (alternerend, meer eccentrisch en meer impact) naast `split-squat`. Houd de nuance, maar geef de alternerende een eigen `laterality`.
- `squat` is al ruim (goblet naast back squat). Hier is `axialLoad` en `technique` het onderscheid: goblet is laag-laag, back squat hoog-hoog.

## 4. Beenvermoeidheid: wat gemeten is

### Wat de vermoeidheid bepaalt, in volgorde van sterkte van het bewijs

Eén: hoe dicht bij falen. Tien getrainde mannen deden squat en bankdrukken in drie varianten. Na sets tot falen (3 x 10 met een 10RM-gewicht) was de verticale sprong pas na 72 uur terug; na de helft van de herhalingen (3 x 5) al na ongeveer 6 uur, bij gelijk gewicht ([Morán-Navarro e.a. 2017](https://doi.org/10.1007/s00421-017-3725-7)) ([Waarschijnlijk]; de 72 en 6 uur komen uit het bestaande rapport, in de samenvatting las ik: falen verlengt herstel "24 tot 48 uur"). Een tweede onderzoek bij tien mannen (3 x 6 tegen 3 x 12 op 70% van 1RM) vond dat de 12-reeks de sprong tot 48 uur verlaagde en CK, cortisol en prolactine hoger liet zijn; bij de squat was de snelheid tegen een licht gewicht tot 6 uur lager ([Pareja-Blanco e.a. 2017](https://doi.org/10.1111/cpf.12348)) ([Waarschijnlijk]). Samen: de dichtheid bij falen verandert de herstelduur meer dan welk patroon ook, van uren naar dagen. [Zeker] voor de richting (meerdere studies uit dezelfde en andere groepen, plus het bestaande rapport), [Waarschijnlijk] voor de uren.

Twee: excentrisch werk op lange spierlengte, vooral als het nieuw is. Bij excentrisch kniestrekken op twee lengtes (75 maximale excentrische herhalingen) daalde de kracht meer en was de spierpijn hoger na de lange lengte, op vijf van zes dagen; CK was hetzelfde ([Child e.a. 1998](https://doi.org/10.1080/02640419808559358)) ([Waarschijnlijk], zeven personen, isokinetisch). De rectus femoris leed meer in het proximale deel als hij langer werd gezet (liggend tegenover zittend): heupbuigerkracht -11,1% tegen -5,0%, proximale schuifmodulus +33% tegen +17%, kniestrekkerkracht niet verschillend ([Ema e.a. 2021](https://doi.org/10.1111/sms.13890)) ([Waarschijnlijk], 28 ongetrainde mannen). Bij de armen gaf lang werken meer schade, en in de lange stand was ook de biceps beschadigd terwijl bij de korte alleen de brachialis leed ([Nosaka en Sakamoto 2001](https://doi.org/10.1097/00005768-200101000-00005)) (elleboogbuigers, dus alleen een aanwijzing voor de benen; [Waarschijnlijk]). Voor de hamstrings: een eerste nordic-sessie (24 herhalingen) verlaagde de excentrische kracht tot dag 3 en het bewegingsbereik tot dag 4, met spierpijn op dag 2 en 3; na dezelfde sessie vier weken later nog maar op dag 1 ([Coratella e.a. 2025](https://doi.org/10.1055/a-2595-3622)) ([Waarschijnlijk], 13 getrainde mannen). Een zwaar excentrisch leg-curlprotocol (6 x 10 per been) gaf bij 10 van 13 mannen ernstige schade van de semitendinosus op MRI, met grote verschillen tussen mensen ([Carmona e.a. 2018](https://doi.org/10.3389/fphys.2018.00054)) ([Waarschijnlijk]; dit is een uitzonderlijk zwaar protocol, geen gewone training).

Drie: afdalen, de meest onderzochte excentrische beenprikkel. Na bergaf lopen verloren ongetrainden gemiddeld 23,5% en getrainden 16,4% maximale kniestrekkerkracht; getrainden waren na 72 uur terug, ongetrainden na 96 uur niet; CK piekte na 24 uur (ongeveer +350%) en spierpijn na 48 uur ([Bontemps e.a. 2020](https://doi.org/10.1007/s40279-020-01355-z)) (narratief overzicht van veel kleine labstudies, [Waarschijnlijk] voor de getallen, [Zeker] voor de richting). Waar het zit: bij 45 minuten bergaf lopen op -15% daalde het draaimoment van de kniestrekkers 14 tot 17% en van de kuitspieren 6 tot 8% na 24 tot 48 uur, en de MRI-schade zat vooral in de vastus intermedius ([Maeo e.a. 2017](https://doi.org/10.1038/s41598-017-06129-8)) ([Waarschijnlijk], 14 jongvolwassenen). De kniestrekkers dragen dus de meeste afdaalschade, de kuit minder.

Vier: gewenning. Tot een derde sessie gaf zware beenkracht bij ongetrainde mannen nog steeds 12 tot 20% lagere maximale loopprestatie na 24 tot 48 uur ([Doma e.a. 2017](https://doi.org/10.1139/apnm-2017-0214)) ([Waarschijnlijk]; CK nam wel al na de tweede af). Een meta-analyse van 20 studies met meergewrichtsoefeningen bevestigt dat de tweede sessie minder schade geeft dan de eerste ([Doma e.a. 2023](https://doi.org/10.1519/jsc.0000000000004628)) ([Zeker] voor het bestaan; ik las alleen de titel en de herkomst, niet de uitkomst). Ook de nordic hierboven laat dat zien.

Vijf: welk patroon. Hier is het bewijs het dunst, en wat er is spreekt het gangbare beeld tegen. Twaalf goed getrainde mannen deden vier sets tot falen op 80% van 1RM in squat, bankdrukken en deadlift, een lift per week. Geen enkele uitkomst (CK, spierpijn, zwelling, bewegingsbereik, stangsnelheid) verschilde significant tussen de lifts. De stangsnelheid bleef na de squat tot 72 uur lager, na de deadlift niet ([Belcher e.a. 2019](https://doi.org/10.1139/apnm-2019-0004)) ([Waarschijnlijk], één studie, kleine groep, alleen getrainde mannen). In woorden: de zware heupscharnier bleek in deze studie niet de grote herstelkoster waar de gym-folklore van uitgaat; de squat zelf was in snelheidsverlies het langst voelbaar. Squat tegenover leg press (vijf sets van 10RM, twaalf actieve mannen): de kracht van de kniestrekkers daalde in beide, was na 24 uur terug, en de verlaging was in beide gelijk; de squat gaf meer hormonale respons en lactaat maar meer totaal werk ([Kotikangas e.a. 2025](https://doi.org/10.1007/s00421-025-05793-3)) ([Waarschijnlijk]). Voor de rest ontbreekt een directe vergelijking: ik vond geen studie die lunge, split squat, step-down, RDL, hip thrust of kuitheffing op spierschade of herstel naast de squat zet. Een excentrische squatsessie bij getrainde jonge en oudere atleten verlaagde isometrische kracht, sprong en elektrisch opgewekte kracht, gemeten tot 72 uur; de oudere groep herstelde niet trager ([Schmidt e.a. 2021](https://doi.org/10.3389/fphys.2021.665204)) ([Waarschijnlijk]; geen getallen in de samenvatting).

Zes: systemische vermoeidheid. De "stimulus-vermoeidheidsratio" (SFR) is een praktijkbegrip uit de krachtsportwereld en geen gemeten grootheid; ik kon er in de tijd die ik had geen primaire bron voor vinden en noem er daarom geen. [Gok]. Wat wel gemeten is: na de squat tegenover leg press was de hormonale respons groter bij de squat, maar alles was na 24 uur terug (Kotikangas 2025); na sets tot falen was de hartslagvariabiliteit lager (Pareja-Blanco 2017). Dat zegt dat meer totaal werk en dichter bij falen meer systemische dip geeft, niet dat een patroon op zichzelf "zwaar op het centrale zenuwstelsel" is.

### Rangorde per patroon

Dit is mijn afgeleide rangorde. Ze steunt op bovenstaande bevindingen (falen, excentrisch lang, nieuw) en vult de gaten met redenering. De klassen zijn een voorstel; uren zijn herstel van kracht of sprong (functioneel), niet van CK of spierpijn, die vaak langer duren. Alle uren gelden voor de gewende of half gewende getrainde recreant, niet voor een eerste keer; bij een eerste keer na zes weken pauze komt er ruwweg een dag bij (Doma 2017, Coratella 2025, Bontemps 2020).

Klasse 1, laag (functioneel binnen ongeveer 24 uur): kuitheffing staand en zittend, scheenspieroefeningen, heupabductie en adductie op machine of met kabel of band, core en carries, en alle patronen met veel reserve in de tank (RIR 3 of meer). Reden: weinig excentrische en lange-lengte belasting op grote spiermassa; de kuit leed bij afdalen minder dan de kniestrekkers (Maeo 2017). [Gok] voor de uren, direct bewijs voor deze oefeningen ontbreekt.

Klasse 2, matig (24 tot 48 uur): bilaterale squat, leg press, hack squat, hip thrust, back extension en zware heupscharnieren op RIR 2 of meer; leg extension en leg curl op machine. Reden: vijf sets van 10RM op een leg press of Smith-squat waren na 24 uur teruggekeerd (Kotikangas 2025); sets met de helft van de herhalingen na circa 6 uur (Morán-Navarro 2017). [Waarschijnlijk] voor de squat en leg press, [Gok] voor de rest.

Klasse 3, hoog (48 tot 72 uur): dezelfde multi-joint-lifts tot falen of nabij falen, plus eenbenig werk met diepe stand en veel last (Bulgarian split squat, wandellunges met last, eenbenige RDL), en RDL op lange hamstringstand. Reden: falen vertraagt het herstel tot 48 tot 72 uur (Morán-Navarro 2017, Pareja-Blanco 2017, Belcher 2019 voor squatsnelheid tot 72 uur). Eenbenig en lange lengte zijn hier [Gok]: ik vond geen directe meting, en het gaat uit van de lange-lengte-schade (Child 1998, Ema 2021) in combinatie met meer stabiliteitseisen.

Klasse 4, zeer hoog (72 tot 96 uur, bij een eerste keer langer): excentrisch gerichte beenoefeningen op lange lengte: nordic curl, reverse nordic curl, eccentrische squat en step-down met traag zakken en veel last, Spanish squat bij hoge duur, en langdurig afdalen met rugzak. Reden: nordic gaf bij gewenden nog 3 tot 4 dagen verlies (Coratella 2025), het zware leg-curlprotocol gaf ernstige MRI-schade (Carmona 2018), afdalen 72 tot 96 uur (Bontemps 2020). [Waarschijnlijk] voor nordic en afdalen, [Gok] voor de step-down (nergens gemeten) en de reverse nordic.

Binnen een klasse, van licht naar zwaar: eerst tweebenig op een machine, dan tweebenig met vrije last, dan eenbenig, dan excentrisch gericht. Die volgorde is een voorstel zonder directe studie; de losse schakels (falen, lengte, excentrisch) zijn wel gemeten.

Een grove regel die deze rangorde omzet in uren: herstel in uren is ongeveer een basisduur voor de klasse plus 24 uur voor een eerste keer of na meer dan zes weken pauze (zie `Spierbelasting en beenvermoeidheid.md` voor de gewenningsfactor, die al 0,6 tot 1,0 loopt), min ongeveer de helft als de sets op RIR 3 of meer blijven. Dat is een afleiding, niet gemeten.

## 5. De dag erna lopen of op tocht

Wat het meest bijdraagt aan de vermoeidheid die een loop of tocht de dag erna hindert, op volgorde van bewijs:

Eén: elke beenoefening tot falen, ongeacht het patroon (Morán-Navarro 2017, Pareja-Blanco 2017). [Waarschijnlijk].

Twee: nieuwe of weer hervatte excentrische beenoefeningen. Bij hoge intensiteit was loopeconomie slechter na 24 en 48 uur (bestaand rapport, Burt 2023, niet opnieuw nagekeken) en de loopprestatie zelf bleef tot en met de derde sessie 12 tot 20% lager bij ongetrainden (Doma 2017). [Waarschijnlijk].

Drie: kniestrekkerwerk op lange lengte, omdat afdalen en het remmen bij loopstappen vooral de kniestrekkers belasten (Maeo 2017) en lange-lengte-werk daar meer schade geeft (Child 1998). Dat zijn diepe squats, step-downs, Spanish squat en bulgarian split squats met veel last. [Waarschijnlijk] voor de koppeling, [Gok] voor de rangorde van die oefeningen.

Vier: hamstringwerk op lange lengte en nordic als je de dag erna hard of snel wilt lopen. De data hiervoor zijn indirect: nordic gaf spierpijn en krachtverlies tot dag 3 (Coratella 2025). Of dat een rustige duurloop hindert is niet gemeten. [Gok].

Minder bijdragend: kuit, scheen, heupopzij, core, rompwerk en het bovenlichaam. Direct bewijs ontbreekt; het gaat uit van de kleine spiermassa en weinig excentrische last. Let op de achillespees: kuitheffing tot falen en veel sprongwerk vermoeien de pees, en pees is in dit rapport niet onderzocht. [Gok].

Wat dit betekent voor de generator: de dag voor een belangrijke loop of tocht en de twee dagen daarvoor geen klasse 4, de dag ervoor niet klasse 3 voor de kniestrekkers, en klasse 1 en 2 op RIR 3 of meer als onderhoud. De getallen komen uit de bestaande beenindex; dit rapport voegt alleen toe welke oefeningen in welke klasse vallen.

## 6. Regel voor uitwisselbaarheid

Voorstel voor een engine-regel, niet vastgesteld. Een oefening B is een **echte vervanger** van A als alle zes kloppen:

1. Dezelfde `family`.
2. Dezelfde `joints` voor de hoofdspier: dezelfde gewrichtsacties, in dezelfde richting. Een leg press en een squat zijn daarom geen echte vervangers van elkaar als de squat een enkelactie of een axiale last heeft en de leg press niet; ze blijven wel "zelfde spier, anders".
3. Dezelfde `loadedLength` voor elke hoofdspier. Dit is de nieuwe harde grens (zittend en liggend leg curl, staand en zittend kuitheffen, nordic en lange-stand-eccentrisch trainen).
4. Technische eis niet hoger dan A, of de gebruiker heeft de oefening al gelogd.
5. `legDamageClass` van B is niet meer dan één klasse hoger dan van A. Naar een lagere klasse mag altijd. Is B hoger, dan toont het voorstel een korte waarschuwing en weegt het bij de kans op een loop de dag erna.
6. Past in het sportschoolprofiel en in `resistance` (bestaande regels, niet veranderd).

Een **zachte vervanger** voldoet aan 1 en 2 maar niet aan 3 of 5. Een **zelfde spier, anders** deelt een hoofdspier en is de bestaande tweede groep.

Afstand binnen de echte vervangers: de bestaande afstand (andere uitrusting 1, eigen gewicht 1, per nuance 1) plus 1 voor een andere `laterality`, plus 1 voor een andere `stability`, plus 1 per stap `axialLoad`, plus 2 per klasse hoger in beenvermoeidheid. Zo staat de goedkoopste en meest gelijke bovenaan. Zo'n afstand is zonder meer gekozen; de bewijsbasis zit in de harde grenzen (lengte, gewrichtsactie, klasse), niet in de gewichten van de afstand. [Gok] voor de gewichten.

Wat dit rechtzet in de bestaande data (voorbeelden): zittend en liggend leg curl worden zachte vervangers, geen echte; staand en zittend kuitheffen waren al gescheiden; Nordic curl wordt een zachte vervanger van een leg curl op machine, en andersom een echte vervanger omlaag (klasse 4 naar klasse 2) maar een zachte omhoog. Een goblet squat is nog een echte vervanger van een back squat voor de hoofdspieren, maar niet voor de axiale last en de technische eis; zonder het veld `technique` komt dat nu niet uit.

Voor de generator zelf (los van ruilen): kies per dagslot oefeningen uit verschillende families, met maximaal één klasse 3 of 4 oefening per dag, en geen twee klasse 3 of 4 oefeningen op dezelfde spier binnen 72 uur. Houd de hoofdoefening (hoge `technique`) vast en laat de hulpoefeningen wisselen, in lijn met Kassiano 2022. [Gok] voor de grenzen.

## Wat het onderzoek zegt

Hoe dicht bij falen je traint verandert het herstel van de benen meer dan welk patroon ook: tot falen 48 tot 72 uur, met reserve ongeveer een dag of minder. Excentrisch werk op lange spierlengte kost het meest en het langst, zeker als het nieuw is; dat is gemeten bij afdalen, bij nordic curls en bij excentrisch kniestrekken. Een zware heupscharnier (deadlift) kostte in één studie niet meer herstel dan de squat; de squat liet de stangsnelheid zelfs langer dalen. Squat en leg press herstelden bij vijf sets van 10RM allebei binnen een dag. Lengte maakt twee oefeningen voor dezelfde spier ongelijk: zittend en liggend curlen en staand en zittend kuitheffen geven verschillende groei. Er is geen standaard taxonomie in onderzoek of in open-source planners; die delen vooral in naar spier, duwen of trekken en samengesteld of isolatie.

## Wat het betekent voor de app

Voeg per oefening een paar velden toe (gewrichtsacties, hoofdlengte, eenbenig, axiaal, stabiliteit, techniek, excentrisch accent) naast `family`, en reken daaruit een beenvermoeidheidsklasse van 1 tot 4. Gebruik die klasse op drie plaatsen: het ruilen (een vervanger mag niet meer dan één klasse duurder zijn zonder waarschuwing), de generator (maximaal één dure oefening per dag en per spier per 72 uur) en de koppeling met de bestaande beenindex (klasse 3 en 4 voeden `eccentricLoad` en `lowerBodyLoad`, klasse 1 en 2 nauwelijks). Houd de nabijheid van falen als aparte invoer: dezelfde squat is klasse 2 op RIR 3 en klasse 3 op RIR 0. Lengte als harde grens in de vervangregel geeft de eerste echte verbetering ten opzichte van alleen familie en nuance.

## Wat nog onzeker is

- De rangorde per patroon is voor klasse 1, voor de eenbenige oefeningen, de step-down, de reverse nordic, de RDL, de hip thrust, de kuit en de heupopzij-oefeningen niet direct gemeten. Ik vond geen studie die lunge, split squat, step-down, RDL of hip thrust op spierschade of herstel met de squat vergeleek; dat is een echt gat, geen zoekfout, al is de zoekactie niet uitputtend (de zoekfunctie was halverwege op).
- De deadlift die niet zwaarder is dan de squat komt uit één studie met twaalf goed getrainde mannen en één protocol (vier sets tot falen op 80%). Het kan anders zijn met andere hoeveelheid, andere grepen, trap bar of zware RDL's. De generator mag dus niet aannemen dat een heupscharnier "goedkoper" is, en ook niet dat het duurder is.
- Bijna alle studies gaan over jonge mannen, veel over ongetrainden, en veel gebruiken maximaal excentrisch werk dat in een gewone training niet voorkomt. Voor vrouwen, ouderen en gewende recreanten is de omvang onzeker. Schmidt 2021 vond bij oudere getrainde atleten geen trager herstel, maar dat is één kleine studie.
- De SFR (stimulus-vermoeidheidsratio) is expertmening en hier niet met een primaire bron onderbouwd. De hormonale en systemische metingen laten alleen zien dat meer werk en dichter bij falen meer geeft.
- Elke grens (24, 48, 72, 96 uur) en elk gewicht in de afstand is afgeleid en niet getoetst. De klasse-indeling is een voorstel; de bouwer moet haar kunnen aanpassen zonder code te herschrijven (instelbaar, met advies als standaard).
- De hamstringbevinding over lange lengte steunt op een zittend-tegenover-liggend-onderzoek van groei (Maeo 2021), niet van vermoeidheid. Dat lange lengte meer groei geeft betekent niet dat het ook meer spierschade geeft; voor de hamstring heb ik daarover geen directe meting gevonden.
- Achillespees en kuit bij sprongen of kuitheffen tot falen zijn niet onderzocht. Een loper met pezen- of kniepijn hoort bij een arts of fysiotherapeut, niet bij deze regels.
- ExRx, NSCA en Neumann kon ik niet openen; de indeling die ik daaraan toeschrijf is uit geheugen.

## Bronnen

Alle DOI's zijn opgezocht via Europe PMC (titel, auteurs, jaar, DOI gecontroleerd) tenzij anders vermeld.

Open-source (alleen structuur gelezen, geen code overgenomen):

1. free-exercise-db, licentie Unlicense. https://github.com/yuhonas/free-exercise-db
2. wger, code AGPL-3.0-of-later, oefengegevens Creative Commons per entry. https://github.com/wger-project/wger (veldnamen uit de openbare API, https://wger.de/api/v2/exerciseinfo/)
3. Liftosaur, AGPL-3.0. https://github.com/astashov/liftosaur (alleen de README)

Onderzoek (gecontroleerd titel, auteurs, jaar, DOI):

4. Belcher DJ, Sousa CA, Carzoli JP, Johnson TK, Helms ER, Visavadiya NP, Zoeller RF, Whitehurst M, Zourdos MC. Time course of recovery is similar for the back squat, bench press, and deadlift in well-trained males. Appl Physiol Nutr Metab 2019;44(10):1033 tot 1042. https://doi.org/10.1139/apnm-2019-0004
5. Morán-Navarro R, Pérez CE, Mora-Rodríguez R, de la Cruz-Sánchez E, González-Badillo JJ, Sánchez-Medina L, Pallarés JG. Time course of recovery following resistance training leading or not to failure. Eur J Appl Physiol 2017. https://doi.org/10.1007/s00421-017-3725-7
6. Pareja-Blanco F, Rodríguez-Rosell D, Sánchez-Medina L, Ribas-Serna J, López-López C, Mora-Custodio R, Yáñez-García JM, González-Badillo JJ. Acute and delayed response to resistance exercise leading or not leading to muscle failure. Clin Physiol Funct Imaging 2017;37(6). https://doi.org/10.1111/cpf.12348
7. Kotikangas J, Walker S, Häkkinen K, Peltonen H. Acute neuromuscular fatigue, hormonal responses, and recovery in males during high-volume resistance exercises: Smith machine back squat vs horizontal leg press. Eur J Appl Physiol 2025;125(10):2921 tot 2938. https://doi.org/10.1007/s00421-025-05793-3
8. Schmidt J, Ferrauti A, Kellmann M, Beaudouin F, Pfeiffer M, Volk NR, Wambach JM, Bruder O, Wiewelhove T. Recovery from eccentric squat exercise in resistance-trained young and master athletes (met koudwater en compressie). Front Physiol 2021;12:665204. https://doi.org/10.3389/fphys.2021.665204
9. Coratella G, Cè E, D'Orlando A, Steri E, Padovan R, Spina O, Esposito F, Longo S. Muscle damage and the repeated-bout effect after a typical Nordic hamstring exercise session. Int J Sports Med 2025. https://doi.org/10.1055/a-2595-3622
10. Carmona G, Mendiguchía J, Alomar X, Padullés JM, Serrano D, Nescolarde L, Rodas G, Cussó R, Balius R, Cadefau JA. Time course and association of functional and biochemical markers in severe semitendinosus damage following intensive eccentric leg curls. Front Physiol 2018;9:54. https://doi.org/10.3389/fphys.2018.00054
11. Child RB, Saxton JM, Donnelly AE. Comparison of eccentric knee extensor muscle actions at two muscle lengths on indices of damage and angle-specific force production in humans. J Sports Sci 1998. https://doi.org/10.1080/02640419808559358
12. Ema R, Nosaka K, Kawashima R, Kanda A, Ikeda K, Akagi R. Muscle length influence on rectus femoris damage and protective effect in knee extensor eccentric exercise. Scand J Med Sci Sports 2021;31(3):597 tot 609. https://doi.org/10.1111/sms.13890
13. Nosaka K, Sakamoto K. Effect of elbow joint angle on the magnitude of muscle damage to the elbow flexors. Med Sci Sports Exerc 2001. https://doi.org/10.1097/00005768-200101000-00005
14. Bontemps B, Vercruyssen F, Gruet M, Louis J. Downhill running: what are the effects and how can we adapt? A narrative review. Sports Med 2020. https://doi.org/10.1007/s40279-020-01355-z (getallen ook uit de volledige tekst op PMC7674385 gelezen)
15. Maeo S, Ando Y, Kanehisa H, Kawakami Y. Localization of damage in the human leg muscles induced by downhill running. Sci Rep 2017;7:5769. https://doi.org/10.1038/s41598-017-06129-8
16. Doma K, Schumann M, Leicht AS, Heilbronn BE, Damas F, Burt D. The repeated bout effect of traditional resistance exercises on running performance across 3 bouts. Appl Physiol Nutr Metab 2017;42(9):978 tot 985. https://doi.org/10.1139/apnm-2017-0214
17. Doma K, Matoso B, Protzen G, Singh U, Boullosa D. The repeated bout effect of multiarticular exercises on muscle damage markers and physical performances: a systematic review and meta-analyses. J Strength Cond Res 2023. https://doi.org/10.1519/jsc.0000000000004628
18. Maeo S, Huang M, Wu Y, Sakurai H, Kusagawa Y, Sugiyama T, Kanehisa H, Isaka T. Greater hamstrings muscle hypertrophy but similar damage protection after training at long versus short muscle lengths. Med Sci Sports Exerc 2021;53(4). https://doi.org/10.1249/mss.0000000000002523
19. Maeo S, Balshaw TG, Nin DZ, Mc Dermott EJ, Osborne T, Cooper NB, Massey GJ, Kong PW, Pain MTG, Folland JP. Hamstrings hypertrophy is specific to the training exercise: Nordic hamstring versus lengthened state eccentric training. Med Sci Sports Exerc 2024;56(10):1893 tot 1905. https://doi.org/10.1249/mss.0000000000003490
20. Kinoshita M, Maeo S, Kobayashi Y, Eihara Y, Ono M, Sato M, Sugiyama T, Kanehisa H, Isaka T. Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training. Front Physiol 2023;14:1272106. https://doi.org/10.3389/fphys.2023.1272106
21. Bryanton MA, Kennedy MD, Carey JP, Chiu LZ. Effect of squat depth and barbell load on relative muscular effort in squatting. J Strength Cond Res 2012;26(10):2820 tot 2828. https://doi.org/10.1519/JSC.0b013e31826791a7
22. Escamilla RF, Fleisig GS, Zheng N, Lander JE, Barrentine SW, Andrews JR, Bergemann BW, Moorman CT. Effects of technique variations on knee biomechanics during the squat and leg press. Med Sci Sports Exerc 2001;33(9):1552 tot 1566. https://doi.org/10.1097/00005768-200109000-00020
23. Pallarés JG, Hernández-Belmonte A, Martínez-Cava A, Vetrovsky T, Steffl M, Courel-Ibáñez J. Effects of range of motion on resistance training adaptations: a systematic review and meta-analysis. Scand J Med Sci Sports 2021;31(10):1866 tot 1881. https://doi.org/10.1111/sms.14006
24. Raastad T, Hallén J. Recovery of skeletal muscle contractility after high- and moderate-intensity strength exercise. Eur J Appl Physiol 2000. https://doi.org/10.1007/s004210050673 (bevestigt de 12 tot 14% en 6 tot 7% krachtdaling en het herstel na 33 en 3 uur uit het bestaande rapport)

Uit het bestaande rapport overgenomen en hier niet opnieuw nagekeken: Burt e.a. 2015 en Burt, Doma en Connor 2023 (loopprestatie na squats en meta-analyse, zie `Spierbelasting en beenvermoeidheid.md`), Thomas e.a. 2018, Maeo e.a. 2017 (afdalend wandelen, PLoS One, https://doi.org/10.1371/journal.pone.0173909, alleen het bestaan en de titel bevestigd), Saeterbakken 2011, Speirs 2016, Kassiano 2022 en de getallen van Morán-Navarro die dat rapport noemt.

Boeken (niet geopend, genoemd uit geheugen): Haff GG, Triplett NT (red.), Essentials of Strength Training and Conditioning, 4e druk, Human Kinetics 2016. Neumann DA, Kinesiology of the Musculoskeletal System, 3e druk, Elsevier 2017.

## Alleen samenvatting of preprint

Alle onderzoek hierboven is via de samenvatting (abstract) van Europe PMC gelezen, niet via de volledige tekst. Dat geldt voor Belcher 2019, Morán-Navarro 2017, Pareja-Blanco 2017, Kotikangas 2025, Schmidt 2021, Coratella 2025, Carmona 2018, Child 1998, Ema 2021, Nosaka en Sakamoto 2001, Maeo 2017, 2021 en 2024, Kinoshita 2023, Doma 2017, Bryanton 2012, Escamilla 2001, Pallarés 2021 en Raastad en Hallén 2000.

Bijzonderheden. Bij Morán-Navarro 2017 las ik alleen de samenvatting en daar staat "24 tot 48 uur" voor het verlengde herstel bij falen; de 72 en 6 uur komen uit het bestaande rapport en zijn hier niet bevestigd. Bij Pareja-Blanco 2017 staan geen herstelpercentages in de samenvatting. Bij Schmidt 2021 en Kotikangas 2025 staan geen CK-getallen in de samenvatting; het 24-uur-herstel bij Kotikangas komt uit de samenvatting. Bij Doma 2023 las ik alleen titel en herkomst, niet de uitkomst: het label [Zeker] voor het herhaalde-inspanningseffect steunt daarom ook op Doma 2017, Coratella 2025 en het bestaande rapport. Bontemps 2020 is wel in de volledige tekst nagekeken voor de getallen. De open-source repo's zijn alleen als README of API-uitvoer gelezen.

Geen preprints gebruikt. Wel niet geopend: ExRx (geweigerd), NSCA en Neumann (boeken). Een bron voor de stimulus-vermoeidheidsratio en een directe studie naar hamstringschade bij lange lengte heb ik niet kunnen vinden binnen de zoekruimte die ik had; ze staan hier dus niet.
