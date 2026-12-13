# Krachtplanning: een onafhankelijk oordeel

Onafhankelijke onderzoeker, 13 december 2026. Vraag van de eigenaar: hoe hoort een app als ASCEND het aantal sets, oefeningen en de duur van krachttrainingen te bepalen, onderbouwd door onderzoek en logisch voor wat krachtsporters en coaches doen. Aanleiding: drie krachtdagen per week naast hardlopen en bergtochten met rugzak, in de praktijk ongeveer de helft van de geplande sets gelogd, en de vraag of tijd een voorwaarde moet zijn of een richting.

Dit is onderzoek en een voorstel, geen besluit. Er is geen code gewijzigd. Het toetst ook het rapport *Sets per training en per week 2026-12-13* op de tak `claude/onderzoek-sets-per-training` (hierna: het andere rapport).

Labels per bewering. [Zeker]: zelf in de code of in een brontekst gezien, of een meta-analyse. [Waarschijnlijk]: een sterke afleiding of een enkele studie. [Gok]: praktijkmening, een fragment, of mijn eigen rekensom.

Hoe ik gewerkt heb. De code heb ik zelf gelezen (`weekFromRules.ts`, `focusPlan.ts`, `muscleBudget.ts`, `muscleWeekTargets.ts`, `aimBudget.ts`, `aimPrescription.ts`, `blockLayout.ts`, `krachtblokDraft.ts`, `strengthRamp.ts`, de koppen van `forgeSlim.ts`, `forgeTimeCap.ts`, `forgeShortfall.ts`, `durationLearning.ts`, en `defaultProgram.ts`) en met `draftPreview` een kleine twintig weken laten rekenen met nagemaakte invoer. De bronnen zijn nagelopen door drie zoekers die ik aanstuurde; bij elke bron staat wat er gelezen is. Zelf heb ik alleen het bestaan van de gepubliceerde versie van Remmert bij Crossref nagekeken. De logs van de eigenaar heb ik niet gezien; alles over zijn uitvoering is dus afgeleid uit de ene zin in de opdracht.

## 1. Het antwoord voorop

Het ongemakkelijke deel eerst.

- Het plan is het probleem, niet de uitvoering. Voor het doel Sterk voor de berg plant de generator bij drie trainingen van 60 minuten 58 sets per week (21, 19 en 18). Wie daar de helft van doet zit op ongeveer 10 sets per training, en dat ligt binnen wat coaches van lopers en bergsporters voorschrijven en ruim boven de minimale dosis uit het onderzoek. De app meet een tekort af dat inhoudelijk nauwelijks bestaat. [Waarschijnlijk]
- Tijd is in de code al een plafond en geen vuldoel. De week wordt gevuld tot de doelen per spier, en de tijd kapt af. Het voelt als vullen omdat de doelen zo groot zijn dat de tijd bij 45 en 60 minuten altijd eerst op is: de sessies komen uit op 44 tot 60 minuten van de 45 tot 60. Bij 75 minuten en het bergdoel stopt de generator vanzelf op 57, 53 en 55 minuten. De fout zit dus in de maat van de doelen en in twee telwijzen die elkaar niet kennen, niet in de tijdregel zelf. [Zeker], doorgerekend.
- De instelling Sets per training doet niet wat hij zegt. Hij staat op 16 per uur, de generator levert 19 tot 21. Zet je hem op 8, dan komen er 13, 14 en 7 sets uit. Oorzaak: de ruimte wordt geteld in directe sets per groep, de vulling in sets per spier, en een groep als rug of benen bestaat uit twee spieren die elk het hele groepsgetal krijgen. [Zeker]
- Voor wie naast lopen en bergen traint is de verdeling verkeerd om. Bij drie dagen kiest Automatisch voor het bergdoel boven, onder, boven: de benen één keer per week met 18 sets in één sessie (bil 10, bovenbeen 9, hamstrings 8), het bovenlichaam twee keer met samen 40 van de 58 sets. Het eigen onderzoek in de repo (*Forge lopen bergen en kracht 2026-12-01*) raadt twee beensessies aan, één zwaar en één lichter en eenbenig. Kracht reageert op frequentie, groei nauwelijks. [Zeker] dat de generator dit doet, [Waarschijnlijk] dat twee korte beenmomenten beter zijn.
- Het antwoord op de hoofdvraag: sets bepaal je per spier per week (daar is het bewijs het sterkst), dan verdeel je ze over de sessies, dan kies je oefeningen, en de duur is een uitkomst met de tijd als plafond. Wat de app mist is niet een betere tijdformule maar een plan in lagen: een kern die altijd past, een standaard, en extra voor wie tijd heeft. Tijd kiest dan hoe ver je komt. Dat is tijd als richting. [Waarschijnlijk] als ontwerp; geen studie vergelijkt dit met vullen.

