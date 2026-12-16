# Nalopen loopdoel als hoofddoel

Datum: 16 december 2026. Opdracht van de eigenaar: "kijk het design van dit soort doelen opnieuw na, ik wil gewoon een volledig werkende app". Alleen onderzoek en ontwerp, niets in `src/` aangeraakt. Bouwt voort op `docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd 2026-12-14.md` (hierna het ontwerp van 14 december) en herhaalt dat niet.

De voorbeelden zijn nagemaakt: een 10 km op zaterdag 20 maart 2027 als enig actief doel, doeltijd 47:00, testloop van 27:30 op de 5 km, vier krachtdagen, drie loopjes, vandaag woensdag 16 december 2026.

## De drie grootste gaten

1. Het plan weet niet dat de wedstrijd het hoofddoel is. Het label zegt Top, maar het plan telt niets terug vanaf de wedstrijd, en het voorstel bij het aanmaken belooft dat wel ("Een doel bepaalt de fasen van je planning en de dag waarop het eindigt"). Voor een 10 km zonder ladder is dat niet waar. De eigenaar leest een belofte die de app niet nakomt.
2. De weg ernaartoe is onzichtbaar en de eerste stevige loop komt laat. In het voorbeeld ligt er 33 dagen (tot maandag 18 januari) alleen rustig lopen en heuvels, met in het midden een testloop. Niemand zegt dat, en alleen de eigenaar zelf kan het veranderen (Andere soort, I-451). Voor de aanloop met een voorstel (I-450 stap 3) is nog niets gebouwd.
3. Kracht en lopen worden nergens tegen elkaar gewogen. Vier krachtdagen tegen drie loopjes blijft zoals het is, ook als de wedstrijd het doel is. De enige rem is de bodem voor een week die misloopt (I-428), en die is nog niet gebouwd. Daardoor voelt hardlopen "naar de achtergrond" en dat gevoel klopt met de code.

Aanbevolen volgorde staat onderaan (deel 5).

## 1. Wat de code feitelijk doet voor dit doel

Gelezen in `src/engine/goalLabels.ts`, `raceBlock.ts`, `programLayout.ts`, `direction.ts`, `mainGoal.ts`, `storage/databaseHorizon.ts`, `state/horizonActions.ts` [Zeker, gelezen].

- Het label en de rol lopen uiteen. De wizard geeft een nieuw doel `priority: 'top'` en `planRole: 'secondary'` (`goalDraft.ts#PRIORITY_ROLE`: top en voortop worden allebei `secondary`). De planner noemt een wedstrijd zonder ladder dus een tussendoel, ook als de eigenaar hem Top noemde.
- Een hoofddoel in de zin van de planner is alleen een doel met een ladder (`mainGoal.ts`). Een 10 km heeft geen ladder. Gevolg: `planEndDay` is leeg, het plan heeft geen einddag en rolt (`layoutPhasesWithoutGoal`, twaalf weken vooruit).
- Een rollend plan krijgt de vier vaste blokken Basisfase, Opbouw, Bergcapaciteit en Expeditieklaar van vier weken vanaf de start van het programma, daarna Onderhoud. Ze zijn niet teruggeteld vanaf de wedstrijd. Rugzak en bergtocht komen er niet in zolang `plansHikes` onwaar is, maar de namen staan wel op Week en in het jaaroverzicht (I-452).
- Het wedstrijdblok (`raceBlocks`) werkt wel voor dit doel: `anchor` is leeg, dus elke datum telt, en `effectivePriority` blijft Top. Een Top houdt de wedstrijdweek als afbouw.
- Het blok is acht weken (`RACE_BLOCK_WEEKS`), de tests staan 20, 9 en 4 weken voor de wedstrijdweek (`TEST_WEEKS_BEFORE_RACE`), met drie loopjes per week één stevige training volgens `KEY_BY_BLOCK_WEEK`.
- Buiten het blok zet `templateForRaceBlock` elke tempoloop terug naar een rustige loop en wisselt de zaterdag tussen Heuvelintervallen en Heuvelsprints en afdalen. Dat laatste is bedoeld voor een berg.
- De sleuteltraining voor een 10 km is eerst tempo of intervallen, dan heuvels, dan de lange duurloop (`keySession.ts`). Buiten het blok bestaan de eerste twee niet, dus de kaart noemt de heuveltraining.

