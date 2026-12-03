# Doel afsluiten: wat er gebeurt als je race of tocht voorbij is

Datum: 3 december 2026. Ontwerp van Cartographer, nog geen besluit. Aanleiding: I-253 (na de race geen afsluiting van het doel), verwant aan I-29.

## 1. In het kort

Een doel dat voorbij is krijgt één moment: Afsluiten. Dat is één blad met drie dingen (uitslag, herstel, daarna) en één Akkoord. Tot je afsluit blijft het doel het doel: de app sluit nooit zelf af, plant niet stil om en vraagt niet om golven. Na Akkoord staat de uitslag bij het doel, loopt er een herstelperiode die bij de afstand hoort, en begint daarna wat je koos: een nieuw doel, Fit blijven, of niets plannen.

## 2. Wat er nu misgaat en waarom

Gelezen in de code van origin/main (7bf8bcd2), niet nagespeeld met data.

1. De dag na het doel valt het uit de lijst: `engine/goalList.ts#isEarlier` zet een doel waarvan de dag voorbij is onder Eerder. `engine/direction.ts#planDirection` ziet dan geen doel meer, en omdat het plan niet in golven loopt geeft het `held`. Daarop toont `engine/noGoalWaves.ts#noGoalWavesAdvice` meteen "Plannen zonder doel: neutrale golven".
2. De effecttekst van dat voorstel is vast: "je plan bouwt nog op naar een bergtocht met rugzak". Hij is geschreven voor het oude tochtprogramma en klopt niet na een loopdoel.
3. Herstel na een wedstrijd bestaat alleen als de regel AFTER-GOAL (`engine/weekValidator.ts`), met de kale dagen van `data/goalKinds.ts#recoveryDaysFor`: 3 dagen na een 5 km. Op dag 4 mogen Heuvelintervallen dus weer. Het onderzoek zegt meer: na die dagen nog een week op de helft (`docs/onderzoek/Doelsoorten duur.md`, 3.5). Dat deel is niet gebouwd.
4. `engine/raceBlock.ts#afterGoalWindows` slaat het hoofddoel over en telt alleen doelen met status `active`. Een hoofddoel dat een wedstrijd is krijgt dus geen herstel, en een doel dat op afgerond komt verliest zijn herstel.
5. Het besluit van 22 oktober zegt "tot je een nieuw doel kiest of het doel op behaald zet". Een knop die een doel op `completed` zet heb ik in `src/` niet gevonden. De terugblik van Racedag (`engine/raceDay.ts`) bestaat alleen voor een 10 km en alleen de dag erna, en is alleen tekst.

Twee losse fouten uit dezelfde bundel horen niet bij dit ontwerp maar wel bij dezelfde bouwer (zie 8, stap 0): "Herstelloop, je wedstrijd is net achter de rug" vijf dagen voor de race (`engine/extraRun.ts`, de toets `afterRace` kijkt naar de week, niet naar de dag) en "Dag voor je tocht" op een racedag (`engine/leave.ts#lightDayTitle`).

## 3. Uitgangspunten

- Het doel blijft het doel. De app zet nooit zelf een doel op afgerond. Afsluiten is jouw handeling, en wat het aan de planning doet staat vooraf in het blad.
- Nooit stil. Uitslag, herstel en wat daarna komt zijn samen één voorstel met Akkoord en Liever niet. Ongedaan maken zet alle drie terug.
- Historie blijft. De uitslag is een veld op het doel, geen wijziging van een log. Hij wijst naar het log waar de tijd uit kwam.
- Eén stem. Zolang een doel op afsluiten wacht of het herstel loopt, zwijgt NO-GOAL-WAVES. Er is dan één rij en één vraag.
- Geen oordeel over de doeltijd. Het blad zet je tijd en je doeltijd droog onder elkaar, zonder "gehaald" of "gemist".
- Golden A en C bewegen niet: de langere herstelperiode bestaat alleen voor een doel dat je afsloot. Zonder afsluiting blijft alles zoals het nu is.

## 4. Het moment, stap voor stap

### 4.1 Wanneer het begint

