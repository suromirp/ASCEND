# Forge: hoofdoefeningen en andere sport in het spierbudget (3 december 2026)

Scout, voor de volgende stap van `docs/beslissingen/2026-12-03-forge-slim-keuzes.md` (punt 5 en 6) en het ontwerp `docs/ontwerp/Forge slim ontwerp 2026-12-02.md`. Achtergrond voor een ontwerp, geen besluit. Alle regels zijn voorstellen voor de engine.

Labels: [Zeker] meta-analyse of meerdere consistente studies, [Waarschijnlijk] één studie of sterke afleiding, [Gok] eigen invulling. DOI's zijn gecontroleerd via Crossref of Europe PMC op 3 december 2026; van de nieuwe bronnen las ik de samenvatting, geen volledige tekst. Wat al in de repo staat herhaal ik niet: spierkaarten, Forge variatie en rotatie (hoofdoefening houden, hulpoefeningen wisselen), Forge lopen bergen en kracht (de uren tussen kracht en loop, regels L1 tot L9 en K1 tot K3 uit het ontwerp) en Forge volume frequentie en onderhoud (doel 10, minimum 4, plafond per sessie).

## Kort antwoord

- Er is geen studie die "de beste hoofdoefening" per beweging aanwijst. Wat er wel is: bij gelijk volume groeien bijna alle redelijke oefeningen voor dezelfde spier ongeveer even goed. De keuze is dus een keuze op meetbaarheid, veiligheid en laadbaarheid, plus een paar plekken waar de spierlengte of de diepte echt iets uitmaakt (kuit staand, hamstring zittend, squat diep) [Waarschijnlijk].
- Andere sport telt niet als harde set voor een spier. Het telt als herstelkost, en soms als reden om benen of schouders op onderhoud (4) te zetten [Waarschijnlijk voor benen, Gok voor schouders].

## A. Hoofdoefeningen

### Wat maakt een oefening geschikt

Vier eisen, afgeleid uit de bronnen hieronder en uit wat de engine nodig heeft [Gok voor de samenvatting, per eis een bron]:

- Meetbaar. De 1RM-test is betrouwbaar: 32 studies, mediane ICC 0,97, mediane variatiecoëfficiënt 4,2 procent, ook bij weinig ervaring en bij boven- en onderlichaam (Grgic 2020, 10.1186/s40798-020-00260-z) [Zeker]. Het inschatten van "nog zoveel herhalingen over" is slechter: mensen onderschatten gemiddeld met 0,95 herhaling, de spreiding is groot, en het klopt beter bij sets van 12 herhalingen of minder en dichter bij falen (Halperin 2022, 10.1007/s40279-021-01559-x) [Zeker]. Een hoofdoefening hoort dus in 5 tot 12 herhalingen te passen, zodat de e1RM-trend (stagnatieregel van 3 procent) niet op gokwerk rust.
- Stabiel. Dezelfde uitvoering elke week: een vaste diepte, een vaste zithouding, een vaste grip. Machines en ondersteunde oefeningen (borstgesteunde roei) geven dat zonder moeite; een vrije squat vraagt techniek. Diepte telt echt: volle squat gaf meer volume van quadriceps, bil en adductoren dan halve squat na 10 weken, bij 17 mannen (Kubo 2019, 10.1007/s00421-019-04181-y) [Waarschijnlijk]. Dus een vaste diepte voorschrijven, niet "zo diep als je zin hebt".
- Veilig zonder helper. Geen studie die dit meet; de Keogh-review telt blessures in krachtsporten, niet het verschil tussen met en zonder helper (Keogh 2017, 10.1007/s40279-016-0575-0; alleen samenvatting) [Gok]. Praktisch: een mislukte herhaling moet zonder gevolg kunnen, dus machine, dumbbell die je laat vallen, of stang met veiligheidsarmen. Staande schouderpers en roeien met de stang vallen binnen dat kader; een stang op de borst of in de nek zonder rek niet.
- Laadbaar in kleine stappen. Een machinestapel of stang met kleine schijven geeft stappen van 1 tot 2,5 kg; een dumbbellijst springt per 1 tot 2 kg per hand, en dat is voor een kleine spier (zijkant schouder) een groot deel van de last. Eigen gewicht laadt alleen via varianten (hellende, gewone, verzwaarde push-up). Geschikt voor kracht in kleine stappen zijn dus machine en stang; dumbbells voor grote oefeningen, kabel of machine voor kleine spieren [Gok].

