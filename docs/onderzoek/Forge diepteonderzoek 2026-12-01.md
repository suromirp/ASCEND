# Forge diepteonderzoek: samenvatting en regels voor de generator (1 december 2026)

Samenvatting van het diepteonderzoek voor I-240 (Forge zonder vast schema) met I-238 (variatie en volume) erin. Plan: `Forge diepteonderzoek plan 2026-12-01.md`. Veertien Scouts werkten elk aan één onderwerp. Dit stuk is achtergrond voor het ontwerp en het besluit dat volgt; het is zelf geen besluit en er is geen code gewijzigd.

De rapporten:

- Spierbijdrage per oefening: `Forge spierbijdrage per oefening 2026-12-01.md`, met zeven bijlagen `Forge spierkaart ...` voor alle 161 oefeningen.
- Bewegingstaxonomie en beenvermoeidheid: `Forge bewegingstaxonomie en beenvermoeidheid 2026-12-01.md`.
- Variatie: `Forge variatie en rotatie 2026-12-01.md`.
- Volume: `Forge volume frequentie en onderhoud 2026-12-01.md`.
- Lopen en bergen: `Forge lopen bergen en kracht 2026-12-01.md`.
- Progressie: `Forge progressie deload en stagnatie 2026-12-01.md`.
- Andere planners: `Forge adaptieve planners en open source 2026-12-01.md`.
- Pijn en beperkingen: `Forge pijn materiaal en tijd 2026-12-01.md`.

## Zo is er gewerkt en zo betrouwbaar is het

- Elke bewering in de rapporten heeft een bron en een label: [Zeker], [Waarschijnlijk] of [Gok]. Wat alleen als samenvatting of preprint gezien is, staat apart.
- De coördinator heeft achttien DOI's uit acht rapporten nagelopen via Crossref. Alle achttien bestaan, en titel, tijdschrift en jaar kloppen. Bickel 2011 vond Crossref alleen met hoofdletters in de DOI.
- PubMed en een paar uitgevers waren vanuit de container niet te openen. Bijna alles is daarom via Europe PMC als samenvatting gelezen. Een volledige tekst is alleen gezien van onder meer Maeo 2021, Kinoshita 2023 en 2026, Larsen 2025, Stasinaki 2018, Chaves 2020, Rodríguez-Ridao 2020 en Baz-Valle 2019.
- Bij meerdere Scouts raakte het zoekbudget halverwege op. Niet onderzocht zijn GZCLP- en nSuns-bronnen in het origineel, Strong, Boostcamp, de handboeken Neumann en Kendall, en ExRx (die gaf een 403).
- Bronnen die niet bestaan zoals ze genoemd werden: "Maeo 2021 leg extension" (is Larsen 2024), "Remmert 2023 volume per sessie" (bestaat niet; bedoeld is Remmert 2025, een preprint), Hwang 2017, Pritchard 2015 als deloadstudie, Brandão 2023 en een ab-wheelstudie van Calatayud 2017.

## De belangrijkste inzichten

1. **Dezelfde oefeningen houden is niet slechter.** Vaste en wisselende oefeningen geven dezelfde totale groei en kracht. Dat geldt ook voor willekeurig wisselen per training, zie Baz-Valle 2019 (10.1371/journal.pone.0226989) en Kassiano 2024 (10.1080/02701367.2024.2409961). Variatie helpt de motivatie (Baz-Valle) en kan, als ze bewust een andere spierlengte of een ander spierdeel raakt, een deel laten groeien dat anders achterblijft (Fonseca 2014, Costa 2021). Er is geen onderzoek naar een wisselinterval, en geen onderzoek naar "hoofdoefening houden, hulpoefeningen wisselen". [Waarschijnlijk voor gelijke groei; Gok voor elk getal in weken]
2. **Volume per spier per week.** Fractioneel geteld (drijver 1, helper 0,5):
   - minimum ongeveer 4 sets;
   - doel 10 tot 14 sets, bandbreedte 6 tot 20;
   - kracht heeft er minder nodig: 4 tot 8 directe sets, in twee sessies.

   Frequentie maakt voor groei bij gelijk volume niet uit, voor kracht wel. Pelland 2026 is de grootste meta-analyse (67 studies). De precieze afvlakpunten stonden niet in de samenvatting. [Waarschijnlijk]
