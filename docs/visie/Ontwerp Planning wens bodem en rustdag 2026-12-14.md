# Ontwerp Planning wens bodem en rustdag

Ontwerpronde van 14 december 2026, op verzoek van de eigenaar ("denk ze goed uit en zorg dat het logisch is en past bij onderzoek"). Geen code, niets in `src/` aangeraakt. Gelezen op tak `claude/ontwerp-planning-wens-bodem-rust`, gelijk aan origin/main op commit 956c7cc1382a09779ec9d84b91ba59040885df08.

Drie punten, in de woorden van de eigenaar:

- I-427: een doel als wens zonder datum stuurt de planning pas zodra het echt gepland is.
- I-428: een bodem voor een week die misloopt: de eigenaar kiest vooraf welke trainingen dan blijven staan, de rest vervalt zonder dat de week als gemist telt.
- I-434: rustdag uit het eigen gedrag, met voor de training die op de nieuwe rustdag stond een vaste plek in hetzelfde voorstel.

Eerlijk vooraf, wat ik niet kon:

- De punten I-427, I-428 en I-434 staan nog niet in `docs/backlog.md` (daar is I-425 de hoogste code). De opdracht van de coördinator is mijn enige bron. De punten I-426, I-429, I-430 en I-431 (Forge en krachtblok) staan er ook niet in, dus het stuk over conflicten hieronder is afgeleid uit bestanden, niet uit hun ontwerpen.
- Niets nagespeeld, geen back-up gebruikt, geen test of tekstkaart gedraaid. Elke uitspraak over wat de code nu doet komt uit gelezen code. Waar ik het alleen uit een besluit weet, staat dat erbij.
- Niet gelezen, wel genoemd: `docs/beslissingen/2026-10-22-tochten-als-doel.md`, de code van `fullWeek.ts`, `extraRun.ts` en `reentry.ts` (alleen hun besluiten en werkbriefje), en de bronstudies zelf. Onderzoek buiten de repo heb ik niet gezocht.
- Bewijslabels volgen de repo: [Zeker] is gelezen in code of besluit, [Waarschijnlijk] is een sterke afleiding of een bron in de repo die ik niet zelf heb nagelezen, [Gok] is een eigen aanname.

## Kern in vier regels

1. Een wens (een doel zonder datum, behalve Fit blijven en Sterker worden) krijgt één definitie en stuurt de planning niet meer. Het plan loopt dan als zonder doel, met de bestaande weg naar golven alleen met Akkoord. Pas met een datum telt het plan terug.
2. De bodem is een voorstel met Akkoord dat de trainingen buiten je bodem laat vervallen, met dezelfde afleiding als "door het plan weggehaald" (`engine/weekLogs.ts#leftOutOfCount`). Geen nieuw opslagveld voor de week zelf, geen herschreven historie, wel een nieuwe instelling met jouw bodem.
3. De rustdag-uit-gedrag is een advies dat alleen komt als acht weken logs er duidelijk om vragen, en het gaat altijd door het bestaande rustdagvoorstel (`engine/restDayProposal.ts`), met de verplaatste training genoemd in de eerste zin.
4. Bouwvolgorde: I-427, dan I-434, dan I-428. De derde raakt de krachtplanning het meest.

---

## Punt 1. I-427 Een wens stuurt de planning niet

### 1. Wat de eigenaar nu ervaart en wat de code nu doet

Wat de eigenaar zegt: een tocht die nog een wens is, stuurt het hele programma: de fases, de zondag, de heuvels.

Wat een wens is in de code [Zeker]: een `TrainingGoal` met `status: 'paused'` en zonder `targetDate`. Het type dwingt een datum af voor een actief doel (`models/goals.ts`, de unie onderaan `TrainingGoalBase`). Zo ontstaat een wens bij Datum later in het toevoegblad (`engine/goalDraft.ts`, regels 212 en 336), bij Doel zonder datum in Doel aanpassen (`state/horizonActions.ts`, trigger `goal_paused`), bij een start zonder datum (`engine/firstPlan.ts#raceGoal`) en bij een teruggehaald doel (`state/goalActions.ts#unarchiveGoal`). `engine/goalRoute.ts#goalTiming` noemt het `undated`.

Wat zo'n doel nu stuurt [Zeker, gelezen]:

- `engine/mountainMuscles.ts#plansHikes` leest `mainGoal(..., 'activeFirst')` en anders elk doel met status actief of gepauzeerd. Een gepauzeerd tochtdoel zet `hikeGoal` aan. De opmerking in de functie zegt het zelf: "Het hoofddoel beslist, ook als het nog geen datum heeft". Daardoor gaat `programLayout.ts#activeSwaps` aan: de lange duurloop op zondag wordt een Bergtocht in de fases Bergcapaciteit, Expeditieklaar en Afbouw, en de heuvelintervallen van zaterdag worden de Wandeldag (`tpl_hike_day_one`) in Expeditieklaar (`PATTERN_SWAPS`).
- `engine/direction.ts#activeDirection` leest elke lijst met een doel als `{ kind: 'goal' }`, ook zonder datum, behalve als alle doelen van de soort Fit blijven of Sterker worden zijn. Dan is `planDirection` niet vrij (`free: false`): geen golven, geen richting, geen weekbudget, en de kaart Je week verschijnt niet op de Ascend-tab.
- `engine/programLayout.ts#layoutPhases`: zonder einddatum en zonder `free` komt `layoutPhasesWithoutGoal`: de vaste blokken Basisfase, Opbouw, Bergcapaciteit, Expeditieklaar en daarna Onderhoud. De opmerking boven `layoutPhases` zegt het bewust: "Met een doel zonder datum blijven de oude blokken staan, zodat een plan met een doel niet verandert."
- Twee kleinere lezers tellen een gepauzeerd doel mee: `engine/blockGoalClosed.ts` (regel 27) en `engine/programLayout.ts#closingEndDay`.

