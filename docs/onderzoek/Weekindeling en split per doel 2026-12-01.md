# Weekindeling en split per doel

Datum: 1 december 2026. Onderdeel van I-240 (Forge zonder vast schema), deelonderwerp weekindeling. Wens van de eigenaar: niet één vaste week met Bovenlichaam A op dinsdag, Benen A op woensdag en Bovenlichaam B op vrijdag, maar verschillende soorten indeling (full body, upper/lower, push/pull/legs, 2 tot 5 dagen, of een eigen indeling). Forge raadt de juiste aan voor je doel, je dagen en je tijd; je kunt zelf kiezen; en Forge kan er ook zelf een samenstellen.

Afbakening. Een andere Scout (tak `claude/i240-diepteonderzoek`) onderzoekt spierbijdrage per oefening, variatie, volume, concurrent training, progressie, planners en vervanging. Dit stuk gaat alleen over de week: hoeveel krachtdagen, welke indeling, waar ze liggen naast lopen en bergtochten, en hoe een vaste (deterministische) regel kiest. Wat al in `docs/onderzoek/` staat herhaal ik niet maar noem ik: de notitie `notities/Aanvullend onderzoek GR5 voorbereiding/kracht_programma.md` (split per aantal dagen, Pelland, ACSM 2026, deloads), `Volgorde van twee trainingen.md` (6 uur tussen beenkracht en harde loop, Schumann 2022), `Lange duurloop en een zware beendag.md`, `Calisthenics in apps en wetenschap.md` (drie keer per week het hele lichaam) en `Programma, fasen en weekindeling 2026-11-11.md` (de huidige week en de 72 uur rond Benen A).

Zekerheid per bewering: [Zeker] is de bron zelf of het abstract gelezen, of in de code gelezen; [Waarschijnlijk] is een sterke afleiding of een bron die ik alleen via een samenvatting zag; [Gok] is mijn invulling van een gat. Wat alleen via een samenvatting, blog, forum of preprint is gezien staat apart onderaan. Volledige teksten heb ik bijna nergens gelezen: het meeste is abstract-niveau.

## In het kort