### Machine of vrije halter

- Acht weken, 46 mensen, machine tegen vrij gewicht: biceps- en quadricepsdikte nam evenveel toe, kracht in de vrije squat en bankdruk nam in beide groepen evenveel toe; alleen de machinebankdruk ging in de machinegroep meer vooruit (13,9 tegen 8,6 procent) (Schwanbeck 2020, 10.1519/jsc.0000000000003349) [Waarschijnlijk]. Dus weinig overdracht-verlies tussen machine en vrij.
- Het overzicht van reviews achter de ACSM-standpuntbepaling van 2026 vond geen consistent verschil tussen machines en vrije gewichten voor spierfunctie en groei, bij gezonde volwassenen (Currier 2026, 10.1249/MSS.0000000000003897; al genoemd in Forge pijn materiaal en tijd) [Waarschijnlijk].
- Een EMG-verschil tussen Smith-squat en vrije squat bestaat (Schwanbeck 2009, 10.1519/jsc.0b013e3181b1b181), maar activatie voorspelt groei niet goed; zie de waarschuwing in de spierkaarten [Gok voor wat dit betekent].
- Regel: een machine is een volwaardige hoofdoefening voor groei en voor kracht, zolang de uitvoering vast is, de stappen klein zijn en niemand er een wedstrijdlift van maakt. Vrij gewicht gaat voor als (a) het materiaal ontbreekt voor de machine, (b) de gebruiker de lift zelf als doel heeft, of (c) de oefening de stabiliteit moet leren die later nodig is (eenbenig werk voor bergen) [Waarschijnlijk dat het gelijk is, Gok voor de voorkeursvolgorde].

### Keuze per beweging

Elke keuze is een vaste hoofdoefening die de gebruiker het hele blok houdt (Forge variatie en rotatie). Ids staan in `src/data/exercises.ts`. Eerst de volle sportschool, dan alleen dumbbells, dan eigen gewicht. Beginner is in het eerste jaar of de eerste 8 weken Forge; gevorderd daarna.