Wat al goed gaat [Zeker]: de fase-aftelling (`programAnchorDate`, `planLayoutDay`) leest alleen een actief doel, `hasMountainGoal` (bergspieren, afdaalklok) alleen een actief doel, en `engine/journeyAccess.ts` sluit een gepauzeerd doel al uit. Het gedrag is dus niet overal gelijk: dezelfde wens stuurt in de ene functie niets en in de andere de zondag.

Het woord "fases" van de eigenaar [Waarschijnlijk]: een wens telt de fases niet terug, want er is geen datum. Wat hij ziet zijn de vaste kalenderblokken van het oude standaardprogramma, met de bergtocht en de wandeldag erin. Dat is wat hij voelt als "de wens stuurt".

### 2. Wat onderzoek en bestaande besluiten zeggen

- `docs/beslissingen/2026-10-31-richting-en-weekbudget.md` [Zeker, besluit]: "Een doel met een datum is 'Naar een doel' en gaat altijd voor", en "Er komt geen bergtocht, wandeldag of rugzakladder in een plan zonder doel". De wens past in geen van beide: hij heeft geen datum en is geen plan met een doel.
- `docs/visie/Zonder doel.md` regel 9 [Zeker]: "De eerste vier (richtingen) kennen geen datum. Naar een doel is wat er al is." Regel 215: Fit blijven en Sterker worden bestaan als doel zonder datum en zijn zelf de richting. Dat zijn geen wensen: ze sturen via de richting en moeten dat blijven doen.
- `docs/visie/Ascend-tab als doelen.md` regel 53 [Zeker]: een doel zonder datum toont "Doorlopend" in plaats van weken. De tab kent het dus al als iets zonder aftelling.
- De opmerking in `plansHikes` en `activeDirection` dat het hoofddoel ook zonder datum beslist, komt uit I-244 en `docs/beslissingen/2026-12-01-loopdoel-geen-bergtocht.md` [Zeker in code, besluit zelf niet herlezen]. Het doel was dat een plan met een doel niet verandert als de datum wegvalt. Dat is een afwijking van dit ontwerp, zie 3.
- Waarom een datum nodig is [Waarschijnlijk]: elke fase van het programma is aftelling vanaf een dag (`layoutPhasesForGoal`, afbouw per soort in `docs/onderzoek/Doelsoorten duur.md`). Zonder dag is Bergcapaciteit of Expeditieklaar geen opbouw naar iets, maar een kalender zonder reden. Een studie daarvoor heb ik niet gezocht en is ook niet nodig: het is een ontwerpregel, geen sportwetenschap.
- "Het doel blijft het doel" (CLAUDE.md) [Zeker]: een doel verandert alleen als de eigenaar het vraagt. Een wens die geen planning stuurt verandert het doel niet: het blijft in de lijst, met zijn naam en zijn Klaar voor je doel-tekst.

### 3. Het ontwerp

Wat verandert:

- Eén definitie, op één plek: `src/engine/wishGoal.ts#isWish(goal)`: status `paused`, geen `targetDate`, en de soort is niet Fit blijven of Sterker worden. Eén functie `steeringGoals(goals, settings)` geeft de doelen die de planning mogen sturen: actief, of een richtingsdoel. Een scan-test in de lijn van `dayRulesScan.test.ts` zorgt dat geen engine-bestand zelf op `status === 'paused'` toetst om te sturen.
- `plansHikes`, `activeDirection`, `closingEndDay` en `blockGoalClosed` lezen `steeringGoals`. Een lijst met alleen wensen is dan "zonder doel": de richting geldt (het advies Fit blijven of wat je koos), `planDirection` mag vrij zijn, en de Ascend-tab toont Je week en Je richting naast de wens.
- De Ascend-tab laat de wens in de lijst staan. Onder de naam: "Nog geen datum. Je planning volgt hem pas met een datum." (`components/ascend/goalText.ts`).
- Zodra je een datum zet gaat het zoals nu: een voorstel met Akkoord (`planGoalChange`, trigger `goal_changed`), met de fases teruggeteld vanaf de dag en, bij een berg- of tochtdoel, de zondag als bergtocht. Dat is het moment dat het "echt gepland" is. Zet je de datum weg, dan geldt het omgekeerde, zoals nu al met `goal_paused`.

Wat blijft:

- Elk doel met een datum, het hele pad van het hoofddoel, de afbouw, de race en de afsluiting. Golden A en C hebben een datum en bewegen niet [Waarschijnlijk: golden A zet het seeddoel zelf op `active` met datum, C bouwt het doel met `goalDate`, beide gelezen in `storage/planGolden.test.ts`; draaien moet het bewijzen]. Golden B, D en E hebben geen gepauzeerd doel zonder soort [Waarschijnlijk, zelfde bron].
- Bergspieren, afdaalklok en `journeyAccess`: die lazen al alleen actieve doelen.
- Een bestaand plan van iemand met een wens verandert niet stil. `engine/noGoalWaves.ts#wavesHeld` houdt een plan dat nog niet in golven loopt vast tot Akkoord, en het advies `noGoalWavesAdvice` biedt de golven aan. Dat is dezelfde weg als bij elk plan zonder doel. De regels van dat voorstel (`noGoalWavesLines`) krijgen één zin erbij als er een wens is: "Je tocht zonder datum stuurt je planning niet meer. Met een datum telt het plan terug."

Instelbaar [advies als standaard, één zin uitleg]:

- Instelling Doel zonder datum, in Doel en tochten, groep Planning (`engine/settingsDefs/planning.ts`, waarde in `engine/settingsSummary.ts`, groepspagina in `components/settings/groups/`). Keuzes: Wacht op een datum (advies, standaard) en Stuurt je plan al (het oude gedrag). Uitleg: "Een doel zonder datum telt je plan pas terug als er een datum is." Opslag: een optioneel veld in `AppSettings` met een defensieve leesstap in `storage/migrations.ts` (zoals `migrateDirection`); een oude back-up zonder het veld importeert zoals eerst en het schemanummer blijft staan, naar het voorbeeld in `docs/beslissingen/2026-10-27-zonder-doel-stap-1.md`.