De tijdlijn van het voorbeeld, voor wat de eigenaar zou moeten kunnen lezen:

- Nu tot en met maandag 11 januari: rustige loop, heuvels op zaterdag (om de week met afdalen), lange duurloop. De test van 20 weken voor de wedstrijd is al voorbij en komt niet meer terug.
- Week van 11 januari: eerste testloop in het plan (de rustige loop wordt een test).
- Maandag 18 januari tot en met 14 maart: wedstrijdblok. Week 1 en 2 tempoloop, week 3 heuvels met afdalen, week 4 intervallen, week 5 (15 februari) testloop, week 6 intervallen, week 7 en 8 tempoloop.
- Maandag 15 maart: wedstrijdweek met korte versies, wedstrijd zaterdag 20 maart.

Het eerste tempowerk staat dus negen weken voor de wedstrijd, en voor het eerst echt stevig lopen is de test na drie weken. Dat past bij wat de eigenaar zag.

## 2. De levensloop, gat voor gat

Per gat: ernst (hoog, middel, laag), wat de eigenaar ziet, voorstel, wat er al is.

### Fase A. Aanmaken van het doel

**Gat A1. Het voorstel belooft wat niet waar is.** Ernst hoog.
- Wat de eigenaar ziet: bij Akkoord op het nieuwe doel staat "Een doel bepaalt de fasen van je planning en de dag waarop het eindigt" (`state/horizonActions.ts`, het voorstel `goal_created`). Voor een wedstrijd zonder ladder eindigt het plan niet op die dag en volgen de fasen hem niet.
- Voorstel: één stap, alleen tekst. Voor een wedstrijd zonder ladder een eigen uitleg: "Je wedstrijd stuurt de weken tot en met de wedstrijdweek: een wedstrijdblok van acht weken en een afbouw." Bouwt geen nieuwe logica, alleen een keuze van tekst op `isRaceGoal` zonder ladder.
- Backlog: geen. Nieuw punt A.

**Gat A2. Bij het aanmaken staat nergens de weg.** Ernst hoog.
- Wat de eigenaar ziet: een lijst van veranderde rijen (`describeChanges`), geen zin over wanneer het tempowerk begint of wanneer de eerste test komt.
- Voorstel: één regel in het voorstel en op de doelkaart: "Wedstrijdblok vanaf ma 18 januari. Eerste testloop in de week van 11 januari." De data komen uit `raceBlocks` en `TEST_WEEKS_BEFORE_RACE`, puur, zonder rijen te lezen (zie gat B1 voor waarom).
- Backlog: I-448 dekt het blad met de weg, niet de regel bij het aanmaken. Uitbreiden.

**Gat A3. Het label Top en de rol secondary spreken elkaar tegen.** Ernst middel.
- Wat de eigenaar ziet: Top op de kaart. In de code een tussendoel. Zichtbaar zodra een tweede doel erbij komt, of als een oud doel met ladder een race wordt (dan filtert `raceBlocks` het doel weg en komt er geen blok, `g.id !== mainGoalId`) [Gok: dat laatste pad niet nagespeeld].
- Voorstel: geen codewijziging nu. Eén test die vastlegt dat een wedstrijd met label Top en zonder ladder een blok krijgt, en een regel in het werkbriefje doelen. Niet het label of de rol herdefiniëren zonder besluit.
- Backlog: geen.

### Fase B. De aanloop (tot negen weken voor de wedstrijd)