Hoe zeker ben ik over het geheel: zeker over wat de code doet, waarschijnlijk over de richting, en een gok over elk nieuw getal dat ik hieronder noem. Ruim de helft van het voorstel rust op afleiding en praktijk, niet op proeven.

## 2. Wat ik zelf vind dat waar is

### Volume per spier per week

- Meer sets per week geven meer groei met afnemende meeropbrengst. Het beste model in Pelland e.a. 2026 is een wortelcurve; de auteurs zien geen duidelijk plateau maar zeggen zelf dat de data ook past bij een plateau of een omgekeerde U, en dat weinig studies boven ongeveer 25 sets komen. [Zeker] voor de vorm. Bron: gepubliceerde samenvatting plus de volledige tekst van de preprint (zoeker).
- De treden voor groei, in fractionele sets per week (direct telt 1, indirect een half): 4 is de minimale effectieve dosis; 5 tot 10 is het efficiëntst (ongeveer 6 sets per meetbare stap); 11 tot 18 kost ongeveer 8,5 sets per stap; 19 tot 29 ongeveer 10,75; 30 tot 42 ongeveer 12,5. [Zeker] dat dit in tabel 2A van de preprint staat; de gepubliceerde tabel is niet gezien.
- Voorspelde groei uit de tabel van de auteurs zelf: 4 sets 2,2 procent, 8 sets 3,6, 12 sets 4,7, 16 sets 5,7, 20 sets 6,5, met brede intervallen. De helft van de sets geeft dus ongeveer 61 tot 65 procent van de groei, niet 71. [Zeker] voor de tabel, de percentages zijn mijn deling.
- Voor kracht is de curve veel steiler afgevlakt en omgekeerd evenredig: 1 set per week per krachtmaat is de minimale dosis, 2 het efficiëntst, 3 tot 4 een tussentrede, en vanaf 5 is extra winst niet meer aantoonbaar. Voorspeld: 1 set 7,6 procent, 2 sets 10,3, 4 sets 12,4, 8 sets 13,9. Wie voor kracht 2 sets doet in plaats van 4 houdt ongeveer 83 procent. [Zeker] voor de tabel.
- Frequentie: voor groei bij gelijk volume bijna vlak (0,32 procent per extra sessie, interval van min 0,14 tot 0,82), voor kracht helpt een tweede keer per week duidelijk. [Zeker]
- De proefpersonen: 79 procent man, gemiddeld 25 jaar, studies van gemiddeld ruim 10 weken, 78 procent van de effecten uit training tot een vorm van falen. Niemand trainde daarnaast voor bergtochten. [Zeker]. Overdragen naar de eigenaar is dus een [Gok] in de getallen en [Waarschijnlijk] in de richting.
- Het optimum hangt mogelijk af van wat je gewend bent. Scarpelli e.a. 2022 (16 getrainde mannen, 8 weken): een been op 1,2 keer het eigen eerdere volume groeide meer dan het andere been op vaste 22 sets. Eén kleine studie, alleen de samenvatting gezien. [Waarschijnlijk] voor de richting. Dit steunt de opbouw vanaf het echte volume die de app sinds 12 december heeft.

### Volume per sessie

- Remmert e.a.: het punt waarboven extra sets in dezelfde sessie niet meer aantoonbaar helpen ligt bij ongeveer 11 fractionele sets per spier voor groei en ongeveer 2 directe sets per oefening voor kracht. De auteurs noemen dat punt arbitrair en geen bovengrens; het gemiddelde in de data is 5,95 en maar 12 studies halen 10 of meer. [Zeker] dat dit er staat (preprint, volledige tekst via zoeker).
- Dit werk is sinds 8 december 2026 gepubliceerd in Sports Medicine (DOI 10.1007/s40279-026-02590-6; het record bestaat bij Crossref, zelf nagekeken; inhoud alleen als samenvatting gezien). Het is dus geen preprint meer. Dat maakt de status beter, niet het getal harder. [Zeker]
- Voor een grens op het totaal aantal sets in een sessie, over alle spieren samen, bestaat geen bewijs. Er is alleen praktijkmening (ongeveer 15 tot 25 per sessie, boven 30 weinig zinvol; tweedehands) en het volgorde-effect: kracht groeit het meest in wat je eerst doet, groei is ongevoelig voor volgorde (Nunes e.a. 2021, 11 studies, samenvatting). [Zeker] dat het bewijs ontbreekt, [Gok] voor de praktijkgetallen.