Afwijkingen van bestaande besluiten, uitdrukkelijk genoemd:

- Het hoofddoel met ladder zonder datum beslist niet meer (de opmerking in `plansHikes` en `activeDirection`). Wie het GR5-doel zonder datum zet, krijgt het voorstel met golven dat `goal_paused` al toont, met Akkoord. Dit spreekt I-244 tegen op één punt, en dat staat in het besluit bij dit ontwerp.
- `closingEndDay`: een wens houdt het plan na een afsluiting niet meer open. Dat is een gevolg dat de eigenaar misschien niet verwacht; het staat onder Beslissen.

Apptekst (Nederlands, je/jij, droog feit eerst, geen gedachtestreepjes):

- Lijst: "Nog geen datum. Je planning volgt hem pas met een datum."
- Voorstel bij Datum later in het toevoegblad: "Zonder datum verandert je planning niet."
- Extra regel in het golvenvoorstel: "Je tocht zonder datum stuurt je planning niet meer. Met een datum telt het plan terug."
- Instelling Doel zonder datum, uitleg: "Een doel zonder datum telt je plan pas terug als er een datum is."

### 4. Risico's en wat nooit mag

- Nooit een plan stil laten omslaan: de wens van een bestaande gebruiker vraagt Akkoord via `wavesHeld`. Toets met drie openingen achter elkaar (`storage/openingPingpong.test.ts`): de wissel mag niet per opening schuiven.
- Golden A en C bewegen niet. Draai `storage/planGolden.test.ts` zonder snapshotwijziging. Beweegt er iets, dan ligt de oorzaak bij een gepauzeerd doel dat toch stuurde, en dan eerst begrijpen, niet de snapshot bijwerken.
- Fit blijven en Sterker worden zijn geen wens. Een scan-test op de soort voorkomt dat `isWish` ze meeneemt.
- Een oud gepauzeerd marathondoel zonder soort (`goalMigration.ts`, de plaats van het marathondoel zonder datum) is nu een stille bergplanner: `plansHikes` leest "een doel zonder soort is de oude tocht". Na dit ontwerp is het een wens en stuurt niets. Dat is bedoeld, maar toets het.
- Opslag: één optioneel instellingsveld, dus een migratiestap voor de leesstap, geen schemanummer omhoog.
- Veel bestaande tests gebruiken `status: 'paused'` (onder andere `goalList`, `goalClosing`, `programLayout`, `descentClock`, `journeyAccess`, `gr5Profile`). Een deel verwacht het oude gedrag. Per test beslissen: wensgedrag of een datum erbij.

### 5. Bouwstappen

1. `engine/wishGoal.ts` met `isWish` en `steeringGoals`, plus tests (soort Fit blijven en Sterker worden eruit, een doel met datum erin). Geen gedrag verandert nog.
2. `plansHikes`, `activeDirection`, `closingEndDay` en `blockGoalClosed` lezen `steeringGoals`; instelling en leesstap; tests: een wens alleen geeft zonder-doel-gedrag, een wens naast een actief doel verandert niets, een wens met datum zetten geeft het voorstel.
3. Tekst: de lijstregel, de golvenregel, de instelling met uitleg; app-kaart bijwerken en `npm run kaart:vergelijk`.
4. Poort: engine en planner, dus Warden en Lookout. Lookout: de Ascend-tab met alleen een wens, op 360, 390 en 412 px.

Bestanden: `engine/wishGoal.ts` (nieuw), `engine/mountainMuscles.ts`, `engine/direction.ts`, `engine/programLayout.ts` (alleen `closingEndDay`), `engine/blockGoalClosed.ts`, `engine/noGoalWaves.ts` (één regel), `engine/settingsDefs/planning.ts`, `engine/settingsSummary.ts`, `engine/settingsDiff.ts`, `components/settings/groups/PlanningGroup.tsx`, `components/ascend/goalText.ts`, `storage/migrations.ts`. Tests: nieuw `engine/wishGoal.test.ts`, `storage/wensZonderDatum.test.ts`, bestaande planningstests en `storage/planGolden.test.ts`.

Conflicten met Forge en krachtblok [afgeleid, Gok over hun inhoud]: `mountainMuscles.ts` en `engine/settingsDefs/planning.ts` worden ook door krachtwerk aangeraakt (bergspieren, krachtinstellingen). Een rebase op de laatste main vlak voor het bouwen is genoeg; er is geen overlap in functies, alleen in bestanden.

---

## Punt 2. I-428 Een bodem voor een week die misloopt

### 1. Wat de eigenaar nu ervaart en wat de code nu doet

De eigenaar zegt dat een week soms misloopt en dat hij dan twee keer kracht en de lange loop wil houden. De rest moet vervallen zonder dat de week als gemist telt.

Wat nu bestaat [Zeker]:

- Gemist is afgeleid, nooit een vlag: een geplande sessie voorbij zonder log, niet overgeslagen, niet in een pauze (`engine/sessionStatus.ts#isMissedSession`, `deriveSessionStatus`). Een pauze is ziek, vakantie, tocht, zonder sportschool voor wat de sportschool nodig heeft, de afbouw van een race en een samenvoeging (`isPausedFor`, `pauseRules`, `engine/dayRules.ts`, stap tellen).
- De telling van Week, de weekterugblik en de reeks lezen `engine/weekLogs.ts#leftOutOfCount`. Een rij telt niet mee als hij in een pauze valt, als hij vervalt bij een periode (`leave.role === 'dropped'`), of als hij `skipped` is en door het plan is weggehaald: de laatste aangenomen voorstelrij met actie `remove` en een trigger die niet `session_skipped` of `session_missed` is (`planRemovalTriggers`, `isRemovedByPlan`). Jouw eigen overslaan of missen telt dus wel mee als niet gedaan.
- Een volle week na een weggevallen dag geeft één voorstel welke training vervalt, met een tweede keuze (`docs/beslissingen/2026-11-12-week-na-gemiste-dagen.md`, regel WEEK-FULL). Wat daar vervalt telt niet als verlies.
- De planningsronde raakt overgeslagen rijen niet aan (`docs/beslissingen/2026-11-01-rustdag-terug.md`).
- Er bestaat een geplande lichte golfweek (de vierde week, 35 procent lichter) en een Rustweek die je mag overslaan (`engine/restWeek.ts`). Beide zijn vooraf gepland. Een week die onverwacht misloopt heeft nu geen eigen weg, behalve Verplaatsen per training en het antwoord op WEEK-FULL.

Wat ontbreekt: een manier om één keer, met één Akkoord, te zeggen: deze week is mijn bodem, dit blijft, de rest vervalt, en tel het niet als gemist.

### 2. Wat onderzoek en bestaande besluiten zeggen

- Behouden is goedkoop [Waarschijnlijk, bron in de repo niet door mij nagelezen]: `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` punt 5 ("Ongeveer een derde van het volume, met dezelfde zwaarte, houdt spiermassa en kracht maanden vast", Bickel 2011, Spiering 2021) en `docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md` regel 64 (één sessie per week met één set per oefening hield kracht en massa tot 32 weken vast bij jongeren, zolang de last gelijk bleef). Voor ouderen is meer nodig: twee keer per week met twee tot drie sets (`docs/onderzoek/Kansen 11 november training.md` regel 123, `docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md` regel 136).
- Voor duurvermogen zegt dezelfde bron (Spiering 2021 behandelt beide) dat het houden van intensiteit en een lange sessie belangrijker is dan frequentie [Gok: de duurkant van Spiering staat niet uitgeschreven in de repo]. De lange loop als drager van de bodem is dus een ontwerpkeuze met de eigenaar, geen uitkomst van een studie.
- Detraining bij stilstand: Mujika en Padilla 2000 staan als link in `docs/onderzoek/Alcohol en herstel.md` regel 244 [Waarschijnlijk, alleen de link gezien]. Een bodemweek is geen stilstand: er blijft training staan.
- Deload is een gereedschap, geen wet (`engine/restWeek.ts`, Bell e.a. 2023 in de bovenste opmerking [Waarschijnlijk]). De bodem hoort in dezelfde lijn: jij beslist, ASCEND stelt voor.
- `docs/beslissingen/2026-11-14-vakantie-en-ziek-niet-gemist.md` [Zeker]: een gemelde pauze heet Vervallen, nooit gemist. "Een dag vóór de melding blijft gemist." Een week die je zelf bodem noemde is hetzelfde soort feit: jij zegt wat de week is.
- Historie is append-only (CLAUDE.md, `docs/architectuur/historie-en-logs.md`) [Zeker]: een log wordt nooit herschreven. Dit ontwerp raakt geen log en voegt geen zevende uitzondering toe (de lijst in CLAUDE.md telt er zeven, de bodem hoeft geen achtste).

### 3. Het ontwerp

Het idee in één zin: de bodem is een bestaand soort voorstel (trainingen laten vervallen, zoals WEEK-FULL en Minder) met een vaste invoer uit jouw instelling en een vaste trigger, zodat de telling het al goed leest.

Drie alternatieven, afgewogen:

1. Een voorstel met `remove`-rijen en een eigen trigger `week_floor` [gekozen]. De rijen worden `skipped` met een aangenomen voorstel als oorzaak, en `leftOutOfCount` leest dat al als "door het plan weggehaald". Geen nieuw opslagveld voor de week, geen nieuwe afleiding, Ongedaan maken bestaat al, de planningsronde raakt overgeslagen rijen niet aan. Nadeel: alles wat al open stond op het moment van Akkoord en wat later in die week nog bij het plan komt, valt er niet onder; dat vangen twee kleine regels (hieronder) op.
2. Een afgeleide oorzaak `floor` in `engine/dayRules.ts` met een record per week in de instellingen. Preciezer voor wat later nog verschijnt, maar elke lezer van gemist (zeven plekken, zie de lijst in `docs/werkbriefjes/planning.md` bij de pauzevalkuil) moet het weten, en een record in de instellingen is een nieuwe opgeslagen vorm met migratie. Niet gekozen, wel genoteerd als vervolg als 1 tekortschiet.
3. Een nieuw soort vrije periode (`LeaveKind` `floor`). Hergebruikt het voorstel en de markeringen, maar de vakantieketen (`leaveAround`, `planLeaveChange`) verplaatst en laat rijen vallen op een manier die niet bij "deze week blijft maar korter" past. Niet gekozen.

Wat de bodem is:

- Een instelling Je bodem in Planning: hoeveel keer kracht (0 tot 3) en of de lange training blijft. Advies als standaard: een keer kracht en de lange training, met uitleg "Een keer kracht en je lange training houden je niveau een tijd vast." De eigenaar zet twee keer kracht en de lange loop; dat is zijn waarde, niet de standaard. Reden voor een keer als advies: de minimale dosis uit de bronnen hierboven [Waarschijnlijk] en jongere gebruikers; wie ouder is of zich zwaarder wil houden, zet er twee.
- Gedaan telt mee: heb je deze week al een krachttraining gedaan en is je bodem twee, dan blijft er nog één staan. Een lange training die je al deed laat de bodem voor dat deel leeg.
- Nooit laten vervallen door de bodem: een test, een wedstrijd, de ijktocht, een training met jouw slot, alles met een log, een herstelwandeling en wat al in een vakantie, tocht of zonder-sportschool-periode valt (die hebben hun eigen regels). In de zeven dagen voor een wedstrijd (`engine/adviceShared.ts#raceWeekGuard`) laat de bodem de afbouw staan en zegt dat in één zin.
- Welke krachttrainingen blijven: de eerstvolgende open krachttrainingen vanaf vandaag in de week, tot het aantal van je bodem, en nooit twee zware beendagen binnen 48 uur (`scheduler.ts#respectsHeavySpacing`). Een samengevoegde rij (`mergeSessions.ts`, `forgeAdd` soort merge) telt als krachttraining voor beide sjablonen; de gast ervan blijft zoals het samenvoegen hem laat. Dit is de plek waar het ontwerp botst met het krachtblok, zie 5.