3. **Per sessie begint de opbrengst af te vlakken** rond 11 fractionele sets per spier voor groei en rond 2 directe sets voor kracht. Dat komt uit een preprint (Remmert 2025, 10.51224/SRXIV.537) en staat nu ten onrechte bij Pelland in `Kracht loggen en progressie.md`. [Gok voor het getal]
4. **Falen is niet nodig.** Met 1 tot 3 herhalingen in reserve is de groei even goed en de vermoeidheid kleiner (Refalo 2023 en 2024, Grgic 2022, Robinson 2024). [Zeker]
5. **Behoud is goedkoop.** Ongeveer een derde van het volume, met dezelfde zwaarte, houdt spiermassa en kracht maanden vast (Bickel 2011, Spiering 2021). Een bergweek is vermoeidheid, geen detraining. [Waarschijnlijk]
6. **Lopen naast kracht kost geen spiermassa** (Schumann 2022, 10.1007/s40279-021-01587-7). Wat telt is de tijd ertussen. Na beenzware kracht is een intensieve loop pas na 48 uur weer goed, en na falen of een nieuwe prikkel pas na 72 uur. Op één dag ligt er liefst 6 uur tussen, en nooit minder dan 3. Dalen is de zwaarste prikkel (72 uur), maar een kleine eerdere afdaling beschermt tot ongeveer 6 weken. [Waarschijnlijk]
7. **Beenvermoeidheid hangt meer af van falen en van een nieuwe excentrische prikkel dan van het patroon.** Een zware deadlift was niet duurder dan een squat (Belcher 2019, 10.1139/apnm-2019-0004). Een eerste nordic of een eerste afdaling kost 3 tot 4 dagen; de tweede keer veel minder (Coratella 2025). [Waarschijnlijk]
8. **Stagnatie zit vaak in de ruis.** Een e1RM-schatting heeft ruwweg 2 tot 5 procent ruis (Grgic 2020, 1RM-betrouwbaarheid, 10.1186/s40798-020-00260-z, plus de fout in RIR-schattingen). De huidige KR-9 (vier trainingen, 1 procent) zit onder die ruis. Open-source programma's reageren op een stall met een ander herhalingsschema of een reset, niet met een andere oefening. [Waarschijnlijk]
9. **Andere planners kiezen eenvoudig.** Ze filteren op materiaal en uitsluitingen en rangschikken daarna op spieroverlap. Een herstelpercentage per spier (bijvoorbeeld Fitbod, of patent US 11,413,501) is een keuze van het bedrijf, zonder bewijs. Geen app die gevonden is legt uit waarom hij kiest. Geen studie laat zien dat een algoritme beter kiest dan een coach. [Waarschijnlijk]
10. **Pijn.** Oefenen met pijn tot ongeveer 5 op 10 is bij behandelde chronische klachten niet slechter (Smith 2017, 10.1136/bjsports-2016-097383). Gemeten belasting per gewrichtshoek is er alleen voor de knie (Escamilla). Voor schouder, rug, elleboog en pols zijn de vervangregels praktijk, geen meting. [Waarschijnlijk voor de knie, Gok voor de rest]

## Deterministische regels voor de generator (voorstel)

Alle getallen zijn instelbaar, met dit als advies en één zin uitleg (settingsDefs). Een wissel of toevoeging die de planning inhoudelijk verandert, is altijd een voorstel met Akkoord. Bij dezelfde invoer komt altijd dezelfde uitvoer.

**G1. Volgorde van kiezen.** Eerst harde filters, dan een score, dan een vaste volgorde bij gelijke stand.
- De filters, in deze volgorde: materiaal van het gymprofiel, uitsluitingen van de gebruiker, pijnkenmerk (P-regels), technische eis boven het niveau, en de tijd van het slot.
- Gelijke stand breken op vaste volgorde: eerst de oefening die al in het plan stond, dan de laagste beenklasse, dan het id alfabetisch. Nooit willekeur.

**G2. Een slot vraagt een rol, geen oefening.** Een dagslot noemt een patroon en een doelspier, bijvoorbeeld "knie, eenbenig" of "verticaal trekken". De generator kiest binnen de rol. De bestaande familie en nuance blijven de basis voor wat uitwisselbaar is.

**G3. Score.**
- Eerste sleutel: het tekort per spier in de week, fractioneel geteld, ten opzichte van het weekdoel. Het advies is 10 per spier, het minimum 4.
- Tweede sleutel: herhaling, dus de oefening die er al stond (zie G5).
- Derde sleutel: een andere lengte dan de andere oefening voor dezelfde spier die week.