- Horizontaal drukken. Sportschool: beginner `machine-chest-press` (pin-loaded), gevorderd `bench-press` met veiligheidsarmen, anders `dumbbell-bench-press`. Dumbbells: `dumbbell-bench-press` (bank nodig; zonder bank ontbreekt een vloerpers). Eigen gewicht: `push-up` met de ladder `incline-push-up`, `push-up`, `decline-push-up`; progressieve push-ups gaven in vier weken kracht in de bankdruk vergelijkbaar met bankdruktraining (Kotarsky 2018, 10.1519/jsc.0000000000002345; 23 mannen, alleen samenvatting gelezen) [Waarschijnlijk]. `weighted-dip` is een gevorderde optie maar belast de schouder; geen hoofdoefening zonder pijnvrije dips.
- Verticaal drukken. Sportschool: beginner `machine-shoulder-press`, gevorderd `overhead-press` of `dumbbell-shoulder-press`. Dumbbells: `dumbbell-shoulder-press`. Eigen gewicht: `pike-push-up`, dan `elevated-pike-push-up`, dan `wall-hspu`. Zittend met rugsteun is stabieler dan staand en zonder helper veiliger [Gok]; Saeterbakken 2013 (10.1519/JSC.0b013e318276b873, al in de repo) vergeleek houding en last bij schouderpers, de uitkomst heb ik hier niet opnieuw gelezen.
- Horizontaal trekken. Sportschool: `chest-supported-row` of `machine-row` voor beginner en gevorderd; `barbell-row` alleen als de onderrug de grens niet mag zijn. Dumbbells: `chest-supported-row` (hellende bank), anders `dumbbell-row` (let op: gewicht per dumbbell). Eigen gewicht: `inverted-row` (stang of stevige tafel). Borstgesteund haalt de onderrug uit de beperking en maakt de last stabieler [Gok].
- Verticaal trekken. Sportschool: beginner `lat-pulldown` of `assisted-pull-up` (hulp loopt af), gevorderd `pull-up`, later `weighted-pull-up`. Dumbbells: geen echte verticale trek; `dumbbell-pullover` is een isolatie en geen vervanger, en een rek of rekstok ontbreekt in de lijst als materiaal. Eigen gewicht: `chin-up` of `pull-up`, beginner `negative-chin-up`; zonder stok geen hoofdoefening.
- Knie-dominant. Sportschool: beginner `leg-press` of `hack-squat` (weinig techniek, weinig axiale last, goed voor wie ook loopt), gevorderd `back-squat` in een rek met veiligheidsarmen, diep tot dijen minstens waterpas. Dumbbells: beginner `goblet-squat`, gevorderd `bulgarian-split-squat`. Eigen gewicht: `eccentric-squat`, dan `assisted-pistol-squat` of `box-pistol-squat`; `step-down` voor bergen. Een split squat gaf in vijf weken evenveel kracht als de squat (Speirs 2016, al in de repo) [Waarschijnlijk].
- Heup-dominant. Sportschool: beginner `hip-thrust` (rug gesteund, geen valrisico, bil direct), gevorderd `romanian-deadlift` (hamstring op lengte, stang laten vallen kan). Bil groeide na 9 weken evenveel met hip thrust als met squat bij 34 ongetrainde studenten (Plotkin 2023, 10.3389/fphys.2023.1279170) [Waarschijnlijk]. Dumbbells: `dumbbell-rdl`, beginner `dumbbell-glute-bridge`. Eigen gewicht: `glute-bridge`, dan `nordic-curl` voor de hamstring, `single-leg-rdl` is met één dumbbell. De deadlift zelf (`deadlift`, `trap-bar-deadlift`) kost meer vermoeidheid per set dan de winst voor een loper rechtvaardigt [Gok].
- Kuit: ja, eigen hoofdoefening. Het is de enige oefening die de spier direct belast en er is geen samengestelde oefening die dat dekt. Staand beter dan zittend voor de gastrocnemius: +12,4 tegen 1,7 procent (lateraal) en 9,2 tegen 0,6 procent (mediaal), soleus gelijk, 14 ongetrainden, 12 weken (Kinoshita 2023, 10.3389/fphys.2023.1272106) [Waarschijnlijk]. Sportschool: `standing-calf-raise`. Dumbbells en eigen gewicht: `single-leg-calf-raise` (zonder dumbbell; ontbreekt: kuitheffing met één dumbbell). `seated-calf-raise` is een hulpoefening voor de soleus.
- Biceps, triceps, zijkant schouder: eigen hoofdoefening alleen als de spier een focus of een groeidoel heeft en de samengestelde oefeningen hem onder de 10 laten (ontwerp: 7 sets zonder armoefeningen). Anders blijft de oefening een hulpoefening die wel wordt gelogd. Reden: bij getrainde mannen gaf toevoegen van curls en triceps-oefeningen aan samengesteld werk geen extra armgroei in 8 weken (de França 2015, 10.1139/apnm-2015-0109), maar bij beginners gaf een curl meer groei van de armbuigers dan roeien (Mannarino 2021, 10.1519/JSC.0000000000003234; 10 mannen) en een triceps-oefening boven het hoofd groeide meer dan langs het lijf (Maeo 2023, 10.1080/17461391.2022.2100279) [Waarschijnlijk]. Keuze: biceps `dumbbell-preacher-curl` of `machine-preacher-curl` (dumbbell: begin laag, stap klein), triceps `overhead-triceps-extension` (kabel; zonder kabel ontbreekt een dumbbellvariant), zijkant schouder `single-arm-cable-lateral-raise` (kleine stappen), met dumbbells `lateral-raise`. Eigen gewicht: biceps en zijkant schouder ontbreken (alleen `chin-up` raakt de biceps), triceps: `diamond-push-up`.

Hamstrings krijgen naast de heupoefening een directe oefening: zittend kruldoen gaf meer hamstringgroei dan liggend (+14 tegen +9 procent), bij 20 mensen (Maeo 2021, 10.1249/mss.0000000000002523) [Waarschijnlijk]. Dus `seated-leg-curl` als hulp, niet als hoofd.

### Wat ontbreekt in `src/data/exercises.ts`

Niet in de lijst, wel nodig voor een volledige keuze: een vloerpers met dumbbells, een kuitheffing met één dumbbell, een overhead-extensie met dumbbell, een eenbenige brug of hip thrust, een zijwaartse heffing zonder gewicht (bijvoorbeeld met elastiek), een verticale trek voor wie alleen dumbbells heeft (een elastiek of een lat-pulldown met band), een verzwaarde push-up (vest of rugzak, `pack_or_vest` bestaat als materiaal) en een elastiek-curl. Ook niet onderzocht: of de app al een profielinstelling "alleen dumbbells" kent. Er is een gymloos pad (`noGymDetails.ts`, `tpl_bodyweight`) en een `resistance`-veld per oefening, maar de besluit-regel "eerst nagaan wat de bestaande materiaalinstellingen kunnen" is nog open.