**Gat B1. De weg lezen uit rijen werkt niet voor het hele blok.** Ernst middel, voor het ontwerp van I-448.
- Het plan rolt twaalf weken vooruit. In het voorbeeld is de wedstrijd 13 weken weg: de wedstrijdweek en soms de laatste blokweken hebben nog geen rijen. Het ontwerp van 14 december leest `raceRoad` uit geplande rijen. Dan ontbreken de laatste stukken, precies die waar de eigenaar naar zoekt.
- Voorstel: één pure functie in `raceBlock.ts` die per blokweek zegt welke stevige training hoort (de beslissing van `qualitySlots` en `KEY_BY_BLOCK_WEEK`, gegeven het aantal loopjes), gebruikt door de planner én door de weg. Zo blijft er één bron en toont de weg ook weken zonder rijen. Een test: de weg en de rijen zeggen hetzelfde voor elke week die rijen heeft. Dit vervangt "leest alleen rijen" uit het ontwerp van 14 december; Pathfinder moet het bevestigen.
- Backlog: I-448, aanvullen.

**Gat B2. Geen kwaliteitswerk voor de wedstrijd tot het blok.** Ernst hoog.
- Wat de eigenaar ziet: 33 dagen rustig en heuvels. De zaterdag wisselt met afdalen, wat een vlakke 10 km niet nodig heeft.
- Voorstel: I-450 stap 3 zoals ontworpen (voorstel met Akkoord, register `raceLeadIn`, twee weken drempel, een week heuvels, een lichte week, Ongedaan maken). Aanvulling uit dit nalopen: bij een wedstrijd als enig sturend doel zonder tocht blijft Heuvelsprints en afdalen buiten het blok een keuze in hetzelfde voorstel, niet stil weg (de afdaalprikkel staat in `docs/onderzoek/Trainingsvormen en varianten.md` voor de berg; voor een 10 km is hij niet nodig, maar dat is een besluit van de eigenaar).
- Wanneer het voorstel komt: direct na het aanmaken, als eigen voorstel op Vandaag, met één Akkoord. Niet gebundeld in het voorstel van het doel zelf: dat voorstel is bestaand en groot, en het register vraagt een eigen Ongedaan maken.
- Backlog: I-450 (met voorrang). Dit is het enige punt dat de wens "zo snel mogelijk tempo" echt beantwoordt.

**Gat B3. Wie beslist: nu alleen de eigenaar zelf.** Ernst middel.
- Wat de eigenaar ziet: via Week, Andere soort (gebouwd, I-451) kan hij een rustige loop tempo maken. Dat is een goede nooduitgang, maar het schema zelf blijft zoals het was.
- Voorstel: in het blad van het voorstel (B2) en in de weg (B1) één verwijzing: "Wil je eerder harder? Je kunt een training zelf van soort veranderen in Week." Geen nieuwe logica.
- Backlog: I-451 gebouwd, tekstregel nieuw.

**Gat B4. Een testloop voor het blok ontbreekt als het doel te dichtbij is.** Ernst middel.
- De eerste test komt 20, 9 of 4 weken voor de wedstrijdweek. Staat de wedstrijd minder dan twintig weken weg, dan valt de eerste test weg. Zonder tellende test zijn er geen tempo's, geen verwachte tijd en geen TARGET-TIME (`adviceBlock.ts#targetTimeAdvice`: "if tests.length === 0 return []"). In het voorbeeld heeft de eigenaar een test (27:30), dus hier speelt het niet; bij een nieuwe eigenaar of een oude test wel [Gok: leeftijd van een tellende test niet nagelezen].
- Voorstel: een voorstel "Eerste testloop deze week" als er geen tellende test is of die ouder is dan een vast aantal weken (instelbaar, advies acht), met Akkoord. Hergebruik de bestaande testrij en de regel Rust voor een test.
- Backlog: geen. Nieuw punt B.

**Gat B5. De extra loop in de Opbouw kan stil een fartlek worden.** Ernst laag.
- `extraRun.ts#chooseExtraSession`: in de Opbouw is het tekort tempo, dan stelt de app een fartlek of progressieve duurloop voor (met Akkoord, nooit stil). Dat is een deel van het antwoord op "wanneer tempo", maar het hangt aan de fase van het programma, niet aan de wedstrijd, en aan "verdiend". De eigenaar ziet het niet als weg.
- Voorstel: niets bouwen. In de weg (B1) noemen als de extra loop komt; anders verwarring tussen drie bronnen van harder werk (blok, aanloop, extra loop).
- Backlog: geen.