**G4. Plafond per sessie.**
- Zacht plafond: 8 tot 10 fractionele sets per spier per sessie. Daarboven gaat het tekort naar een andere dag als die er is.
- Traint de gebruiker een spier twee keer per week, dan wordt het weekdoel gelijk over de twee sessies verdeeld.

**G5. Anker en hulp.**
- Per spiergroep is er één ankeroefening. Die blijft staan zolang ze vooruitgaat en geen pijn doet.
- Hulpoefeningen mogen per blok wisselen. Het advies is 8 weken, instelbaar van 4 tot 12; dat getal is [Gok].
- Een wisselvoorstel kiest bij voorkeur een andere lengte of een ander spierdeel en heeft een zin uitleg.
- Willekeurig wisselen gebeurt nooit.

**G6. Redenen om te wisselen, in volgorde:**
1. Pijn (P-regels).
2. Materiaal ontbreekt.
3. Stagnatie die na de progressieladder blijft (G9).
4. Het blok is om.
5. De gebruiker vraagt om afwisseling.

Een nieuwe oefening krijgt een inloop van twee trainingen. In die tijd telt ze niet voor stagnatie en mag ze niet tot falen.

**G7. Beenklasse en de rem.** Elke oefening heeft een beenklasse van 1 tot 4, met een geschatte hersteltijd:
- Klasse 1, onder 24 uur: kuit, scheen, heupabductie en core.
- Klasse 2, 24 tot 48 uur: bilateraal en machines met reserve.
- Klasse 3, 48 tot 72 uur: hetzelfde tot falen, plus eenbenig werk en RDL.
- Klasse 4, 72 tot 96 uur: nordic, reverse nordic en excentrische step-downs.

Falen schuift een oefening één klasse op. Beenvermoeidheid is een rem en geen blokkade: bij een hoge beenindex kiest de generator een lagere klasse of minder sets, en het slot blijft staan.

**G8. Afstand tot lopen en tochten**, in uren (L1 tot L9 in het rapport over lopen en bergen):
- beenzware kracht, dan een intensieve loop: minstens 48 uur, of 72 uur na falen of een nieuwe prikkel;
- op dezelfde dag minstens 6 uur ertussen, nooit minder dan 3;
- na een dalende dag 48 tot 72 uur;
- voor een sleuteltocht 48 tot 72 uur;
- klasse 1 en bovenlichaam zijn vrij te plaatsen.

Dit vult de bestaande weekregels aan en vervangt ze niet.

**G9. Progressieladder bij stagnatie** (PD-1 tot PD-5 in het rapport over progressie):
- Stagnatie is drie opeenvolgende trainingen zonder winst boven een marge van 3 procent, met minstens zes trainingen in acht weken.
- Niet meegeteld worden: trainingen op zware benen, na een pauze, in een behoudfase of met pijn.
- De reactie is een ladder: eerst een kleinere stap, dan een ander herhalingsbereik, dan een reset van 10 procent, pas daarna een wissel als voorstel.
- Stagneren twee of meer hoofdoefeningen met een verschillend patroon tegelijk, dan is het voorstel een lichte week en geen wissel.

**G10. Fase richting een bergdoel.** De generator gebruikt de fasenamen van het huidige programma.
- Basis: zwaar plus een kleine excentrische dosis.
- Opbouw: meer eenbenig en excentrisch werk, en elke 1 tot 2 weken dalen.
- Bergcapaciteit: één zware beensessie houden, plus step-ups en step-downs met rugzak in hogere herhalingen.
- Expeditieklaar: onderhoud, en geen nieuwe oefeningen.
- Afbouw: de laatste 14 dagen 40 tot 60 procent minder volume bij gelijke zwaarte (Bosquet 2007). De laatste beenzware sessie ligt minstens 7 dagen voor de start.

Wat aan de afbouw specifiek is voor tochten, is [Gok].

**G11. Weinig tijd.**
1. Eerst één samengestelde oefening per familie.
2. Dan de spier met het grootste tekort.
3. Dan de bergspieren.
4. Dan per oefening 2 sets in plaats van 3.
5. Daarna supersets, alleen van oefeningen voor verschillende spieren zonder gedeelde pijnplek.

Het minimum blijft 4 sets per spier per week (Iversen 2021).

**G12. Beperkt materiaal.**
- Dezelfde familie met andere uitrusting is een echte vervanger.
- Is de zwaarste last te licht (ongeveer 30 herhalingen of meer), dan wordt het een eenbenige of eenarmige variant, met een pauze onderin of een trage afdaling.
- Tijdens een tocht of bivak: een kort schema met lichaamsgewicht.