### Keuzeregel voor de engine

Deterministisch, in deze volgorde. Invoer: slot (beweging of spier), materiaal (sportschool, dumbbells, eigen gewicht), niveau, of er een rek met veiligheidsarmen is, de stand van de spier.

1. Kandidaten: oefeningen met het patroon van het slot waarvan `resistance` past bij het materiaal. Valt er niets af, dan staat er een gat; zeg dat (zie de lijst hierboven).
2. Filter op veiligheid: zonder rek met veiligheidsarmen vervalt `back-squat`, `bench-press` en `overhead-press`; machine of dumbbell blijft over.
3. Filter op herhalingsbereik: de oefening moet 5 tot 12 herhalingen toelaten met de eigen laadstap kleiner dan 5 procent van de werklast; zo niet, de volgende op de lijst (voor kleine spieren dus kabel of machine voor dumbbell).
4. Rangschik op niveau: beginner machine of gesteund eerst, gevorderd vrij gewicht eerst als het rek er is, anders dezelfde lijst. Gelijke stand: de oefening met het hoogste gewicht van de doelspier in `weightOf`, dan de langste spierlengte (diepe squat, staande kuit, zittende curl), dan het id.
5. Kuit krijgt altijd een eigen slot; biceps, triceps en zijkant schouder alleen onder de regel bij "Biceps, triceps, zijkant schouder".
6. Hoofdoefening blijft het hele blok; wisselen alleen bij pijn, ontbrekend materiaal of twee blokken stagnatie. De gebruiker mag elke hoofdoefening ruilen voor een oefening uit dezelfde patroonlijst; Forge laat de e1RM-geschiedenis van de oude staan en begint de nieuwe zonder schatting [Gok].

## B. Andere sport in het spierbudget

### Wat de app al doet

Gelezen in `src/`:

- `src/data/sports.ts` geeft per sport vijf kenmerken (impact, remmen, stoppen en starten, bovenlichaam, techniek, elk 0 tot 3) en een gebruikelijke zwaarte. Zwemmen: bovenlichaam 3, benen 0. Padel: impact 2, remmen 2, stoppen en starten 3, bovenlichaam 2. Voetbal: impact 3, remmen 3, stoppen en starten 3, zwaarte hoog. Hardlopen impact 3, remmen 2. Wandelen impact 1, remmen 1. Fietsen met eigen profiel (benen matig, geen impact). Klimmen en racketsporten buiten padel staan er niet in; tennis hoort er bewust niet bij.
- `src/engine/sportStress.ts#stressProfileOf` maakt daar een belastingsprofiel van; `legRestHours` geeft 0, 48 of 72 uur voor de benen: 72 uur na een tocht met afdalen of na een zware wedstrijd (impact, remmen en zwaarte alle hoog), 48 uur na elke andere zware beendag.
- `src/engine/sportDays.ts` laat een gelogde sport vier dagen meetellen voor de controle LEG-SPACING; een zware beendag binnen die rust wordt een voorstel met Akkoord, nooit stil.
- `src/engine/legFatigue.ts` rekent een gelogde sport als remlast met de helft van het krachtsnelheidstempo (`SPORT_ECCENTRIC_SHARE` 0,5). Dat is de herstelkant.
- `src/engine/muscleVolume.ts#muscleVolumeByWeek` leest alleen krachtlogs (`effectiveStrengthData`). Een sport telt dus nergens als set; de herstelkant bestaat, de onderhoudskant (K1 uit het ontwerp) en de schouderkant niet, en een sport heeft geen spiervector, alleen de vijf kenmerken. De rol van een sport (`sportRole.ts`: plan, vaste dag, telt mee, negeren) is een bestaand knooppunt voor de regels hieronder.

### Harde set, herstelkost of onderhoud