Een doel wacht op afsluiten als zijn status `active` is, `goalTiming` `past` geeft (bij een tocht dus na de laatste tochtdag) en het nog geen afsluiting heeft. Dat is afgeleid, er komt geen vlag.

Op de dag van het doel zelf verandert niets: Racedag en "GR5, dag 2 van 30" blijven zoals ze zijn.

### 4.2 Waar je het ziet

- Vandaag: één rij op de plek van de Racedag-rij. Voor een 10 km vervangt hij de terugblikrij, het worden er nooit twee. De rij blijft tot je afsluit, hoogstens tot het einde van de herstelperiode (4.4). Daarna staat de vraag alleen nog op Ascend.
- Ascend: het doel blijft in de lijst staan met de stand Voorbij en één knop Afsluiten. Je week verschijnt pas na het afsluiten. Zo springt de tab de dag na de race niet naar "zonder doel".
- Geen melding, geen kaart op Stand, geen tweede plek.

### 4.3 Het blad Doel afsluiten

Eén blad, drie korte delen, onderaan Akkoord en Liever niet. Alles wat uitleg is zit achter de i.

Uitslag. Is er een log van de racedag (`raceLogFor`), dan staat de tijd er al en hoef je niets te typen. Anders drie keuzes en bij Gelopen een tijdveld (`RaceTimeField`), dat leeg mag blijven.

Herstel. Eén regel met het aantal dagen en de einddatum. Bij Niet gestart vervalt dit deel.

Daarna. Alleen als er geen ander doel voor je ligt. Drie keuzes: Nieuw doel, Fit blijven (het advies) en Niets plannen. Ligt er nog een doel, dan staat hier één regel en valt er niets te kiezen.

Onder de drie delen staan de regels van het voorstel (wat vervalt, wat korter wordt, wat er daarna komt), zoals in elk ander voorstel.

### 4.4 Herstel op basis van afstand en onderzoek

Bron: `docs/onderzoek/Doelsoorten duur.md` 3.5, `docs/onderzoek/Doelsoorten berg en buiten.md` 2.6 en `docs/onderzoek/Meerdere doelen en prioriteit.md` regel 2. De dagen per afstand zijn coachpraktijk (bewijs: expert), het mechanisme is matig onderbouwd. Het herstel volgt wat je lichaam deed, nooit het label van het doel.

Drie stukken, in deze volgorde:

1. Rust, dag 1 en 2. Geen loop en geen kracht. Wandelen en een hersteltraining mogen. Reden: de eerste loop pas na 48 uur; een herstelloop versnelt niets, rust is gelijkwaardig.
2. Rustig, tot en met de dagen van de soort (`recoveryDaysFor`, bestaat al). Niets hards en geen zware beenkracht. Dit is de regel AFTER-GOAL van nu.
3. Terug, de rest van de periode. Gewone week in de korte versies, nog niets hards en geen testloop; beenkracht mag in de korte versie. Reden: "daarna een week op de helft van het volume".

De hele periode in dagen: zijn de dagen van de soort 4 of minder, dan 7 dagen. Anders de dagen van de soort plus 7, naar boven afgerond op hele weken. Dat geeft:

- 5 km, 10 km, dagtocht, korte trail, sprint of olympische triatlon, tocht tot 8 dagen: 7 dagen.
- Halve marathon, fietsreis, tocht van 9 tot 14 dagen: 14 dagen.
- Marathon, ultra, halve triatlon, tocht van 15 dagen of meer (de GR5): 21 dagen.

De 7 dagen sluiten aan op de herstelweek die het besluit van 15 november al kent (`RACE_GUARD_DAYS`). De 21 dagen na een marathon dekken "minstens twee weken voor je aan een nieuw uitdagend blok begint". De afronding op weken is afgeleid, geen gemeten waarde; dat zegt de i.

Een nieuw doel dat je in het herstel kiest begint zijn opbouw pas na de periode. De planner leest het venster, het voorstel van het nieuwe doel laat het zien.

### 4.5 Daarna

