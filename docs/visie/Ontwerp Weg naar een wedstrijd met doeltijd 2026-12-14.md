# Ontwerp Weg naar een wedstrijd met doeltijd

Datum: 14 december 2026. Opdracht van de eigenaar, met voorrang, via de coördinator. Alleen ontwerp: geen code, niets gebouwd. Backlog: I-450 (drempelwerk in de weken voor het wedstrijdblok), I-451 (zelf een training van soort veranderen), I-448 (de weg naar de wedstrijd tonen), I-428 (bodem, aanvulling: lopen voorop tot de wedstrijd). I-449 (rijen van een gearchiveerde tocht na de racedag) wordt al gebouwd en valt hierbuiten.

De voorbeelden zijn nagemaakt: een loper met een testloop van 27:30 op de 5 km, een 10 km met doeltijd 47:00 over dertien weken, drie loopjes en drie keer kracht per week.

## Het onaangename eerst

- Een doeltijd die ver boven de testtijd ligt haalt geen schema binnen. Het bestaande onderzoek in de repo zegt enkele procenten per blok (`docs/onderzoek/Tussendoel hardloopwedstrijd.md`). Dit ontwerp maakt de weg gerichter en zichtbaar; het maakt de doeltijd niet haalbaar. De doeltijd blijft zoals de eigenaar hem koos.
- De grootste winst zit in elke week drie keer lopen, niet in de soort training. Het ontwerp zegt dat ook in de app, in één regel, en biedt geen drempelwerk aan wie twee keer per week loopt.
- Het wedstrijdblok is geschreven voor een race als tussendoel binnen een plan naar een tocht (de eerste regels van `src/engine/raceBlock.ts`). Voor een race die zelf het plan stuurt is het nooit apart ontworpen. Daar komen de klachten vandaan.

## 1. Wat de eigenaar ervaart en wat de code nu doet

Wat hij ervaart: het tochtdoel is weg, alleen de wedstrijd staat er nog, en de komende weken ziet hij rustige lopen en heuvels. Hij weet niet wanneer het tempowerk komt, kan de zaterdag niet zelf omzetten en vertrouwt het schema daardoor niet.

Wat de code doet [Zeker, gelezen in `src/engine/raceBlock.ts`]:

- Het blok is acht weken (`RACE_BLOCK_WEEKS`). Testlopen staan twintig, negen en vier weken voor de wedstrijd (`TEST_WEEKS_BEFORE_RACE`).
- In het blok wordt de rustige loop een tempoloop en de zaterdag lange intervallen. Met minder dan vier loopjes per week blijft er één stevige training per week over, welke bepaalt `KEY_BY_BLOCK_WEEK`; de andere wordt een rustige loop of een duurloop met versnellingen (`TWO_QUALITY_MIN_RUNS`, besluit van de eigenaar, `docs/visie/Trainingswetenschap.md` knelpunt 9 en idee 11).
- Buiten het blok: "Outside a block a tempo run goes back to an easy run". Een tempoloop die het systeem buiten het blok aantreft, zet de ronde dus terug. De zaterdag wisselt buiten het blok tussen Heuvelintervallen en Heuvelsprints en afdalen, bedoeld als afdaalprikkel voor de berg.
- De tempo's komen uit de testloop (`src/engine/racePaces.ts`, VDOT), niet uit de doeltijd. Een ambitieuze doeltijd maakt de trainingen dus niet te snel.
- Een geplande training van soort veranderen kan niet. Ruilen in `src/components/SessionActionSheet.tsx` wisselt twee geplande trainingen van dag.
- De weg naar de wedstrijd staat nergens. De kaart Klaar voor je doel toont meters en één Sleuteltraining; in de weken voor het blok is dat de heuveltraining.

Wat ik niet heb nagelezen [Gok]: langs welke regel de heuvels op zaterdag blijven staan bij een plan met alleen een loopdoel. In de back-up van de eigenaar staan ze er; golden scenario C (twee loopjes) heeft ze niet.

## 2. Wat onderzoek en bestaande besluiten zeggen

