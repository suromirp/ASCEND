# Ontwerp samenvoegen en bijvullen (I-382 en I-387)

Cartographer, 12 december 2026. Eén ontwerp voor twee punten die dezelfde kern delen: I-382 (een gemiste Upper of Lower samenvoegen met een andere training van dezelfde week) en I-387 (Forge vult een latere training bij voor sets die een gemiste of afgekapte training liet liggen). Dit is een voorstel, geen besluit; het bouwen volgt pas na antwoord op de vragen onderaan en een besluit in `docs/beslissingen/`.

Zekerheid per claim: [Zeker] is in de code gelezen (bestand en regel erbij), [Waarschijnlijk] is een sterke afleiding, [Gok] vult een gat. Onderzoek komt uit `Setrendement en volumeprofiel 2026-12-11.md` (hoofdstuk 4 en 5) en `Kaart Krachtblok en planner 2026-12-11.md`.

## 1. Het antwoord voorop

- De opdracht zegt "uitvoering met `trim` en `addedExercises`". Geen van beide kan dat dragen. [Zeker] `trim` is het inkorten van een horlogelog (`SessionLog.trim`, `src/models/training.ts:454` en `:585`, `src/engine/trimLog.ts`), niets met een training of een sessie te maken; de Kaart vermengde dat met sessies. [Zeker] `addedExercises` is een voorkeur per sjabloon-id, niet per datum: `Record<templateId, oefening-id[]>`, hoogstens 3 per sjabloon en 20 sjablonen, vast 3 sets en altijd priority `accessory` (`src/engine/addedExercises.ts:19-65`). Een samenvoeging van één dag zou daarmee elke volgende Lower ook raken, met drie sets, en bij een tijdsgrens als eerste weer wegvallen.
- Wat wel past, zonder nieuw soort template: één optioneel veld op de rij (`PlannedSession`) dat zegt wat Forge bij die ene training anders doet, plus een verwijzing op de andere rij. Het blijft plan, niet historie. Geen log verandert, geen tweede log, geen zevende uitzondering op append-only. Zie hoofdstuk 4.
- Het tekort is geen Slim-ding. [Zeker] Bij Vast (het advies, `FORGE_MODE_ADVICE`, `strengthSettings.ts:731`) geeft `slimBudgetFor` niets (`forgeSlim.ts:161`). I-387 moet dus op eigen berekening staan, niet op het budget van Slim.
- Bijvullen is al grotendeels gebouwd: `fillByBudget` (`muscleBudget.ts:353`) doet precies "een set erbij op een bestaande oefening, anders twee sets isolatie, nooit boven 10 per spier per training". [Zeker] Het draait nu alleen in de schaduwregel (`budgetShadow.ts:179`). Samenvoegen hergebruikt `trimByBudget` (`muscleBudget.ts:216`) voor het snijden. Er komt dus nieuwe regel rond bestaande rekenkern, geen nieuwe rekenkern.
- I-384 en I-385 zijn nu in bouw in `forgeAdjust.ts` en `muscleBudget.ts` (en I-385 waarschijnlijk in `forgeSlim.ts`). Dit ontwerp wijzigt in die bestanden niets; het leest alleen bestaande exports. Zie hoofdstuk 9.

## 2. Wat er nu is (gelezen in de code)

Gemiste training
- [Zeker] Een gemiste rij is voorbij, zonder log, niet overgeslagen, niet in een pauze en niet lopend in Forge (`sessionStatus.ts#isMissedSession`). De vraag Niet gedaan? komt hoogstens twee dagen en verdwijnt zodra dezelfde training weer aan de beurt is; na een week vervalt alles (`missedTraining.ts:51-58`, `MISSED_MAX_AGE_DAYS` 7).
- [Zeker] Drie wegen bestaan: koppelen van een los log (`linkCandidates`, `missedTraining.ts:200`), vragen of zelf overslaan (`planMissed`, `:229`), en inhalen op een andere dag (`catchUp.ts`, advies MISSED-CATCH-UP in `adviceCompute.ts`). Inhalen schrijft een nieuwe rij met `catchUp: {fromId, fromDate}` en zet de oude op overgeslagen (`models/training.ts`, veld `catchUp`). `catchUpEligibility` (`catchUp.ts:21`) is de bestaande toets wie gemist mag worden ingehaald: niet test, race, vakantie, vaste sport, pauze, vorig-weken-oud.
- [Zeker] Geen weg stopt twee sessies in één. Samenvoegen is nieuw.

Klaar en status
- [Zeker] Klaar is afgeleid: een log wijst naar de rij (`sessionStatus.ts#deriveSessionStatus`). `DisplayStatus` is een lijst met `completed`, `today`, `planned`, `moved`, `skipped`, `missed`, `rest`, `away`, `open`, `before` (`:25`). Een nieuwe stand `merged` is een toevoeging aan die lijst; `DisplayStatus` komt in `WeekIcons.tsx`, `skipReason.ts` en `sessionStatus.ts` voor, maar er zijn ongeveer 128 plekken die `missed` of `skipped` vergelijken. [Waarschijnlijk] Elke plek die "gemist" telt moet `merged` bewust uitsluiten; dat is het grootste raakvlak en voor Warden.