- Nieuw doel: na Akkoord op het herstel opent het bestaande blad Nieuw doel (`GoalFormSheet`), met zijn eigen voorstel. Tot je daar Akkoord geeft, wordt er na het herstel niets gepland.
- Fit blijven: de richting Fit blijven in golven, vanaf de maandag na het herstel. Dit is het bestaande richtingvoorstel (`useDirectionChange`), nu in hetzelfde Akkoord. Het geldt meteen als Akkoord op de golven (`withWavesConsent`), dus NO-GOAL-WAVES komt niet meer.
- Niets plannen: na het herstel staat er niets. Ascend toont Je richting met de keuze, zoals nu zonder doel.

Wie bij Instellingen "Na je hoofddoel" op Onderhoudsweken heeft staan, krijgt Fit blijven vooraf gekozen. De instelling blijft werken voor wie niet afsluit (zie de open vraag in 9).

### 4.6 Na Akkoord

- Het doel krijgt status `completed` en de afsluiting. Het staat onder Eerdere doelen met zijn uitslag.
- Vandaag toont in het herstel de chip Herstel bij de dag. Ascend toont één regel met de einddatum, geen ring en geen percentage.
- Aan het einde van het herstel gebeurt niets extra: geen tweede vraag, de keuze van Daarna loopt al.

### 4.7 Liever niet, en geen antwoord

Liever niet: er verandert niets. De rij op Vandaag verdwijnt en komt niet terug; op Ascend blijft Afsluiten staan. De korte regel AFTER-GOAL blijft gelden voor een tussendoel, zoals nu.

Geen antwoord: hetzelfde, de rij verdwijnt vanzelf na de herstelperiode. Sluit je later alsnog af, dan is er geen herstel meer te plannen en vraagt het blad alleen de uitslag en Daarna.

Pas als het herstel voorbij is en het doel nog open staat, mag NO-GOAL-WAVES weer spreken, met de verbeterde tekst uit 5.6.

## 5. Teksten

Kort, je en jij, het feit eerst. De vaste zin van elk voorstel blijft: "Eerst een voorstel, pas na Akkoord verandert er iets."

### 5.1 Rij op Vandaag

- Kopje: Voorbij
- Titel: de naam van het doel (zoals Racedag: bij een lege naam "Je 5 km")
- Regel met log: "Gisteren, 27:41. Afsluiten"
- Regel zonder log: "Gisteren. Uitslag invullen"
- Later: "4 dagen geleden. Afsluiten"

### 5.2 Ascend

- Stand op de kaart: "Voorbij, nog niet afgesloten"
- Knop: "Afsluiten"
- In het herstel, na afsluiten: "Herstel tot en met zondag 13 december."
- Onder Eerdere doelen: "Gelopen, 27:41" of "Gelopen" of "Ingekort, 4 van 6 dagen" of "Niet gestart"

### 5.3 Het blad

- Kopje: Afsluiten. Titel: de naam. Regel: "Zondag 6 december".
- Deel Uitslag, wedstrijd met log: "Je liep 5,0 km in 27:41, 5:32 per km." Daaronder, als er een doeltijd is: "Je doeltijd was 27:00."
- Koppeling eronder: "Klopt niet? Tijd wijzigen"
- Deel Uitslag, zonder log: keuzes "Gelopen", "Uitgestapt", "Niet gestart". Bij Gelopen het veld "Je tijd" met de hulptekst "Mag leeg blijven."
- Deel Uitslag, tocht: keuzes "Gelopen", "Ingekort", "Niet gegaan". Bij Ingekort het veld "Dagen gelopen".
- Onderaan dit deel, klein: "Verzet? Wijzig de datum." Dat opent het bestaande voorstel om de datum te wijzigen en sluit dit blad.
- Deel Herstel: "7 dagen herstel, tot en met zondag 13 december."
- Deel Herstel bij Niet gestart of Niet gegaan: "Geen herstel nodig."
- Deel Daarna, keuzes: "Nieuw doel", "Fit blijven" met het woord Advies, "Niets plannen".
- Deel Daarna met een volgend doel: "Daarna verder naar Halve marathon, over 9 weken."
- Knoppen: "Akkoord" en "Liever niet".