### Kracht naast lopen en bergen

- Lopen naast kracht kost gemiddeld geen spiermassa en geen maximale kracht, wel explosieve kracht, vooral in dezelfde sessie (Schumann e.a. 2022, 43 studies, samenvatting). Bij getrainde mensen is er wel een verlies in beenkracht als kracht en duur in dezelfde sessie zitten (Petré e.a. 2021: min 0,66 in dezelfde sessie, min 0,10 en niet aantoonbaar bij aparte sessies; volledige tekst via zoeker). [Zeker] voor het scheiden van sessies.
- Hoeveel beenvolume je kunt herstellen naast een loopweek heeft geen enkele meta-analyse gemeten. Elke grens die de app daar legt (benen naar 6 bij drie zware loopdagen) is praktijk. [Zeker] dat het gat bestaat.
- Wat lopers sneller maakt is zwaar en weinig: 2 tot 3 keer per week, 2 tot 6 sets van 3 tot 10 herhalingen boven 70 procent, zware last (80 procent of meer) werkt, lichtere niet aantoonbaar (Blagrove e.a. 2018, Llanos-Lagos e.a. 2024; volledige teksten via zoeker). [Zeker]
- Voor dragen: de grootste effecten bij kracht plus duur plus zelf dragen, minstens drie keer per week (Knapik e.a. 2012, samenvatting); een draagsessie eens per 10 tot 14 dagen (Orr e.a. 2021). Geen van beide geeft sets en herhalingen. [Waarschijnlijk]
- Vasthouden kost weinig: één sessie per week met één set per oefening houdt kracht en massa tot 32 weken vast als de last gelijk blijft, bij jongeren (Spiering e.a. 2021, Bickel e.a. 2011, samenvattingen). Eén set van 6 tot 12 herhalingen, twee tot drie keer per week, gaf getrainde mannen in 8 tot 12 weken nog ruim 17 kilo op de squat (Androulakis-Korakakis e.a. 2020, samenvatting). [Zeker] dat weinig veel doet.

### Wat coaches en apps doen

- Coaches van bergsporters en lopers schrijven weinig oefeningen voor, de benen en de romp voorop, twee keer per week, niet tot falen. Uphill Athlete: algemene kracht als circuit van 8 oefeningen, 1 tot 4 rondes, twee keer per week; maximale kracht 4 oefeningen met 6 sets van 4 tot 2 herhalingen. Koop voor ultralopers: 2 dagen, 5 oefeningen, 4 tot 5 sets van 4 tot 6. Tactical Barbell Operator: 3 dagen, 3 oefeningen, 3 tot 5 sets, 30 tot 45 minuten (via een pagina van derden, niet het boek). [Zeker] dat dit op de geopende pagina's staat; een sessieduur noemen de meeste niet.
- Eerlijk: het aantal sets per sessie bij deze coaches loopt van ongeveer 9 tot 25. Ik kan dus niet zeggen dat coaches 10 voorschrijven. Wat wel vaststaat is de soort werk: weinig oefeningen, onderlichaam en romp eerst, lage herhalingen, ver van falen. ASCEND plant voor hetzelfde doel 6 oefeningen per sessie, twee derde bovenlichaam, in bereiken van 8 tot 12. [Waarschijnlijk]
- Geen bekende app vult de tijd tot de rand. Tijd is overal invoer of plafond; het volume komt uit doelen per spier en uit terugkoppeling (RP en JuggernautAI passen sets aan op hoe het ging; MacroFactor vraagt minuten maar legt de omrekening niet uit; Fitbod schaalt met de tijd het aantal oefeningen, niet de sets per oefening). Deels alleen fragmenten gezien. [Waarschijnlijk]
- Er is geen onderzoek gevonden naar voorgeschreven tegen gedane sets bij gebruikers van een app, en geen bron over kleiner plannen tegenover inhalen. Het dichtst erbij: in een grote groep Fitbod-gebruikers (389.481, een auteur werkt bij Fitbod) voorspelt vroege regelmaat het volhouden en maakt een langere sessie onregelmatigheid niet goed. [Waarschijnlijk]. Volgens een blog van hetzelfde bedrijf laten mensen met weinig tijd hele oefeningen vallen en houden ze de sets per oefening. [Gok], fragment.

### De tijd per set