Weekvolume
- [Zeker] `doneThisWeek` telt de krachtlogs van de week tot en met de datum, `plannedThisWeek` de open rijen van de week vanaf vandaag, beide via `forgeSlotsFor` (`budgetShadow.ts:188-226`). Een gemiste rij telt in geen van beide. Het tekort komt dus vanzelf bloot te liggen. Halve sets van andere oefeningen zijn al meegeteld: `slotValue` weegt per spier met `weightOf` (`muscleBudget.ts:61`, `muscleVolume.ts:44`). Daarmee is regel 1 uit het onderzoek ("een tekort dat al door halve sets gedekt is, telt niet") geen extra werk.
- [Zeker] Het weekdoel per spier komt uit `weekAimTargets` (`forgeSlim.ts:118`) en `aimTargets` (`:134`), ook bij Vast. I-385 gaat dat per week laten oplopen; I-387 leest het daarom alleen via die functie, nooit met een eigen getal.
- [Zeker] Constanten: `BUDGET_ADVICE` = groei 10, kracht 8, minimum 4, sessionCap 10, stepFactor 0,2 (`muscleBudget.ts:21`). `KEEP_CORE_SETS` 2.

Wat Forge toont en snijdt
- [Zeker] `forgeShown` (`forgeShown.ts`) is de ene berekening: `forgeSlotsFor` (programma of sjabloon, plus `addedExercises` en `stepSwaps`), de beginnersladder, dan `capSlots` met de tijdsgrens (`capForTemplate`, opties 0 tot 90 minuten, `forgeTimeCap.ts:35`). Bij Slim snijdt `capByBudget` via `trimByBudget`. De kern houdt minstens twee sets. Niets daarvan wordt bewaard: het is steeds opnieuw berekend bij het openen.
- [Zeker] "Kern" is een etiket per oefening: bij het voorbeeld van de wizard krijgt per dag alleen de eerste samengestelde oefening `priority: 'core'`, de rest `accessory` (`weekFromRules.ts:~400-413`, regel waar `core ? 'core' : 'accessory'` staat; de regel "alleen de eerste" volgt uit de Kaart, [Waarschijnlijk]). "Alleen de samengestelde oefeningen" kan daarom niet op de core-vlag. De juiste maat is het bewegingspatroon: `COMPOUND_PATTERNS` in `warmup.ts:18` (squat, hinge, lunge_step, push_horizontal, push_vertical, pull_horizontal, pull_vertical), gelijk aan de privé-set in `weekFromRules.ts:148`. [Zeker]
- [Zeker] Minuten: 3 per samengestelde set, 2 per isolatieset, 8 opwarmen per training (`weekFromRules.ts:150`); Forge zelf leert de echte duur per set uit je logs (`durationLearning.ts#learnedMinutesPerSet`). Voor de tijdwinst gebruik ik de Forge-maat (geleerd, anders duur van het sjabloon gedeeld door de sets), niet de wizard-maat.

48 uur
- [Zeker] De planner kent geen uren maar dagen: `findHeavyConflicts` en `respectsHeavySpacing` (`scheduler.ts:~100-135`) toetsen per zware as (`upperBodyLoad`, `lowerBodyLoad`, via `heavyAxes(template)`); bovenlichaam met de gewone 48 uur (één dag ertussen), benen met een spijkerverbreding naar twee dagen (`scheduler.ts:~100`). Lange duurloop en bergdagen hebben eigen regels (`:328-345`, `weekValidator.ts`). Die regels hergebruik ik, ik reken geen eigen uren.

## 3. De gedeelde kern

Eén puur bestand, `src/engine/forgeShortfall.ts`, dat beide punten gebruiken. Geen React, geen opslag.

Begrippen
- Verlies per spier: wat een gemiste of afgekapte rij die week zou hebben gegeven. Gemist: de waarde van wat Forge die rij zou hebben getoond (`forgeShown` op zijn datum, tijdsgrens inbegrepen; een rij zonder log levert die volle waarde). Afgekapt: de getoonde waarde min de gedane harde sets uit het log. Waarde is altijd `sessionValue` per spier, dus fractionele sets, met `countsAsHardSet` voor wat gedaan is (RIR 4 of lager, `muscleVolume.ts:66`).
- Kreeg: `doneThisWeek` plus `plannedThisWeek`, zonder de training waar het naartoe gaat (`weekSoFarFor`, `budgetShadow.ts:218`).
- Doel: `weekAimTargets`, ook bij Vast.
- Kern per spier: `BUDGET_ADVICE.minimum` (4 voor groei).

Tekort per spier (waarom twee grenzen)
- tekort = max(0, min(verlies, doel min week)), met week = kreeg plus wat de gastrij zelf nog geeft.
- Waarom de min met verlies: zonder die grens zou elke week waarin het blok structureel onder het doel zit steeds "bijgevuld" worden. Alleen wat deze week echt verloren ging mag terug. Waarom de min met doel: wat boven het weekdoel zou uitkomen is geen tekort.
- onder de kern = max(0, min(tekort, kern min week)); erboven = tekort min onder de kern.
- terug = onder de kern helemaal, plus de helft van erboven naar beneden afgerond (instelbaar, hoofdstuk 7). Rekenvoorbeeld: week 1, doel 10, verlies 5, kern 4: tekort 5, onder de kern 3, erboven 2, terug 4.
- Gemist met `forgeMode` Slim of Vast geeft hetzelfde getal: het budget van Slim wordt niet gelezen.