### 5.4 Achter de i (hoogstens 40 woorden per onderwerp)

- Herstel, wedstrijd: "Twee dagen rust, daarna rustig en korter. Niets hards tot het herstel voorbij is. De dagen komen uit coachpraktijk per afstand, het zijn geen gemeten waarden."
- Herstel, tocht: "Twee dagen alleen rustig bewegen, kracht vanaf dag 4. Het herstel is ongeveer de helft van je tochtdagen. Dit is een vuistregel: herstel na een meerdaagse tocht is niet onderzocht."
- Blijft de pijn: "Pijn die na een week niet minder wordt is geen spierpijn meer. Laat ernaar kijken." Deze regel staat op het blad zelf bij een marathon, ultra of tocht van 7 dagen of meer, niet achter de i (stemgids, regel 6).
- Daarna: "Fit blijven plant je weken in golven: een paar weken opbouwen, dan een lichtere. Een nieuw doel kan altijd later."

### 5.5 Regels van het voorstel

Alleen wat van toepassing is, hoogstens vier regels:

- "Morgen en overmorgen staat er niets."
- "3 trainingen worden rustig en korter."
- "1 testloop schuift naar na je herstel."
- "Vanaf maandag 14 december: Fit blijven, in golven."
- "Na je herstel staat er niets tot je kiest."
- "Je uitslag komt bij je doel te staan."
- Altijd als laatste: "Wat je deed blijft staan."

Chip en regel bij een dag in het herstel (`DAY_CAUSE_TEXT`): chip "Herstel", "valt in je herstel", "Dinsdag valt in je herstel."

De melding van AFTER-GOAL zegt nu altijd "na je wedstrijd". Dat wordt "na je tocht" bij een tocht en "na je doel" als de soort onbekend is.

### 5.6 NO-GOAL-WAVES, verbeterd

Dit voorstel blijft bestaan voor wie niet afsluit en voor wie een doel archiveert. De tekst volgt wat er echt in het plan staat.

- Titel: "Plannen zonder doel"
- Kort: "Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest."
- Effect, plan met bergtocht of rugzak: "Je plan bouwt nog op naar een tocht. Voorstel: weken in golven, zonder bergtocht en rugzak."
- Effect, plan zonder: "Je plan loopt nog zoals voor je doel. Voorstel: weken in golven, een paar opbouwen en dan een lichtere."
- De regels over bergtochten, wandeldagen en de rugzak staan er alleen als die trainingen nog gepland zijn.
- De uitleg over Liever niet verhuist van het effect naar de i.

## 6. Randen