**G13. Pijn** (P1 tot P5 in het rapport over pijn, materiaal en tijd):
- 0 tot 2: blijven.
- 3 tot 5 en stabiel: een ontziende variant als voorstel.
- Boven 5, erger tijdens de set, of de ochtend erna 2 punten hoger: vervangen, of de spier valt die dag weg.
- Een rode vlag: alleen verwijzen naar een arts of fysiotherapeut.

**G14. Uitleg.** Elke keuze en elk voorstel krijgt één zin reden in de stem van de app, bijvoorbeeld "Je bovenbeen is nog vermoeid, daarom een lichtere variant."

## Keuzes zonder bewijs: die liggen bij de eigenaar

Hieronder telkens het advies voorop. Zonder antwoord bouwt de ontwerper met het advies en legt hij dat vast.

1. **Wisselinterval voor hulpoefeningen.** Advies: 8 weken, instelbaar van 4 tot 12, alleen als voorstel. Een alternatief is nooit vanzelf voorstellen en alleen wisselen op stagnatie, pijn of verzoek. Er is geen onderzoek naar.
2. **Gewicht 0,25 invoeren.** Advies: ja, voor kleine helpers zoals grip, core bij persen en hamstrings bij de squat. Het alternatief is houden op 1 en 0,5 en kleine helpers op 0 zetten. 0,25 is niet getest; 0,5 wel.
3. **Spiergewichten in de app aanpassen naar de bijlagen.** Advies: ja, in één stap met een zichtbaar bericht dat het weekvolume anders geteld wordt. Logs veranderen niet. Dit verandert wat de gebruiker ziet.
4. **Houdingen in het weekvolume.** Advies: vrije handstand, support hold, dead hang, scapular pull-up en evenwicht tellen niet mee. Planks en dead bug tellen voor de helft. Expertmening.
5. **Drempel voor stagnatie.** Advies: drie trainingen en 3 procent (PD-2) in plaats van KR-9 (vier trainingen en 1 procent). Dit verandert bestaand gedrag.
6. **Weekdoel per spier.** Advies: 10 fractionele sets, minimum 4, instelbaar per spier. Voor de benen gaat herstel boven groei.
7. **Fasemodel en afbouw voor tochten.** Advies: G10, met de laatste beenzware sessie 7 dagen voor de start. Dat is afgeleid, niet getoetst.

## Wat in bestaande documenten niet klopt

- `Kracht loggen en progressie.md` noemt "2 directe en 11 fractionele sets per sessie" bij Pelland. Dat getal komt uit Remmert 2025, een preprint.
- `Kracht loggen en progressie.md` noemt bij Bickel 2011 "39 jonge deelnemers". Volgens de samenvatting waren het 70 deelnemers, jong en oud.
- Pelland is verschenen in Sports Medicine 56(2), 2026. Robinson verscheen in Sports Medicine 2024 en is geen preprint.
- Een eerder stuk noemt 81 procent instemming in Bell 2023 voor een gelijke intensiteit bij een deload. Voor die stelling was het 95,2 procent; de 81 procent hoort bij een andere stelling.
- `strengthModel.ts` schrijft "weinig verlies tot vier weken" toe aan Bosquet. De samenvatting die gelezen is, bevestigt die grens niet.

Een besluit herschrijven mag niet. Verbeteringen in onderzoeksdocumenten of codecommentaar gaan via de bouwer, met een verwijzing naar dit stuk.

## Wat nog onzeker is

- Bijna alle studies gaan over jonge mannen, kort en klein. Over een recreant van middelbare leeftijd die ook loopt en bergtochten maakt, is weinig bekend.
- De hersteltijden per beenklasse en alle uren in G8 zijn voor het grootste deel afgeleid.
- De meeste spiertoekenningen hebben geen groeimeting. Ze zijn EMG of anatomie.
- Of een generator op deze regels beter werkt dan een vast schema, laat geen enkele studie zien. Het voordeel is vooral praktisch: passend materiaal, vermoeidheid en tijd. Toetsen kan met de testpersonen (skill `testpersoon`) en de golden scenario's.
- MacroFactor is nergens als bron gebruikt (besluit 2026-10-25). Uit AGPL-projecten (Liftosaur, wger) zijn alleen ideeën gehaald, geen code of getallen.