Voorwaarden, in vaste volgorde, met een reden per afwijzing (zodat de tekst kan zeggen waarom er niets komt)
1. Er is verlies voor een spier en het tekort na de grenzen hierboven is minstens één hele set. Anders: stil, geen voorstel.
2. Doel is groei. Bij een krachtdoel (`strengthAim` kracht) komen er geen extra sets; een gemiste krachtsessie gaat via samenvoegen of inhalen, omdat voor kracht de frequentie telt en niet het aantal sets (onderzoek hoofdstuk 5, Pelland 2026).
3. De ontvangende rij is een open krachtrij van dezelfde week (gepland of verplaatst, vandaag of later, geen log, geen open concept), geen test, race, vakantie, vaste sport of pauzedag. Nooit een rij van een andere week.
4. Per spier blijft de ontvangende training onder `sessionCap` 10 (`fillByBudget` B2 doet dat al).
5. 48 uur: de spieren die erbij komen mogen niet binnen 48 uur na een zware training van dezelfde as zitten, en niet de dag voor een zware beendag of tocht voor beensets; via `respectsHeavySpacing` en de beenregels, met een rij waarvan de as de uitgebreide set is (zie hoofdstuk 5).
6. Tijdsgrens: de training blijft binnen `capForTemplate`, en hoogstens 20 procent extra sets op de ontvangende rij (instelbaar; het getal is niet onderzocht, [Gok], het sluit aan bij `stepFactor`).
7. Binnen de week: maandag tot en met zondag van de ontvangende rij (`mondayOfWeek`). Wat niet past vervalt zonder schuld; er komt niets in de volgende week.

Hoe de bijvulstap rekent (I-387)
- Bouw `targets` voor `fillByBudget` zo dat een spier precies stopt waar `terug` ophoudt: doel per spier = week plus terug, nul voor spieren zonder tekort. `maxSets` = min(tijdsgrens in sets, huidige sets plus 20 procent). Dat geeft hetzelfde gedrag als de bestaande V-regels: eerst een set erbij op een bestaande niet-kern-oefening, anders een nieuwe isolatieoefening van twee sets met id `budget:<oefening>` (`FILL_SLOT_PREFIX`).
- Probleem, [Zeker]: `fillByBudget` mag bij te weinig tijd andere sets weghalen (V5, `makeRoom`). Bijvullen mag dat nooit, want het wijzigt de rest van de training stil. Er is geen schakelaar. Ontwerpkeuze: een wrapper in `forgeShortfall.ts` verwerpt een uitkomst waarin `removed` niet leeg is en rekent opnieuw met één set minder terug voor de spier die dat veroorzaakte, tot er niets wordt weggehaald. Later, na I-384 en I-385, een optie `swap: false` in `muscleBudget.ts`.
- Nooit een set op de kern (V3): spieren die alleen een kernoefening hebben, krijgen alleen een nieuwe isolatieoefening.

## 4. Opslagvorm

Besluit: geen nieuw soort template, geen migratie van een bestaande vorm, geen schemaversie. Alleen twee optionele velden op `PlannedSession` (plan, geen historie), met een verdediging bij lezen, precies zoals `fixed`, `amount` en `catchUp` (`models/training.ts:219-254`, `migrations.ts#migratePlannedFixed`, `backupNormalize.ts:69`).

```ts
// Op de rij die de extra oefeningen of sets krijgt (de gastrij blijft zoals hij is).
forgeAdd?: {
  kind: 'merge' | 'topup';
  proposalId: string;            // het voorstel dat Akkoord kreeg (ook het slot)
  at: string;                    // ISO-tijdstip van Akkoord
  from: string[];                // de gemiste of afgekapte rij(en) waar het voor is
  // alleen merge: de eigen oefeningen van deze rij die niet samengesteld zijn vallen weg
  keepOnly?: 'compound';
  // wat erbij komt, ingevroren bij Akkoord zodat een latere wijziging van het doel niets verschuift
  add: Array<
    | { slot: string; templateId: string; sets: number }      // merge: een slot van de gast
    | { slot: string; plus: number }                          // topup: sets erbij op een bestaand slot
    | { exerciseId: string; sets: number }                    // topup: een nieuwe isolatieoefening, slot `budget:<id>`
  >;
  minutes?: { before: number; after: number };               // voor de tekst
};
// Op de gastrij, alleen bij merge.
mergedInto?: { hostId: string; at: string; proposalId: string };
```

Waarom dit en niet de alternatieven
- Een tijdelijk `SessionTemplate`: een derde soort gegenereerd sjabloon naast `tpl_kb_`; `isGeneratedTemplateId` en `deleteGeneratedTemplate` laten het niet toe en het vergroot het wezenprobleem (Kaart hoofdstuk 2). Dat was al uitgesloten.
- Een sleutel in `strengthModel` per rij-id (zoals `lightWeeks`, `strengthSettings.ts:85-100`): de stand `merged` moet in `deriveSessionStatus` zonder instellingen te kunnen, en dat roept ongeveer 128 aanroepers. Ook zet Ongedaan maken al rijen terug via `RecentPlanChange.before` en `written` (`models/planChange.ts`), met de bewaking dat het alleen kan zolang niets gelogd is (`engine/undoGuard.ts`). [Waarschijnlijk] Dat is precies wat hier nodig is.
- Waarom een veld op de gastrij: zonder dat zou elke plek die "gemist" afleidt moeten zoeken in de rij van de gastheer.