- Drempelwerk helpt, bescheiden [Waarschijnlijk, uit de repo]: ongeveer 3,5 procent op de 10 km in tien weken bij recreanten, 5 procent voor een gepolariseerd programma, verschil niet significant (`docs/onderzoek/Tussendoel hardloopwedstrijd.md`, Muñoz e.a. 2014, bewijs zwak tot matig). Afwisselen van drempel en korter, harder werk is dus verdedigbaar; alleen drempel ook.
- Dosis [Waarschijnlijk, expert]: drempelwerk per sessie rond 10 procent van het weekvolume, in blokken met ongeveer 5 op 1 werk tegenover rust. Het bestaande sjabloon doet blokken van 7 minuten met anderhalve minuut rustig, 2, 2, 3 en 2 blokken over de golf.
- Eén stevige training bij drie loopjes [Zeker, besluit van de eigenaar]: een tweede harde sessie levert minder op dan een extra rustige loop. Dit ontwerp houdt die regel overal aan.
- Eerst vragen, dan plannen; nooit stil (CLAUDE.md, werkbriefje planning). Een jouw eigen keuze op een training telt als de stevige training van de week en er komt niets bij (`raceBlock.ts`, regel "A session that is yours").
- Geen tweede percentage of "x van y" voor voortgang naar een doel (werkbriefje doelen). De weg is daarom tekst met datums, geen meter.
- De doeltijd wordt niet beoordeeld (werkbriefje doelen; `docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md` deel B regelt de verwachte tijd). Dit ontwerp voegt daar niets aan toe.
- De bodem (I-428) is ontworpen in `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md` punt 2: aantal keer kracht en of de lange training blijft.

## 3. Het ontwerp

Vier delen. Elk deel staat op zichzelf en kan los gebouwd worden.

### Deel A. Zelf een training van soort veranderen (I-451)

Het idee: wat je zelf verplaatst is van jou, en wat je zelf van soort verandert ook.

- Een rij Andere soort in het actieblad van een open looptraining, onder Andere keuzes, naast Verplaatsen en Ruilen.
- De keuzes komen uit één pure functie, `src/engine/kindChoice.ts#kindChoices`: sjablonen van dezelfde sport, in twee groepen. Rustig: Rustige duurloop, Herstelloop, Duurloop met versnellingen. Stevig: Tempoloop, Intervallen, Heuvelintervallen, Fartlek, Progressieve duurloop. Elke rij heeft één regel uitleg uit de bestaande trainingsgids.
- Niet te veranderen: een testloop, een wedstrijd, de ijktocht, de lange training, een training met een log, een krachttraining (Forge heeft Ruilen per oefening).
- Kiezen past meteen toe als niets botst. De rij krijgt jouw slot (`lock` door de gebruiker), zodat de ronde, het wedstrijdblok en het weekvoorschrift hem laten staan. Het oude sjabloon blijft bewaard in een nieuw, optioneel veld `kindFrom` op de geplande training, voor de rij Terug naar het plan.
- Botst de keuze, dan volgt de vraag in het patroon van `RescheduleDialog.tsx`: één droge zin met de reden, Liever niet als hoofdknop, Toch doen als tweede. Botsingen komen uit de bestaande regels, nooit een eigen toets: twee stevige dagen achter elkaar, 48 uur na zware beenkracht, de dagen voor een test of wedstrijd (`adviceShared.ts#raceWeekGuard`), ziek, rustige instap, zonder sportschool waar dat telt (`dayRules`).
- Een stevige training die je zelf koos is de stevige training van die week; het systeem zet er geen tweede naast (bestaande regel).
- Week toont de rij met de bestaande markering voor een eigen keuze.

Opslag: `kindFrom` is nieuw op `PlannedSession`. Dat vraagt een leesbare migratiestap in `src/storage/migrations.ts` die het veld alleen valideert om te tonen. Oude back-ups blijven importeerbaar.

### Deel B. De weg naar de wedstrijd tonen (I-448)

Het idee: de app weet wanneer het tempowerk komt, dus hij zegt het.

