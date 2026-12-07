# Drempel volgen door de tijd

Kort, voor de eigenaar:

- Geen enkele app die ik las toont je drempel als schatting met een marge, en geen enkele laat die marge groeien als je laatste meting oud wordt. Ze geven één getal en verzetten het stil (Stryd, Coros, TrainingPeaks met automatisch overnemen) of vragen per keer om Akkoord (Garmin).
- Je drempelhartslag verschuift met training nauwelijks; je drempeltempo wel, een paar procent in zes weken opbouw en al binnen twee tot vier weken stoppen de andere kant op. Dat zijn twee klokken met een eigen tempo.
- Gewone lopen kunnen je drempelhartslag niet meten. Ze geven wel een ondergrens (een stevig stuk van 20 minuten op een hoge hartslag) en ze geven je tempo-kant: uit je snelste stukken van 3 tot 20 minuten volgt een kritieke snelheid, en die zegt wanneer je tempo's achterlopen.
- Voorstel: ASCEND toont "176, waarschijnlijk tussen 172 en 180", de marge wordt breder met de maanden en na een stop of ziekte, en krimpt bij elke goede meting. Het getal zelf verandert alleen via een voorstel met Akkoord.
- Is de marge te breed, of zeggen je gewone lopen dat je tempo's achterlopen, dan stelt de app een testloop voor; een labtest alleen als je eerste drempel nog nooit gemeten is en je rustige lopen vaak rond je grens zitten.
- Het oordeel "te hard" telt de marge mee: duidelijk erboven heet te hard, binnen de marge heet "rond je grens".

Datum: 7 december 2026
Door: Scout Drempel volgen (I-326, deel 2)
Status: onderzoek en voorstel. In `src/` is niets veranderd. Er staat geen persoonsgegeven in dit bestand, geen naam van een lab of testlocatie; elk rekenvoorbeeld is nagemaakt.

Dit is geen medisch advies. Een maximale test of labtest is zwaar. Wie pijn op de borst, duizeligheid of een hartslag heeft die zonder reden veel hoger ligt dan gewoon, stopt en gaat naar een arts. Een medicijn dat je hartslag remt of versnelt is een vraag voor je arts; ASCEND rekent daar niet mee.

## Hoe ik gewerkt heb en hoe zeker iets is

Dit onderzoek bouwt voort op twee eerdere: `Drempel en submaximale test.md` (16 november, hierna "16 november") en `Drempel uit een labtest.md` (7 december, hierna "het labonderzoek"). Wat daar staat herhaal ik niet: de twee drempels en hun spreiding (Nuuttila 2025), de drift op drempeltempo (Vobejda 2013), de test van 30 minuten (McGehee 2005), de factor 0,98, de ruis van één test (3 tot 4 slagen), de pols tegen de band, DFA alpha 1 tot en met 16 november, de korte test, het stilstaan van de drempelhartslag over een seizoen (Foster 1999, Lucía 2000), de labmethodes, de labwaarde als anker, de persoonlijke correctie en de regel dat LT1 uit het lab de bovenkant van zone 2 legt. Ik verwijs ernaar. Ook `Tempo bij zone 2, stabiele stukken.md` en `Loopgegevens en vooruitgang.md` (drift, warmte, helling, ruis van tempo bij hartslag) gelden als bekend.

Gelezen in de code: `engine/thresholdEstimate.ts` (`lthrFromEffort`, `combinedLthr`, `THRESHOLD_RULES`), `engine/zoneUpdate.ts` (`zoneOffer`, `zoneSteady`, `zoneNotice`, de grens van 3 slagen), `engine/shortTest.ts` (kop en voorstel) en `engine/aerobicTrend.ts` (kop en typen). Gelezen in de besluiten: `2026-11-17-drempel-uit-je-tests.md`, `2026-11-23-terugkeer-na-pauze.md`, `2026-11-09-stem-van-ascend.md`, en de regel I-326 in de backlog.

Van de apps las ik zelf de openbare hulppagina's van Stryd (Critical Power), Polar (Running Performance Test), Coros (Running Fitness Test), Apple (hartslagzones), TrainingPeaks (drempelmeldingen), Runalyze (VO2max) en een forumdraad van intervals.icu. Een paar pagina's gaven een weigering (de FAQ van Suunto, een hulppagina van Coros); wat ik daarover zeg komt uit een samenvatting van een zoekresultaat en staat er zo bij. Ik heb geen app zelf gebruikt en geen schermen bekeken; alles komt uit openbare tekst.

Van de studies las ik de volledige tekst van Smyth en Muniz-Pumares 2020, de review van Lipková 2025, Kanniainen 2025, Nuuttila 2022 en Lu 2025 via een hulpmiddel dat de tekst voor mij doorzocht; van de rest de samenvatting, of alleen een zoekresultaat, en dat staat erbij.

Bewijs: sterk (meta-analyse of meerdere goede studies), matig (één goede studie of een review van kleine), zwak (klein, tegenstrijdig, of alleen een samenvatting of zoekresultaat gezien), expert (fabrikant of coach, zonder toets). Van mezelf: zeker (gelezen in code of tekst), afgeleid (mijn redenering of rekensom), gok (een getal zonder bron, na te kijken op echte gegevens).

## 1. Hoe andere apps de drempel bepalen en bijhouden

Per app: wat ze doen, wat goed is, waar het faalt, en wat onderzoek over hun nauwkeurigheid zegt. Garmin staat al in 16 november; hier alleen wat nieuw is.

### Garmin