Wat de velden betekenen
- `forgeAdd` is geen log en geen geschiedenis. Nooit schrijft een stap een `SessionLog`. Het blijft staan als de rij overgeslagen wordt of verdwijnt; dan is het veld gewoon weg met de rij. Er komt geen zevende uitzondering op append-only. [Zeker] "Zes uitzonderingen" in CLAUDE.md gaan over logs; deze velden raken er geen.
- Het log van de gastheer krijgt de oefeningen die je echt deed (`strengthData`), dus het weekvolume (`muscleVolumeByWeek`) klopt vanzelf. [Waarschijnlijk] Een volgende keer dat de gast-Upper aan de beurt is komt de vorige prestatie per oefening, niet per sjabloon, uit je logs (`strengthHistory.ts#exerciseKey`, eerste id, dan naam); een test hoort dat vast te leggen.
- Slot: `lock: { by: 'proposal', proposalId }` bij Akkoord, zodat de automatische planning de rij niet verplaatst of opnieuw indeelt (`PlanLock`). Verplaatst de eigenaar hem zelf, dan gaat de samenvoeging mee; de 48 uur wordt dan niet opnieuw getoetst. Dat is een bewuste beperking, hoofdstuk 10.
- Migratie: een `migratePlannedForgeAdd` naast `migratePlannedFixed`, in de keten van `backupNormalize.ts:69`. Een kapot veld (onbekende soort, `from` leeg, een `mergedInto` zonder wederkerige `forgeAdd`, een `add` met 0 sets) wordt weggelaten en telt als overgeslagen veld, de rij blijft. Oude back-ups hebben de velden niet en blijven importeerbaar. Een regel in de kop van `migrations.ts`.

### De stand "samengevoegd" (afgeleid, niet bewaard)

Eén nieuwe waarde in `DisplayStatus`: `merged`. `deriveSessionStatus` geeft die als de gastrij een `mergedInto` heeft, de gastheer bestaat, niet overgeslagen is en wederkerig naar hem terugwijst, en de gastrij zelf geen log heeft. Met een eventuele toevoeging `pending` zolang de gastheer nog geen log heeft.
- Gastheer gedaan: gast toont Samengevoegd (rustige ijsblauwe statuschip, geen mint), telt als niet gemist en niet als aparte training, en telt geen volume (dat zit in het log van de gastheer).
- Gastheer nog niet gedaan en de dag is niet voorbij: gast toont Samengevoegd met de dag van de gastheer; hij krijgt geen vraag Niet gedaan?, geen inhaaladvies en geen koppelvoorstel (hij hoort in `busy` van `planMissed` en niet in `catchUpEligibility`).
- Gastheer overgeslagen, verdwenen, of voorbij zonder log: de samenvoeging is vervallen en de gast leest weer als gemist, binnen zijn week van zeven dagen. Niets wordt herschreven, alleen de afleiding verandert. Dat is precies de afleiding die CLAUDE.md vraagt ("klaar is nooit een vlag").
- Tel: een rij met `merged` telt in de weekterugblik (`weekLogs.ts#leftOutOfCount`), de ring in Week en de reeks (`streak.ts`) als gedekt maar niet als extra training; welke van de twee precies is vraag 3 hieronder.

## 5. I-382 samenvoegen, uitgewerkt

Wanneer er een voorstel komt
- Gast: een gemiste rij van deze week die `catchUpEligibility` toelaat (dus geen test, race, vakantie, vaste sport, pauze) en waarvan het sjabloon een gymkrachttraining is (`templateRoles.ts#isGymStrengthTemplate`), met Upper of Lower als dagsoort (`blockLayout.ts`, `boven`, `onder`, en de volle lichaamsvarianten).
- Gastheer: een andere open gymkrachtrij van dezelfde week, vandaag of later, zonder log of open concept. Hij hoeft niet de andere helft van het paar te zijn: elke gymkrachtrij mag, omdat de regels hieronder het toetsen. Past er niets, dan komt er geen voorstel.
- Plaats in de app, [Gok], voor Pathfinder: een actie Samenvoegen naast Inhalen in het blad van een gemiste rij in Week (`moveActions.ts`, `catchUp.ts`), en een automatisch voorstel op Vandaag alleen als inhalen geen dag vindt (de `tryMove` in `adviceCompute.ts` komt niet uit). Eén kaart tegelijk, bestaande volgorde: koppelen gaat voor, dan inhalen, dan samenvoegen, dan bijvullen.
- Nooit stil: altijd een `PlanChangeProposal` met Akkoord en Liever niet, nieuwe trigger `sessions_merged` in `EngineEvent` (`models/planChange.ts`), `migratePlanChangeProposal` krijgt niets nieuws omdat de trigger een tekstwaarde is, maar een test moet het oude voorstel zonder de trigger bevestigen.