- Doel gemist, niet gelopen. "Niet gestart" of "Niet gegaan": geen herstel, het plan gaat verder vanaf vandaag met de keuze van Daarna. Geen troost en geen verwijt, het is een feit. De afbouw die al gedaan is blijft staan; wat erin wegviel is al Vervallen (besluit 15 november).
- Uitgestapt of ingekort. Vol herstel van de soort, want de app weet niet hoe ver je kwam en te veel rust schaadt niet. Bij een ingekorte tocht rekent het herstel met de gelopen dagen.
- Verzet. Geen afsluiting maar een nieuwe datum: het bestaande voorstel Datum wijzigen.
- Lang niets gedaan met de vraag. Zie 4.7. De app sluit nooit zelf af, ook niet na maanden.
- Twee doelen dicht op elkaar. De botsing is vooraf al gemeld (`goalConflicts`). Bij het afsluiten van het eerste geldt: rust en rustig gaan altijd door, het stuk Terug wijkt voor de afbouw of het blok van het volgende doel. De regel wordt "Herstel 4 dagen, daarna je afbouw voor Halve marathon." Daarna valt weg.
- Twee doelen tegelijk open. Eén rij, voor het laatste. Het oudere sluit je af op Ascend; dat vraagt alleen de uitslag, zijn herstel is voorbij.
- Tussendoel met een hoofddoel verderop. Alleen Uitslag en Herstel, geen Daarna. Het plan naar het hoofddoel blijft; het herstel maakt de eerste week of weken lichter.
- Tocht in plaats van race. Geen tijd, wel de drie keuzes. Het venster begint na de laatste tochtdag. Het woord is overal "tocht". De eerste twee dagen alleen rustig bewegen, kracht vanaf dag 4, geen kwaliteitstraining in de eerste 7 dagen (2.6).
- Ziek of vakantie in het herstel. Ziek en vakantie gaan voor, zoals in `dayRules` al de volgorde is. Het herstel wordt daardoor niet langer: het telt in kalenderdagen.
- Zelf vastgezet. Een training die je zelf in het herstel zette blijft staan. Het voorstel noemt hem ("Je zette hem zelf hier.") en raakt hem niet aan.
- Vaardigheid, Fit blijven, Sterker worden. Geen afsluiting: een Vaardigheid is geen `TrainingGoal`, en de twee richtingsoorten hebben 0 hersteldagen en lopen door.
- Log komt later binnen. Sloot je af zonder tijd en komt het horlogelog daarna, dan toont Eerdere doelen één koppeling "Tijd uit je log overnemen". Dat verandert alleen de uitslag.
- Uitslag verbeteren. Onder Eerdere doelen: "Uitslag wijzigen". Verandert de planning niet, dus geen voorstel.
- Teruggezet doel. Ongedaan maken, of later "Terugzetten" onder Eerdere doelen, haalt de afsluiting en het herstel weg via een voorstel, zoals archiveren nu.

## 7. Wat dit niet doet

- Geen herstel dat zwaarder wordt als je log zwaarder was dan gepland, en geen halve herstelduur voor "rustig meedoen" (beide uit regel 2 van het onderzoek). Eerst de basis.
- Geen oordeel, medaille, deelkaart of terugblik op het hele blok. Eén droge uitslag.
- Geen notitieveld en geen vraag hoe het voelde. De zwaarte staat al in het log.
- Geen wijziging van Racedag voor de race, en geen wijziging aan plannen met een doel dat nog voor je ligt.

## 8. Bouwplan voor een opus-bouwer

Poorten: engine, opslag en planner, dus Warden en Lookout; Pathfinder omdat het een nieuwe flow is. Begin bij `docs/werkbriefjes/doelen.md` en `planning.md`. Drie fasen, elk los te leveren.

### Stap 0: de losse fouten (klein, eerst)

- `src/engine/extraRun.ts`: `afterRace` alleen waar als de racedag voor de dag van de extra loop ligt, niet als de race in de week ervoor of dezelfde week nog moet komen. Test in `extraRun.test.ts`: race op zondag, extra loop op dinsdag ervoor, dan geen hersteltekst.
- `src/engine/leave.ts#lightDayTitle`: naspelen waarom een racedag "Dag voor je tocht" krijgt (skill `naspelen`); een racedag krijgt nooit een tochttitel. Test erbij.
- `src/engine/noGoalWaves.ts`: de teksten uit 5.6. `noGoalWavesAdvice` en `noGoalWavesLines` krijgen `{ mountain: boolean }` mee; de aanroeper leidt dat af uit de open geplande trainingen via een rol (`hasRole`), nooit een sjabloon-id. Tests: plan met en zonder bergtocht.

### Fase 1: afsluiten en uitslag (geen plannerwijziging)

Model en opslag:

- `src/models/goals.ts`: `GoalClosing { outcome: 'done' | 'cut_short' | 'not_started'; minutes?: number; logId?: string; daysDone?: number; closedAt: string; next: 'goal' | 'direction' | 'stop' | 'onward'; recovery?: { from: string; noHardUntil: string; until: string } }` en `closing?: GoalClosing` op `TrainingGoalBase`. `minutes` zoals `targetMinutes`, met seconden als breuk.
- `src/storage/migrations.ts`: een stap die `schemaVersion` ophoogt en het optionele veld valideert om te tonen, nooit om op te schonen. Oude back-ups zonder veld blijven importeerbaar; test in de migratietests met een bestand van voor de stap.
- `src/models/planChange.ts`: `EngineEvent` krijgt `'goal_closed'`; `engine/changeLog.ts` een regel ervoor.