- Gemeten in een proef met begeleiding: 7 oefeningen, 8 tot 12 herhalingen tot falen, 90 seconden rust: 1 set per oefening ongeveer 13 minuten, 3 sets ongeveer 40, 5 sets ongeveer 68 (Schoenfeld e.a. 2019, volledige tekst via zoeker). Dat is ongeveer 1,9 minuut per werkset inclusief wisselen. [Zeker]
- De 3 minuten per samengestelde set en 2 per isolatieset van de generator zijn daarmee niet aantoonbaar te krap; ze zijn ruimer dan wat in een lab met 90 seconden rust gemeten is. Of ze voor de eigenaar kloppen weet niemand: hij rust langer of korter, wacht op een toestel, logt op zijn telefoon. Voor de tijd van opwarmen is geen enkele meting gevonden. [Gok] in beide richtingen.
- De app leert al de minuten per werkset uit de eigen logs (`durationLearning.ts`, de mediaan van de laatste zes trainingen) en Forge kort daarmee in. De generator gebruikt die waarde niet en rekent met vaste getallen. [Zeker]

### Wat de generator echt doet (doorgerekend)

Nagemaakte invoer; twee loopdagen (intervallen op dinsdag, lang op zaterdag) tenzij anders gezegd.

- Sterk voor de berg, 3 trainingen, Automatisch, 60 minuten: Upper 21 sets in 57 minuten, Upper 19 in 53, Lower 18 in 55. Per week bovenbeen 9, hamstrings 8,3, bil 10, kuit 7,8, borst 7, brede rug 7, bovenrug 6,5, schouders opzij 7,5, biceps en triceps 6,5, scheen 2, romp 2. Bij 75 minuten precies dezelfde week; bij 45 minuten 16, 16 en 13 sets en bijna elke bovenlichaamspier op "meer past niet". [Zeker]
- Dezelfde week met drie beenzware dagen: "je benen staan deze week op onderhoud" (doel 6), en toch een beensessie van 15 sets met bil 10, hamstrings 7,3 en bovenbeen 7. [Zeker]
- Hypertrofie, 3 trainingen, 60 minuten, alles op Normaal: de twee bovendagen vallen uiteen in een trekdag (brede rug 10, bovenrug 10, schouders achter 9,3 in één sessie, drie oefeningen van elk 5 sets) en een drukdag. Elke spier komt zo één keer per week aan bod, tegen het plafond per sessie. Twee dagen krijgt een spier pas bij een doel boven 12. [Zeker]
- De bil schiet overal over zijn doel: 10 van 6 bij de berg, 14 van 8 bij Maximale kracht, 14 van 10 bij Hypertrofie met heel lichaam. De vulregel kijkt naar de spier die het laagst staat en telt niet wat een set bij een andere spier te veel geeft. [Zeker]
- De helft doen, nagerekend op de bergweek van 60 minuten. Stop je halverwege elke sessie, in de volgorde van de app, dan krijgen hamstrings 3,3, schouders opzij 1 en de romp 0, terwijl borst en brede rug hun volle 7 houden. Doe je van elke oefening 2 sets (36 sets, 12 per training), dan staat elke doelspier op 4 of meer, behalve de romp op 1. In het wortelmodel is het totaal bijna gelijk (24,8 tegen 25,6 als som van wortels, 3 procent verschil). De winst zit dus niet in het totaal maar in de dekking: geen spier op nul, en voor kracht de eerste twee sets van elke lift. [Zeker] voor de sommen, [Waarschijnlijk] voor de conclusie.
- Hetzelfde doel op 30 minuten geeft 26 sets per week (9, 9 en 8) met bijna elke spier op 2 tot 4. Dat lijkt het meest op wat de eigenaar zegt te loggen. [Zeker] voor de som.

## 3. Waar ik het met het andere rapport oneens ben