Wat samengevoegd wordt
- De oefeningen van beide rijen die samengesteld zijn (`COMPOUND_PATTERNS` via de oefening achter het slot, `exerciseKey`). Hulp- en isolatieoefeningen van beide vallen weg, ook de eigen van de gastheer; het sjabloon van de gastheer zelf verandert niet (`keepOnly: 'compound'`).
- Volgorde: de oefeningen van de gastheer eerst, dan die van de gast (een beenlift niet achteraan).
- Sets: eerst alles op de voorgeschreven sets; past het niet in de tijdsgrens, dan `trimByBudget` met `maxSets` uit de tijdsgrens, `targets` het weekdoel en `weekSoFar` de rest van de week (`keep` laat bij een bergdoel de bergspieren gaan als laatste). Kern houdt twee sets, een spier blijft op zijn minimum zolang het past (de bestaande snijregel). Het onderzoek wil per hoofdlift 1 tot 2 zware sets en per spier ongeveer 2 directe sets in zo'n sessie (hoofdstuk 4); dat is wat de bestaande regel bij een korte tijdsgrens al doet. [Waarschijnlijk]
- Tijdsgrens: `capForTemplate` van de gastheer, met beenregel (`isLegHeavyTemplate`) omdat een samengestelde sessie meestal een beenlift heeft. Staat die op 0 (geen grens), dan geldt voor samenvoegen een eigen bovengrens, advies 90 minuten (het hoogste van `TIME_CAP_OPTIONS`), instelbaar. Zo kan "geen grens" nooit een training van twee uur opleveren.

Tijdwinst
- tijdwinst = (minuten gastheer plus minuten gast, zoals ze apart zouden gaan: geleerde duur of sjabloon) min (opwarmen eenmaal plus samenvoegen-sets maal minuten per set). De opwarmen telt in beide gevallen: 8 minuten spaart de tweede opwarming. [Zeker] `MIN_PER_SET.warmup` is 8.
- Eerlijk gerekend: het voorbeeld in de tekst gebruikt de vergelijking "allebei volledig doen", want de gast is al gemist. Een kortere vergelijking (tegen alleen de gast apart inhalen) is een ontwerpkeuze die de eigenaar kan maken; het advies is allebei volledig, omdat dat de zichtbare winst is.

48 uur
- De samengestelde rij belast de assen van beide sjablonen. De toets draait met een virtueel sjabloon: `{ ...gastheer, baseStressProfile }` waarin elke as `heavy` is als hij dat bij de gastheer of de gast was (`stressProfile.ts#resolveEffectiveStressProfile`, `scheduler.ts#heavyAxes`). Dat gaat door `respectsHeavySpacing` met de andere rijen van de week en de logs, voor de datum van de gastheer. Slaagt dat niet, dan geen voorstel voor die gastheer; een andere gastheer kan wel.
- Beenregel rond lange duurlopen en bergtochten (`leavesNextHardFresh`) geldt als de samengestelde rij een beenlift heeft.
- Uitkomst: één dag ertussen voor bovenlichaam en twee voor benen na een piek (de bestaande regel). Geen uren, want de planner kent die niet. [Zeker]

Weekvolume en eerlijkheid
- Zonder hulpoefeningen komen spieren onder hun doel. Het voorstel noemt de spieren die onder hun minimum (4) eindigen via `budgetLine` (`muscleBudget.ts:287`, `belowMin`): "Je mist deze week ongeveer 6 sets biceps." Week per spier toont hetzelfde tekort. Dat is de prijs en hij staat in de tekst.
- Samenvoegen en bijvullen vullen elkaar niet aan binnen één voorstel: het verlies van een samengevoegde gast telt voor bijvullen niet (de samengestelde lifts zijn gedaan, de rest is bewust gevallen). Een gastrij met `mergedInto` is daarom uitgesloten van het verlies in I-387.

Wat Akkoord doet
1. Schrijft in één transactie de gastheer (`forgeAdd`, `lock`) en de gast (`mergedInto`), plus het voorstel als record.
2. Maakt een `RecentPlanChange` met `before` (beide rijen zoals ze waren) zodat Ongedaan maken ze terugzet, alleen zolang de gastheer niet gelogd is (`undoGuard`). Een log schrijft niets van dit alles.
3. Zet de gast in `busy`/uit de gemiste kaart.

## 6. I-387 bijvullen, uitgewerkt

Gemist is eenvoudig, afgekapt niet.
- Gemist: de rij zonder log, voorbij, in aanmerking volgens `catchUpEligibility` (dus geen test, race of pauze), en niet `mergedInto` of overgeslagen. Verlies = de getoonde waarde. Een rij die jij zelf op overgeslagen zette telt niet: dat was jouw keuze, niets halen.
- Afgekapt: [Waarschijnlijk] kan nu niet betrouwbaar, omdat Forge niet bewaart wat het bij de start toonde. `forgeLog` kent de gebeurtenissen na de start (`toegevoegd`, `weggehaald`, ...) maar niet het totaal bij de start (`models/forgeLog.ts:4`). Teruggerekend met `forgeShown` op de datum klopt het niet als de tijdsgrens, het doel of je instellingen sindsdien veranderden. Voorstel: eerst alleen gemist (stap 4 van de bouwvolgorde), en afgekapt pas na één klein afgeleid feit op nieuwe logs: per oefening de sets die Forge bij de start toonde (`SessionLog.shownSets`, alleen erbij, nooit herschreven, oude logs tellen niet als afgekapt, geen migratiestap voor oude logs). Dat vraagt een besluit; zie vraag 4. Tot dan telt een tijdsgrens-inkorting nooit als verlies, want chasen van wat de tijdsgrens zelf wegsneed is rond.