1. Bij gelijk volume maakt de indeling voor kracht en spiergroei niet uit. Full body, upper/lower en push/pull/legs werken even goed; kies op dagen, tijd en voorkeur ([Ramos-Campo e.a. 2024](https://doi.org/10.1519/JSC.0000000000004774), 14 studies) [Zeker].
2. Frequentie zelf doet weinig voor spiergroei als het volume gelijk is, maar helpt de kracht licht, en elke spiergroep twee keer per week is de veilige ondergrens die alle richtlijnen noemen ([Schoenfeld e.a. 2019](https://pubmed.ncbi.nlm.nih.gov/30558493/); [Grgic e.a. 2018](https://pubmed.ncbi.nlm.nih.gov/29470825/); [Currier e.a. 2023](https://doi.org/10.1136/bjsports-2023-106807)) [Zeker].
3. Het echte verschil tussen indelingen zit dus in praktische dingen: hoeveel dagen je hebt, hoe lang een sessie mag duren, hoeveel sets per sessie nog renderen, en vooral hoeveel beenzware dagen er in een week met lopen en bergtochten passen [Waarschijnlijk].
4. Voor duursporters is het aantal krachtdagen per fase belangrijker dan de indeling: 2 (hoogstens 3) per week in de basis en opbouw, 1 tot 2 in de specifieke fase, en 1 als onderhoud. Eén keer per week houdt kracht en spier maandenlang vast ([Blagrove e.a. 2018](https://doi.org/10.1007/s40279-017-0835-7); [Rønnestad e.a. 2010](https://pubmed.ncbi.nlm.nih.gov/20799042/); [Spiering e.a. 2021](https://pubmed.ncbi.nlm.nih.gov/33629972/)) [Zeker voor de richting, Waarschijnlijk voor de exacte getallen bij lopers en wandelaars].
5. Een zware beendag hoort niet op de dag vóór intervallen, de lange loop of een bergtocht: de loopeconomie is 6 tot 24 uur na zware beenkracht nog slechter ([Doma e.a. 2017](https://doi.org/10.1007/s40279-017-0758-3)) [Zeker voor het effect, Waarschijnlijk voor de grens van 24 uur].
6. Apps kiezen de indeling bijna altijd eerst uit het aantal dagen per week (3 of minder full body, 4 upper/lower, 5 of 6 push/pull/legs of een mengvorm), geven een kleine set sjablonen in plaats van een vrije berekening, en laten je daarna alles aanpassen [Waarschijnlijk]. Runna is het nuttigste voorbeeld voor ASCEND: een vaste mix per aantal sessies naast lopen, met minder sessies in zware loopfasen [Zeker].
7. Voorstel: een keuzeboom in vier stappen (aantal krachtdagen uit doel, fase en beschikbaarheid; ruimte voor beenzware dagen uit de duurbelasting; indeling uit het aantal dagen en de tijd; alternatieven met een vaste rangorde). Zelf samenstellen kan met dagslots die uit bewegingspatronen bestaan in plaats van vaste namen, getoetst aan drie harde regels.

## Wat de code nu doet

[Zeker, in de code gelezen.] De krachtweek heeft precies drie vaste sjablonen: `WEEK_SHAPE_STRENGTH = ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b']` in `src/engine/sports.ts`, met dag 2, 3 en 5 uit `src/data/defaultProgram.ts`. `src/engine/directionStrength.ts` haalt kracht eraf of erbij in de vaste volgorde Bovenlichaam A, Benen A, Bovenlichaam B (`STRENGTH_PRIORITY`), hoogstens drie. Een opgeslagen weekvorm (`parseWeekShape`) laat alleen bekende sjabloon-id's door; een vierde of vijfde krachtdag bestaat dus niet. Het advies voor het aantal dagen (`src/engine/weekShape.ts#adviceDays`) is 5 voor een tocht, 4 voor een wedstrijd of sterker worden.

Er ligt al een model dat breder is dan de week die gebruikt wordt: `StrengthProgramStrategy` in `src/models/strengthProgram.ts` heeft `sessionsPerWeek`, een vrij tekstveld `splitType` ("upper_lower", "full_body", "push_pull_legs" of eigen tekst) en `sessionTemplateIds` in volgorde. `StrengthReviewTrigger` kent al `goal_phase_changed` en `availability_changed`. De bouwsteen voor een herzieningsvoorstel bij een faseovergang bestaat dus.

De huidige week is voor een bergdoel verstandig: één zware beendag en twee bovenlijfdagen, met Benen A 72 uur voor zaterdag en 72 uur na zondag (zie `Programma, fasen en weekindeling 2026-11-11.md`). In de termen van dit stuk is dat al een indeling: "upper, lower, upper", met de benen één keer zwaar per week en de rest van de beenprikkel uit lopen en tochten. Dat is goed voor berg en hardlopen, en te weinig voor wie spiermassa of kracht in de benen als hoofddoel heeft.

## 1. Split of full body bij gelijk volume

**Directe vergelijkingen.** Bij 20 getrainde mannen gaf 8 weken elke spiergroep 1 keer per week (split) tegenover 3 keer per week (total body) geen verschil in 1RM bankdrukken en squat; de armbuigers groeiden iets meer bij total body ([Schoenfeld e.a. 2015](https://pubmed.ncbi.nlm.nih.gov/25932981/), DOI 10.1519/JSC.0000000000000970) [Zeker, abstract]. Het abstract noemt geen gelijk volume, dus dit is vooral 1 tegen 3 keer per week [Waarschijnlijk]. Twee kleine studies bij getrainde mannen (1 tegen 5 keer per week; 16 sets in één sessie tegen 2 keer 8) vonden gelijke kracht en hooguit iets meer spierdikte bij de hogere frequentie ([Zaroni e.a. 2019](https://doi.org/10.1519/JSC.0000000000002643); [Brigatto e.a. 2019](https://doi.org/10.1519/JSC.0000000000002563)) [Zeker, abstracts; zwak bewijs, 8 tot 10 per groep].

**Meta-analyses.** De meta-analyse van Ramos-Campo en anderen (2024, JSCR 38(7):1330-1340, 14 studies, 392 deelnemers) vond bij gelijk volume geen verschil in bankdrukken, beenkracht, spierdoorsnede of vetvrije massa; de conclusie is kiezen op voorkeur ([DOI 10.1519/JSC.0000000000004774](https://doi.org/10.1519/JSC.0000000000004774)) [Zeker, abstract]. Een uitsplitsing naar getraind en ongetraind staat niet in het abstract, en de meeste deelnemers waren mannen [Waarschijnlijk]. Voor frequentie: Schoenfeld 2016 vond 2 keer per week beter dan 1 keer voor spiergroei ([PubMed 27102172](https://pubmed.ncbi.nlm.nih.gov/27102172/)) [Zeker], maar de grotere update van 2019 (25 studies) vond bij gelijk volume geen verschil, ook niet bij getrainden ([PubMed 30558493](https://pubmed.ncbi.nlm.nih.gov/30558493/)) [Zeker]. Voor kracht liepen de effecten op van 0,74 bij 1 keer tot 1,08 bij 4 keer per week, maar bij gelijk volume verdween dat ([Grgic e.a. 2018](https://pubmed.ncbi.nlm.nih.gov/29470825/)) [Zeker]. De netwerk-meta-analyse van Currier en anderen (178 studies voor kracht, 119 voor spiergroei) vond zwaar, meerdere sets, 3 keer per week het best voor kracht en zwaar, meerdere sets, 2 keer per week het best voor spiergroei, met alle voorschriften dicht bij elkaar; over de indeling zegt hij niets ([BJSM 2023, PMC10579494](https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/)) [Zeker]. De nieuwste meta-regressie (Pelland e.a., Sports Med 2026, 67 studies) bevestigt: frequentie doet voor spiergroei nagenoeg niets, voor kracht wel iets, met snel afnemende meeropbrengst ([PubMed 41343037](https://pubmed.ncbi.nlm.nih.gov/41343037/)) [Zeker, abstract].

**Sets per sessie.** Een preprint van dezelfde groep schat dat er per sessie boven ongeveer 2 directe sets per spier voor kracht en ongeveer 11 voor spiergroei geen aantoonbare winst meer bij komt ([Remmert, Pelland e.a., SportRxiv 537](https://sportrxiv.org/index.php/server/preprint/view/537)) [Waarschijnlijk; preprint, auteurs zelf voorzichtig]. Dit is de enige bron die een indeling praktisch begrenst: wie 20 sets per spier per week wil, moet die over minstens twee sessies verdelen.

**Getraind en ongetraind.** Ik vond geen bewijs dat de indeling bij beginners wel uitmaakt [Gok dat het niet uitmaakt]. ACSM 2009 geeft beginners 2 tot 3 dagen per week, gemiddelden 3 tot 4, gevorderden 4 tot 5 ([PubMed 19204579](https://pubmed.ncbi.nlm.nih.gov/19204579/)) [Zeker, abstract]; dat beginners full body krijgen komt uit secundaire samenvattingen [Waarschijnlijk]. Full body is voor een beginner vooral praktisch: elke beweging vaker oefenen, en een gemiste dag kost geen hele spiergroep voor een week [Gok, afgeleid].

**Onderhoud.** Bij jonge volwassenen hield 1 sessie per week, of een derde van het oude volume, kracht en spiermassa 32 weken vast; ouderen hadden meer nodig ([Bickel e.a. 2011](https://pubmed.ncbi.nlm.nih.gov/21131862/); [Spiering e.a. 2021](https://pubmed.ncbi.nlm.nih.gov/33629972/)) [Waarschijnlijk voor Bickel, alleen fragmenten; Zeker voor het overzicht van Spiering]. Voorwaarde: de zwaarte blijft gelijk.

Oordeel. De indeling is een praktische keuze, geen wetenschappelijke. Dat geeft ASCEND vrijheid: de app mag de indeling kiezen die het best in de week met lopen en bergen past, zonder iets op te geven, zolang elke spiergroep bij een spier- of krachtdoel twee keer per week aan bod komt en het volume per sessie niet ontspoort [Zeker voor het principe].

## 2. Welke indeling bij welk doel, naast lopen en bergen

### Hoeveel krachtdagen per fase

Hardlopen. Een systematische review (24 studies) vond 2 tot 8 procent betere loopeconomie door krachttraining en raadt 2 tot 3 sessies per week aan ([Blagrove e.a. 2018](https://doi.org/10.1007/s40279-017-0835-7)) [Zeker]. Zware lasten en plyometrie werken het best, met matige zekerheid van bewijs ([Llanos-Lagos e.a. 2024](https://doi.org/10.1007/s40279-023-01978-y)) [Zeker, abstract]. Een andere review (26 studies bij competitieve duursporters) bevestigt de winst maar laat de beste frequentie open ([Beattie e.a. 2014](https://pubmed.ncbi.nlm.nih.gov/24532151/)) [Zeker voor de winst; de frequentie niet gevonden].

Onderhoud in de wedstrijdfase. Bij wielrenners hield 1 keer per week zware kracht in het seizoen, na 12 weken met 2 keer per week, de spiermassa en 1RM 13 weken vast ([Rønnestad e.a. 2010](https://pubmed.ncbi.nlm.nih.gov/20799042/)) [Zeker; fietsers, niet lopers]. Een meta-analyse bij goed getrainde sporters vond dat 1 keer per week kracht in de eerste 12 weken van het seizoen vasthield, en eens per twee weken niet ([Sports Med 2021, PMC8363540](https://pmc.ncbi.nlm.nih.gov/articles/PMC8363540/)) [Waarschijnlijk, alleen zoeksamenvatting]. Dezelfde bron noemt de NSCA-richtlijn van 1 tot 3 keer per week in het seizoen [Waarschijnlijk]. De review van Rønnestad en Mujika over kracht voor lopers en fietsers steunt zware of explosieve kracht als toevoeging ([PubMed 23914932](https://pubmed.ncbi.nlm.nih.gov/23914932/)) [Zeker]; de 2 tot 3 keer per week in de opbouw is mijn herinnering van de tekst [Waarschijnlijk].

Bergsport. Uphill Athlete noemt 2 krachtsessies per week in de basis, met de specifieke spieruithoudingssessie hoogstens 1 keer per week, en minder kracht naarmate het aerobe volume groeit, tot 1 keer per 7 tot 10 dagen als onderhoud ([uphillathlete.com/?p=13467](https://uphillathlete.com/?p=13467), [forum ?p=63652](https://uphillathlete.com/?p=63652), [?p=15705](https://uphillathlete.com/?p=15705)) [Waarschijnlijk; site en forum, niet het boek].

Afbouw. Er is geen studie naar "de laatste zware beensessie zoveel dagen voor de wedstrijd" [Zeker dat ik er geen vond]. Het principe van de afbouw is volume omlaag, zwaarte gelijk ([Bosquet e.a. 2007](https://pubmed.ncbi.nlm.nih.gov/17762369/)) [Zeker voor duurtraining]. Bij acht middenafstandslopers bleef de winst van 8 weken explosieve kracht 4 weken staan zonder krachttraining ([Berryman e.a. 2020](https://pubmed.ncbi.nlm.nih.gov/33374897/)) [Zeker, maar n=8 zonder controlegroep]. Mijn voorstel: de laatste zware beensessie 5 tot 7 dagen voor het hoofddoel, daarna alleen bovenlijf en korte lichte prikkels [Gok]. Dat sluit aan op advies 2 in `Programma, fasen en weekindeling 2026-11-11.md`.

Samengevat per fase voor een duurdoel (berg of hardlopen): basis en opbouw 2 krachtdagen, 3 als er weinig andere beenbelasting is; specifieke fase (Bergcapaciteit, Expeditieklaar, het wedstrijdblok) 1 tot 2; afbouw 1, zonder zware benen in de laatste 5 tot 7 dagen [Waarschijnlijk voor 2 en 1, Gok voor de dagen in de afbouw].

### Waar de beendagen liggen

Na zware beenkracht is de loopeconomie 6 uur later en de dag erna nog slechter, en restvermoeidheid kan een duursessie uren tot dagen raken ([Doma e.a. 2017](https://doi.org/10.1007/s40279-017-0758-3); [Doma en Deakin 2013](https://www.jstage.jst.go.jp/article/ijshs/11/0/11_201230/_article)) [Zeker voor het effect; kleine groepen]. Na 6 of 24 uur tussen kracht en duur was de krachtwinst gelijk en de VO2 het best bij 24 uur ([Robineau e.a. 2016](https://pubmed.ncbi.nlm.nih.gov/25546450/)) [Zeker; rugbyspelers]. Een NSCA-artikel raadt af zware kracht en zware duur op één dag te stapelen en zet rustige duur na zware kracht ([NSCA, Integration of Endurance and Resistance Training](https://www.nsca.com/education/articles/kinetic-select/integration-of-endurance-resistance-training)) [Waarschijnlijk, zoeksamenvatting]. Na bergaf lopen hebben de bovenbeenstrekkers 4 tot 5 dagen nodig en piekt spierpijn tussen 24 en 72 uur ([review Sports Med 2020](https://link.springer.com/doi/10.1007/s40279-020-01355-z)) [Waarschijnlijk].

Runna, het enige product dat het openbaar uitlegt: kracht bij voorkeur op een rustige loopdag zodat de benen vers zijn voor snelle en lange loopjes, minstens 6 uur tussen kracht en loop, en volgt kracht een harde loop dan alleen romp of bovenlijf ([Runna, when to complete your strength sessions](https://support.runna.com/en/articles/6830469-when-to-complete-your-strength-sessions)) [Zeker]. Hun blog zegt elders "hard op hard" stapelen om rustige dagen te beschermen [Waarschijnlijk]; dat is dezelfde keuze die ASCEND met de instelling "Zware dingen op één dag" al openlaat.

Wat dat voor de indeling betekent [Waarschijnlijk, afgeleid]:

- Een zware beendag ligt minstens 48 uur na een andere beenzware dag en 72 uur na een tocht met afdalen; dat staat al in `legSpacingDays`.
- Een zware beendag ligt niet de dag vóór intervallen, de lange loop of een bergtocht. Liever 48 tot 72 uur ervoor, zoals Benen A op woensdag nu.
- In zeven dagen passen met een lange loop of tocht in het weekend en één kwaliteitsloop doordeweeks hoogstens één echt zware beendag, plus eventueel een lichte beenprikkel (eenbenig, kuit, scheenspier, romp) in een full-body-sessie. Twee zware beendagen kunnen alleen als er geen harde loop of tocht in die week staat [Gok voor het precieze getal; volgt uit 48 en 72 uur in een week van zeven dagen].
- Daarom zijn indelingen met veel beendagen (upper/lower vier keer, push/pull/legs met twee beendagen, full body drie keer zwaar) voor duurdoelen alleen bruikbaar als de beendelen licht zijn. Voor wie spiermassa of kracht als hoofddoel heeft en weinig loopt, is dat geen probleem.

### Indeling per doel

[Waarschijnlijk, afgeleid uit het bovenstaande; de koppeling doel aan indeling is coachpraktijk, de gelijkwaardigheid van indelingen is sterk.]

- Bergtocht met rugzak: 2 krachtdagen in de basis (één met zware benen, één full body met lichte benen of alleen bovenlijf en romp), 3 kan als upper, lower, upper zoals nu. In Bergcapaciteit en Expeditieklaar 1 tot 2, want de tochten zelf zijn de zware beenprikkel. Excentrische beenprikkel (step-downs met rugzak) elke 7 tot 14 dagen hoort bij de beendag (Maeo 2017, al in het eerdere rapport).
- Hardlopen 5 tot 10 km of halve marathon: 2 krachtdagen in de basis, zware lasten en sprongen op één dag, de andere full body licht of bovenlijf; 1 in het wedstrijdblok. Dit is de mix van Runna: "Benen en romp" plus "Heel lichaam" [Zeker voor Runna, Waarschijnlijk als advies].
- Spiermassa: 3 tot 5 dagen, elke spiergroep 2 keer per week. Drie dagen full body of upper, lower, full; vier dagen upper/lower twee keer; vijf dagen upper, lower, push, pull, legs [Zeker voor de gelijkwaardigheid, Waarschijnlijk voor de toewijzing].
- Kracht: 3 tot 4 dagen; de hoofdliften 2 tot 3 keer per week (Currier: 3 keer best voor kracht) [Zeker]. Drie dagen full body met wisselende nadruk of vier dagen upper/lower.
- Calisthenics: 3 keer het hele lichaam per week, met een dag rust of vaardigheid ertussen (al in `Calisthenics in apps en wetenschap.md`) [Zeker voor de bron]. Bij 4 tot 6 dagen duwen en trekken apart.
- Algemeen fit: 2 keer full body is de ondergrens van WHO en ACSM ([WHO 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/)) [Zeker]; 3 is beter als er tijd is.

## 3. Wat autoriteiten zeggen

- ACSM 2009: beginners 2 tot 3 dagen, gemiddeld 3 tot 4, gevorderd 4 tot 5 ([PubMed 19204579](https://pubmed.ncbi.nlm.nih.gov/19204579/)) [Zeker, abstract].
- ACSM 2026 (overview of reviews): alle grote spiergroepen minstens 2 keer per week, ongeveer 10 sets per spiergroep per week voor spiergroei, en het beste programma is het programma dat je volhoudt ([persbericht](https://acsm.org/resistance-training-guidelines-update-2026/)) [Waarschijnlijk; alleen het persbericht gezien, al in de notitie kracht_programma].
- NSCA: beginners 2 tot 3, gemiddeld 3 tot 4, gevorderd 4 tot 7 sessies, split vooral voor gevorderden; in het seizoen 1 tot 3 keer per week [Waarschijnlijk; secundair, het boek niet gezien].
- WHO 2020: kracht op minstens 2 dagen per week voor iedereen ([PMC7719906](https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/)) [Zeker].
- Hardloopliteratuur: 2 tot 3 per week in de opbouw (Blagrove 2018) [Zeker], 1 als onderhoud (Rønnestad 2010, fietsers) [Zeker].
- Bergsport: 2 in de basis, minder naarmate het volume groeit, de specifieke spieruithouding hoogstens 1 keer per week (Uphill Athlete) [Waarschijnlijk].

Geen van deze bronnen zegt welke indeling bij welk doel hoort. Ze geven het aantal dagen en de frequentie per spiergroep; de indeling is daarna vrij [Zeker].

## 4. Hoe apps kiezen

Alle bekeken apps beginnen met het aantal dagen per week; de indeling volgt daaruit. Geen MacroFactor bekeken (besluit 2026-10-25).

- Fitbod: doel, ervaring, materiaal en workouts per week; de split wordt aanbevolen op het aantal dagen, volgens hun blog 3 of minder full body en 4 tot 6 upper/lower. Per spier een herstelpercentage tot ongeveer 7 dagen. Klacht van gebruikers: de gekozen split wint van het herstel, zodat een push-dag borst geeft die nog niet hersteld is ([Fitbod blog](https://fitbod.me/blog/how-often-should-you-strength-train-per-week/), [Muscle Recovery](https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery)) [Waarschijnlijk; helpcentrum gaf 403].
- Liftosaur (open source): een programma is weken met dagen, en een dag is een vrije lijst oefeningen; er is geen aanbeveling, alleen een bibliotheek om te klonen en een spierkaart per dag die laat zien wat geraakt wordt ([Liftoscript](https://www.liftosaur.com/doc/liftoscript), [README](https://raw.githubusercontent.com/astashov/liftosaur/master/README.md)) [Zeker].
- wger (open source): routines met progressieregels, geen generator of aanbeveling gevonden ([documentatie](https://wger.readthedocs.io/en/latest/)) [Zeker voor de index, Gok voor de rest].
- Boostcamp: bibliotheek gefilterd op doel, niveau, materiaal en 2 tot 6 dagen; de betaalde generator vraagt ook lengte, volume, blessures en focus, en zegt alleen dat de dagen bepalen hoe het werk verdeeld wordt ([Personalized Programs](https://www.boostcamp.app/features/personalized-programs)) [Zeker].
- RP Hypertrophy: eerst het aantal dagen dat je echt haalt ("3 of 4 consequent wint van 5 of 6 gemist"), dan een van ongeveer 40 sjablonen; eigen indeling en dagen zonder weekdag ("asynchronous split") kunnen ([helpcentrum](https://help.rpstrength.com/hc/en-us/articles/30977019952663-How-can-I-create-an-asynchronous-split)) [Waarschijnlijk; 403, zoeksamenvatting].
- JuggernautAI: dagen per week 2 tot 6, ervaring en doel; de app bepaalt zelf hoe vaak elke lift komt ([helpcentrum](https://help.jtsstrength.com/en/articles/3-how-juggernautai-is-individualized-to-you)) [Waarschijnlijk].
- Alpha Progression en Hevy: onder 5 dagen upper/lower, 3 dagen full body, 5 dagen PPL of upper/lower ([Alpha Progression](https://alphaprogression.com/en/blog/upper-lower-vs-push-pull-legs-split), [Hevy](https://www.hevyapp.com/workout-splits/)) [Waarschijnlijk].
- Runna (kracht naast lopen): kies "Running Focus" of "All-Round" en 1, 2 of 3 sessies. Bij 1: Benen en romp, of Heel lichaam. Bij 2: Benen en romp plus Heel lichaam, of Bovenlijf plus Benen en romp. Bij 3: twee keer Benen en romp plus Heel lichaam, of Heel lichaam, Bovenlijf en Benen en romp. Eén sessie in zware loop- en wedstrijdfasen, drie alleen buiten het seizoen ([Runna](https://support.runna.com/en/articles/8216254)) [Zeker].

Patronen die in meerdere apps terugkomen [Waarschijnlijk]: het aantal dagen is de hoofdknop; uit een kleine set sjablonen komt één aanbeveling met alternatieven; daarna is alles aan te passen, en een dag is inhoud zonder vaste weekdag; beenvermoeidheid is een plaatsingsregel en geen rekenmodel (Fitbod is de uitzondering en daar botst het); minder sessies in zware fasen; en "haalbaar wint van maximaal".

## 5. Beslisregels voor Forge

Alles hieronder is een voorstel voor engine-regels, geen besluit. Elke keuze moet instelbaar zijn met het advies als standaard (CLAUDE.md, Instelbaar), en een wissel van indeling in een lopend plan gaat als voorstel met Akkoord, nooit stil.

### Invoer

Doel (berg, hardlopen, spiermassa, kracht, calisthenics, algemeen; bij meerdere doelen het hoofddoel), de fase van het programma, het aantal dagen dat je voor kracht hebt (na de looptrainingen en tochten die het plan al heeft), de tijd per sessie, ervaring (beginner, gevorderd), de duurbelasting van de week (het aantal beenzware duurdagen: lange loop, intervallen, heuvels, bergtocht) en materiaal (sportschool, thuis met gewichten, alleen lichaamsgewicht).

### Stap 1: hoeveel krachtdagen

Het doel en de fase geven een bereik; je beschikbaarheid knipt het af.

- Berg of hardlopen: basis en opbouw 2 (3 mag), specifiek 1 tot 2 (advies 2 bij berg zonder harde loop, anders 1), afbouw 1 [Waarschijnlijk].
- Spiermassa: 3 tot 5, advies 4 [Waarschijnlijk].
- Kracht: 3 tot 4, advies 3 [Waarschijnlijk].
- Calisthenics: 3, tot 6 met duwen en trekken apart [Zeker voor 3 via r/bodyweightfitness, Waarschijnlijk voor meer].
- Algemeen: 2 tot 3, advies 2 [Zeker voor 2].
- Beginner: hoogstens 3 in de eerste vier weken [Waarschijnlijk; ACSM 2009, beginnersstart al in ASCEND].

Past het advies niet in je dagen, dan neemt Forge wat past en zegt dat in één zin. Onder 2 bij een spier- of krachtdoel zegt Forge eerlijk dat het dan onderhoud is (Spiering 2021) [Zeker].

### Stap 2: hoeveel beenzware krachtdagen passen

Tel de beenzware duurdagen D in de week. Met D = 0 mogen alle krachtdagen beendelen hebben, met 48 uur ertussen. Met D = 1 of 2 hoogstens twee zware beendagen, niet op de dag vóór een beenzware duurdag. Met D = 3 of meer (zoals het weekendblok plus een harde loop, of Expeditieklaar) hoogstens één zware beendag; andere krachtdagen krijgen alleen een lichte beenprikkel of geen [Waarschijnlijk voor de regel, Gok voor de grenzen]. De bestaande `legSpacingDays` (48 uur, 72 na een tocht met afdalen) blijft de toets; deze stap kiest alleen vooraf een indeling die daar zonder botsing in past.

### Stap 3: welke indeling

Uit het aantal krachtdagen K, met per tak het bewijs:

- K = 1: heel lichaam. Bij een duurdoel "Benen en romp" met wat bovenlijf (Runna) [Zeker voor onderhoud via Spiering, Waarschijnlijk voor de inhoud].
- K = 2: twee keer heel lichaam, A en B. Bij een duurdoel A met zware benen en B met lichte benen en meer bovenlijf. Alternatief: upper en lower, maar dan komt elke spiergroep 1 keer per week, alleen goed als onderhoud of naast veel lopen [Zeker voor gelijkwaardigheid bij gelijk volume; Waarschijnlijk voor A/B].
- K = 3: bij spiermassa, kracht, calisthenics en algemeen drie keer heel lichaam (advies voor beginners) of upper, lower, full. Bij een duurdoel upper, lower, upper (de huidige ASCEND-week) of heel lichaam, bovenlijf, heel lichaam licht. Push/pull/legs eenmaal per week geeft elke spiergroep 1 keer en wordt alleen als alternatief getoond [Zeker voor de frequentieregel, Waarschijnlijk voor de toewijzing].
- K = 4: upper/lower twee keer. Bij een duurdoel met D groter dan 0 lower B licht [Waarschijnlijk].
- K = 5: upper, lower, push, pull, legs, of upper/lower twee keer plus een lichte dag zonder benen [Gok; geen studie vergelijkt deze bij recreanten].
- K = 6: push/pull/legs twee keer [Waarschijnlijk].

Tijd per sessie stuurt bij. Reken grof met 2,5 tot 3 minuten per set inclusief rust [Gok]. Een sessie van 30 minuten draagt dan ongeveer 10 sets, van 45 minuten 15, van 60 minuten 20. Haalt de gekozen indeling het weekvolume per spier voor het doel niet (spiermassa ongeveer 10 sets, ACSM 2026), dan raadt Forge eerst meer dagen met dezelfde indeling aan, of een indeling met kortere sessies (heel lichaam vaker in plaats van upper/lower), en anders zegt hij dat het minder wordt [Waarschijnlijk]. Boven ongeveer 11 sets per spier per sessie verdeelt Forge liever over een extra dag (Remmert-preprint) [Waarschijnlijk].

Ervaring: een beginner krijgt bij twijfel heel lichaam [Gok, afgeleid]. Materiaal: alleen lichaamsgewicht geeft de calisthenics-indeling, en een zware beendag wordt dan step-downs met rugzak of een vest, omdat een pistol squat voor een getraind been geen zware last is (`Calisthenics in apps en wetenschap.md`) [Waarschijnlijk].

### Stap 4: alternatieven en volgorde

Forge toont één aanbeveling en hoogstens twee alternatieven. Een deterministische score per kandidaat, hoogste eerst: plus 3 als elke spiergroep 2 keer per week komt (bij een spier-, kracht- of algemeen doel); min 3 per botsing met de beenregels in de week van het plan; plus 2 als de sessies in de tijd passen; plus 1 als het de indeling is die je nu hebt (rust in het plan); bij gelijke stand wint de indeling met de minste beenzware dagen, dan de vaste volgorde heel lichaam, upper/lower, upper/lower/full, push/pull/legs [Gok; de gewichten zijn een voorstel, de volgorde moet alleen vast zijn]. Bij elke kandidaat één zin waarom, en de bewijszin "bij gelijk volume werken alle indelingen even goed" zodat de keuze niet zwaarder lijkt dan hij is.

Een wissel van indeling midden in een programma alleen bij een faseovergang of als je dagen veranderen, als voorstel (`StrengthReviewTrigger` `goal_phase_changed` en `availability_changed` bestaan al) [Zeker voor het bestaan in de code].

### Zelf samenstellen: dagslots met patronen

Een dag is geen naam maar een slot met inhoud: de patronen die erin zitten (kniedominant, heupdominant, eenbenig of afdalen, horizontaal en verticaal duwen, horizontaal en verticaal trekken, romp, kuit en scheenspier), de beenbelasting (zwaar, licht, geen) en de duur. De naam volgt uit de inhoud ("Heel lichaam", "Bovenlijf", "Benen", "Duwen"), en je mag hem zelf geven. Dat is hoe Liftosaur en RP het doen (een dag is een vrije lijst, los van de weekdag) [Zeker voor Liftosaur]. Een vooraf gemaakte indeling is dan niets anders dan een ingevulde set slots, en "eigen indeling" is dezelfde set die je zelf vult.

Forge toetst een eigen indeling aan drie harde regels en een paar zachte. Hard: geen zware beendag binnen 48 uur na een andere beenzware dag of 72 uur na een tocht met afdalen (bestaat al); geen zware beendag de dag vóór intervallen, de lange loop of een bergtocht (nieuw) [Waarschijnlijk]; hoogstens de sets die in de tijd passen. Zacht, als melding en niet als verbod: elke grote spiergroep minder dan 2 keer per week bij een spier- of krachtdoel; een patroon dat helemaal ontbreekt (bijvoorbeeld geen trekken); meer dan ongeveer 11 sets per spier in één sessie [Waarschijnlijk]. Een melding zegt wat er gebeurt en laat de keuze bij jou; Forge zelf samenstellen is dezelfde toets in omgekeerde richting: de slots zo vullen dat er geen melding overblijft.

Wat dit voor de code betekent (voor de bouwer, niet hier gebouwd): `WEEK_SHAPE_STRENGTH` en `STRENGTH_PRIORITY` zijn nu drie vaste id's; meer indelingen vragen een vrije lijst krachtsjablonen in de weekvorm, en een andere opgeslagen vorm vraagt een migratiestap. `StrengthProgramStrategy.splitType` en `sessionTemplateIds` passen al bij dit model. Golden scenario A gebruikt upper, lower, upper; dat moet de standaard voor een bergdoel blijven tot er een besluit ligt [Zeker voor de code, Waarschijnlijk voor de gevolgen].

## Alleen via samenvatting, blog, forum of preprint gezien

ACSM 2026 (alleen het persbericht); het NSCA-boek en de NSCA-richtlijn voor het seizoen (secundair); de meta-analyse in PMC8363540 (zoeksamenvatting); Bickel 2011 (fragmenten); de Remmert-preprint over sets per sessie; een medRxiv-preprint uit 2026 over frequentie bij gelijk volume (g = -0,06, niet gebruikt als bewijs); Uphill Athlete (site, forum en podcast, niet het boek); Fitbod, RP Hypertrophy, JuggernautAI, Alpha Progression en Hevy (helpcentra gaven 403 of alleen zoeksamenvattingen); de bron over herstel na bergaf lopen; de 2 tot 3 keer per week uit Rønnestad en Mujika 2014. Niet gelukt: Strong, JEFIT, Caliber, Dr. Muscle, calisthenics-apps, Garmin Coach, TrainAsONE, de routinepagina van wger en de broncode van Liftosaur.

## Tot slot

Wat het onderzoek zegt. Bij gelijk volume zijn full body, upper/lower en push/pull/legs gelijkwaardig voor kracht en spiergroei (sterk). Twee keer per week per spiergroep is de gedeelde ondergrens van de richtlijnen; frequentie helpt kracht een beetje en spiergroei nauwelijks (sterk). Voor duursporters is 2 keer per week in de opbouw en 1 keer als onderhoud het gangbare en redelijk onderbouwde getal (matig). Een zware beendag kost de loop van de volgende dag kwaliteit (matig, kleine studies). Hoe kracht in de afbouw moet, en hoeveel zware beendagen naast een week met bergtochten passen, is niet onderzocht (expert en afgeleid).

Wat het betekent voor de app. Forge kan de indeling vrij laten, want de wetenschap dwingt er geen af. Het belangrijke werk zit in het aantal krachtdagen per fase en in de plaats van de beendagen. De huidige week (upper, lower, upper) is voor een bergdoel een goede standaard en hoeft niet weg; wat ontbreekt is de keuze voor andere doelen, meer dan drie dagen, minder kracht in de specifieke fase en de afbouw, en een eigen indeling met een toets.

Wat nog onzeker is. De grenzen in stap 2 (hoeveel beenzware krachtdagen bij welke duurbelasting), de 5 tot 7 dagen voor de laatste zware beensessie, de minuten per set, de gewichten van de score en de toewijzing bij 5 dagen zijn mijn invulling. Of de indeling bij beginners of vrouwen anders werkt is niet aangetoond; de meeste studies zijn met jonge mannen. Bij pijn of klachten hoort een arts of fysiotherapeut, niet dit rapport.