- Nieuw tegenover 16 november: na de eerste schatting stelt het horloge voor om je zones bij te werken, en elke latere schatting kun je aannemen of weigeren ([handleiding, Lactate Threshold](https://www8.garmin.com/manuals/webhelp/fenix66s6xpro/EN-US/GUID-3ED97FFE-025E-47EA-9C70-DD86156617BD.html)) (zeker, handleiding). Een blog van Garmin noemt als bronnen hartslag, tempo, hartslagvariabiliteit en de verandering in je ademfrequentie, met een borstband ([Garmin-blog over Firstbeat](https://www.garmin.com/en-SG/blog/?p=294)) (expert).
- Goed: een voorstel per keer, niet stil.
- Fout: geen marge, en de waarde trekt iedereen naar het midden (Heiber 2024, in 16 november). Of de schatting ook omlaag gaat na een stop, zegt de handleiding niet.

### Polar

- De Running Performance Test is een oplopende looptest na 10 minuten inlopen, maximaal of submaximaal; de submaximale vorm vraagt minstens 6 minuten en 85 procent van je maximale hartslag. Uitkomst: maximaal aeroob vermogen, maximale aerobe snelheid en VO2max, en bij de maximale vorm je maximale hartslag. Je zones worden bijgewerkt na synchroniseren met Polar Flow. Polar raadt de maximale test elke drie maanden aan, en zegt zelf: "day-to-day variation up to 5% is totally normal" ([Polar, Running Performance Test](https://support.polar.com/en/running-performance-test)) (zeker, gelezen).
- De test is gebaseerd op de baantest van Montreal; Polar schrijft dat ze "presumed" dat hun versie vergelijkbaar is met het lab (zeker dat het er staat; expert wat de inhoud betreft).
- Goed: een vaste herhaling (drie maanden) en de eerlijke zin over 5 procent dagruis.
- Fout: er komt geen drempel uit, de zones hangen aan percentages van een maximum, en dat legt de grenzen per persoon slecht (Jamnick 2020 en Iannetta 2020, in 16 november) (bewijs: matig tot sterk).

### Coros

- De Running Fitness Test duurt ongeveer 40 minuten zonder pauze: 5 minuten inlopen, 25 minuten op je marathontempo, dan stappen van 3 minuten op ongeveer 10 km- en 5 km-tempo tot je boven 90 procent van je hartslagreserve komt. Uit het stuk van 25 minuten komen je drempeltempo en drempelhartslag, uit de stappen je maximale hartslag. Herhalen elke 12 tot 16 weken ([Coros, Running Fitness Test](https://coros.com/stories/coros-metrics/running-fitness-test)) (zeker, gelezen).
- Tussendoor werken de waarden vanzelf bij zolang je elke 90 dagen minstens één buitenloop van 25 minuten doet, en de fitnessscore volgt de verhouding tussen tempo en hartslag in je buitenlopen ([Coros, metrics bijwerken](https://support.coros.com/hc/en-us/articles/360061448611-How-to-Receive-and-Update-Running-Fitness-Metrics)) (zwak: de pagina gaf een weigering, dit komt uit een samenvatting van een zoekresultaat).
- Onderzoek: bij 17 recreatieve lopers zat de drempelhartslag van Coros gemiddeld 5,4 slagen naast een labtest (modified Dmax), met een samenhang van 0,13; het tempo zat er 1,8 km/u naast ([Lu e.a. 2025](https://www.frontiersin.org/articles/10.3389/fphys.2025.1621996/full)) (bewijs: zwak tot matig; klein, en het artikel spreekt zichzelf op een paar punten tegen, zie 16 november). Een samenhang van 0,13 betekent in gewone woorden: wie volgens het horloge een hogere drempel heeft, heeft die in het lab nauwelijks vaker ook.
- Goed: een test die een rustig stuk van 25 minuten gebruikt, en een duidelijke herhaling.
- Fout: een drempel die vanzelf uit gewone lopen bijwerkt, zonder te zeggen hoe zeker dat is, en per persoon slecht.

### Apple Watch

- De zones zijn "a percentage of your maximum heart rate", worden berekend uit je gezondheidsgegevens als je geboortedatum in Gezondheid staat, en je kunt ze zelf instellen ([Apple, hartslagzones](https://support.apple.com/guide/watch/apd897dccddf/watchos)) (zeker, gelezen). Anderen schrijven dat Apple de hartslagreserve gebruikt en maandelijks bijwerkt; dat staat niet op de pagina die ik las (zwak).
- Goed: eenvoudig, en zelf instellen kan.
- Fout: geen drempel, een maximum uit je leeftijd. Een leeftijdsformule zit per persoon ongeveer 10 slagen naast je echte maximum ([Tanaka e.a. 2001](https://pubmed.ncbi.nlm.nih.gov/11153730/)) (bewijs: sterk dat de fout zo groot is).

### Suunto

- ZoneSense gebruikt een variant van DFA alpha 1, de dynamische DFA (DDFA), om je aerobe en anaerobe drempel uit de slag-tot-slag-tijden te halen. Volgens de FAQ van Suunto is de maat de eerste 10 minuten niet betrouwbaar, vraagt een drempelschatting een training die oploopt van rustig tot zwaar, en moet je minstens 2 tot 3 minuten op een niveau blijven ([Suunto, ZoneSense FAQ](https://www.suunto.com/en-au/sports/News-Articles-container-page/zonesense-faq)) (zwak: de pagina gaf een weigering, dit komt uit een samenvatting van een zoekresultaat).
- Onderzoek: zie hoofdstuk 2, de DDFA bij 58 lopers.
- Goed: een eigen, eerlijk protocol (oplopend, borstband).
- Fout: geen onafhankelijke toets van ZoneSense zelf gevonden, en de drempels hangen aan één oplopende training.

### Whoop

- De zones rekenen met de hartslagreserve (maximum en rusthartslag). Je maximum gaat vanzelf omhoog als je er in een training boven komt; je rusthartslag volgt een lopend gemiddelde. De eigen pagina's spreken elkaar tegen over hoe vaak de zones bijwerken: "rolling 14-day" op de ene, maandelijks op de andere ([Whoop, persoonlijke zones](https://www.whoop.com/thelocker/more-personalized-heart-rate-zones-with-whoop)) (expert; zwak voor het detail, uit een zoekresultaat).
- Goed: de rusthartslag telt mee, en een gemeten maximum vervangt een geschat.
- Fout: geen drempel, en een maximum dat alleen omhoog kan.

### Runalyze

- Per loop met hartslag een "effectieve VO2max" uit de verhouding tussen hartslag en tempo; je vorm is het gemiddelde van de laatste 30 dagen; een persoonlijke factor uit je beste wedstrijd en de hartslag daarin corrigeert de uitkomst (realistisch volgens Runalyze tussen 0,85 en 0,95); een loop met een kapotte band of lange pauzes kun je zelf uitsluiten ([Runalyze, VO2max](https://runalyze.com/help/article/vo2max)) (zeker, gelezen).
- Goed: een persoonlijke ijking aan een echte prestatie, uitsluiten kan, en de uitleg is open.
- Fout: het rekent elke gewone loop om naar een maximale waarde, terwijl hartslag bij rustig lopen het meest schommelt (Lamberts 2004, 16 november), en er is geen marge.

### intervals.icu

- Voor vermogen is er eFTP: één maximale inspanning van minstens 3 minuten (instelbaar) plaatst je op een modelcurve (Morton, drie parameters), en het uurpunt van die curve is je eFTP. Een inspanning die je niet op een hogere curve zet, telt als niet maximaal en wordt genegeerd; bij minder training zakt de waarde langzaam (forum, [hoe eFTP rekent](https://forum.intervals.icu/t/how-does-intervals-icu-calculate-eftp/81001)) (expert; zwak voor de details, uit een zoekresultaat).
- Voor lopen zegt een gebruiker in september 2025: "there's no functionality like that for running pace" ([forum](https://forum.intervals.icu/t/automatic-threshold-pace-calculation/112254)) (zwak: een gebruiker, niet de ontwikkelaar). Een oudere draad bespreekt kritieke snelheid uit de tempocurve als ontwerp ([forum, CS/D'](https://forum.intervals.icu/t/towards-grade-adjusted-best-paces-and-cs-d-computation/12197)) (expert). De submaximale test staat in 16 november.
- Goed: het idee dat een niet-maximale inspanning niets zegt behalve als hij hoger uitkomt. Dat is precies hoe gewone lopen moeten tellen (hoofdstuk 2).
- Fout: voor lopen is er geen drempelschatting uit je lopen.

### TrainingPeaks en WKO

- TrainingPeaks stelt een hogere drempelhartslag voor als je beste 60 minuten, of 95 procent van je beste 20 minuten, boven je huidige drempel uitkomt, en bij lopen een sneller drempeltempo als je beste 45 minuten sneller is. Je kiest: een melding en zelf aanpassen, een melding en automatisch overnemen, of automatisch zonder melding ([TrainingPeaks, drempelmeldingen](https://www.trainingpeaks.com/blog/are-you-using-threshold-improvement-notifications/)) (zeker, gelezen). Over een lagere drempel zegt de tekst niets: hij gaat alleen omhoog.
- WKO rekent een gemodelleerde drempel (mFTP) en de tijd dat je die volhoudt (TTE) uit je hele vermogenscurve van ongeveer 90 dagen ([TrainingPeaks, TTE](https://www.trainingpeaks.com/blog/introduction-of-the-new-time-to-exhaustion-metric-in-wko4/)) (expert). Gebruikers melden dat de uitkomst afwijkt van een test als er korte maximale stukken ontbreken (forum, zwak).
- Goed: een harde inspanning in een gewone training als ondergrens, met een eenvoudige regel. Dat neem ik over (hoofdstuk 4).
- Fout: alleen omhoog, en automatisch zonder melding kan.

### Stryd

- Stryd rekent je kritieke vermogen uit ongeveer 90 dagen lopen; oudere stukken tellen geleidelijk minder als je minder traint. Nodig zijn maximale stukken van verschillende duur (ongeveer 10 seconden, 2, 10 en 20 minuten of een 5 km), en tot vijf lopen voor er een uitkomst is. Blijven er minder dan drie lopen in 90 dagen over, dan stopt het bijwerken. Een melding komt alleen als het getal stijgt na een harde loop; een daling door een pauze of veroudering komt zonder melding ([Stryd, Critical Power](https://intercom.help/stryd/en/articles/6879345-critical-power)) (zeker, gelezen). Sinds 2 december 2026 zakt het getal na een pauze eerder en in kleinere stappen, ook zonder nieuwe loop, en je vermogenszones schuiven mee ([the5krunner, 3 december 2026](https://the5krunner.com/2026/12/03/quick-read-stryd-critical-power/)) (expert, één blog over de aankondiging).
- Goed: het model kijkt naar de hele curve, een waarde veroudert, en de app zegt welke lopen de verandering veroorzaakten.
- Fout: een daling, en dus nieuwe zones, zonder melding. Dat mag in ASCEND nooit.

### Runna en Final Surge

- Runna rekent zijn hartslagzones zoals Strava, uit een maximum van 220 min je leeftijd, en stuurt liever op tempo dan op hartslag; je kunt de zones zelf aanpassen ([Runna, hartslag](https://support.runna.com/en/articles/6359409-understanding-and-training-to-heart-rate)) (zwak: uit een samenvatting van een zoekresultaat). Hoe Runna je tempo's bijwerkt vond ik niet. Van Final Surge vond ik niets bruikbaars.

### Wat ze samen goed doen en wat ze samen missen

Goed, en het overnemen waard (afgeleid):

- Een vaste herhaling van een test, rond drie maanden (Polar, Coros 12 tot 16 weken, Stryd 90 dagen) (expert).
- Een ondergrens uit een harde gewone training: tellen als het hoger uitkomt, negeren als het lager uitkomt (TrainingPeaks, eFTP) (expert).
- Een waarde die veroudert (Stryd) (expert).
- Een persoonlijke ijking aan een echte prestatie (Runalyze) (expert).
- Een voorstel per keer (Garmin) (zeker).

Wat geen van hen doet (zeker voor wat ik las):

- Een marge bij het getal tonen.
- De marge laten groeien met de tijd sinds de laatste meting, of na een stop of ziekte.
- Hartslag en tempo apart volgen, terwijl ze met een heel ander tempo verschuiven (hoofdstuk 3).
- Zeggen waarom het nu tijd is voor een nieuwe test.
- Een oordeel als "te hard" laten afhangen van hoe zeker de grens is.

Daar zit de ruimte om het beter te doen.

## 2. De drempel schatten uit gewone lopen

De kern eerst: een drempel is een grens tussen twee toestanden, en een gewone loop blijft meestal aan één kant. Een rustige loop zegt dus niets over waar de grens ligt, alleen dat je eronder bleef. Wat gewone lopen wel kunnen geven: een ondergrens, een verandering, en een schatting van het tempo uit je snelste stukken.

### Kritieke snelheid uit je beste stukken

Wat het is (16 november, kort): als je voor verschillende duren je snelste afstand uitzet tegen de tijd, ligt dat bijna op een rechte lijn. De helling is je kritieke snelheid (CS), het tempo dat je ongeveer een halfuur tot drie kwartier volhoudt; het lactaatevenwicht ligt daar iets onder (Jones 2019, 16 november).

Wat onderzoek zegt over CS uit gewone training:

- Bij ruim 25.000 recreatieve marathonlopers (Strava) rekenden Smyth en Muniz-Pumares CS uit de snelste stukken van 400 tot 5000 m in de 16 weken voor de marathon, met hellingcorrectie. Het beste model (400, 800 en 5000 m) voorspelde de marathon met een fout van ongeveer 7,7 procent. Ze konden niet nagaan of die stukken maximaal waren, en ze vergeleken niet met het lab. Snellere lopers liepen hun marathon op 93 procent van hun CS, lopers van 5 tot 6 uur op 79 procent ([Smyth en Muniz-Pumares 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7664951)) (bewijs: matig voor de voorspelling; geen toets tegen het lab).
- Bij 23 recreatieve lopers die 8 weken een voetpod droegen, gaf CS uit hun gewone training (de laatste 6 weken) gemiddeld hetzelfde als CS uit drie tijdritten van 3, 7 en 12 minuten (3,44 tegen 3,42 m/s), met een samenhang van 0,67. CS was herhaalbaar; de afstand boven CS (D') niet ([Hunter, Ledger en Muniz-Pumares 2023](https://pubmed.ncbi.nlm.nih.gov/37888148/); cijfers via [Lipková e.a. 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11933073/)) (bewijs: matig; klein, geen labtoets). Een samenhang van 0,67 betekent: gemiddeld goed, per persoon met flinke spreiding.
- Een systematische review van 19 studies over CS buiten het lab noemt het een bruikbaar alternatief, maar zegt dat de methodes uit gewone training "still in the early stages" zijn, en dat de grootste zwakte is dat niemand weet of een stuk maximaal was (Lipková 2025) (bewijs: matig).
- Een meta-analyse van 26 studies (527 deelnemers): de eerste drempel ligt gemiddeld op 82,3 procent van CS (95 procent zeker tussen 81,1 en 83,6), lager bij langzamere lopers (80,6) en hoger bij snellere (84,2) ([Hunter e.a. 2024](https://uhra.herts.ac.uk/handle/2299/28184)) (bewijs: matig tot sterk voor het gemiddelde; per persoon onzeker, de methodes verschillen). Dat geeft een gratis controle op het tempo van je rustige lopen, niet op je hartslag.
- Het model zelf: welk wiskundig model je kiest, verandert de uitkomst; de auteurs raden aan er één te kiezen en daarbij te blijven ([Lipková 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11933073/) en de studie over passende rekenwijzen die daar besproken wordt) (bewijs: matig).

Wat dat voor ASCEND betekent (afgeleid):

- CS uit gewone lopen is een schatting van je tempo, niet van je hartslag.
- Omdat een stuk in een training vaak niet maximaal is, is CS uit gewone lopen een ondergrens: komt hij sneller uit dan je tempo's zeggen, dan zegt dat iets; komt hij langzamer uit, dan zegt het bijna niets (dezelfde logica als eFTP).
- Nodig: minstens drie stukken van verschillende duur tussen ongeveer 3 en 20 minuten, aan één stuk, uit de laatste 6 tot 12 weken. Bij een loper die vooral rustig loopt en eens per week een tempoloop of intervallen doet, komt dat er na een blok van een paar weken (afgeleid; de 6 weken komt van Hunter, de 12 is een gok).
- ASCEND heeft de bouwstenen al: `bestEffort.ts` vindt het beste stuk op afstand, en het vlakke tempo uit `runDetail` (Minetti) corrigeert voor helling.

### De verhouding tussen tempo en hartslag

Dat doet `aerobicTrend.ts` al (Tempo bij zone 2), en Runalyze en Coros rekenen daar hun vorm uit. Nieuw tegenover de eerdere onderzoeken:

- Nuuttila 2022 volgde bij 30 lopers 15 weken een index uit tempo en hartslag in minuut 5 tot 10 van elke vlakke loop. Een daling van meer dan een halve eenheid tegenover het gemiddelde van de vorige twee weken, volgens de auteurs ongeveer 3 tot 4 slagen hoger bij hetzelfde tempo, gold als niet normaal; lopers die meer vooruitgingen hadden vaker normale waarden (82 tegen 73 procent) ([Nuuttila e.a. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9473708/)) (bewijs: matig voor het volgen van belasting; het artikel geeft geen samenhang met de verandering in drempeltempo).
- Dat de index samenhangt met vooruitgang komt uit eerder werk (Vesterinen 2014, geciteerd in Nuuttila 2022) (bewijs: zwak, tweedehands).
- Wat de horloges ermee doen, namelijk van een rustige loop doorrekenen naar een drempel, toetst slecht per persoon: Coros samenhang 0,13 voor de hartslag, Garmin 0,67 met grenzen van 16 slagen eronder tot 29 erboven (Lu 2025) (bewijs: zwak tot matig).

Oordeel: de verhouding tussen tempo en hartslag is een goede maat voor verandering en een slechte maat voor de drempel zelf. ASCEND gebruikt hem als signaal dat je tempo's verschoven zijn, niet om een drempelhartslag uit te rekenen (afgeleid).

### Een ondergrens uit een stevige gewone loop

Het idee van TrainingPeaks, vertaald naar ASCEND (afgeleid): als je in een gewone loop 20 minuten aan één stuk een gemiddelde hartslag H haalde, dan kan een halfuur voluit niet lager uitkomen. Je drempel op de schaal van ASCEND is dan minstens 0,98 maal H. TrainingPeaks neemt 95 procent van je beste 20 minuten (expert); ASCEND rekent zijn test al met 98 procent van de laatste 20 minuten, dus hier dezelfde factor, zodat het dezelfde schaal is.

Valkuilen, met wat ze doen:

- Warmte duwt H omhoog zonder dat je drempel verandert (in 16 november: ongeveer 0,7 slag per graad tussen 15 en 25 graden, meer daarboven) (bewijs: zwak tot matig). Dus dezelfde warmtepoort als bij de test.
- Drift: na 40 minuten of meer loopt de hartslag op zonder dat de inspanning stijgt (Vobejda 2013; Matomäki 2023 in `Tempo bij zone 2, stabiele stukken.md`) (bewijs: matig). Dus alleen 20 minuten die eindigen voor minuut 45 van de loop (gok).
- Helling: bergop stijgt je hartslag snel en kort. Dus alleen een vlak stuk, zoals bij Tempo bij zone 2.
- Pols: aan de pols kan de hartslag het ritme van je passen volgen in plaats van je hart (16 november). Dus alleen met de band gezien in dat stuk (`strapDuring`).
- Stilstaan: zelfde regel als bij de test.

Hoe vaak komt zo'n stuk voor? Bij een tempoloop van 20 minuten op drempeltempo komt H vlak bij of iets onder je drempel. Een ondergrens die boven je drempel uitkomt, is dan een sterk teken: je tempoloop zat 20 minuten boven je drempel en dat ging. Het onderzoek van 16 november stelde al een stille regel voor als je hartslag aan het eind van drie tempoblokken op rij meer dan 5 slagen boven je drempel lag. De ondergrens is daar de nette vorm van.

### Hartslagdrift

Drift is geen drempelmaat. Hij zegt iets over warmte, vocht, brandstof en hoe lang je het volhoudt (`Loopgegevens en vooruitgang.md`). Voor de drempel telt hij alleen als valkuil (hierboven) (afgeleid).

### DFA alpha 1 en DDFA: wat er sinds 16 november bij kwam

- Een groep uit Tampere ontwikkelde een dynamische variant (DDFA). Bij 58 lopers in een oplopende test op de band, met een Polar H10, lagen de drempels uit DDFA gemiddeld dicht bij LT1 en LT2 uit lactaat, maar met grenzen voor de eerste drempel van ongeveer 27 slagen eronder tot 23 erboven; de tabel en de tekst van het artikel spreken elkaar tegen over de gemiddelde afwijking. Drie auteurs zijn aandeelhouder van een bedrijf dat de methode verkoopt. De auteurs zeggen zelf dat de methode alleen in oplopende tests getoetst is en dat "most exercises performed by smartwatch or heart rate monitor users are not incremental to exhaustion" ([Kanniainen e.a. 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12064344/)) (bewijs: matig voor de oplopende test; niet getoetst in gewone lopen).
- Suunto bouwde hierop ZoneSense (hoofdstuk 1). Een onafhankelijke toets van ZoneSense zelf vond ik niet.
- Een studie die alpha 1 over weken of maanden in gewone lopen volgt, vond ik niet (zoekresultaat, zwak).

Oordeel: niets verandert tegenover 16 november. De grenzen per persoon zijn even breed als bij een vast percentage van je maximum, de maat vraagt een oplopende training, en hij is niet getoetst om een drempel door de tijd te volgen. Geen bouwstof voor het volgen; hoogstens later een proef.

### Hoeveel gegevens, en wat het samen betekent

- Hartslag bij LT2: alleen een maximale inspanning van 24 tot 40 minuten meet hem (de testloop, 16 november). Gewone lopen geven een ondergrens.
- Hartslag bij LT1: alleen het lab of, grof, de praattest (16 november, stap 4). Gewone lopen geven niets.
- Tempo bij LT2: de testloop meet het; CS uit je beste stukken van de laatste 6 tot 12 weken volgt het, als ondergrens.
- Tempo bij LT1: grof uit CS (82 procent, Hunter 2024), met een spreiding per persoon die niemand kent.
- Verandering in je aerobe basis: Tempo bij zone 2 en de korte test.

## 3. Hoe snel en hoeveel de drempel verschuift

Het belangrijkste inzicht: hartslag en tempo bij de drempel bewegen met een heel ander tempo. De hartslag is een trage klok, het tempo een snelle.

### Bij opbouw

- Tempo: 3 tot 5 procent in 6 weken bij wie nog niet lang traint (Carter 1999 en 2000, in het labonderzoek) (bewijs: matig). Een meta-analyse van 34 studies vond bij ongetrainden grote verbeteringen van de drempel en bij getrainden kleine, niet significante; voor het maximale effect waren 8 tot 12 weken training nodig ([Londeree 1997](https://doi.org/10.1097/00005768-199706000-00016)) (bewijs: matig tot sterk; alleen de samenvatting gezien). Een blok van 3 weken is te kort (Zinner 2018, in het labonderzoek) (bewijs: zwak).
- Hartslag: blijft over een seizoen vrijwel gelijk (Foster 1999, Lucía 2000, in 16 november) (bewijs: matig, getrainde sporters). Wel kan je maximale hartslag met training 3 tot 7 procent zakken en na stoppen weer stijgen ([Zavorsky 2000](https://pubmed.ncbi.nlm.nih.gov/10688280/)) (bewijs: matig, review van kleine studies). Omdat de drempel als deel van je maximum tegelijk stijgt, blijft de drempelhartslag in slagen ongeveer staan (afgeleid; zo passen Foster en Zavorsky bij elkaar, maar niemand heeft het bij recreatieve lopers zo gemeten).

### Bij stoppen

- Na 14 dagen niet lopen lag bij 12 lopers de hartslag bij hetzelfde tempo 11 slagen hoger, de VO2max 4 procent lager en de tijd tot uitputting 9 procent korter ([Houmard e.a. 1992](https://pubmed.ncbi.nlm.nih.gov/1487339/)) (bewijs: matig, samenvatting gezien). Twee weken stoppen verschuift dus vooral je tempo bij een hartslag.
- Na 84 dagen stoppen lag de drempel nog boven die van ongetrainden (75 tegen 62 procent van de VO2max), terwijl hartslag en lactaat bij hetzelfde werk in de eerste 56 dagen stegen en dan bleven ([Coyle e.a. 1985](https://profiles.wustl.edu/en/publications/effects-of-detraining-on-responses-to-submaximal-exercise/)) (bewijs: matig, samenvatting gezien). Mujika en Padilla (in het labonderzoek): na minder dan vier weken zakt de drempel al.
- Wat dat voor de drempelhartslag doet, is niet gemeten. Mijn lezing: het tempo bij de drempel zakt binnen twee tot vier weken merkbaar; de hartslag bij de drempel blijft ongeveer staan of stijgt een paar slagen met je maximum (afgeleid, met Zavorsky; geen directe bron).

### Na ziekte

- Een gewone verkoudheid verandert weinig; ernstiger infecties wel, en je trainingsvermogen kan er weken onder lijden (Weidner 1997 en Kaulback 2023, in 16 november) (bewijs: matig).
- Na COVID-19 vonden kleine studies bij sporters een eerste ademdrempel die gemiddeld iets lager lag (74 tegen 79 procent van de piek, niet significant, 24 tegen 11 sporters) ([Komici e.a. 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8304629)) en, in andere kleine groepen, een hogere hartslag bij de ademdrempel tot twee maanden na herstel (zoekresultaat, zwak). Samen: na een stevige infectie kan het weken duren voor drempel en tempo terug zijn, maar de getallen zijn klein en tegenstrijdig (bewijs: zwak).
- Wat ASCEND al heeft: ziek melden (`illness.ts`), de terugkeer na een pauze (besluit 23 november), en de poort uit 16 november (geen test die telt in de opbouw na ziekte).

### Met het seizoen

- Het seizoen zelf verschuift je tempo met je training (hierboven). De hartslag niet (Foster, Lucía).
- Wat wel met het seizoen meekomt is warmte: in de zomer ligt je hartslag bij hetzelfde tempo hoger en lijkt een test een hogere drempel te geven (16 november, warmtepoort). Na gewenning aan warmte zakt dat effect deels (algemeen bekend; hier niet apart nagezocht). Voor de app is dit een poort, geen verschuiving.

### Met leeftijd

- Je maximale hartslag zakt met ongeveer 0,7 slag per jaar (Tanaka 2001) (bewijs: sterk voor groepen).
- De drempel als deel van je maximum stijgt met de jaren, het tempo bij de drempel zakt ([Allen e.a. 1985](https://pubmed.ncbi.nlm.nih.gov/3988681/)) (bewijs: matig, dwarsdoorsnede). Een studie die masterslopers jaren volgde vond de drempel per persoon onrustig door de tijd (Marcell 2003, zoekresultaat) (bewijs: zwak).
- In slagen: een halve tot hele slag per jaar omlaag (afgeleid). Kleiner dan de ruis van één test; de termijn van 12 maanden in `combinedLthr` vangt het al.

### Samen, in gewone woorden

- Je drempelhartslag: een paar slagen per jaar, tenzij er iets groots gebeurt (lange stop, ziekte, een medicijn). Eén goede meting blijft lang bruikbaar.
- Je drempeltempo: een paar procent per maand bij opbouw, en terug na twee tot vier weken stoppen. Een meting veroudert in maanden.
- Je eerste drempel (de bovenkant van rustig): zonder meting weet je hem per persoon maar op ongeveer 8 slagen (16 november); met training verschuift hij zoals de tweede.

### Wanneer opnieuw meten, en welke signalen in gewone lopen dat zeggen

Momenten (afgeleid, met de bronnen hierboven):

- Voor je tempo's: elke drie tot zes maanden een testloop. De apps zeggen drie maanden (Polar), 12 tot 16 weken (Coros) of 90 dagen (Stryd) (expert). Het wedstrijdblok van ASCEND doet dat al.
- Voor je drempelhartslag: zelden. Na een jaar, of als hij uit maar één test komt na een paar maanden.
- Na een stop van meer dan vier weken of een ziekte van meer dan een week: pas na twee tot drie weken gewoon trainen, want eerder meet je vooral de pauze (afgeleid; geen bron voor het precieze moment).

Signalen in gewone lopen (afgeleid):

- Je ondergrens uit een stevige loop ligt boven je drempel (hoofdstuk 2).
- CS uit je beste stukken van de laatste weken is duidelijk sneller dan je drempeltempo zegt.
- Tempo bij zone 2 laat een verandering zien die groter is dan de ruis sinds je laatste test.
- De korte test zegt drie keer op rij Beter (al in 16 november).
- Je hartslag aan het eind van je tempoblokken ligt stelselmatig boven of ver onder je drempel.

## 4. Voorstel: een drempel die weet hoe zeker hij is

Dit is een voorstel, geen besluit. Het past in wat er al is (`combinedLthr`, de labwaarde als anker uit het labonderzoek, `zoneOffer`) en vervangt dat niet. Alle namen zijn voorstellen, alle getallen met "gok" moeten na een paar maanden op echte gegevens nagekeken worden.

### De gedachte in één alinea

ASCEND houdt twee getallen bij, elk met een marge: je drempelhartslag (trage klok) en je drempeltempo (snelle klok). De marge komt uit hoe goed de laatste meting was en hoe lang die geleden is. Elke goede meting maakt de marge kleiner; elke maand zonder meting, en elke stop of ziekte, maakt hem breder. Het getal dat je zones en je horloge sturen, verandert alleen na Akkoord. De marge mag wel vanzelf veranderen, want die stuurt niets, hij zegt alleen hoe zeker het getal is. Is de marge te breed of zeggen je lopen dat er iets verschoven is, dan stelt de app een meting voor.

### De rekenregel voor de marge

Voor de hartslag (afgeleid; de getallen zijn een gok tenzij anders gezegd):

- Hoe zeker de meting zelf is, als spreiding in slagen: een testloop met band 3,5 (16 november); het midden van drie testlopen 2,4 en van twee 2,5 (3,5 gedeeld door de wortel van het aantal, met een kleine opslag omdat de mediaan iets minder rustig is dan het gemiddelde); een labwaarde 3,5 (labonderzoek); een testloop aan de pols met ruime marge 8 (gok, uit de fout van de pols in 16 november); een zelf ingevuld getal zonder bron 6 en de schatting van Garmin 8 (gok, uit Heiber 2024: spreiding van het verschil 8,3).
- Groei met de tijd: elke maand komt er 1 bij de spreiding in het kwadraat (gok; zo groeit de spreiding van een verse meting in een jaar met ongeveer een slag of twee, wat past bij "een paar slagen per jaar").
- Groei door gebeurtenissen: een stop van meer dan vier weken telt als 16 erbij (4 slagen), een ziekte van meer dan een week als 9 (3 slagen) (gok). Een melding dat je een medicijn gebruikt dat je hartslag verandert: geen getal, maar een vraag (zie verderop).
- De marge die je ziet is 1,28 maal de spreiding: dan ligt je echte drempel er met ongeveer 80 procent kans binnen. Afgerond op hele slagen, naar boven.

Rekenvoorbeelden (nagemaakt):

- Drie testlopen, de nieuwste 2 maanden oud: 2,4 in het kwadraat is 5,8, plus 2 is 7,8; de wortel is 2,8; maal 1,28 is 3,6. Je ziet "176, waarschijnlijk tussen 172 en 180."
- Dezelfde drie, de nieuwste 11 maanden oud: 5,8 plus 11 is 16,8; spreiding 4,1; marge 5,2. Je ziet "176, waarschijnlijk tussen 171 en 181."
- Eén testloop van een maand oud: 12,25 plus 1 is 13,25; spreiding 3,6; marge 4,7, dus 5. Dat is de 5 slagen die het voorstel nu al noemt.
- Drie testlopen van 2 maanden oud en daarna 5 weken niet gelopen: 7,8 plus 16 is 23,8; spreiding 4,9; marge 6,2, dus 6.

Voor het tempo hetzelfde, in procenten (afgeleid en gok): een testloop 2 procent (de 5 km is herhaalbaar op 1 tot 3,5 procent, 16 november); groei 1 procent in het kwadraat per maand (gok; Carter laat bij opbouw tot 5 procent in 6 weken zien, bij wie al traint minder); een stop van meer dan vier weken 9 erbij (3 procent), een ziekte van meer dan een week 4 (2 procent). Voorbeeld: een testloop van 3 maanden oud geeft een spreiding van de wortel van 4 plus 3, dat is 2,6 procent, en een marge van 3,4 procent; op een drempeltempo van 5:35 per km is dat ongeveer 11 seconden. "5:35 per km, waarschijnlijk tussen 5:24 en 5:46."

Waarom niet een volledig filter dat elke meting met een gewicht in het getal mengt (een Kalman-filter): dat kan, en het is deterministisch, maar het mengt twee meetschalen (testloop en lab), het maakt "het midden van je laatste drie tests" onuitlegbaar, en een rare meting duwt het getal toch een stukje op. Het midden van drie (besluit 17 november) en het anker uit het lab blijven dus het getal; de nieuwe regel geeft alleen de marge en het moment om te meten (afgeleid). Wie het later wel wil: het is een uitbreiding van dezelfde functie, geen nieuwe opslag.

### Welke bronnen tellen, en waarvoor

- Labwaarde (LT2, LT1): zet het getal via een voorstel, als anker (labonderzoek, regel 1 tot 6). Krimpt de marge.
- Testloop die alle poorten haalt: zet het getal via het midden van drie, of bewaakt het anker. Krimpt de marge van hartslag en tempo.
- Korte test: zet niets en krimpt geen marge (16 november: hij meet de hartslag bij een vast tempo, niet de drempel). Wel een signaal.
- Stevige gewone loop: een ondergrens voor de hartslag. Krimpt de marge niet, kan wel een signaal geven.
- Snelste stukken uit gewone lopen (CS): een ondergrens voor het tempo. Krimpt de marge niet, kan een signaal geven.
- Tempo bij zone 2: zet niets, signaal als de verandering sinds je laatste test buiten de ruis valt.
- Zelf ingevuld: zet het getal (je doet het zelf, dus dat is je Akkoord), met de marge van een getal zonder bron, tenzij je de bron erbij kiest (testloop, lab, Garmin).
- Schatting van Garmin of een ander horloge: alleen ter vergelijking, nooit vanzelf (16 november).

Waarom de gewone lopen de marge niet laten krimpen: een ondergrens zegt "minstens", niet "precies". Alleen een meting die aan beide kanten kan uitvallen, maakt je zekerder (afgeleid; dit is precies wat eFTP doet met niet-maximale inspanningen).

### Wie het getal mag verschuiven, en wanneer

- Het getal dat je zones, je horloge, de minuten per zone en het oordeel "te hard" stuurt (`AppSettings.heartRate.lthr`, en straks LT1 uit het lab), verandert alleen door:
  1. Akkoord op een voorstel na een testloop (zoals nu: het midden van drie wijkt 3 slagen of meer af);
  2. Akkoord op een voorstel na een labwaarde (labonderzoek);
  3. Akkoord op een aanvechting van een labwaarde (labonderzoek, regel 5);
  4. jezelf, in Lichaam, Hartslag.
- Nooit door: de marge, de korte test, een gewone loop, CS, Tempo bij zone 2, een horloge, of de tijd. De tijd maakt alleen de marge breder.
- Je tempo's: zoals nu uit je testloop (`racePaces`), met de eigen vragen die er al zijn. CS uit gewone lopen verandert ze nooit.
- Het spoor: elke drempel die gold, met datum en bron, zichtbaar als verloop (I-326 deel a; labonderzoek, regel 7). Een getal dat je zelf invult wordt een nieuwe regel in dat verloop, het oude blijft staan. Dat is de append-only lijst die nu ontbreekt: Lichaam, Hartslag overschrijft het getal zonder spoor.

### Wanneer de app een meting voorstelt

Een testloop voorstellen (een voorstel met Akkoord, want het verandert je planning; afgeleid, grenzen zijn een gok):

- De marge van je drempeltempo is breder dan 4 procent (bij de rekenregel hierboven na ongeveer 6 maanden), of die van je hartslag breder dan 5 slagen (na ongeveer 3 maanden bij één test, na ongeveer 9 maanden bij drie).
- Je bent terug na een stop van meer dan vier weken of een ziekte van meer dan een week, en je traint weer twee tot drie weken gewoon. Het voorstel legt de test dan niet in de eerste week terug (besluit 23 november: de terugkeer heeft een rustiger week).
- Een signaal uit gewone lopen (hoofdstuk 3) dat twee keer in vier weken optreedt, of de korte test drie keer op rij Beter.
- Niet: in de week voor een wedstrijd (`raceWeekGuard`), als er al een testloop in de komende twee weken gepland staat, of binnen 4 weken na Liever niet op hetzelfde voorstel (gok).
- Waar de test komt: op de plek van een rustige loop of de tempoloop in een gewone week, met 72 uur rust ervoor (de regels die er al zijn voor een test). Zonder Akkoord verandert er niets.

Een labtest voorstellen (alleen een zin, geen planning; een labtest kost geld en is een keuze van jou):

- Je eerste drempel is nooit gemeten, en de helft of meer van je rustige lopen van de laatste 8 weken valt "rond je grens" (zie het oordeel hieronder). Dat is precies het geval waarin het lab het meeste oplevert (labonderzoek).
- Of: je labwaarde is ouder dan 12 maanden en je zones tellen voor je (labonderzoek).
- Of: je testlopen en je labwaarde spreken elkaar tegen (labonderzoek, regel 5).
- Hoogstens eens per drie maanden, en weg te zetten met een instelling.

Een medicijn of een hartklacht: geen voorstel voor een test, wel de zin dat je hartslagzones dan minder zeggen en dat je dit met je arts bespreekt.

### Het oordeel "te hard" met de marge erbij

Nu: een rustige loop is te hard als meer dan 55 procent van de tijd boven de bovenkant van zone 2 lag (`standing.ts`), en het labonderzoek liet zien dat 4 slagen verschil in de drempel dat oordeel kan omdraaien.

Twee vragen moeten uit elkaar:

- Liep je boven de grens die je horloge je gaf? Dat is een feit, alleen de meetfout van je hartslag telt (met band 1 tot 2 slagen).
- Liep je boven je echte eerste drempel? Dat hangt aan hoe zeker die grens is. Zonder LT1-meting weet niemand dat per persoon beter dan op ongeveer 8 slagen (16 november).

Voorstel (afgeleid; grenzen zijn een gok):

- De grens die telt blijft de bovenkant van zone 2 die nu geldt; daar stuurt ook je horloge op. Beter te langzaam dan te snel, het principe van de eigenaar.
- Het oordeel kijkt naar de marge van die grens uit je drempelmeting: 0,89 maal de marge van je drempelhartslag zonder LT1, of de marge van je LT1 uit het lab. Vers is dat ongeveer 3 slagen, na een jaar 4 tot 5.
- Te hard: ook boven de bovenkant van die marge lag meer dan 55 procent van je loop.
- Rond je grens: boven de grens zelf meer dan 55 procent, boven de bovenkant van de marge niet. Je ziet het feit, zonder oordeel.
- Rustig: anders.
- De spreiding tussen mensen (de 8 slagen) zit er bewust niet in: anders zou het oordeel bijna nooit komen. Die onzekerheid lost een meting op (lab of praattest), niet een rekenregel. Zonder LT1-meting zegt ASCEND dus "boven je grens", nooit "boven je eerste drempel".

Rekenvoorbeeld (nagemaakt, hetzelfde als in het labonderzoek): een rustige loop met een gemiddelde van 152 en een spreiding van 4; grens 151; marge 3. Boven 151 zit 60 procent, boven 154 ongeveer 31 procent. Uitkomst: Rond je grens, niet Te hard. Bij een gemiddelde van 157 zit 89 procent boven 154: Te hard.

Wat telt voor de week en Je stand: Rond je grens telt niet als te hard. Wel telt hij mee voor het signaal "labtest voorstellen" hierboven, want vaak rond je grens is precies de vraag die een LT1-meting beantwoordt.

### Engine-regels, kort

- `engine/thresholdTrack.ts#thresholdState(input, today)`: geeft voor de hartslag `{ lthr, spread, low, high, source, measuredOn, events }` en voor het tempo hetzelfde in seconden per km. Leest `activeLthr` (labonderzoek) of `combinedLthr`, de lijst met gebeurtenissen (stop uit de logs, ziek uit `illness.ts`), en `today`. Puur en deterministisch: dezelfde logs en dezelfde dag geven hetzelfde antwoord, ook bij een andere volgorde van inlezen.
- `engine/thresholdTrackRules.ts`: alle getallen bij elkaar, zoals `THRESHOLD_RULES` en `zone2Rules.ts`.
- `engine/trainingCs.ts#trainingCs(logs, streams, today)`: CS uit de snelste vlakke stukken van 3 tot 20 minuten (vlak tempo, geen loopband, geen test of wedstrijd dubbel), uit de laatste 12 weken; een rechte lijn door afstand tegen tijd; geldig bij minstens drie duren, met D' tussen 50 en 400 m (gok); anders `{ unavailable: reden }`. Eén model, vast gekozen (Lipková 2025).
- `engine/hardRunFloor.ts#hardRunFloor(log, streams)`: het hoogste gemiddelde over 20 minuten aan één stuk, eindigend voor minuut 45, vlak, met band, zonder stop, onder 25 graden gevoel; maal de factor uit "Drempel uit je test". Leest bestaande helpers (`strapDuring`, `stoodStill`).
- `engine/retestAdvice.ts#retestAdvice(state, signals, answers, plan, today)`: geeft hoogstens één voorstel (`testloop`) of één zin (`labtest`), met de reden, of niets. Het voorstel voor een testloop gaat door de planningsronde met Akkoord, zoals de terugkeer na een pauze.
- `engine/standing.ts`: het oordeel krijgt de derde uitkomst Rond je grens, met de marge uit `thresholdState`.
- Opslag: niets nieuws op de logs; alles is opnieuw uit te rekenen. Wel twee lijsten naast de logs, beide optioneel en additief, dus een migratiestap zonder nieuw schemanummer zoals bij `zoneAnswers`: het verloop van je drempel (elke wijziging met datum, bron en getal, append-only) en de antwoorden op een voorstel voor een meting (zoals `zoneAnswers`, hoogstens een vaste lengte).
- Golden scenario's: A en C bewegen niet. Een voorstel voor een testloop verandert de planning pas na Akkoord, en in de scenario's wordt dat niet gegeven. Zonder testloop, labwaarde of ingevuld getal is er geen marge en geen voorstel.
- Horloge: de marge stuurt niets naar het horloge, dus er verandert geen vingerafdruk van een workout. Alleen een nieuw getal na Akkoord doet dat, zoals nu.

### Instellingen

Elk met het advies als standaard en één zin (afgeleid), in de groep Lichaam of bij Testloop in `settingsDefs/planning.ts`:

- "Marge bij je drempel": Tonen (advies), "Je drempel is een schatting; de marge zegt hoe zeker." Of Verbergen.
- "Testloop voorstellen": Als je marge te breed wordt of na een pauze (advies), "Een testloop zet je tempo's weer gelijk met je benen." Of Alleen in je wedstrijdblok, of Nooit.
- "Signalen uit gewone lopen": Aan (advies), "Je snelste stukken en stevige lopen kunnen zeggen dat je tempo's achterlopen." Of Uit.
- "Oordeel bij rustige lopen": Met de marge (advies), "Dicht bij je grens heet rond je grens, niet te hard." Of Zonder marge, zoals nu.
- "Labtest noemen": Aan (advies), "Alleen als je eerste drempel nooit gemeten is en je vaak rond je grens loopt." Of Uit.

### Randgevallen om te testen (nagemaakte data)

Geen enkele meting (geen marge, geen voorstel); alleen een zelf ingevuld getal; een labwaarde en drie testlopen; een testloop van precies 3 maanden; een stop van 28 tegen 29 dagen; ziek 7 tegen 8 dagen; een tweede stop voor de eerste verwerkt is; een ondergrens op 26 graden; een ondergrens met de band weg halverwege; een ondergrens die eindigt op minuut 46; CS met twee duren; CS met D' van 20 m; CS uit een loopband; Liever niet op het testvoorstel en daarna een nieuw signaal binnen 4 weken; een testvoorstel in de wedstrijdweek; Rond je grens bij precies 55 procent; een back-up zonder de nieuwe lijsten; de volgorde van inlezen mag de uitkomst niet veranderen; dezelfde dag tweemaal rekenen geeft hetzelfde.

## 5. Wat je ziet en begrijpt

### Wat het moet doen

- Eén getal blijft het getal. De marge staat eronder, klein, als "waarschijnlijk tussen". Geen grafiek van een kansverdeling, geen procent zekerheid op het scherm (afgeleid; de stemgids: het droge feit eerst, de reden achter de i).
- Waar het getal vandaan komt en hoe oud het is, staat erbij.
- Het verloop is een korte lijst, nieuwste boven, met datum, getal en bron. Geen lijn door de tijd: de drempelhartslag beweegt te weinig voor een grafiek, en een lijn suggereert een trend die er niet is (afgeleid).
- Het tempo apart, met zijn eigen marge, want het beweegt anders.

### Voorbeeldzinnen, in de stem van ASCEND

Op Lichaam, Hartslag, onder Drempel (hoogstens ongeveer 60 tekens per regel):

- "176, waarschijnlijk tussen 172 en 180."
- "Uit je laatste drie tests. De nieuwste is 9 weken oud."
- "Uit je labtest van 12 januari."
- "Zelf ingevuld op 3 maart."
- Na een jaar: "176, waarschijnlijk tussen 171 en 181. Je laatste test is 11 maanden oud."

Bij het drempeltempo:

- "5:35 per km, waarschijnlijk tussen 5:24 en 5:46."
- "Uit je testloop van 14 februari."

Het verloop (rij Verloop onder Drempel):

- "12 jan. 171. Labtest."
- "3 mrt. 174. Drie tests."
- "20 apr. 180. Zelf ingevuld."

Achter de i bij Drempel (kop plus hoogstens drie punten):

- "Je drempel is een schatting, geen meting van vandaag."
- "Elke goede test of labtest maakt de marge kleiner."
- "Elke maand zonder test, en een pauze of ziekte, maakt hem breder."
- "Het getal zelf verandert alleen na je Akkoord."

Het voorstel voor een testloop (blad met Akkoord en Liever niet):

- Titel: "Tijd voor een testloop"
- "Je laatste testloop is 7 maanden oud. Je tempo's zijn waarschijnlijk niet meer precies."
- "Za 14 maart, op de plek van je rustige loop. 72 uur rust ervoor."
- "Eerst een voorstel, pas na Akkoord verandert er iets."

Na een pauze:

- "Je liep 5 weken niet. Je tempo's liggen nu waarschijnlijk te snel."
- "Over twee weken een testloop, als je dan weer gewoon traint?"

Een signaal uit gewone lopen (één regel, alleen tekst):

- "Je snelste stukken van de laatste 6 weken zijn sneller dan je tempo's zeggen."
- "Je tempoloop zat 20 minuten op 181. Je drempel is 176."
- Met de knop "Testloop plannen" die het voorstel hierboven opent, en Niet nu.

Het oordeel bij een rustige loop:

- "Rond je grens. 60 procent boven 151, dicht erbij."
- "Te hard. 89 procent boven je grens van 151."
- Achter de i: "Je grens is een schatting. Dicht erbij zegt ASCEND rond je grens."

De zin over een labtest (alleen tekst, met Begrepen):

- "Je rustige lopen zitten vaak rond je grens. Een labtest meet waar die bij jou echt ligt."

Een medicijn gemeld (één regel, droog, nooit weggestopt):

- "Een medicijn dat je hartslag verandert, verschuift je zones. Bespreek het met je arts."

Alle zinnen: je en jij, het feit eerst, de bron of reden erachter, geen uitroep, geen gedachtestreepje, de vaste zin bij een voorstel, en de vaste woorden Akkoord, Liever niet, Niet nu en Begrepen.

## Wat het onderzoek zegt

- Geen van de apps die ik las (Garmin, Polar, Coros, Apple, Suunto, Whoop, Runalyze, intervals.icu, TrainingPeaks en WKO, Stryd, Runna) toont een marge bij de drempel of laat die groeien met de tijd. Stryd en TrainingPeaks kunnen zones zonder jouw Akkoord verzetten; Garmin vraagt het per keer (zeker voor wat ik las).
- Drempelschattingen van horloges uit gewone lopen zijn per persoon slecht: voor de hartslag een samenhang van 0,13 (Coros) tot 0,67 (Garmin) met een labtest (bewijs: zwak tot matig).
- Kritieke snelheid uit gewone training komt gemiddeld overeen met tijdritten (3,44 tegen 3,42 m/s, samenhang 0,67) en voorspelt een marathon op ongeveer 8 procent, maar is niet tegen het lab getoetst en hangt af van of je stukken maximaal waren (bewijs: matig). De eerste drempel ligt gemiddeld op 82 procent van CS (bewijs: matig tot sterk voor het gemiddelde).
- DDFA en DFA alpha 1 zijn alleen in oplopende tests getoetst, met grenzen per persoon van meer dan 20 slagen voor de eerste drempel; geen studie volgt ze door de tijd in gewone lopen (bewijs: matig dat het zo is).
- De hartslag bij de drempel verschuift met training nauwelijks; het tempo een paar procent in weken, en terug binnen twee tot vier weken stoppen. Na twee weken stoppen ligt de hartslag bij hetzelfde tempo ongeveer 11 slagen hoger. Je maximum kan met training en stoppen 3 tot 7 procent verschuiven, en zakt met ongeveer 0,7 slag per jaar (bewijs: matig tot sterk voor de richting, zwak voor recreatieve lopers in het bijzonder).

## Wat het betekent voor de app

- ASCEND kan iets wat de rest niet doet: een drempel als schatting met een eerlijke marge, die groeit met de tijd en na een stop of ziekte, en krimpt bij elke goede meting. Hartslag en tempo elk met hun eigen klok.
- Het getal verandert alleen na Akkoord; de marge mag vanzelf veranderen omdat hij niets stuurt. Het midden van drie tests en het anker uit het lab blijven de manier om het getal te zetten.
- Gewone lopen tellen als ondergrens (een stevig stuk van 20 minuten, je snelste stukken als kritieke snelheid) en als signaal, nooit als meting die het getal verzet.
- De app stelt een testloop voor als de marge te breed wordt, na een pauze of ziekte als je weer gewoon traint, of als je lopen zeggen dat je tempo's achterlopen; altijd als voorstel met Akkoord, nooit in een wedstrijdweek. Een labtest alleen als zin, als je eerste drempel nooit gemeten is en je vaak rond je grens loopt.
- Het oordeel "te hard" krijgt een derde uitkomst, Rond je grens, zodat een paar slagen onzekerheid het oordeel niet omdraait. Zonder LT1-meting zegt de app "boven je grens", niet "boven je eerste drempel".
- Opslag: niets nieuws op de logs. Wel het verloop van je drempel als append-only lijst (dat lost I-326 deel a op) en de antwoorden op een testvoorstel. Golden scenario's A en C bewegen niet; het horloge krijgt pas iets nieuws na Akkoord.

## Wat nog onzeker is

- Alle getallen van de marge zijn een gok: 1 slag in het kwadraat per maand voor de hartslag, 1 procent in het kwadraat per maand voor het tempo, de opslag na een stop (4 slagen, 3 procent) en na ziekte (3 slagen, 2 procent), en 80 procent als breedte. Ze horen na een half jaar met echte tests en, als die er is, een labtest te worden nagekeken.
- Wat een stop of ziekte met de drempelhartslag zelf doet, heeft niemand gemeten. Ik weet alleen wat het met de hartslag bij een vast tempo doet (11 slagen na twee weken) en met je maximum.
- Of kritieke snelheid uit gewone lopen bij een loper die vooral rustig loopt genoeg geldige stukken oplevert. Dat is in de eigen logs na te tellen voor er iets gebouwd wordt; dat hoort Sherpa eerst te doen.
- Of de ondergrens uit een stevige loop vaak genoeg voorkomt om iets te zeggen, en of 0,98 daar de goede factor is. Na een paar tempolopen met band na te kijken.
- Of "Rond je grens" in de praktijk te vaak komt. Als het meer dan de helft van de rustige lopen is, zegt dat vooral dat je LT1 niet gemeten is; dan is de labtest het antwoord, niet een andere grens.
- Hoe de drempel overgaat naar bergop wandelen met rugzak en naar hoogte: buiten deze vraag, en zonder bron (labonderzoek).
- De documentatie van de apps verandert; wat hier staat geldt voor de pagina's zoals ik ze op 7 december 2026 las, en een paar alleen via een zoekresultaat.

## Bronnen

Apps en platforms:

- Garmin, handleiding Lactate Threshold (fēnix 6): https://www8.garmin.com/manuals/webhelp/fenix66s6xpro/EN-US/GUID-3ED97FFE-025E-47EA-9C70-DD86156617BD.html
- Garmin-blog over Firstbeat: https://www.garmin.com/en-SG/blog/?p=294
- Polar, Running Performance Test: https://support.polar.com/en/running-performance-test
- Coros, Running Fitness Test: https://coros.com/stories/coros-metrics/running-fitness-test
- Coros, metrics ontvangen en bijwerken (via zoekresultaat): https://support.coros.com/hc/en-us/articles/360061448611-How-to-Receive-and-Update-Running-Fitness-Metrics
- Apple, hartslagzones: https://support.apple.com/guide/watch/apd897dccddf/watchos
- Suunto, ZoneSense FAQ (via zoekresultaat): https://www.suunto.com/en-au/sports/News-Articles-container-page/zonesense-faq
- Whoop, persoonlijke hartslagzones (via zoekresultaat): https://www.whoop.com/thelocker/more-personalized-heart-rate-zones-with-whoop
- Runalyze, VO2max: https://runalyze.com/help/article/vo2max
- intervals.icu, forum over een automatisch drempeltempo: https://forum.intervals.icu/t/automatic-threshold-pace-calculation/112254
- intervals.icu, forum over eFTP: https://forum.intervals.icu/t/how-does-intervals-icu-calculate-eftp/81001
- intervals.icu, forum over CS en D' uit de tempocurve: https://forum.intervals.icu/t/towards-grade-adjusted-best-paces-and-cs-d-computation/12197
- TrainingPeaks, drempelmeldingen: https://www.trainingpeaks.com/blog/are-you-using-threshold-improvement-notifications/
- TrainingPeaks, TTE in WKO: https://www.trainingpeaks.com/blog/introduction-of-the-new-time-to-exhaustion-metric-in-wko4/
- Stryd, Critical Power: https://intercom.help/stryd/en/articles/6879345-critical-power
- the5krunner over de wijziging bij Stryd van 2 december 2026: https://the5krunner.com/2026/12/03/quick-read-stryd-critical-power/
- Runna, hartslag (via zoekresultaat): https://support.runna.com/en/articles/6359409-understanding-and-training-to-heart-rate

Drempel uit gewone lopen:

- Smyth en Muniz-Pumares 2020, CS uit ruwe trainingsgegevens: https://pmc.ncbi.nlm.nih.gov/articles/PMC7664951
- Hunter, Ledger en Muniz-Pumares 2023, CS op afstand bij recreatieve lopers: https://pubmed.ncbi.nlm.nih.gov/37888148/
- Lipková e.a. 2025, systematische review van CS buiten het lab: https://pmc.ncbi.nlm.nih.gov/articles/PMC11933073/
- Hunter e.a. 2024, de grens tussen matig en zwaar tegen CS: https://uhra.herts.ac.uk/handle/2299/28184
- Nuuttila e.a. 2022, index uit hartslag en tempo: https://pmc.ncbi.nlm.nih.gov/articles/PMC9473708/
- Lu e.a. 2025, drie horloges tegen een stappentest: https://www.frontiersin.org/articles/10.3389/fphys.2025.1621996/full
- Kanniainen e.a. 2025, drempels uit DDFA bij lopers: https://pmc.ncbi.nlm.nih.gov/articles/PMC12064344/

Verloop van de drempel:

- Londeree 1997, meta-analyse training en drempels: https://doi.org/10.1097/00005768-199706000-00016
- Houmard e.a. 1992, twee weken stoppen bij lopers: https://pubmed.ncbi.nlm.nih.gov/1487339/
- Coyle e.a. 1985, stoppen en submaximale inspanning: https://profiles.wustl.edu/en/publications/effects-of-detraining-on-responses-to-submaximal-exercise/
- Zavorsky 2000, maximale hartslag bij training en stoppen: https://pubmed.ncbi.nlm.nih.gov/10688280/
- Tanaka e.a. 2001, maximale hartslag en leeftijd: https://pubmed.ncbi.nlm.nih.gov/11153730/
- Allen e.a. 1985, drempel bij jonge en oudere lopers: https://pubmed.ncbi.nlm.nih.gov/3988681/
- Komici e.a. 2021, sporters na COVID-19: https://pmc.ncbi.nlm.nih.gov/articles/PMC8304629

Alles over de veldtest, de factor, de twee drempels, de drift, de pols, DFA alpha 1 tot 16 november en de korte test: `docs/onderzoek/Drempel en submaximale test.md`. Alles over het lab, de labmethodes, de labwaarde als anker en de persoonlijke correctie: `docs/onderzoek/Drempel uit een labtest.md`.