Wat het voorstel doet
- Bij Akkoord komt een `forgeAdd` met `kind: 'topup'` op de ontvangende rij, met de sets die `fillByBudget` koos, vastgezet op dat moment. Forge toont ze met de bestaande redenzinnen (`forgeReasons.ts:156`, reden `tekort`): "Bijgevuld voor je gemiste Upper: 2 sets rug." De gastrij blijft gemist; bijvullen is volume herstellen, geen vervanging van een training.
- Welke rij ontvangt: de eerste open krachtrij in de week die voldoet aan alle voorwaarden uit hoofdstuk 3, in volgorde van datum; zijn er twee, dan de rij met de meeste ruimte (laagste vulgraad voor de spieren met tekort). Eén ontvanger per voorstel.
- Nooit stil, nooit tijdens de training zelf aanpassen: het voorstel komt vooraf (bij het gemist-raken en bij het openen van Forge de dag zelf als het nog niet beslist is). Past bij A3 in `forgeSlim.ts:7` ("dat komt later en dan alleen via een voorstel"); na bouwen wordt die zin bijgewerkt (pas na I-385, ander bestand in bouw).
- Past het niet (geen ontvanger, geen tekort, bij een krachtdoel), dan komt er niets en zegt Week per spier alleen het tekort; geen kaart.

Past bij I-384
- I-384 laat Forge in de training zwaarder voorstellen voor alle open sets. Bijgevulde sets zijn open sets zoals elke andere; ze krijgen hetzelfde gewichtsvoorstel. Er is geen bestandsconflict (ik raak `forgeAdjust.ts` niet aan), wel een volgorde: de bijgevulde sets moeten bestaan voor de training start, dus de bouw van I-387 stap 3 gaat voor of na I-384, nooit midden erin zonder afstemming.

## 7. Instellingen

Alles instelbaar met advies als standaard en één zin uitleg (CLAUDE.md). Verklaring in `src/engine/settingsDefs/forge.ts`, waarde in `engine/settingsSummary.ts`, groepspagina `src/components/settings/groups/ForgeGroup.tsx` met blad in `ForgeSheets.tsx`. Opslag in `StrengthSettings` (`strengthSettings.ts:~425-450`, normalisatie `:1043`, standaard `:1137`, `FORGE_SLIM_KEYS` in `migrationsSettings.ts:262`, `backupClean.ts:703`), zoals `forgeWhenStuck`. [Zeker] Een nieuwe voorkeur krijgt een verklaring en een terugzetknop en gaat dan vanzelf mee in de back-up (werkbriefje historie-en-logs, valkuil Instellingen = Vervangen).

- Gemiste trainingen samenvoegen voorstellen: aan (advies) of uit. Uitleg: "Als inhalen niet past, stelt ASCEND voor de zware lifts van twee trainingen samen te doen."
- Hoogstens bij samenvoegen: je tijdsgrens (advies), of 75 of 90 minuten. Uitleg: "Zo wordt een samengevoegde training nooit langer dan je wilt." Bij je tijdsgrens op geen grens geldt 90.
- Gemiste sets bijvullen voorstellen: aan (advies) of uit. Uitleg: "Een gemiste training kan sets achterlaten; Forge stelt voor ze later in dezelfde week bij te vullen."
- Hoeveel extra: 10, 20 (advies) of 30 procent erbij op die training.
- Hoeveel van het tekort boven je kern: niets, de helft (advies), alles. Het tekort onder je kern komt altijd helemaal terug.
- Afgekapte trainingen meetellen (pas met stap 7): aan (advies).
- De 48 uur is geen instelling: het blijft de bestaande regel.

## 8. Schermen en tekst

Taal: je/jij, kort, droog feit eerst, geen gedachtestreepjes, knoppen in zinsletters: Akkoord en Liever niet. Tokens uit `src/index.css`, geen hex. Eén mint accent per scherm: alleen de knop Akkoord. IJsblauw alleen voor de stand Samengevoegd (status). Amber voor een tekort onder het minimum. Tikdoelen 44 bij 44, niets onder 12 px. Een nieuw blad gaat door `useSheetClose`, heeft `ref={sheetRef}` en `<SheetGrip />`; primitives uit `ui.tsx`, `TextButton.tsx`, `SkyBand.tsx`. Een knop die wacht heeft een tijdsgrens en een zichtbare uitkomst.

Voorbeeldteksten (cijfers verzonnen):
- Voorstel samenvoegen. Titel: "Upper en Lower samen". Regel: "Je Upper is gemist. Op donderdag kun je de zware lifts van Upper en Lower samen doen: 62 minuten in plaats van 105. Je wint 43 minuten." Gevolg: "De losse oefeningen van beide trainingen vallen weg. Je mist deze week ongeveer 6 sets biceps en 4 sets triceps." Knoppen: Akkoord, Liever niet. Daaronder een infoknop "Waarom kan dit?" met één zin: "Je spieren krijgen dezelfde zware lifts één keer deze week; wat wegvalt is vooral bijwerk."
- Voorstel bijvullen. Titel: "Sets bijvullen". Regel: "Je Upper is gemist. In Lower van donderdag kunnen 2 sets rug en 2 sets biceps erbij. Je trainingstijd blijft binnen je grens." Gevolg: "Je zit dan op 12 sets in plaats van 10 voor die training." Knoppen: Akkoord, Liever niet.
- Week, rij van de gast: stand Samengevoegd (statuschip) met "in Lower van donderdag". Geen rij Niet gedaan?. Een uitlegblad via `ProposalSheet`-patroon vergelijkbaar met de bestaande voorstelbladen (`proposalPreview.ts`), zodat het blad niet nieuw hoeft te zijn. [Gok]
- Forge, bij de gastheer: een regel "Samengevoegd met je Upper" en per bijgevulde of toegevoegde oefening de bestaande redenregel. Het blad Verloop (I-341) krijgt geen nieuw teken in dit voorstel.
- Een vraag aan de eigenaar, wanneer mogelijk, gaat met `AskUserQuestion`; in de app geen vraag zonder antwoord dat het advies al doet.