### Fase C. Het blok en de afbouw

**Gat C1. Eén stevige training per week, en dat staat nergens.** Ernst middel.
- Met drie loopjes zegt `TWO_QUALITY_MIN_RUNS` dat er één stevige training per week is. Dat is een besluit van de eigenaar. Maar hij ziet "tempoloop" op maandag en een rustige loop op zaterdag en kan denken dat het schema fout is.
- Voorstel: in de weg een regel per stuk: "Per week één stevige training, met drie loopjes. Een vierde loopje geeft ruimte voor twee." Alleen tonen.
- Backlog: I-448.

**Gat C2. Tempo's volgen de testtijd, niet de doeltijd, en de app zegt het niet.** Ernst middel.
- De tempo's komen uit de testloop (`racePaces.ts`, VDOT). Moment 4 uit `gapMoments.ts` noemt vanaf het blok het wedstrijdtempo op je verwachte tijd, niet op de doeltijd. De eigenaar met doeltijd 47:00 en een verwachte tijd erboven krijgt nergens te horen dat hij nooit op doeltempo traint en waarom dat klopt.
- Voorstel: één droge zin in het blad van de weg en bij de eerste tempoloop: "Je tempo's volgen je testtijd. Je doeltijd blijft staan. Elke nieuwe test past de tempo's aan." Geen oordeel over de doeltijd.
- Backlog: I-435 gebouwd (moment 4) zegt het tempo, niet het waarom. Nieuw punt C.

**Gat C3. De verwachte tijd groeit met een vast percentage, onafhankelijk van wat je traint.** Ernst middel, eerlijkheid.
- `raceOutlook` rekent met 0,55 procent per week (`data/goalGrowth.ts`), ook als er twee weken niet getraind is en ook als er alleen rustig wordt gelopen. De kaart en TARGET-TIME zeggen "bij gemiddelde groei", wat klopt, maar lezen als een uitspraak over zijn eigen schema.
- Voorstel: één zin achter de i van de verwachte tijd: "Dit getal rekent met een gemiddelde groei per week van 0,3 tot 0,8 procent, niet met je trainingen van deze weken." Geen nieuwe berekening: het onderzoek ondersteunt geen schatting per trainingssoort [Waarschijnlijk, `docs/onderzoek/Tussendoel hardloopwedstrijd.md`: verschil drempel tegen gepolariseerd niet significant].
- Backlog: valt onder het ontwerp Slaap en doeltijd deel B; geen punt voor deze zin.

**Gat C4. Doeltijd en testtijd: veilig, met één restant.** Ernst laag.
- Veilig: TARGET-TIME is altijd een voorstel (`adviceBlock.ts`), Liever niet houdt de doeltijd voor elke latere test, `gapMoments.ts` schrijft niets op het doel. Nergens verandert de app stil een doeltijd. Dat blijft zo.
- Restant: het voorstel komt per doeltijd één keer. Zet de eigenaar later zelf een andere doeltijd, dan gaat dezelfde vraag opnieuw. Dat is bedoeld, maar de eigenaar kan het lezen als zeuren. Geen wijziging; wel noemen in de uitleg van Liever niet ("komt pas terug als je doeltijd verandert", staat er al).
- Backlog: geen.