Hoe de eigenaar het start:

- Een rij in Week: "Deze week op je bodem" met eronder wat blijft ("Blijft: Benen A, Bovenlichaam B, Lange duurloop. Vervalt: 2 trainingen"). Alleen zichtbaar als er minstens één open training zou vervallen. Opent een blad (`useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`) met twee lijsten en de knoppen Akkoord (het ene mint accent) en Liever niet.
- Tweede ingang: bij WEEK-FULL wordt de tweede keuze "Hele week op je bodem", maar alleen als er een bodem is ingesteld. Dat staat als aparte stap en vraagt dat de bouwer `engine/fullWeek.ts` leest, wat ik niet heb gedaan.
- ASCEND begint het nooit zelf. Geen Vandaag-kaart die zegt dat de week misloopt: dat is een oordeel dat de eigenaar zelf geeft.

Wat Akkoord doet:

- Alleen open trainingen vanaf vandaag worden `remove`-rijen met trigger `week_floor`. Wat voorbij is blijft zoals het was: een gemiste maandag blijft gemist (voorbeeld uit 2026-11-14). Het voorstel zegt dat in één zin: "Wat je maandag en dinsdag miste, blijft gemist."
- Een eigen voorstel-id per week (`floor:<maandag>`), zodat een tweede aanbod dezelfde week niet kan komen.
- Voor de rest van die week komt er niets bij: de extra training (`engine/extraRun.ts`), "Deze week nog een keer?" (`engine/repeatWeek.ts`) en het inhaaladvies zwijgen in een bodemweek. Eén hulpfunctie `engine/weekFloor.ts#isFloorWeek(weekStart, planChangeLog)` leest het aangenomen voorstel; die drie lezers roepen hem aan.
- Week toont de vervallen rijen als Vervallen met de reden "je bodem", nooit als gemist en nooit als Overgeslagen (dat is jouw woord).
- Ongedaan maken zet de rijen terug via het bestaande pad van voorstellen. Wil je er één alsnog doen, dan bestaat Toch doen voor een overgeslagen rij.

Wat blijft:

- Elk doel, elke datum, het plan van de weken erna. De bodem verschuift niets naar volgende week. "Het doel blijft het doel."
- De lichte golfweek en de Rustweek. Een bodem in een lichte week laat voorstellen wat nog open staat en niet meer dan dat.
- Historie: geen log herschreven. Een rij die vervalt is een planrij die `skipped` wordt met een logregel van het voorstel. Dat is hetzelfde pad als elk aangenomen voorstel dat een training laat vervallen.

Bewaking tegen misbruik, zonder te blokkeren: is dit de derde bodemweek op rij, dan staat er één regel bij: "Dit is je derde bodemweek op rij. Wil je je plan lichter maken?" met de bestaande weg naar de richting of de rustige instap. Geen blokkade: de eigenaar beslist [Gok: de drempel van drie is een aanname].

Apptekst:

- Rij in Week: "Deze week op je bodem" met "Blijft: ..., vervalt: ...".
- Voorstel: "Je bodem: [lijst]. De rest van de week vervalt. Wat je al deed blijft staan. Wat je maandag en dinsdag miste, blijft gemist." Knoppen Akkoord en Liever niet.
- Status in Week: "Vervallen, je bodem".
- Instelling Je bodem, uitleg: "Dit blijft staan als je week misloopt. De rest vervalt, zonder dat het als gemist telt."

### 4. Risico's en wat nooit mag

- Historie append-only: geen log herschrijven, geen `PlannedSession` van voorbij herschrijven, geen opslaan van "week gemist" of "week klaar". Klaar blijft een log dat naar een sessie wijst.
- Stil veranderen mag niet: alles gaat via Akkoord. Geen automatisch voorstel, behalve het bestaande WEEK-FULL met zijn tweede keuze, en dan nog altijd als vraag.
- Opslag: één optioneel instellingsveld (`weekFloor`) en een leesstap in `storage/migrations.ts`. Het voorstel zelf gebruikt de bestaande vorm (`PlanChangeProposal`), dus geen nieuwe tabel. Een oude back-up importeert zoals eerst.
- Pingpong: een rij die `skipped` is en weggehaald werd mag de planningsronde niet opnieuw zetten. Toets met drie openingen achter elkaar (`storage/openingPingpong.test.ts`) en met `planPass` twee keer achter elkaar.
- Terugkeer na een pauze: de stille toets van `engine/reentry.ts` (minder dan 40 procent van twee gewone weken gedaan) zou een bodemweek kunnen lezen als een stille week. Weggehaalde rijen horen uit de teller, net als vakantierijen. Toets het; ik heb de code niet gelezen, alleen `docs/beslissingen/2026-11-23-terugkeer-na-pauze.md`.
- Afbouw voor een race: de bodem laat de afbouw staan; anders haalt een bodem de race-voorbereiding stil weg.
- De ring in Week en de reeks: een bodemweek waarin je alles van je bodem doet moet als geslaagd tellen. Toets de ring (`weekTelling`) en de reeks (`engine/streak.ts`) met precies die week.
- Wat de eigenaar doet als hij een training die vervalt toch doet: telt als gedaan, want dan is er een log.
- De eerste ingang is nieuw gedrag in Week; Week heeft een volledig vak "boven de dagen" met een vaste rang (Let op, rustdag, extra training) in `docs/visie/Ontwerp Week minimaal.md`. De bodem hoort als rij in de lijst onder de dagen, niet als kaart erboven.