- Eén leesmodel, `src/engine/raceRoad.ts#raceRoad`, puur. Het leest de geplande trainingen van vandaag tot en met het herstel na de wedstrijd en rijgt ze tot stukken: Aanloop, Testloop, Tempo, Intervallen, Afbouw, Wedstrijd, Herstel. Het rekent niets opnieuw uit: een stuk is wat er gepland staat. Verandert het plan, dan verandert de weg mee.
- Per stuk: de naam, van wanneer tot wanneer, en één regel over de stevige training van de week. Het stuk van vandaag krijgt Je bent hier.
- Eén rij op de kaart van het wedstrijddoel op de Ascend-tab: "Weg naar je wedstrijd" met als regel het droge feit, bijvoorbeeld "Nu aanloop. Tempo vanaf ma 8 februari." Een tik opent het blad met de stukken (`useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`).
- Onderaan het blad, alleen als het waar is: "Met twee loopjes per week levert een derde rustige loop meer op dan tempo."
- Geen meter, geen percentage, geen telling van gedaan tegen gepland. De verwachte tijd staat al op de kaart en in het blad van de doeltijd; het blad verwijst ernaar met één rij.
- De rij Sleuteltraining blijft uit `keySession.ts` komen. Of hij in de aanloop de stevige training moet noemen in plaats van de lange, is een vraag voor Pathfinder en hoort niet stil mee te veranderen.

Geen opslag, geen migratie.

### Deel C. Drempelwerk in de aanloop (I-450)

Het idee: is de wedstrijd met doeltijd het doel dat je plan stuurt, dan hoort de stevige training in de weken voor het blok ook bij die wedstrijd. Als voorstel, nooit vanzelf.

Wanneer het voorstel komt:

- Het hoofddoel dat stuurt is een hardloopwedstrijd met een doeltijd (`mainGoal`, `goalLabels.ts#isRaceGoal`, na `wishGoal.ts#steeringGoals`). Is een tocht het hoofddoel en de race het tussendoel, dan komt het niet: de aanloop is dan van de tocht.
- Er liggen minstens twee weken tussen vandaag en de start van het blok.
- De week heeft een stevige loopplek buiten de lange training, en er staan minstens drie loopjes per week. Met twee loopjes komt het voorstel niet; de regel in deel B zegt waarom.
- Aanleidingen: het doel wordt gemaakt of gewijzigd, of een ander doel valt weg waardoor de race het stuur krijgt. Eén id per doel en aanleiding (`aanloop:<doel-id>`), zodat Liever niet niet de dag erna terugkomt.

Wat het voorstel doet, per golf van vier weken tot het blok begint:

- Week 1 en 2: de stevige plek wordt een Tempoloop met korte drempelblokken (het bestaande sjabloon, 2 en 3 blokken van 7 minuten).
- Week 3: de stevige plek blijft Heuvelintervallen. Korter en harder werk naast drempel is verdedigbaar en houdt de benen sterk.
- Week 4, de lichte week: Duurloop met versnellingen.
- De rustige loop en de lange duurloop blijven wat ze zijn. Eén stevige training per week.
- De testlopen en het blok zelf veranderen niet.

Voorbeeld van de zin in het voorstel: "Tot je wedstrijdblok op ma 8 februari: twee weken drempel, een week heuvels, een lichte week. Je rustige en je lange loop blijven."

Hoe het wordt vastgelegd:

- Een register in de instellingen, `raceLeadIn` (doel-id, vanaf welke maandag, de keuze), geschreven bij Akkoord via het bestaande pad voor een horizonvoorstel. Zo'n register bestaat al voor de rustige instap en de terugkeer na een pauze (`calmStart`, `reentryWeeks`; `planningSync.ts#setPlanningRegisters`).
- `applyRaceBlocks` leest het register. Dat is nodig: zonder register zet dezelfde functie een tempoloop buiten het blok terug naar een rustige loop, en zouden voorstel en ronde elkaar bij elke opening tegenwerken.
- Ongedaan maken haalt het register weg; de ronde zet de weken terug. Verandert of vervalt het doel, dan vervalt het register met het doel.
- Het register hoort in `horizonKey`, anders blijft een Akkoord liggen tot de volgende wijziging.
- Migratie: een opschoonstap zoals `migrateCalmStart` (een register voor een doel dat niet meer bestaat valt weg bij het lezen, niet in de opslag).