1. "De helft van de sets geeft 71 procent van de groei." Onjuist. Het model van Pelland is geen wortel door nul: de auteurs passen de wortel van sets plus één met een snijpunt, op een logschaal. Uit hun eigen tabel volgt 61 tot 65 procent. De richting van het betoog blijft staan, het getal niet. De functie `returnLost` in `muscleBudget.ts` rekent ook met de kale wortel; voor een volgorde bij inkorten maakt dat niets uit, maar een tekst in de app mag er geen percentage op baseren. [Zeker]
2. "Er is geen peer-reviewde versie van Remmert." Achterhaald: Sports Medicine, 8 december 2026. [Zeker]
3. "Een nieuwere analyse noemt 31 sets per week." Het is geen nieuwere analyse; Remmert citeert de eigen vergelijkingstabellen van Pelland. [Zeker]
4. "Kracht vlakt per hoofdoefening af rond 4 tot 5 sets per week." Te ruim samengevat. De treden zijn 1, 2, 3 tot 4, en vanaf 5 niets aantoonbaars; de winst zit in de eerste twee. De gevolgtrekking is daardoor scherper dan het rapport hem maakt: bij een krachtdoel is de derde set van dezelfde lift in één sessie al de minst nuttige set van de dag, en de regel dat de kern eerst naar minstens 3 sets gaat (`CORE_MIN_SETS_KRACHT`) koopt weinig. [Waarschijnlijk]
5. Het rapport noemt de opbouw van 12 december niet (`strengthRamp.ts`, besluit `2026-12-12-opbouw-krachtblok.md`) en ook niet de geleerde minuten per set. Zijn voorstel Plan en uitvoering (na drie sessies onder 70 procent een kleiner plan voorstellen) en zijn nieuwe tijdformule (5 minuten vast, 2 per zware oefening, 10 procent speling) bouwen daardoor naast iets wat er al is. De opbouw vertrekt al van het echte volume; de tijd per set wordt al geleerd. Wat ontbreekt is kleiner: de opbouw kan niet omlaag, en de generator leest de geleerde tijd niet. [Zeker]
6. Het rapport rekende alleen Hypertrofie zonder loopdagen door. Dat is niet de situatie van de eigenaar. Bij het bergdoel met loopdagen zijn de problemen anders en groter: de benen één keer per week, twee derde van het werk voor het bovenlichaam, geen eenbenig werk. Het rapport zegt dat de generator bij de benen "al terughoudend" is; de doorrekening laat een beensessie van 15 tot 18 sets zien, ook in een onderhoudsweek. [Zeker]
7. "De tijd is de zwakste schakel" en het model is "optimistisch". Dat is niet aangetoond. De enige meting die ik vond geeft 1,9 minuut per set bij 90 seconden rust, onder de 2 en 3 minuten van de app. Het echte verschil tussen 20 en 28 sets in 75 minuten komt niet uit de tijdformule maar uit de twee telwijzen (groep tegen spier). Een nieuwe formule met nieuwe gokgetallen lost dat niet op. [Waarschijnlijk]
8. "De dertig sets zijn niet het probleem." Half eens. Het klopt dat het bewijs per spier telt. Maar afwezigheid van bewijs voor een grens is geen bewijs dat dertig goed is, en er is wel bewijs dat de staart van een sessie het minst oplevert voor kracht (volgorde) en dat het eerste wat sneuvelt bij tijdgebrek de staart is. De staart is in ASCEND precies het bergwerk: scheen en romp staan achteraan. [Waarschijnlijk]
9. Een zacht plafond van 8 naast het harde van 10, en hoogstens 4 sets per oefening. Eens met de richting, maar het is bijstellen met gokgetallen. De oorzaak van de scheve verdeling is de regel dat een spier pas boven 12 twee dagen krijgt. Die regel aanpassen (twee dagen zodra de opzet twee dagen voor die spier heeft en het doel 8 of hoger is) lost het bij de bron op. [Waarschijnlijk]
10. Eens, zonder voorbehoud: het bereik in plaats van een punt per spier, amber pas onder ongeveer 80 procent, geen inhalen boven het plafond, en dat het onderscheid tussen niet gedaan en niet gelogd eerst uitgezocht moet worden.

## 4. Voorgestelde richting

### Het principe

Sets komen uit het doel per spier per week. De sessie is een rangorde, geen blok. Tijd is een plafond en een richting: hij bepaalt hoe ver je in de rangorde komt, niet hoeveel er klaargezet wordt.

Concreet drie lagen per training:

- Kern: van elke hoofdbeweging van die dag 2 sets, plus wat het doel specifiek vraagt (bij de berg kuit, scheen en romp). Elke doelspier haalt hiermee over de week zijn minimum van 4. Dit is wat altijd past en wat het plan belooft.
- Standaard: de derde en vierde set van de hoofdoefeningen en het bijwerk, tot het weekdoel.
- Extra: alleen als er tijd over is; nooit meegeteld als tekort.

De volgorde in de sessie volgt de lagen: eerst de kern van alle oefeningen, niet eerst vijf sets van de eerste. Wie na de kern stopt heeft een volledige training gedaan. Forge heeft de bouwstenen al: de rollen kern, bijwerk en extra, en de regel onder de klok dat wat nog komt bijwerk is.

### De afwegingen