### 5. Bouwstappen

1. `engine/weekFloor.ts#planWeekFloor` (puur): welke rijen blijven en vervallen, uit de instelling en de week. Tests: gedaan telt mee, spacing van 48 uur, test en wedstrijd nooit, racewaakbescherming, samengevoegde rij, geen open training dan geen voorstel. Poort: engine, dus Warden.
2. Het voorstel: `PlanChangeProposal` met trigger `week_floor` via `storage/horizonPlan.ts` of de weekmanier van `engine/weekFixProposal.ts` (de bouwer kiest wat past; zie `planWeekFix`). Tests: na Akkoord telt de ring goed, Ongedaan maken zet alles terug, drie openingen achter elkaar.
3. `isFloorWeek` en de drie zwijgers: extra training, Deze week nog een keer, inhalen. Tests per lezer.
4. Instelling Je bodem (definitie, samenvatting, groepspagina, leesstap), de rij en het blad in Week, de status Vervallen met reden. Poort: UI, dus Lookout (360, 390 en 412 px, een keer met alles vervallen, een keer met niets).
5. Optioneel, aparte stap: de tweede keuze bij WEEK-FULL.

Conflicten met Forge en krachtblok (I-426, I-429, I-430, I-431) [afgeleid uit bestanden, ik heb hun ontwerpen niet kunnen lezen]: de bodem leest krachttrainingen en sets. Raakt hun werk `engine/mergeSessions.ts`, `engine/sessionMerge.ts`, `engine/forgeSlots.ts`, `engine/strengthScheduling.ts`, `engine/weekFromRules.ts`, `engine/krachtblokWizard.ts`, `engine/strengthBlock.ts` of `storage/strengthBlockWrite.ts`, dan verandert wat een krachttraining is of waar hij staat, en dan moet de bodem daarna. Daarom is deze stap als laatste gepland. De bodem leest alleen rollen (`isGymStrengthTemplate`, `hasRole`, `isWorkSet`) en nooit een lijst template-id's, zoals CLAUDE.md vraagt.

---

## Punt 3. I-434 Rustdag uit het eigen gedrag

### 1. Wat de eigenaar nu ervaart en wat de code nu doet

De rustdag is nu een keuze: Instellingen, Planning, Rustdag, een dag van maandag tot vrijdag (`engine/restDay.ts#REST_DAY_OPTIONS`; zaterdag en zondag blijven voor de lange training). Standaard maandag. Een andere dag toont altijd eerst een voorstel met Akkoord (`engine/restDayProposal.ts#planRestDayChange`, `docs/beslissingen/2026-10-22-rustdag-als-voorstel.md`). Wat al meedenkt [Zeker]:

- `engine/restDayFollows.ts` (I-162): zet je een training op je rustdag, dan biedt ASCEND aan de rustdag mee te laten schuiven naar de vrijgekomen dag. Reactief, op één verplaatsing.
- `engine/restDayThisWeek.ts`: staat er een training op je vaste rustdag, dan heet de eerste vrije dag "Rustdag deze week". Alleen weergave. Dit bestand kiest "liefst een vrije dag die niet vlak voor een zware dag ligt".
- `engine/restDayBack.ts`: de rustdag komt terug na een voorstel dat hem liet vervallen.
- `engine/weekdayPattern.ts` (kans G, `docs/onderzoek/Kansen met gegevens.md`): kijkt acht weken terug naar de weekdag waarop training vaker wegvalt, alleen als zin in Week, "een voorstel later".

Wat ontbreekt: de app kijkt nergens naar op welke weekdag je in werkelijkheid al niet traint. De rustdag is dus wat je kiest of de maandag, ook als je vrijdag altijd leeg is en je maandag altijd traint.

### 2. Wat onderzoek en bestaande besluiten zeggen

- `docs/onderzoek/Kansen met gegevens.md` kans G en `docs/beslissingen/2026-10-31-kansen-stap-0.md` [Zeker]: signalen zijn instelbaar en staan standaard aan, en "niets ervan verandert de planning; dat blijft een voorstel met Akkoord". De drempels van `weekdayPattern.ts` zijn "geen sportwetenschap, praktijk" en een eigen aanname. Hetzelfde geldt hier [Gok].
- Rustdagen plaats je na zwaar werk [Zeker als besluit in de repo]: `docs/onderzoek/Lange duurloop en een zware beendag.md` regel 116: "Maandag blijft de rustdag na het weekend, zoals de notitie in `data/defaultProgram.ts` ook bedoelt", en `engine/restDay.ts` houdt het weekend voor de lange sessies. De repo kent geen studie over op welke weekdag een rustdag het best ligt. Of vrijdag het weekend beter beschermt dan maandag is [Gok] en wordt in de repo ook niet beweerd.
- Spanning die ik tegenkwam [Zeker]: `engine/restDayThisWeek.ts` kiest een vrije dag die niet vlak voor een zware dag ligt (dus liever niet vrijdag voor een heuveldag op zaterdag), terwijl de eigenaar nu vraagt om een rustdag die het zware weekend beschermt. Beide kunnen kloppen als "beschermen" betekent: de dag na het weekend, niet de dag ervoor. Dit ontwerp kiest dat, zie 3, en noemt het als afwijking.
- Het weekendblok (`engine/weekendBlock.ts`, `docs/beslissingen/2026-12-10-weekendblok-instelbaar.md`) is de enige bewuste uitzondering op de 48 uur: heuvels op zaterdag, lange duurloop op zondag. Rond zo'n blok is de maandag de natuurlijke herstelplek en de vrijdag de natuurlijke frisse-benen-plek.
- Aansluiten bij bestaand gedrag [Gok, geen bron in de repo]: een rustdag die samenvalt met een dag waarop je toch al niet traint, kost de minste verplaatsingen en is het makkelijkst vol te houden. Dit is een ontwerpredenering, geen bevinding.