**Gat C5. Kracht tegen lopen.** Ernst hoog.
- Feiten: de planner koppelt geen krachtdagen aan het type doel (`weekFromRules.ts` kent het aantal krachtdagen, niets leest of de wedstrijd stuurt). Vier krachtdagen en drie loopjes blijft zo in de aanloop én in het blok. Het blok houdt wel 48 uur tussen zware beenkracht en een tempoloop of test (`swapLegsBeforeHardRuns`) en kort de beendag in vlak voor een test of wedstrijd. De vierde dag, Zonder benen A, staat op de lange loopdag (I-456).
- Wat de eigenaar ziet: elke week vier krachtdagen, drie loopjes, en hij heeft het gevoel dat hardlopen op de tweede plaats komt. Dat gevoel is geen misverstand van de app: er is geen regel die lopen laat voorgaan.
- Voorstel, in kleine stappen, alles als voorstel met Akkoord:
  1. Zichtbaar maken: in het blad van de weg één regel met de verhouding van deze week, in minuten: "Deze week: 140 minuten lopen, 220 minuten kracht." Alleen tonen, geen oordeel (getallen krijgen een korte uitleg).
  2. Bodem tot de wedstrijd (I-428, deel D van het ontwerp van 14 december): bij de start van de aanloop eenmalig voorstellen om lopen voor te laten gaan in een week die misloopt.
  3. Een tweede voorstel, alleen als de eigenaar daarom vraagt: een krachtopzet met drie dagen tot de wedstrijd (de vierde dag, Zonder benen A, vervalt). Dit verandert de planning van de eigenaar inhoudelijk, dus nooit stil, en alleen met uitleg: de lange loop en de zware beendag liggen dan nooit tegen elkaar.
- Backlog: I-428 (bodem) en I-456 (uitleg Zonder benen A). Stap 1 en 3 zijn nieuw.

### Fase D. De wedstrijdweek en de racedag

**Gat D1. Geen gat gevonden dat stil iets verkeerds doet.** Ernst laag.
- Afbouw (korte versies), niets zwaars twee dagen ervoor, de racedag zelf, Racedag-blad (`raceDay.ts`) en de gapzinnen zijn gebouwd en beoordelen de doeltijd niet. Een Top krijgt de hele wedstrijdweek als afbouw, een Voortop de korte afbouw van de soort. Dat verschil is voor de eigenaar niet zichtbaar; hij krijgt het label Top, dus wedstrijdweek.
- Voorstel: in de weg (stuk Afbouw) de datum noemen waarop de korte versies beginnen.
- Backlog: I-448.

### Fase E. Na de wedstrijd

**Gat E1. Zonder Afsluiten blijft het schema de aanloop herhalen.** Ernst middel.
- Na de racedag wacht het doel op Afsluiten (`goalClosingState.awaitsClosing`, één rij op Vandaag). Tot de eigenaar antwoordt, staat er geen nieuw doel en rolt het plan verder als zonder einddag: rustige loop, heuvels op zaterdag, lange loop, en geen test. De planner leest voor een wachtend doel de oude lijst (werkbriefje doelen), dus rustig-herstel komt pas na het antwoord.
- Wat de eigenaar ziet: de dag na de race een terugblik (`raceDay.ts`) en een rij Afsluiten. Niet gezien in de code: wat er in de weken tussen race en antwoord gepland staat. [Gok]
- Voorstel: laat de rij Afsluiten ook zeggen wat er gebeurt als je wacht: "Tot je antwoordt plan ik rustig door." En laat de weg (B1) na de wedstrijd eindigen met het stuk Herstel en één rij Afsluiten.
- Backlog: I-449 (rijen van een gearchiveerde tocht na de racedag) is gebouwd (`rollingEnd.ts`) en ruimt alleen rijen voorbij het einde op, in een voorstel. I-453 (tekst en test rond level 2) staat open.

**Gat E2. De uitslag voedt de volgende test niet vanzelf.** Ernst laag.
- Een wedstrijdlog is geen testloop. De uitslag komt in Racedag en Afsluiten, maar `countedTests` telt hem niet als test [Gok: niet nagelezen of een race-uitslag als tempo-bron wordt aangeboden]. Een eigenaar die na de race nieuwe tempo's wil, moet een testloop doen.
- Voorstel: in het blad Afsluiten, bij Fit blijven of Nieuw doel, één zin: "Je volgende tempo's komen uit een nieuwe testloop." Alleen tekst, tot een besluit over een race als test.
- Backlog: geen.

### Fase F. Instelbaar

CLAUDE.md zegt dat elke keuze die de app maakt instelbaar is. Voor dit doel:

Instelbaar nu: doeltijd voorstellen aan of uit (`proposeTargetTime`), groei voorzichtig of gemiddeld, het gat noemen op vaste momenten of nooit (`gapMoments`), rust voor een test (72 of 48 uur), het label van het doel, tests aan of uit via de testregels van Week.

Niet instelbaar: de lengte van het blok (acht weken), het aantal en de plek van de tests (20, 9, 4), het aantal loopjes waarbij twee stevige trainingen blijven (vier), welke training de sleutel is per blokweek, en straks de aanloop.

- Voorstel: bouw Aanloop naar een wedstrijd mee in I-450 (reeds ontworpen). Een instelling voor de lengte van het blok en de plek van de tests niet nu: dat vraagt een migratie en een nieuwe golden-test, en het gat is klein. Vraag aan de eigenaar (hieronder).
- Backlog: I-450 voor de eerste; de rest nieuw punt, lage voorrang.

## 3. Wat dit nalopen niet verandert

- De doeltijd blijft de doeltijd. Geen zin hierboven noemt hem haalbaar of onhaalbaar.
- Geen stille wijziging van planning of doel. Alles wat de planning inhoudelijk verandert is een voorstel met Akkoord.
- Het golden scenario C (alleen een 10 km, twee loopjes) beweegt niet: de aanloop komt daar niet (twee loopjes), de tekststappen raken de planner niet.
- Geen tweede percentage of meter voor de weg.

## 4. Wat ik zag aan het ontwerp van 14 december

- Deel A (Andere soort) is gebouwd en klopt met deze doorloop.
- Deel B (de weg) vraagt de aanpassing uit gat B1: lees de beslissing, niet alleen de rijen.
- Deel C (aanloop) is niet veranderd, maar moet direct na het aanmaken als voorstel komen (B2) en verwijzen naar Andere soort (B3).
- Deel D (bodem) is de enige rem op kracht tegen lopen, en bouwt pas na I-428 zelf. Gat C5 vraagt daarnaast een tonende regel die los van de bodem kan.

## 5. Bouwvolgorde in kleine stappen

Alles met de vaste controles, `kaart:vergelijk` en bij planner of opslag een Warden en Lookout. Per stap zelfstandig te bouwen en terug te draaien.

1. Tekst eerst (klein, alleen controles en een screenshot): gat A1, de ware uitleg bij het aanmaken van een wedstrijd zonder ladder. Plus de regel uit A2 met datums uit `raceBlocks`. Beantwoordt direct "wat zegt de app".
2. Aanloop met voorstel (I-450 stap 3, met voorrang): register, `applyRaceBlocks`, voorstel direct na het aanmaken, instelling Aanloop naar een wedstrijd, nieuw golden scenario (C met drie loopjes), pingpongtest. Dit is wat de eigenaar vroeg: zo snel mogelijk tempo, als voorstel.
3. De weg (I-448), op de gedeelde pure functie uit gat B1, met de regels uit C1, C2 en D1. Daarna zijn de regel uit A2 en het blad één bron.
4. Eerste testloop als voorstel (gat B4), alleen als er geen tellende test is of die te oud is.
5. Lopen en kracht: eerst de tonende regel (C5 stap 1), daarna I-428 inclusief deel D, daarna op verzoek de opzet met drie krachtdagen (C5 stap 3).
6. Na de race: de zin bij Afsluiten en de eindregel van de weg (E1, E2). I-453 mee.
7. Fasenamen (I-452) als besluit, niet als bijwerking. Voorstel: eerst alleen anders tonen in het jaaroverzicht (Aanloop, Wedstrijdblok, Afbouw) voor een plan zonder ladder; de planning zelf niet tellen vanaf de wedstrijd, want dat beweegt de golden scenario's A tot en met G.
8. De uitleg van de verwachte tijd (C3) en de instellingen voor blokduur en tests (F), laagste voorrang.