Instelbaar: Aanloop naar een wedstrijd, in Planning. Keuzes: Drempel en heuvels (het advies bij een wedstrijd met doeltijd als hoofddoel), Zoals het plan. Eén zin uitleg: "In de weken voor je wedstrijdblok wisselt je stevige training tussen drempel en heuvels." Wisselen gaat via een voorstel.

Wat blijft gelden: 48 uur na zware beenkracht (de bestaande ruil van de beendag staat als regel in het voorstel), de rustige instap (twee weken niets hards), ziek en vakantie (`dayRules#mayPropose`), een training met jouw slot blijft staan en telt als de stevige training.

### Deel D. De bodem tot de wedstrijd (I-428, aanvulling)

Het ontwerp van de bodem kent kracht en de lange training. Voor iemand die naar een wedstrijd traint ontbreekt de keuze om lopen te laten voorgaan.

- De instelling Je bodem krijgt een derde deel: hoeveel loopjes naast de lange training blijven staan (0 tot 2). Standaard 0, zoals het ontwerp nu is.
- Bij de start van de aanloop of van het blok mag ASCEND één keer voorstellen: "Tot je wedstrijd lopen voorop in een week die misloopt: de lange loop, één loopje en één keer kracht." Met Akkoord geldt die bodem tot en met de racedag (`until`); daarna geldt weer je eigen bodem. Liever niet laat je eigen bodem staan en vraagt niet opnieuw.
- De stevige training van de week is het loopje dat blijft als er één blijft. Reden: het vasthouden van intensiteit weegt bij duurvermogen zwaarder dan frequentie [Gok, zo staat het ook als aanname in het ontwerp van de bodem].
- Alles wat de bodem nooit laat vervallen blijft zo (test, wedstrijd, afbouw, jouw slot).

Dit deel bouwt pas als de bodem zelf er is.

## 4. Risico's en wat nooit mag

- Nooit de doeltijd beoordelen of het doel wijzigen. Geen zin in dit ontwerp noemt de doeltijd haalbaar of onhaalbaar.
- Nooit een tweede stevige training bij drie loopjes, ook niet via Andere soort plus een voorstel: de eigen keuze telt.
- Nooit een bergtocht, wandeldag of rugzakladder zonder doel dat erom vraagt; deel C zet alleen looptrainingen om.
- Nooit stil: de aanloop en de bodem zijn voorstellen met Akkoord. Andere soort is een eigen handeling van de gebruiker, zoals Verplaatsen, met een vraag zodra het botst.
- Pingpong: elk deel dat rijen zet moet twee keer `planPass` en drie openingen achter elkaar overleven zonder verschil (`src/storage/openingPingpong.test.ts` als voorbeeld). Het register van deel C is er om die reden.
- Een voorstel dat een beendag ruilt om 48 uur te houden, toetst ook tegen wat al gelogd is (valkuil in het werkbriefje planning).
- De weg (deel B) mag nooit een eigen berekening naast het plan krijgen. Hij leest de rijen; een test bewaakt dat een verplaatste training de weg meeverandert.
- Risico in de inhoud: drempelwerk naast zware beenkracht en een lange loop vraagt herstel. Wie kort slaapt of een week mist, heeft meer aan de bodem dan aan de aanloop. Daarom is de aanloop een voorstel en geen standaard gedrag.

## 5. Welke golden scenario's dit raakt

`src/storage/planGolden.test.ts`, zeven scenario's.

- A (tocht als hoofddoel, 10 km als tussendoel): beweegt niet. De race stuurt niet, dus geen voorstel en geen register.
- B (fit zonder doel): beweegt niet. Geen race.
- C (alleen een 10 km, vier dagen): beweegt niet, om twee redenen. Er is geen Akkoord in het scenario, dus geen register, en `applyRaceBlocks` zonder register doet wat het deed. En het voorstel zou niet eens komen: C heeft twee loopjes per week en geen stevige plek buiten het blok.
- D en E (alle doelen gearchiveerd, neutrale golven): bewegen niet. Geen race.
- F (C afgesloten met Fit blijven) en G (A afgesloten met Niets plannen): bewegen niet. Na het afsluiten is er geen wedstrijddoel dat stuurt.
- Deel A en B raken de planningsronde niet: A schrijft alleen een rij met jouw slot op verzoek, B leest alleen.
- Nieuw, als eigen test en niet als wijziging van C: "als C met drie loopjes, een stevige zaterdag en Akkoord op de aanloop", vastgelegd als nieuw scenario, met Ongedaan maken dat precies C met drie loopjes teruggeeft.