### 3. Het ontwerp

Wat verandert:

- Een nieuwe pure functie `engine/restDayAdvice.ts#restDayAdvice` rekent op de logs van de laatste acht weken (hetzelfde venster als `weekdayPattern.ts`, `PATTERN_WEEKS`). Per weekdag van maandag tot vrijdag: in hoeveel weken stond er een echte training op die dag (een log dat geen Herstel is, op de dag van uitvoeren, `engine/logDay.ts`). Weken met een vakantie, tocht, ziekte of zonder sportschool tellen niet mee.
- Er komt alleen advies als alles hieronder waar is [de getallen zijn een Gok, vandaar instelbaar niet nodig maar wel in één constante en een test]:
  - Minstens zes weken tellen mee.
  - Je huidige rustdag is in minstens drie van die weken toch een trainingsdag geweest.
  - De kandidaatdag was vrij in minstens zes van de acht (driekwart).
  - Is het weekendblok aan (of staat er in de komende weken een zware zaterdag of zondag), dan is de kandidaat de vrijdag of de maandag. Bij gelijke stand wint de maandag (rust na het zware weekend, de lijn van de repo); de vrijdag alleen als de maandag zelf vaak getraind is.
  - Het rustdagvoorstel van `planRestDayChange` laat geen enkele training van het systeem vervallen en laat de weekcontrole (`weekValidator`) geen nieuwe bevinding geven. Anders is er geen advies.
- Het advies is geen eigen pad: het opent het bestaande rustdagvoorstel. Dat voorstel bestaat al met items, Akkoord, Liever niet en Ongedaan maken, en rekent met dezelfde planningsronde als na Akkoord.

De training op de nieuwe rustdag:

- Het bestaande voorstel plaatst de trainingen van het systeem al per slot opnieuw (`engine/restDay.ts#arrangeWeekForRestDay`, `slotDays` in `planPass`), dus ook voor alle volgende weken: dat is de vaste plek. Wat ontbreekt is dat het voorstel het zegt en dat het afdwingt: de eerste zin noemt de training die verhuist ("Je rustdag wordt vrijdag. Bovenlichaam B gaat van vrijdag naar maandag.") en het advies komt niet als die training nergens past (de 48 uur naar een beenzware dag, een test, een wedstrijd). Een vaste plek is hier een slot in het weekpatroon, geen slot van jou: een training met jouw slot (`lock`) blijft staan waar jij hem zette. Staat er op de nieuwe rustdag zo'n training van jou, dan geen advies voor die dag.
- Dit past bij de les dat een teruggezette rij geen slot krijgt (`docs/werkbriefjes/planning.md`, "Een teruggezette rij krijgt geen slot en geen vaste lengte"): een slot maakt hem van jou en laat de planner hem nooit meer zelf verzetten.

Waar het advies verschijnt (één plek, geen nieuwe kaart op Vandaag):

- In Instellingen, Planning, Rustdag, onder de rij: "Je traint op maandag in 5 van de 8 weken. Vrijdag was vrij in 7 van de 8." met de knop Bekijk voorstel. Het droge feit staat vooraan.
- Op Vandaag of Week alleen via een advies van de bestaande lijst (één antwoord per dag, `engine/oneAnswerPerDay.ts`), met een id per aanleiding (`rustdag-ritme:<kandidaatdag>`). Na Liever niet komt hetzelfde advies acht weken niet terug. Een grens op hoe vaak ASCEND iets voorstelt geldt voor het voorstel, niet voor één oorzaak (valkuil in `docs/werkbriefjes/planning.md`).

Instelbaar [advies als standaard, één zin uitleg]:

- Instelling Rustdag voorstellen uit je ritme, in Planning, naast Rustdag schuift mee en Rustdag terugzetten voorstellen. Keuzes: Aan (advies) en Uit. Uitleg: "ASCEND kijkt acht weken terug naar de dag waarop je toch niet traint."
- Interactie met Rustdag schuift mee: bestaat er een lopend voorstel van die regel of is het in de laatste acht weken beantwoord, dan zwijgt dit advies.

Apptekst:

- "Je traint op maandag in 5 van de 8 weken. Vrijdag was vrij in 7 van de 8."
- "Je rustdag wordt vrijdag. Bovenlichaam B gaat van vrijdag naar maandag."
- Titel van het advies: "Een rustdag die bij je past?"

### 4. Risico's en wat nooit mag

- Nooit stil: het is een voorstel met Akkoord, ook met Alles automatisch (`2026-10-22-rustdag-als-voorstel.md`).
- Nooit een training laten vervallen omdat de rustdag verschuift. Het advies bestaat niet als het voorstel er één laat vervallen.
- Nooit een slot van jou verplaatsen.
- Een zwak signaal is een slecht advies. Met minder dan zes tellende weken, na een pauze (de rustiger instap loopt) en bij een tocht of vakantie in het venster: geen advies. Een week zonder training zegt niets over een weekdag.
- Het bestand `engine/restDayThisWeek.ts` kiest een rustdag voor deze week anders dan dit advies: bij het bouwen de spanning uit 2 in één zin in beide bestanden vastleggen, zodat ze elkaar niet tegenspreken.
- Opslag: een instelling met een leesstap (optioneel, additief), een Liever-niet-geheugen zoals `restDayBack`. Geen nieuw logveld, geen schemanummer.
- Gegevens: alleen lokale logs, geen koppeling, geen persoonsgegevens in de repo. Testdata nagemaakt.
- Golden A en C bewegen niet: het advies verandert de planning alleen na Akkoord, en de goldens draaien zonder voorstel.

### 5. Bouwstappen