Voorgestelde nieuwe backlogpunten (de coördinator zet ze in de Inbox, ik raak `docs/backlog.md` niet aan):
- Punt A: de uitleg bij het aanmaken van een wedstrijd zonder ladder klopt niet (gat A1).
- Punt B: een eerste testloop als voorstel als er geen tellende test is (gat B4).
- Punt C: één zin dat tempo's de testtijd volgen en niet de doeltijd (gat C2), en één zin over de groei achter de i (C3).
- Punt D: de verhouding lopen en kracht tonen, en een krachtopzet met drie dagen tot de wedstrijd als voorstel (gat C5).
- Punt E: de rij Afsluiten zegt wat er gebeurt als je wacht (gat E1).

## 6. Vragen aan de eigenaar

1. Zaterdag zonder afdalen? Voor een vlakke 10 km is Heuvelsprints en afdalen buiten het blok niet nodig. Advies: laten staan tot jij het wisselt, en het aanbieden in het voorstel van de aanloop. Zonder antwoord blijft het zoals het is.
2. Wil je dat lopen voorgaat op kracht tot de wedstrijd? Advies: eerst alleen de verhouding tonen en de bodem (I-428) bouwen; drie krachtdagen tot de wedstrijd als apart voorstel dat jij kiest. Zonder antwoord bouwt de coördinator alleen het tonen.
3. Moet het voorstel voor de aanloop direct na het aanmaken van een wedstrijddoel komen, of pas als je erom vraagt? Advies: direct, met Liever niet. Zonder antwoord het advies.
4. Een testloop als voorstel als je geen tellende test hebt, en hoe oud mag die zijn? Advies: acht weken. Zonder antwoord geen voorstel.
5. Wil je de lengte van het wedstrijdblok en de plek van de tests kunnen instellen? Advies: nee, nu niet. Zonder antwoord blijft het vast.

## 7. Wat ik niet kon controleren

- Ik had in deze sessie geen shell: geen git, geen `npm`. Ik kon dus de tak `origin/claude/i457-onderzoek` met `docs/visie/Bevinding I-457.md` niet lezen en leun voor I-457 op de tekst in `docs/backlog.md`. Ik kon ook niet committen, pushen en `npm run kennisindex` of `kennisindex:vergelijk` draaien. De regel in `docs/kennisindex/bronnen.json` staat erin, maar de gegenereerde bestanden in `docs/kennisindex/` zijn niet opnieuw gemaakt.
- Niet gelezen: `docs/werkbriefjes/planning.md` en het hoofdstuk Wedstrijd van `docs/onderzoek/Tempo bij zone 2, stabiele stukken.md` zijn alleen aangeraakt. Het onderzoek over drempelwerk komt uit `Tussendoel hardloopwedstrijd.md` en `Opbouw hardlopen.md`.
- Niets nagespeeld met echte data. De tijdlijn in deel 1 is uit de code afgeleid, niet uit een draaiende app.
- Niet nagelezen: de regel LEG-SPACING in `weekValidator.ts` voor heuvels buiten het blok, of een race-uitslag als tempo-bron meetelt, en de leeftijd van een tellende test.
- Niet gebouwd of gewijzigd: `src/`.

## Bronnen in de repo

`src/engine/raceBlock.ts`, `goalLabels.ts`, `goalDraft.ts`, `mainGoal.ts`, `direction.ts`, `programLayout.ts`, `keySession.ts`, `extraRun.ts`, `gapMoments.ts`, `racePaces.ts`, `rollingEnd.ts`, `adviceBlock.ts`, `src/data/goalGrowth.ts`, `src/storage/databaseHorizon.ts`, `src/state/horizonActions.ts`, `docs/visie/Ontwerp Weg naar een wedstrijd met doeltijd 2026-12-14.md`, `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md`, `docs/onderzoek/Opbouw hardlopen.md`, `docs/onderzoek/Tussendoel hardloopwedstrijd.md`, `docs/werkbriefjes/doelen.md`, `docs/werkbriefjes/lopen-en-tests.md`, `docs/backlog.md` (I-428, I-448, I-449, I-450, I-451, I-452, I-453, I-456, I-457).