- Als harde set voor een spier: nee [Waarschijnlijk]. Een harde set is een krachtset met hoogstens 3 herhalingen over, en duursport geeft de spier die prikkel niet: kracht naast duur kost geen spiergroei (43 studies, SMD -0,01; explosieve kracht -0,28) (Schumann 2022, 10.1007/s40279-021-01587-7); omgekeerd is er geen studie die duur als sets telt gevonden [Zeker dat ik er geen vond]. Rustig continu hardlopen of fietsen naast kracht was in een netwerk-meta-analyse zwakker voor beenkracht dan kracht alleen (Chen 2024, 10.1016/j.jesf.2023.12.005; al in de repo), dus ook geen reden om sport als vervanging te tellen.
- Als herstelkost per spiergroep: ja. Een lange loop, een tocht met dalen en een wedstrijd laten de benen langer achter dan hun duur doet vermoeden (zie de uren hieronder). Dit is wat `legFatigue` al doet voor de benen.
- Als reden voor onderhoud: ja voor benen bij drie of meer beenzware dagen (K1, [Waarschijnlijk richting, Gok grens]), en als zachte hint voor schouders bij veel zwemmen of padel [Gok].

### Welke spieren een sport belast, en hoe lang herstel

- Hardlopen. Een simulatiemodel (92 spieractuatoren) zegt: vroeg in de standfase de quadriceps als grootste remmer en drager, later soleus en gastrocnemius als grootste voortstuwer; de armen leveren minder dan 1 procent (Hamner 2010, 10.1016/j.jbiomech.2010.06.025) [Waarschijnlijk, simulatie]. Quadriceps en kuit zijn dus de spieren die lopen belast, bil en hamstring minder. Herstelregels: Forge lopen bergen en kracht, L1 tot L4 (48 uur na zware beenkracht voor een harde loop, 6 uur ertussen op één dag).
- Wandelen met rugzak. In een veldstudie met 15 vrouwen over 8 km nam de activiteit van de vastus lateralis en de kuit toe bij 20 tot 40 procent van het lichaamsgewicht; de auteurs raden hoogstens 30 procent aan (Simpson 2011, 10.1016/j.jelekin.2011.05.012) [Waarschijnlijk]. Dalen kost de quadriceps tot 72 uur en meer voor wie het niet gewend is (Bontemps 2020, 10.1007/s40279-020-01355-z; al in de repo, L5 en L6).
- Fietsen. Het overzicht van de trapbeweging beschrijft per spier wanneer die in de cyclus werkt (Hug en Dorel 2009, 10.1016/j.jelekin.2007.10.010); ik las alleen de samenvatting en kan geen spier-voor-spier lijst geven [Gok voor quadriceps en bil als hoofdspieren]. Geen impact en geen remmen, dus weinig beschadiging: de bestaande kenmerken (benen matig, rest nul) kloppen [Waarschijnlijk]. Wilson 2012 zag fietsen minder interferentie geven dan lopen (al in de repo).
- Zwemmen. Een systematisch overzicht van 50 jaar EMG in de vier slagen bestaat (Martens 2015, 10.1016/j.jelekin.2014.12.003); de samenvatting noemt de spieren niet, dus welke spier het meest werkt heb ik niet vastgesteld. Het bestaande kenmerk bovenlichaam 3 en benen 0 is plausibel [Gok]. Hersteltijd na zwemmen: niet onderzocht.
- Voetbal. 77 studies: hamstringkracht blijft 72 uur na een wedstrijd nog verminderd (ES -0,7), creatinekinase en spierpijn ook; een echte wedstrijd geeft meer schade dan een simulatie (Silva 2018, 10.1007/s40279-017-0798-8) [Zeker]. Een overzicht zegt dat bij wedstrijden met 3 dagen ertussen het volledige herstel mogelijk niet gehaald wordt (Nédélec 2012, 10.2165/11635270-000000000-00000) [Waarschijnlijk]. Dus 72 uur rust voor zware beenkracht na een wedstrijd is gesteund en de bestaande regel klopt.
- Padel en andere racketsporten. Niet gevonden: een bruikbare studie naar spierbelasting of herstel bij padel (twee zoekopdrachten gaven alleen rolstoelpadel en niet-passende titels). Het kenmerkenprofiel (stoppen en starten 3, bovenlichaam 2) is een startwaarde, niet getoetst. Het enige dat te verdedigen is: de beenkant gedraagt zich als voetbal op lagere zwaarte (48 uur in de code), de schouderkant is onbekend [Gok].
- Klimmen. Niet onderzocht; geen sportdefinitie in de code. De armbuigers, onderarm en rug zijn de voor de hand liggende belaste spieren, maar dat is geen bron.