## 9. Bestanden die geraakt worden

Nieuw
- `src/engine/forgeShortfall.ts` (verlies, tekort, voorwaarden, bijvulstap via `fillByBudget`).
- `src/engine/mergeSessions.ts` (selectie van samengestelde oefeningen, snijden via `trimByBudget`, tijdwinst, 48 uurtoets met virtueel sjabloon).
- `src/engine/mergeProposal.ts` en `src/engine/topUpProposal.ts` (het `PlanChangeProposal`, de tekst, de Akkoord-schrijfactie), naar het voorbeeld van `weekFixProposal.ts`.
- Opslag: `src/storage/mergeSessions.ts` (één transactie over beide rijen, naar het voorbeeld van `storage/missedTraining.ts#linkLogNow`) en zijn terugzetfunctie.
- Tests naast elk bestand.

Gewijzigd
- `src/models/training.ts` (twee optionele velden), `src/models/planChange.ts` (twee triggers), `src/storage/migrations.ts` en een nieuwe migratiefunctie naast `migrationsSports.ts`, `src/storage/backupNormalize.ts`.
- `src/engine/sessionStatus.ts` (de stand `merged`, de rij `busy`), `src/engine/missedTraining.ts` (gast uitsluiten), `src/engine/catchUp.ts` (gast niet inhaalbaar), `src/engine/weekList.ts`, `weekLogs.ts`, `streak.ts` en de plekken die `missed` tellen (grep `status === 'missed'`, ongeveer 128 treffers, door de bouwer na te lopen), `components/WeekIcons.tsx`, `engine/skipReason.ts`.
- `src/engine/forgeSlots.ts` (`forgeSlotsFor` krijgt een vierde, optioneel argument of een rij-variant, zodat de ontvangende rij zijn extra krijgt) en alle aanroepers die het weekvolume rekenen: `budgetShadow.ts:137` en `:214`, `components/forge/useMuscleWeek.ts:76`, `engine/forgeShown.ts:44`, `components/forge/useBlockEnd.ts:62`, `StepProposalNotice.tsx`, `useLadderAddProposal.ts`, `useMountainMuscleProposal.ts`, `engine/skillGoal.ts:115`. Zonder dat laat Week per spier de bijgevulde sets als tekort zien terwijl ze gepland staan. [Zeker] De negen aanroepen (acht bestanden) zijn met grep gevonden.
- `src/engine/weekValidator.ts` en `scheduler.ts` alleen lezen; geen wijziging in stap 1 tot 5 (hoofdstuk 10).
- Instellingen: `settingsDefs/forge.ts`, `settingsSummary.ts`, `strengthSettings.ts`, `migrationsSettings.ts`, `backupClean.ts`, `ForgeGroup.tsx`, `ForgeSheets.tsx`.
- Docs: werkbriefjes `planning`, `week`, `forge`, `historie-en-logs` (regel dat de velden plan zijn en er geen zevende uitzondering is), besluit in `docs/beslissingen/`, regel in `docs/kennisindex/bronnen.json`.

I-384 en I-385 zijn nu in bouw in `forgeAdjust.ts` en `muscleBudget.ts`. Ik wijzig `forgeAdjust.ts` niet. In `muscleBudget.ts` wijzig ik niets; ik gebruik `trimByBudget`, `fillByBudget`, `sessionValue`, `weekValue`, `slotValue`, `budgetLine` en `BUDGET_ADVICE` zoals ze nu zijn. Verandert I-385 een van die handtekeningen, dan breekt `forgeShortfall.ts` met een typefout en dat is het signaal. In `forgeSlim.ts` komt alleen de commentaarregel over A3 te veranderen, en die pas na I-385, omdat I-385 daar waarschijnlijk `aimTargets` wijzigt (de Kaart noemt dat de natuurlijke plek). Het weekdoel lees ik alleen via `weekAimTargets`, zodat het oplopende doel van I-385 vanzelf meekomt.

## 10. Risico's en wat niet gecontroleerd is

- De grootste: een nieuwe stand in `DisplayStatus`. Elke plek die "gemist" of "overgeslagen" telt moet bewust `merged` kiezen. Daarom een scan-test zoals `exerciseCorrection.scan.test.ts`: een lijst plekken die de stand mogen lezen, en een test die faalt bij een nieuwe plek zonder reden. Warden en Lookout beide.
- De 48 uur voor een samengestelde rij die jij zelf later verplaatst: `weekValidator` en `scheduler` lezen het stressprofiel van het sjabloon (`templateMap.get(s.templateId)`), niet van de rij, dus een verplaatste samenvoeging wordt als gewone Lower getoetst. Ik laat dat in stap 1 tot 5 zo en noem het in de tekst van het voorstel niet. Een latere stap kan een rij-profiel laten meetellen. [Waarschijnlijk] Dat is een bekende beperking, geen bug, zolang het slot van het voorstel de automatische planning ervan afhoudt.
- `forgeSlotsFor` heeft negen aanroepers. Vergeten wordt de bijvulling onzichtbaar op één scherm. Een test per aanroeper met een rij met `forgeAdd`.
- Eerste snede op `fillByBudget`: het weigert een set op een kernoefening. Een spier met alleen een kernoefening krijgt dus een nieuwe isolatieoefening of niets. [Zeker] voor de code, de keuze zelf is een gok.
- Golden scenario's A en C van `planGolden.test.ts` bewegen niet: bijvullen en samenvoegen lopen na Akkoord, buiten de planner.
- Niet gecontroleerd: niets gebouwd of getest (geen `npm ci`, geen vitest); het voorstel is uit het lezen van de code. Niet gelezen: `proposalEngine.ts`, `weekFixProposal.ts`, `moveActions.ts` (alleen de naam en de plek via grep); de plaats van de kaart op Vandaag en de actie in Week is daarom [Gok] en een taak voor Pathfinder voor de bouw (nieuw voorstel en een nieuwe actie). Geen echte data van de eigenaar gezien: of een gemiste Upper meestal een gastheer in dezelfde week heeft, is onbekend. De 20 procent en "de helft" zijn niet onderzocht (onderzoek hoofdstuk 5, [Gok]).