1. `engine/restDayAdvice.ts` (puur) met tests: zes tellende weken minimaal, drempels, weken met vakantie of ziekte niet tellen, weekendblok maandag of vrijdag, geen advies als de training van het systeem nergens past of een slot van jou op de dag staat, twee keer achter elkaar hetzelfde antwoord. Poort: engine, dus Warden.
2. Het voorstel noemt de verplaatste training in de eerste zin (`engine/restDayProposal.ts`, `proposalPreview.ts`), en weigert bij een training die vervalt. Tests: `engine/restDayApply.test.ts` en `storage/restDayProposal.test.ts` uitbreiden.
3. Instelling, rij onder Rustdag, advies met id per aanleiding, geheugen na Liever niet. App-kaart en `npm run kaart:vergelijk`. Poort: UI, dus Lookout.

Bestanden: `engine/restDayAdvice.ts` (nieuw), `engine/restDayProposal.ts`, `engine/restDay.ts` (alleen lezen, geen wijziging nodig [Waarschijnlijk]), `engine/weekdayPattern.ts` (constanten delen), `engine/oneAnswerPerDay.ts` en `state/adviceAndWeek.ts` (het advies in de lijst), `engine/settingsDefs/planning.ts`, `engine/settingsSummary.ts`, `engine/settingsDiff.ts`, `components/settings/groups/PlanningGroup.tsx`.

Conflicten met Forge en krachtblok [afgeleid]: `engine/planPass.ts` en de `slotDays` die het rustdagvoorstel gebruikt raken ook de krachtplanning (`engine/candidatePlacement.ts#preferredWeekday`, `StrengthProgramStrategy.preferredWeekdays`, `engine/weekFromRules.ts`). Een krachtblok dat dagen als voorkeur meegeeft kan een rustdagvoorstel anders laten uitvallen. De test die de twee samen draait ontbreekt nu; die komt in stap 2.

---

## Volgorde en gedeelde bestanden

Aanbevolen volgorde: I-427, I-434, I-428.

- I-427 is het kleinst en raakt engine en instellingen, geen krachtbestanden.
- I-434 raakt de planningsronde en `slotDays`, dus iets dichter bij het krachtblok.
- I-428 leest krachttrainingen, sets en samenvoegingen en moet dus na I-426, I-429, I-430 en I-431.

Gedeelde bestanden van alle drie, wat bij gelijktijdig bouwen conflicten geeft: `engine/settingsDefs/planning.ts`, `engine/settingsSummary.ts`, `engine/settingsDiff.ts`, `components/settings/groups/PlanningGroup.tsx`, `storage/migrations.ts`, `docs/app-kaart/` en `docs/kennisindex/bronnen.json`. Eén bouwer per keer voor die bestanden, of de instellingen als laatste commit van elk punt.

## Wat de eigenaar nog moet beslissen

1. Wens (I-427): moet een hoofddoel zonder datum ook niet meer sturen? Advies: ja, dat is wat je met "pas als het echt gepland is" bedoelt, en het voorstel met golven vraagt Akkoord. Zonder antwoord bouw ik dat zo en staat de instelling Doel zonder datum op Wacht op een datum.
2. Wens (I-427): houdt een wens het plan na een afsluiting open (Niets plannen, Nieuw doel)? Advies: nee, een wens is geen plan. Zonder antwoord geldt nee, met een regel in het afsluitvoorstel.
3. Bodem (I-428): welke trainingen blijven? Advies als standaard: een keer kracht en de lange training. Jouw keuze (twee keer kracht en de lange loop) staat in de instelling. Zonder antwoord is de standaard een keer kracht en kun je met één tik twee instellen.
4. Bodem (I-428): geldt de bodem vanaf de dag van melden (advies, zoals bij ziek en vakantie) of ook voor wat eerder die week al gemist is? Zonder antwoord vanaf melden; eerder gemist blijft gemist.
5. Bodem (I-428): mag WEEK-FULL de bodem als tweede keuze aanbieden? Advies: ja, alleen als je een bodem hebt ingesteld. Zonder antwoord komt die stap niet in de eerste bouw.
6. Bodem (I-428): de naam. Advies: Je bodem en Bodemweek. Zonder antwoord blijft het zo.
7. Rustdag (I-434): beschermt de maandag of de vrijdag het zware weekend? Advies: de maandag, tenzij de maandag zelf vaak getraind is; dat is de lijn van de repo. Zonder antwoord geldt dat.
8. Rustdag (I-434): is "een vaste plek" voor de verplaatste training een slot in het weekpatroon (advies) of een slot van jou? Een slot van jou maakt hem onverzetbaar voor de planner, ook voor een test of tocht. Zonder antwoord een patroonslot, genoemd in het voorstel.
9. Rustdag (I-434): zijn acht weken en drie van acht weken (driekwart vrij) goed? Het zijn aannames [Gok]. Zonder antwoord blijven ze, in één constante, te wijzigen zonder migratie.

## Afwijkingen van bestaand werk, samengevat

- I-427 spreekt de opmerking in `plansHikes` en `activeDirection` (het hoofddoel beslist ook zonder datum, I-244) tegen op één punt, en laat `closingEndDay` een wens niet meer als lopend doel zien.
- I-428 volgt "een dag vóór de melding blijft gemist" van `2026-11-14-vakantie-en-ziek-niet-gemist.md`; het is geen afwijking, wel een bewuste keuze die de eigenaar kan omdraaien (punt 4 hierboven).
- I-434 stelt als eerste signaal van Kansen met gegevens een voorstel in plaats van een zin (kans G zei "het voorstel later"), met `engine/restDayThisWeek.ts` als spanning: dat bestand kiest een vrije dag niet vlak voor een zware dag.
- Geen enkel punt voegt een uitzondering op de append-only regel toe en geen enkel punt verandert een golden scenario, mits de goldens met een datum blijven [Waarschijnlijk, draaien moet het bewijzen].