### Wat gaat voor bij een botsing

Voorstel, in deze volgorde [Gok voor de volgorde, Waarschijnlijk voor de uren]:

1. Een afspraak met anderen (wedstrijd, vaste teamtraining; rol "vaste dag" in `sportRole.ts`) geeft niet mee. De beendag schuift.
2. Een sleuteltraining uit het doel van de gebruiker (lange loop, tocht, testloop of race bij een loop- of bergdoel) gaat voor de beendag. Bij een kracht- of uiterlijkdoel gaat de beendag voor en de loop wordt rustig of schuift.
3. Schuiven kan 1 of 2 dagen binnen het blok; past het niet, dan krimpt de beendag naar onderhoud (4 sets per spier, zware set, 2 tot 3 herhalingen over) in plaats van te vervallen, want onderhoud kost weinig [Waarschijnlijk: Bickel 2011, 10.1249/mss.0b013e318207c15d, en Spiering 2021, 10.1519/JSC.0000000000003964, beide al in de repo, DOI van Bickel zoals in Forge volume frequentie en onderhoud]. Tot 4 en niet lager voor een spier die de gebruiker traint.
4. Het bovenlichaam is bijna nooit het probleem: zijn sets blijven staan.
5. Elke verschuiving komt als voorstel met Akkoord, zoals nu bij LEG-SPACING; na de gestaffelde autonomie van het besluit mag Forge kleine verschuivingen zelf doen met melding en terugdraaiknop.

### Regels in de munt van het ontwerp

Munt: fractionele harde sets per spier per week, plafond 10 per sessie, onderhoud 4. Elk getal met zijn herkomst:

- S1. Een andere sport telt 0 harde sets voor welke spier dan ook, ook niet half [Waarschijnlijk, Schumann 2022 en geen studie die het tegendeel zegt]. Dit is wat de code nu al doet.
- S2. Elke beenzware dag buiten de kracht (lange loop, intervallen, heuvels, tocht met dalen, voetbalwedstrijd, padel op hoge zwaarte) telt 1 beendag; een beenmatige dag (fietsen matig, wandelen zonder dalen, padel rustig) telt 0,5 [Gok, op de kenmerken van `sportStress`]. Zijn het er in een week 3 of meer: quadriceps, hamstrings en bil gaan naar onderhoud (4 tot 6); kuit blijft op minimaal 4, tibialis op 2 bij berg- of loopdoel (K1 en K3, [Gok]).
- S3. Plafond op een dag met zware beensport: de beendag houdt hoogstens 6 harde sets per beenspier in plaats van 10, en minstens 6 uur tussen sport en kracht op dezelfde dag [Gok voor de 6 sets, Waarschijnlijk voor de 6 uur: Doma en Deakin 2013, Robineau 2016, Schumann 2022; al in de repo].
- S4. Uren: 48 uur tussen zware beenkracht en een harde loop of een beenzware sport erna; 72 uur na afdalen, na een voetbalwedstrijd, en na tot falen gedreven beenkracht (Doma 2017, 10.1139/apnm-2017-0214; Silva 2018; Bontemps 2020). `legRestHours` geeft dit al, behalve de 72 uur na falen, die de code niet kent [Waarschijnlijk].
- S5. Bovenlichaam: bij zwemmen of racketsport op 3 of meer dagen per week gaan delts zij en achter naar onderhoud (4) als de tijd krap is, en een armfocus krijgt één zin; geen schrapping op bewijs [Gok, geen bron gevonden]. Zware schouder- of rugdag niet de dag voor een wedstrijd: ook [Gok].
- S6. De rol bepaalt wie schuift: "Plan dit voor mij" schuift mee binnen het weekbudget, "Vaste dag" en "Telt mee als ik het doe" schuiven niet; de krachtdag past zich aan. Een gelogde sport telt 4 dagen terug (bestaande `LOOK_BACK_DAYS`) en wordt nooit stil verplaatst.

## Gaten