## 11. Tests

Engine, puur (vitest)
- `forgeShortfall`: het rekenvoorbeeld uit hoofdstuk 3; tekort gedekt door halve sets telt niet; onder de kern helemaal, erboven de helft naar beneden; 20 procent; sessionCap 10; kracht geeft niets; Slim en Vast geven hetzelfde; een rij van vorige of volgende week wordt nooit ontvanger; afgekapt telt niet voor stap 4; `removed` is altijd leeg bij bijvullen.
- `mergeSessions`: alleen `COMPOUND_PATTERNS`; hulpoefeningen van beide weg, gastheer eerst; tijdwinst klopt met de geleerde duur; tijdsgrens 0 valt terug op 90; 48 uur met een bovenlichaamrij een dag eerder en een beenrij na een piek; de gast voldoet aan `catchUpEligibility`; een gast met `mergedInto` telt niet als verlies.
- `deriveSessionStatus`: gast `merged` met een log van de gastheer, zonder, gastheer overgeslagen of weg, niet wederkerig, gast zelf heeft een log.
- Migratie: ronde trip, kapotte `forgeAdd`, oude back-up zonder velden, `backupNormalize`.
- Scan: geen module in `merge*`/`forgeShortfall` schrijft een `SessionLog`; de `merged`-scan hierboven.
- Opslag: één transactie met een fout halverwege zet alles terug; Ongedaan maken alleen vóór het log.
- `planGolden.test.ts` onaangeroerd.

Controles na elke stap: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk` (elk verschil verklaard), `npm run kennisindex:vergelijk`.

## 12. Bouwvolgorde

Poorten volgens CLAUDE.md: engine, opslag en planner krijgen Warden en Lookout; de nieuwe flow krijgt Pathfinder vooraf. Eén Warden en één Lookout per bouwmoment.

0. Besluit schrijven (`docs/beslissingen/`), antwoord op de vragen hieronder. Pathfinder vooraf over de plaats van de kaart en de actie. Geen code.
1. Basis, serieel: de velden, de migratie, de stand `merged` in `deriveSessionStatus`, de scan-test, de uitsluiting uit gemist en inhalen. Daarna kan alles verder.
2. Parallel A: `forgeShortfall.ts` met tests. Parallel B: `mergeSessions.ts` met tests. Ze delen alleen de types uit stap 1.
3. `forgeSlotsFor` en de negen aanroepers laten de rij-extra meetellen, zodat Forge, Vandaag en Week per spier hetzelfde tonen. Hier kan I-384 in Forge raken: afstemmen met die bouwer.
4. De voorstellen en het schrijven met Ongedaan maken: eerst samenvoegen (I-382), dan bijvullen voor gemist (I-387). De teksten, de actie in Week en de kaart op Vandaag.
5. Instellingen (kan parallel aan 4 zodra stap 1 klaar is; geen raakvlak buiten `ForgeGroup.tsx`).
6. Docs: werkbriefjes, besluit, `bronnen.json`, `kaart:vergelijk`, `kennisindex:vergelijk`.
7. Later, apart besluit: afgekapt meetellen met het feit `shownSets`; en een kern-lift meenemen bij een krachtdoel (samenvoegen met één slot).

Parallel in één bouwmoment: 2A en 2B, en 5 naast 4. Serieel: 1, dan 3, dan 4.

## Vragen aan de eigenaar (voor de bouw)

1. Het backlogpunt zegt "uitvoering met `trim` en `addedExercises`". Die twee dragen een samenvoeging van één dag niet (zie hoofdstuk 1). Advies: twee optionele velden op de geplande rij, geen nieuw sjabloon, geen log geraakt. Zonder antwoord bouwt de bouwer dat, want het is de enige vorm die de eisen van I-382 haalt.
2. Samenvoegen alleen binnen dezelfde week als de gemiste training? Advies: ja, gelijk aan de weekgrens van bijvullen en het gemist-venster. Zonder antwoord ja.
3. Telt een samengevoegde gast in de weekring en de reeks als gedekt? Advies: telt als niet gemist en niet als extra training, zodat de reeks niet breekt en niets dubbel telt. Zonder antwoord dat.
4. Afgekapte trainingen: akkoord met een klein extra feit op nieuwe logs (hoeveel sets Forge bij de start toonde), alleen erbij, pas in een later besluit? Advies: ja, maar niet in dezelfde bouwronde als gemist. Zonder antwoord telt alleen gemist.