## 6. Bouwvolgorde

Stap 1. Deel A, Andere soort. Lost op wat de eigenaar deze week tegenhoudt. Bestanden: `engine/kindChoice.ts` met test, de rij in `SessionActionSheet.tsx`, het veld `kindFrom` met migratie, de markering in Week. Poort: Warden (opgeslagen vorm, raakt wat de planner laat staan) en Lookout. Pathfinder vooraf voor de plek van de rij.

Stap 2. Deel B, de weg. Bestanden: `engine/raceRoad.ts` met test, de rij op de doelkaart, het blad. Poort: Lookout; Pathfinder vooraf, want het is een nieuw blad en raakt de rij Sleuteltraining. Geen Warden nodig zolang niets wordt opgeslagen en de planner niets leest.

Stap 3. Deel C, de aanloop. Bestanden: het register en de migratie, `raceBlock.ts#applyRaceBlocks`, het voorstel in `adviceCompute.ts` met id per aanleiding, de instelling in `settingsDefs/planning.ts` met waarde en groepspagina, `horizonKey`, het nieuwe golden scenario, de pingpongtest. Poort: Warden en Lookout. Dit is het deel met het grootste risico; niet samen met stap 1 in één bundel.

Stap 4. Deel D, de bodem tot de wedstrijd, na de bouw van I-428 zelf. Poort: Warden en Lookout.

Na elke stap de vaste controles plus `kaart:vergelijk`; stap 2 en 3 wijzigen een scherm uit de tekstkaart.

## 7. Wat de eigenaar nog moet beslissen

1. De aanloop: twee weken drempel, één week heuvels, één lichte week (advies), of alleen drempel, of laten zoals het is. Zonder antwoord bouwt de coördinator het advies, als voorstel dat je kunt weigeren.
2. Andere soort: meteen toepassen als niets botst (advies, zoals Verplaatsen), of altijd eerst een blad met Akkoord. Zonder antwoord het advies.
3. De weg: alleen als rij op de doelkaart op Ascend (advies), of ook een regel in Week. Zonder antwoord alleen Ascend; Pathfinder kijkt mee.
4. De bodem tot de wedstrijd: de lange loop, één loopje en één keer kracht (advies), of je eigen bodem houden. Dit komt als voorstel in de app zelf; hier hoeft nu geen antwoord op.
5. Ook voor een wedstrijd zonder doeltijd: eerst alleen met doeltijd (advies), later verbreden als het bevalt.

## 8. Wat ik niet kon controleren

- Waarom de heuvels blijven staan bij een plan met alleen een loopdoel; ik zag het in een back-up, niet in de code.
- Of `applyRaceBlocks` en het weekvoorschrift een rij met jouw slot in elke tak laten staan. Deel A leunt daarop; de bouwer toetst het met de ronde twee keer achter elkaar.
- De precieze grens tussen deel B en moment 4 uit het ontwerp Slaap en doeltijd (het tempoplan vanaf het blok). Het blad van de weg verwijst ernaar en herhaalt het niet.
- Het onderzoek heb ik uit de repo overgenomen, niet opnieuw nagezocht.

## Bronnen in de repo

`src/engine/raceBlock.ts`, `src/engine/racePaces.ts`, `src/components/SessionActionSheet.tsx`, `src/storage/planGolden.test.ts`, `docs/onderzoek/Tussendoel hardloopwedstrijd.md`, `docs/visie/Trainingswetenschap.md` (knelpunt 9, idee 11), `docs/visie/Ontwerp Planning wens bodem en rustdag 2026-12-14.md`, `docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md`, `docs/werkbriefjes/planning.md`, `docs/werkbriefjes/doelen.md`.