Engine, nieuw bestand `src/engine/goalClosing.ts` (puur, geen React, geen IndexedDB):

- `openClosing(goals, ladder, today)`: het doel dat op afsluiten wacht (4.1), het laatste eerst; of `undefined`.
- `closingResult(goal, logs, planned, templates)`: de voorgestelde uitslag uit het log, met `raceLogFor` en `raceTimeOf` uit `raceDay.ts` (die twee werken al voor elke afstand; alleen `isTenKmGoal` is op 10 km vast).
- `recoveryPlanFor(goal, outcome, daysDone?)`: `{ restDays: 2, noHardDays, totalDays, from, noHardUntil, until, source }` volgens 4.4. Leest `recoveryDaysFor`; de formule staat alleen hier.
- `closingChoices(goals, ladder, today, settings)`: welke keuzes Daarna toont en welke vooraf gekozen is; `onward` als er een doel voor je ligt.
- `closingView(...)`: rij en blad als tekst, met `GOAL_CLOSING_TEXT` als vaste teksten (5.1 tot 5.5), zoals `RACE_DAY_TEXT`.
- `closingVisibleOnToday(goal, today)`: tot het einde van de herstelperiode.

Lezers die mee moeten:

- `src/engine/goalList.ts#isEarlier`: een doel dat op afsluiten wacht is niet Eerder. Controleer elke lezer van `listedGoals` (`direction.ts#planDirection`, `goalConflicts`, `seasonStrip`, `yourWeek`): een open afsluiting telt als doel in de lijst, maar nooit als komend doel voor "nog N weken".
- `src/engine/noGoalWaves.ts`: geen advies zolang `openClosing` iets geeft en de herstelperiode niet voorbij is, en ook niet tijdens een lopend herstel.
- `src/engine/raceDay.ts#raceDayMoment`: de fase `after` vervalt zodra `openClosing` het doel heeft; de terugblikregels (`reviewLines`) komen in het blad Afsluiten.

UI:

- `src/components/ascend/GoalClosingSheet.tsx` (door `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, primitives uit `ui.tsx`, één mint accent: Akkoord).
- `src/components/ascend/useGoalClosing.tsx`, naar het voorbeeld van `useDirectionChange.tsx`: bouwt het voorstel en roept `planGoalChange(id, { close })` aan.
- `src/components/GoalClosingLine.tsx` op Vandaag, op de plek van `RaceDayLine`.
- `GoalCard.tsx` de stand Voorbij met Afsluiten; `EarlierGoalsSheet.tsx` de uitslagregel, "Uitslag wijzigen" en "Tijd uit je log overnemen".
- `src/state/horizonActions.ts`: `planGoalChange` krijgt `{ close: GoalClosing }`, trigger `goal_closed`, via `planHorizonChangeImpl`. In fase 1 schrijft dit status, afsluiting en de keuze van Daarna (richting via het bestaande pad, met `withWavesConsent`).

Tests fase 1: `src/engine/goalClosing.test.ts` (wachten op afsluiten voor race, tocht na de laatste dag, niet voor Vaardigheid of richtingsoort; uitslag uit log en zonder log; formule van 4.4 voor elke soort en variant in `GOAL_KINDS`; keuzes met en zonder volgend doel), `noGoalWaves.test.ts` (zwijgt bij open afsluiting, spreekt daarna), `goalList.test.ts`, `raceDay.test.ts` (geen dubbele rij), een scan in `src/components/ascend` dat het blad geen eigen tekst of regel bevat. Tekstkaart: een stand met een race gisteren, en de invariant die het besluit van 15 november al aankondigde.

Aanvulling bij de bouw (Pathfinder, 3 december): fase 1 gaat live als uitslag plus hersteladvies. Het herstel staat in het blad, op Ascend en in Eerdere doelen als advies ("Advies: rustig tot en met ..."), want de planner leest het nog niet. Wel zwijgen zolang het loopt het inhaal- en testloopadvies (`recoveryWeekGuard`), de aansporing in Je week en NO-GOAL-WAVES. Naar fase 2 schuiven Fit blijven en Niets plannen onder Daarna, met hun golven: een Akkoord daarop zou nu een plan maken of beëindigen dat het herstel niet kent, en de kop en de week vóór de startmaandag kunnen veranderen zonder dat het blad dat laat zien. Daarna is in fase 1 Nieuw doel of Niet nu (`next: 'later'`, vooraf gekozen); `goal_closed` laat geen golven zien. In fase 2 komen de keuzes terug zodra de planner het herstel kent en het blad toont wat er verandert, met een startmaandag die nooit in het verleden ligt (`directionStartAfter`).

Na de nacheck (Lookout en Warden, 3 december): Akkoord op het afsluiten verandert in fase 1 niets aan de week of de kop. Het neemt geen Akkoord op golven mee (`withWavesConsent` slaat `goal_closed` over), en de planner ziet een afgesloten hoofddoel nog als einddag (`goalClosingState.ts#asBeforeClosing` in `planEndDay`; fase 2 haalt dat weg). Ongedaan maken zet ook het programma terug als de planningsronde het veranderde. NO-GOAL-WAVES zwijgt bij een open doel alleen tijdens de herstelperiode; daarna spreekt het weer, ook na Liever niet, met "Je 10 km is voorbij en nog niet afgesloten. Je plan blijft zoals het is tot je kiest." en nooit met "Je hebt nu geen doel" (4.7).

### Fase 2: herstel in de planner

- `src/engine/raceBlock.ts#afterGoalWindows`: leest ook doelen met `closing.recovery`, ook het hoofddoel en ook status `completed`. Zonder `closing` blijft het venster precies wat het was.
- `src/engine/weekValidator.ts`: `afterGoals` krijgt `restDays` en loopt bij een afsluiting tot `until`. AFTER-GOAL dekt dan rustig en terug: de bestaande uitzonderingen (korte lange loop, korte beenkracht vanaf dag 3) zijn al precies het stuk Terug. De melding kiest wedstrijd, tocht of doel.
- `src/engine/dayRules.ts`: een nieuwe oorzaak `recovery` in `CAUSE_ORDER`, na `taper`, voor dag 1 en 2 (alles behalve type `recovery` en wandelen valt weg of schuift); het stuk Terug gaat als `EasedRange` mee in `eased`, zodat er niets bij komt en geen set tot bijna falen. Geen eigen toets op een periode buiten `dayRules`, anders faalt `dayRulesScan.test.ts`.
- De korte versies in het stuk Terug: dezelfde weg als de afbouw in `raceBlock.ts` (`taperStart`), niet een nieuwe factor.
- `src/engine/adviceTestRun.ts` en `adviceShared.ts#recoveryWeekGuard`: geen testloop en geen inhaaladvies tot `until` (nu 7 dagen vast; bij een afsluiting het langere venster uit `raceWindow.ts`, één getal op één plek).
- `src/engine/programLayout.ts#planEndDay`: een afgesloten hoofddoel is geen einddag meer. Kies je Niets plannen, dan eindigt het plan op `until`; de keuze `stop` staat in `closing.next` en niet in een tweede instelling.
- Een nieuw doel of een richting begint zijn eerste gewone week op de maandag na `until` (`directionStart`, en de startdag van de opbouw in `layoutPhases`).

Tests fase 2: `src/engine/naDeRace.test.ts` uitbreiden (5 km afgesloten: dag 1 en 2 leeg, geen Heuvelintervallen tot en met dag 7, testloop pas daarna; halve marathon 14 dagen; marathon 21; tocht van 6 dagen; hoofddoel dat een wedstrijd is), `weekValidator.test.ts`, `dayRules.test.ts`, en in `src/storage/planGolden.test.ts` twee nieuwe scenario's (C een dag na de race met Akkoord op Fit blijven; A na de tocht met Niets plannen). De bestaande snapshots van A tot E mogen niet bewegen; beweegt er een, dan is de wijziging fout.

Aanvulling bij de bouw van fase 2 (3 december): gebouwd zoals hierboven, met deze keuzes waar het ontwerp open liet. Fit blijven staat vooraf gekozen (Niets plannen alleen als dat zo bewaard is), met het woord Advies erbij. Zware beenkracht valt het hele herstel weg, ook kort (I-308, Lookout ronde 9). Wat op een rustdag staat schuift binnen de week naar een dag buiten de rust, anders valt het weg; kracht op een rustdag valt meteen weg, en niets schuift naar een rustdag. In de planner loopt het herstel tot en met de zondag van de week van `until`, zodat er voor de maandag van Fit blijven geen gewone lange loop staat. Het voorstel telt de regels uit de geplande trainingen zoals de planner ze behandelt (wat vervalt met de rustdagen, wat korter wordt, wat daarna komt) en zegt niets over een testloop. De startdag van de opbouw in `layoutPhases` schuift niet mee; de regels van het herstelvenster houden die dagen licht, zodat A tot E gelijk blijven. Een opgeslagen `later` uit fase 1 houdt de oude einddag, maar krijgt wel het herstel. De weekcontrole kiest bij twee bevindingen op dezelfde dag, en bij twee zware trainingen op dezelfde dag, nu eerst op soort en niet op het willekeurige id: anders was Akkoord op een afsluiting soms stale.

### Fase 3: randen en afwerking

Twee doelen dicht op elkaar (het stuk Terug wijkt), ingekorte tocht, Terugzetten onder Eerdere doelen, de pijnregel bij lange doelen, en de instelling "Na je hoofddoel" volgens het antwoord op vraag 2. Een regel in `docs/werkbriefjes/doelen.md` en `planning.md`, een besluit in `docs/beslissingen/`, en `kaart:vergelijk`.

Volgorde en omvang: stap 0 en fase 1 samen in één bouwmoment (de bevinding van I-253 is daarmee weg: geen golvenvraag, geen tochttekst). Fase 2 is het plannerwerk en vraagt een eigen bouwmoment met Warden. Fase 3 kan erachteraan.

## 9. Open vragen voor de eigenaar

1. Minstens 7 dagen niets hards na elke wedstrijd, ook na een 5 km? Het onderzoek noemt voor een 5 km 2 tot 3 dagen en daarna een halve week. Advies: ja, 7 dagen. Eén regel die iedereen snapt, gelijk aan de herstelweek van 15 november. Zonder antwoord: 7 dagen.
2. Drie keuzes na het doel (Nieuw doel, Fit blijven, Niets plannen), waarbij Onderhoudsweken opgaat in Fit blijven? Advies: ja. Twee bijna gelijke keuzes naast elkaar is meer tekst zonder winst; de instelling "Na je hoofddoel" bepaalt dan alleen nog welke keuze vooraf gekozen is. Zonder antwoord: zo gebouwd, de instelling blijft staan.
3. Nooit vanzelf afsluiten, en de rij na de herstelperiode alleen nog op Ascend? Advies: ja. Het doel blijft het doel, en een vraag die weken op Vandaag staat is ruis. Zonder antwoord: zo.
4. Uitgestapt of ingekort: vol herstel? Advies: ja, de app weet niet hoe ver je kwam. Het alternatief is een extra vraag.
5. Een tocht krijgt geen tijd en geen notitie, alleen Gelopen, Ingekort of Niet gegaan. Advies: ja, minder tekst.

## 10. Bronnen

Besluiten: `2026-10-22-na-het-hoofddoel.md`, `2026-10-22-na-het-hoofddoel-als-voorstel.md`, `2026-10-31-richting-en-weekbudget.md`, `2026-10-31-zonder-doel-golven-na-akkoord.md`, `2026-11-09-stem-van-ascend.md`, `2026-11-14-racedag-10km.md`, `2026-11-15-na-de-race.md`. Onderzoek: `Doelsoorten duur.md` (3.5, 4.5, 5.5, 6.5), `Doelsoorten berg en buiten.md` (2.6), `Meerdere doelen en prioriteit.md` (regel 2). Code: zie hoofdstuk 2. Backlog: I-253, I-29.