- Breed tegen diep. Voor het totaal in het wortelmodel scheelt het 3 procent. Ik kies breed om de dekking en om kracht (de eerste twee sets per lift), niet omdat het model het afdwingt. Wie alleen groei van borst en rug wil is met diep niet slechter af. [Waarschijnlijk]
- Het doel blijft het doel. Een kleiner plan is een voorstel met Akkoord, nooit stil. De lagen veranderen het doel niet: ze veranderen wat de app een tekort noemt.
- Meer oefeningen met minder sets kost wisseltijd en opwarmen. Bij 2 sets per oefening over 6 oefeningen is dat merkbaar. Tegenwicht: minder oefeningen in de kern (4 tot 5), en supersets van tegengestelde spieren pas als laatste middel, zoals de eerdere rapporten al zeggen. [Gok]
- Twee beenmomenten naast lopen vraagt plaatsing. De harde regel (geen zware beendag op of voor een zware loop) blijft; het tweede moment is licht en eenbenig en valt onder de lichte dagsoort die al bestaat.
- Elk getal instelbaar met het advies als standaard, en de golden scenario's A en C bewegen niet: alles hieronder raakt alleen gegenereerde krachtblokken.

### Wat ik zou bouwen, in deze volgorde

1. Eerst meten, niets bouwen. Lees de logs van de eigenaar (zie hoofdstuk 5). De uitkomst kiest tussen kleiner plannen en makkelijker loggen. Kost een uur, voorkomt een verkeerde bouw.
2. Eén telwijze. De ruimte van Sets per training rekenen in dezelfde munt als de vulling, zodat 16 ook 16 oplevert en de instelling een echte knop wordt. Klein, engine, met Warden. Dit haalt het grootste deel van "te vol" weg zonder één onderzoeksgetal te veranderen.
3. De woorden rechtzetten. "Te weinig" niet tonen bij een groep die op zijn eigen doel staat (romp 2, kuit 3), en "meer past niet" in amber pas onder ongeveer 80 procent van het doel. Klein.
4. De sessie in lagen en de volgorde breed eerst, met in Forge een zichtbaar punt Kern klaar. Middelgroot, engine plus Forge, alle poorten.
5. Het bergdoel herzien: bij drie trainingen twee beenmomenten (één zwaar en kort, één licht en eenbenig met step-down of split squat), kuit met gebogen knie erbij, scheen en romp in de kern, het bovenlichaam op zijn kern. De oefeningen bestaan al in de lijst en in het handgemaakte programma. Middelgroot, raakt de planner.
6. Twee dagen per spier zodra de opzet het toelaat en het doel 8 of hoger is, en hoogstens 4 sets per oefening (3 bij Maximale kracht, waar de kern 2 zware sets is). Klein.
7. De generator leest de geleerde minuten per set, met de vaste getallen als terugval. Klein.
8. De opbouw kan ook omlaag: blijft het gedane werk een aantal weken onder het doel, dan een voorstel met Akkoord om het blok op dat niveau vast te zetten in plaats van eeuwig Opbouw, week n. Klein tot middel.

Stap 2 en 3 zou ik hoe dan ook doen. Stap 4 tot 8 hangen af van stap 1.

## 5. Wat ik nog niet weet en hoe ik het zou uitzoeken

- Wat de helft is. Drie mogelijkheden: de staart van elke sessie valt weg, elke oefening krijgt minder sets, of er wordt meer gedaan dan gelogd. Uitzoeken: de back-up van de eigenaar lezen volgens de regels (alleen in de scratchpad, alleen lezen) en per training tellen: geplande tegen gelogde werksets per oefening, de plek in de sessie van wat ontbreekt, de duur, en de minuten per gelogde set. Meer dan ongeveer 5 minuten per gelogde set wijst op niet gelogd werk of op lange pauzes; een nette staart die ontbreekt wijst op tijd.
- Hoe lang een set bij hem duurt. Dezelfde logs; de app heeft de waarde al.
- Hoeveel beenwerk naast zijn loopweek te herstellen is. Niet uit onderzoek te halen. Alleen uit eigen gegevens: de beenindex en de ochtendscores na een beendag, over een paar weken met één tegen twee beenmomenten.
- Of step-downs in de sportschool beschermen bij echt dalen. Niet getoetst; alleen een machine-oefening in één kleine studie. Blijft een gok.
- Of breed eerst in de praktijk prettig traint (meer wisselen). Uitzoeken door het twee weken te doen, niet door te lezen.
- De gepubliceerde tekst van Remmert en van Pelland zag niemand van ons volledig (betaalmuur); de getallen komen uit de preprints en de bestanden van de auteurs. Een heranalyse van Remmert door anderen bestaat als preprint en is niet gelezen.
- De boeken van de bergcoaches (Training for the New Alpinism, The Hybrid Athlete) en de sessieduur bij de meeste coaches: niet geverifieerd.
- De gegevens over apps komen deels uit fragmenten; de helppagina's van Fitbod en RP gaven een weigering.

## Wat ik verder vond in de krachtplanning en Forge