- Geen studie die een vaste hoofdoefening per beweging aanwijst; de rangorde in de keuzeregel is een [Gok] op meetbaarheid en veiligheid, met de machine-tegen-vrij studies als steun.
- Veiligheid zonder helper: niet gemeten. Het filter op het rek met veiligheidsarmen is een [Gok].
- Spierlengte-effecten (kuit staand, hamstring zittend) komen uit kleine studies van één lab met ongetrainden; of ze bij getrainden gelden is onbekend.
- Padel, klimmen, tennis en de andere racketsporten: geen bruikbare bron gevonden. Zwemmen en fietsen: alleen een samenvatting gelezen, geen details per spier.
- Hoe lang herstel na zwemmen, klimmen en padel: niet onderzocht. Hoe duursport zich verhoudt tot onderhoud van de quadriceps bij recreanten: geen studie.
- Of de app een profielinstelling voor "alleen dumbbells" heeft: niet nagegaan.

## Bronnen (nieuw hier)

- Grgic J e.a. Test-retest reliability of the one-repetition maximum (1RM) strength assessment: a systematic review. Sports Med Open 2020. 10.1186/s40798-020-00260-z
- Halperin I e.a. Accuracy in predicting repetitions to task failure in resistance exercise: a scoping review and exploratory meta-analysis. Sports Med 2022. 10.1007/s40279-021-01559-x
- Kubo K, Ikebukuro T, Yata H. Effects of squat training with different depths on lower limb muscle volumes. Eur J Appl Physiol 2019. 10.1007/s00421-019-04181-y
- Schwanbeck SR e.a. Effects of training with free weights versus machines on muscle mass, strength, free testosterone, and free cortisol levels. J Strength Cond Res 2020. 10.1519/jsc.0000000000003349
- Schwanbeck S e.a. A comparison of free weight squat to Smith machine squat using electromyography. J Strength Cond Res 2009. 10.1519/jsc.0b013e3181b1b181
- Currier BS e.a. ACSM position stand: resistance training prescription for muscle function, hypertrophy. Med Sci Sports Exerc 2026. 10.1249/MSS.0000000000003897
- Kotarsky CJ e.a. Effect of progressive calisthenic push-up training on muscle strength and thickness. J Strength Cond Res 2018. 10.1519/jsc.0000000000002345
- Plotkin DL e.a. Hip thrust and back squat training elicit similar gluteus muscle hypertrophy and transfer similarly to the deadlift. Front Physiol 2023. 10.3389/fphys.2023.1279170
- Kinoshita M e.a. Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training. Front Physiol 2023. 10.3389/fphys.2023.1272106
- Maeo S e.a. Greater hamstrings muscle hypertrophy but similar damage protection after training at long versus short muscle lengths. Med Sci Sports Exerc 2021. 10.1249/mss.0000000000002523
- Mannarino P e.a. Single-joint exercise results in higher hypertrophy of elbow flexors than multijoint exercise. J Strength Cond Res 2021. 10.1519/JSC.0000000000003234
- Keogh JWL, Winwood PW. The epidemiology of injuries across the weight-training sports. Sports Med 2017. 10.1007/s40279-016-0575-0
- Hamner SR, Seth A, Delp SL. Muscle contributions to propulsion and support during running. J Biomech 2010. 10.1016/j.jbiomech.2010.06.025
- Simpson KM, Munro BJ, Steele JR. Backpack load affects lower limb muscle activity patterns of female hikers during prolonged load carriage. J Electromyogr Kinesiol 2011. 10.1016/j.jelekin.2011.05.012
- Hug F, Dorel S. Electromyographic analysis of pedaling: a review. J Electromyogr Kinesiol 2009. 10.1016/j.jelekin.2007.10.010
- Martens J, Figueiredo P, Daly D. Electromyography in the four competitive swimming strokes: a systematic review. J Electromyogr Kinesiol 2015. 10.1016/j.jelekin.2014.12.003
- Silva JR e.a. Acute and residual soccer match-related fatigue: a systematic review and meta-analysis. Sports Med 2018. 10.1007/s40279-017-0798-8
- Nédélec M e.a. Recovery in soccer: part I, post-match fatigue and time course of recovery. Sports Med 2012. 10.2165/11635270-000000000-00000
- Doma K e.a. The repeated bout effect of traditional resistance exercises on running performance across 3 bouts. Appl Physiol Nutr Metab 2017. 10.1139/apnm-2017-0214

Al in de repo en hier hergebruikt: Schumann 2022, Chen 2024, Wilson 2012, Bontemps 2020, Doma en Deakin 2013, Robineau 2016, Saeterbakken 2013, Speirs 2016, de França 2015, Maeo 2023, Bickel 2011, Spiering 2021, Remmert 2025 (preprint).

Geen medisch advies. Bij pijn of klachten: een arts of fysiotherapeut.