Los van de vraag, elk met wat ik zag. Geen van deze is gerepareerd.

1. Sets per training wordt niet nageleefd (zie boven): 16 wordt 19 tot 21, 8 wordt 13 en 14. `focusPlan.ts#focusCapacity` telt groepen, `weekFromRules.ts#fillWeek` vult spieren. [Zeker]
2. `focusVerdict` zegt "te weinig" met een waarschuwing bij elke groep onder 4 sets, ook bij de romp (doel 2) en de kuit (bodem 3) die precies op hun eigen doel staan. In het voorbeeld van de wizard staat de romp bij het bergdoel dus altijd op "te weinig". [Zeker]
3. De bil krijgt structureel 40 tot 75 procent meer dan zijn doel, omdat beenpers en Roemeense deadlift hem allebei als hoofdspier tellen en de vulregel geen overschot weegt. [Zeker]
4. Een week met "benen op onderhoud" plant nog steeds 15 beensets in één sessie. Het doel zakt, de sessie nauwelijks. [Zeker]
5. Bij Hypertrofie met boven, onder, boven worden de bovendagen een trekdag en een drukdag; de spier komt één keer per week, 10 sets in één sessie. [Zeker]
6. De voorkeurslijst van de generator kent voor de benen alleen beenpers, hack squat, Bulgaarse split squat, strekken, Roemeense deadlift en beencurl, en voor de kuit alleen staand. Step-up, step-down, de zittende kuitheffing en de heupabductie staan wel in de oefeningenlijst en in het handgemaakte programma, maar de generator kiest ze nooit, ook niet bij het bergdoel. [Zeker]
7. Scheen en romp staan in de sessie achteraan. Wie de staart laat vallen, traint ze nooit. Bij een bergdoel beschermt Forge bergspieren bij inkorten, maar de volgorde in de sessie niet. [Zeker] voor de volgorde.
8. De opbouw is een pal: het doel per spier zakt nooit onder dat van de week ervoor (`rampWeek`: het hoogste van vorige week en een stap op wat je deed). Wie structureel de helft doet blijft op ongeveer gedaan plus één staan en komt nooit uit de opbouw. [Zeker] voor de code, [Waarschijnlijk] voor het gevolg.
9. Bij Maximale kracht krijgt de eerste grote oefening 3 tot 6 herhalingen en tot 5 sets, ook als dat een beenpers is, en gaat de kern eerst naar minstens 3. Het bewijs steunt 2 zware sets en dan liever een tweede dag. [Waarschijnlijk]
10. De generator kent de geleerde minuten per set niet, Forge wel. Twee tijdmodellen in één functie van de app. [Zeker]

## Wat het onderzoek zegt

Voor groei telt het aantal harde sets per spier per week, met de meeste winst per set tussen 4 en 10 en steeds minder daarboven; de helft van de sets geeft ongeveer 61 tot 65 procent van de groei. Voor kracht zit de winst in de eerste 1 tot 2 sets per lift en in een tweede keer per week. Per sessie is boven ongeveer 11 sets per spier niets extra's aangetoond, en voor een grens op de hele sessie is geen bewijs. Lopen kost geen massa of maximale kracht als de sessies gescheiden zijn. Lopers en dragers hebben baat bij zwaar en weinig, twee tot drie keer per week. Vasthouden kan met heel weinig.

## Wat het betekent voor de app

Het plan hoort te passen bij wat iemand doet, en de sessie hoort zo opgebouwd te zijn dat vroeg stoppen het minst kost. Tijd is een plafond en een richting. De getallen per spier in de app zijn verdedigbaar; wat niet klopt is de optelsom (twee telwijzen), de verdeling (eenmaal per week, het bergdoel met vooral bovenlichaam) en de woorden (tekort melden waar er geen is).

## Wat onzeker is

- Ik zag de logs van de eigenaar niet. Het hele oordeel over zijn uitvoering rust op één zin.
- De bronnen zijn gelezen door zoekers die ik aanstuurde, niet door mij; per bron staat hieronder wat er gezien is.
- De lagen, breed eerst, en elk nieuw getal (2 sets kern, twee dagen vanaf 8, amber onder 80 procent) zijn ontwerpkeuzes zonder proef.
- De studies gaan over jonge, vooral mannelijke proefpersonen in korte programma's zonder bergbelasting.
- Geen medisch advies. Bij pijn of klachten tijdens of na krachttraining: een arts of fysiotherapeut.

## Bronnen

Zelf gezien:
- De code in `src/engine` en `src/data` zoals hierboven genoemd, en de uitkomsten van `draftPreview`.
- Crossref, het record van DOI 10.1007/s40279-026-02590-6 (bestaat, geïndexeerd op 8 december 2026).
- De rapporten in de repo: *Sets per training en per week 2026-12-13* (andere tak), *Spierindex opzet*, *Kracht loggen en progressie*, *Forge volume frequentie en onderhoud 2026-12-01*, *Forge lopen bergen en kracht 2026-12-01*, *Forge hoofdoefeningen en andere sport 2026-12-03*, *Forge pijn materiaal en tijd 2026-12-01*, en de besluiten `2026-12-12-opbouw-krachtblok.md` en `2026-12-12-volumeprofiel-en-inkorten-op-rendement.md`.

Via een zoeker, volledige tekst:
- Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The Resistance Training Dose Response. Preprint versie 2 (https://sportrxiv.org/index.php/server/preprint/download/460/967/908) en de bestanden van de auteurs (https://osf.io/download/myuve/, https://osf.io/download/wqcvx/, https://osf.io/download/cf6p5/). Gepubliceerd: Sports Medicine 2026;56(2):481-505, https://doi.org/10.1007/s40279-025-02344-w (alleen samenvatting).
- Remmert JF e.a. Is There Too Much of a Good Thing? Preprint, https://sportrxiv.org/index.php/server/preprint/download/537/1148/1071. Gepubliceerd: Sports Medicine 2026, https://doi.org/10.1007/s40279-026-02590-6 (alleen samenvatting).
- Petré H e.a. 2021, https://pmc.ncbi.nlm.nih.gov/articles/PMC8053170. Lundberg TR e.a. 2022, https://pmc.ncbi.nlm.nih.gov/articles/PMC9474354. Huiberts RO e.a. 2024, https://pmc.ncbi.nlm.nih.gov/articles/PMC10933151.
- Blagrove RC e.a. 2018, https://pmc.ncbi.nlm.nih.gov/articles/PMC5889786. Llanos-Lagos C e.a. 2024, https://repository.essex.ac.uk/37272/1/s40279-023-01978-y.pdf.
- Orr R e.a. 2021, https://pmc.ncbi.nlm.nih.gov/articles/PMC8069713.
- Iversen VM e.a. 2021, https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772. Behm DG e.a. 2024, https://pmc.ncbi.nlm.nih.gov/articles/PMC10933173.
- Schoenfeld BJ e.a. 2019, https://pmc.ncbi.nlm.nih.gov/articles/PMC6303131/. Singer A e.a. 2024, https://www.frontiersin.org/articles/10.3389/fspor.2024.1429789/full. Zhang X e.a. 2025, https://eprints.leedsbeckett.ac.uk/id/eprint/11908/.
- Uphill Athlete: https://uphillathlete.com/strength-training/general-strength-routine/, https://uphillathlete.com/kis-strength/, https://uphillathlete.com/strength-training/strength-training-for-the-mountain-athlete/. Koop: https://trainright.com/how-to-implement-heavy-strength-training-for-runners/.
- Fitbod-cohort, Frontiers in Sports and Active Living 2026, https://www.frontiersin.org/journals/sports-and-active-living/articles/10.3389/fspor.2026.1855668/full.
- MacroFactor Workouts, helppagina's: https://help.macrofactorapp.com/en/articles/285-create-a-new-program-via-smart-generation. JuggernautAI: https://help.jtsstrength.com/en/articles/3-how-juggernautai-is-individualized-to-you.

Via een zoeker, alleen samenvatting:
- Schumann M e.a. 2022, https://pubmed.ncbi.nlm.nih.gov/34757594/. Knapik JJ e.a. 2012, PMID 22130400. Spiering BA e.a. 2021, PMID 33629972. Bickel CS e.a. 2011, PMID 21131862. Androulakis-Korakakis P e.a. 2020, https://pubmed.ncbi.nlm.nih.gov/31797219/. Scarpelli MC e.a. 2022, https://pubmed.ncbi.nlm.nih.gov/32108724/. Enes A e.a. 2024, https://pubmed.ncbi.nlm.nih.gov/37796222/. Nunes JP e.a. 2021, https://pubmed.ncbi.nlm.nih.gov/32077380/. Ralston GW e.a. 2017, https://pubmed.ncbi.nlm.nih.gov/28755103/.

Via een zoeker, alleen een fragment of een pagina van derden:
- Tactical Barbell Operator (https://www.liftosaur.com/programs/tactical-barbell-operator), Fitbod over tijd en wat wegvalt (https://fitbod.me/blog/what-gets-cut-when-lifters-are-short-on-time/), RP Hypertrophy, uitspraken over een grens per hele sessie.
