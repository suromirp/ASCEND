# Ontwerp Slaap en doeltijd

14 december 2026. Ontwerpronde in opdracht van de coördinator, op verzoek van de eigenaar ("denk ze goed uit en zorg dat het logisch is en past bij onderzoek"). Er is niets gebouwd en niets in `src/` aangeraakt. Twee punten: I-433 (slaap als patroon, en slaap als eigen doel) en I-435 (een eerlijke regel over de verwachte tijd bij een doeltijd, zonder te zeuren).

Basis: de tak `claude/ontwerp-slaap-doeltijd` vanaf `956c7cc1382a09779ec9d84b91ba59040885df08`. De punten I-433 en I-435 staan op die commit nog niet in `docs/backlog.md`; de tekst hieronder komt uit de opdracht van de coördinator, die ze van de eigenaar kreeg. Het nieuwe onderzoek staat in `docs/onderzoek/Slaappatroon en doeltijd 2026-12-14.md`. Bij elke keuze hieronder staat de sterkte van het bewijs zoals in de andere onderzoeksrapporten: sterk, matig, zwak, expert of afgeleid. Waar een getal een eigen keuze is, staat dat erbij.

Voorbeeldgetallen zijn nagemaakt. De doeltijd van 45:00 op een 10 km en de datum 20 maart staan al in de besluiten van 28 oktober en in de testdata; de testtijden hieronder zijn verzonnen.

## Het onaangename eerst

1. De korte-nachtregels van nu zijn blind voor wie structureel kort slaapt. De vraag "Klopt dat?" komt bij een nacht onder 4 uur of onder de helft van je eigen gemiddelde van 28 dagen. Wie weken lang 5 uur 45 slaapt, krijgt een eigen gemiddelde van 5 uur 45: dan is elke nacht "normaal". Alleen de vaste grens van 6 uur ziet dat nog, en die ziet één nacht tegelijk, nooit een reeks. De eigenaar heeft dus gelijk dat de app alleen naar een losse korte nacht kijkt.
2. De stilte na Liever niet bij een doeltijd is geen fout maar het besluit van 28 oktober, op verzoek van de eigenaar zelf: "Het doel blijft het doel, hoe onrealistisch de app dat ook vindt." Eén Liever niet geldt voor dat getal voor altijd, ook als de wedstrijd nog maar tien weken weg is en de test een gat van tien minuten laat zien. Wat nu vraagt om een besluit is dus een afweging tussen twee dingen die de eigenaar allebei wil: nooit stil bijsturen en toch eerlijk blijven. De oplossing hieronder verandert het voorstel niet, maar voegt een vraagloze feitenregel op vaste momenten toe.
3. Ik kon niet zien wat de eigenaar precies ziet na twee keer Liever niet. Een back-up van de eigenaar staat niet in deze sessie. Uit de code volgt: het voorstel TARGET-TIME zwijgt na één Liever niet voor dat getal, en de kaart op Ascend toont "Verwacht nu ..., doel ..." alleen als er een testloop meetelt. Zonder tellende test staat er "Nog geen testloop". Waarom het twee keer was (een tweede Liever niet kan alleen bij een andere doeltijd) weet ik niet; dat staat als vraag onderaan.

## Deel A. Slaap als patroon en als eigen doel (I-433)

### A1. Wat de eigenaar nu ervaart en wat de code nu doet

De eigenaar wil structureel kort slapen zien, laten meewegen in hoeveel er gepland wordt en slaap als doel kunnen kiezen. Nu gebeurt dit:

- Het horloge geeft een nacht door als `RecoveryMetric.sleepMinutes` (`src/models/metrics.ts`), met een `source`. Intervals.icu (`integrations/intervalsIcu.ts`) en Health Connect (`integrations/healthConnect.ts#asleepMinutes`) vullen hetzelfde veld. Er is dus al een generieke vorm; er is geen leveranciersveld.
- `engine/shortNight.ts#isDoubtfulShortNight` maakt van een nacht een vraag onder 240 minuten of onder de helft van je eigen gemiddelde (minstens 7 dagen). De vraag heet "Klopt dat?" met Klopt en Niet goed gemeten (`2026-10-25-korte-nacht-vragen.md`, `2026-11-18-slaap-zelf-niet-goed-gemeten.md`). Een oordeel Niet goed gemeten laat die nacht uit je gemiddelden vallen (`judgmentsInUse`, `ignoredNightDates`).
- `engine/wellnessCheck.ts#sleepLine` zet een let op bij een nacht onder `SHORT_NIGHT_MINUTES` (360). Het eigen gemiddelde is `BASELINE_DAYS` (28 dagen) met minstens `MIN_BASELINE_DAYS` (7).
- `engine/morningRule.ts` (twee van drie) telt slaap als afwijkend onder 6 uur of minstens een uur korter dan je gemiddelde, en vraagt dan "Ben je moe?".
- `engine/influence.ts#derivedFactEntries` telt een nacht onder 6 uur als feit "Kort geslapen" in Wat doet dit met je.
- De ochtendcheck bewaart een gevoel (`SleepFeeling`: goed, gewoon, matig, slecht), geen uren.
- De planner leest slaap nergens. Alleen de ochtend zelf kan een voorstel geven (`engine/adviceMorning.ts`, regel MORNING-CHECK, per dag). Er is geen regel die over weken kijkt.
- Er is geen doel voor slaap. De doelsoorten (`GOAL_KIND_IDS` in `models/goals.ts`) zijn trainingsdoelen met een datum; het enige doel zonder datum dat niets plant is de Vaardigheid (`models/skillGoals.ts`, eigen opslag, de planner leest het nergens).

Wat dat de eigenaar oplevert: een losse korte nacht wordt gezien en bevraagd; twee weken van 6 uur 10 gebeurt zonder dat iemand het zegt, en het plan blijft even vol.

### A2. Wat onderzoek en bestaande besluiten zeggen

Bestaand, en dit ontwerp spreekt het niet tegen:

- Eén nacht van 6 uur of minder verlaagt de prestatie de volgende dag gemiddeld 7,56%, vooral bij te vroeg opstaan en bij sessies later op de dag (Craven e.a. 2022; bewijs: sterk voor het effect, matig voor de 0,4% per uur). De BJSM-consensus wil een individuele slaapbehoefte, geen vaste 7 tot 9 uur (Walsh e.a. 2021; bewijs: expert). Bij 95 duursporters hing minder dan 7 uur in de week ervoor samen met meer blessurerisico (Johnston e.a. 2020; bewijs: zwak tot matig). Bij adolescente sporters ging minder dan 8 uur samen met 1,7 keer zoveel blessures (Milewski e.a. 2014; bewijs: matig, alleen adolescenten). Alles uit `docs/onderzoek/Aanvullend onderzoek GR5 voorbereiding.md`.
- Regel C1 uit datzelfde rapport: onder 6 uur blijft rustig werk staan en gaan intervallen en zware topsets omlaag; **gemiddeld minder dan 7 uur over 7 dagen geldt als oranje signaal** (bewijs: sterk voor het effect, afgeleid voor de regel). Dit is het ankerpunt voor het patroon hieronder: ik bouw voort op die 7 uur en 7 dagen, ik verzin geen nieuwe grens.
- Voor één persoon werkt een korte vraag over slaap tegenover normaal beter dan een lange vragenlijst, en het bewijs voor korte losse vragen is zwak (`docs/onderzoek/Pijn spierpijn en vermoeidheid melden.md`; Jeffries e.a. 2020, Saw e.a. 2016).
- De horlogenacht is een schatting: Garmin telt een nacht met het horloge van de pols als kort, en de fasen van een consumentenhorloge zijn "een richting, geen meting" (`Alcohol en herstel.md`; bewijs: expert). Daarom bestaat Niet goed gemeten, en dat blijft de uitgang.
- "Slaap sparen" in de week voor een tocht heeft geen eigen regel (`Kansen 11 november training.md`; bewijs: zwak).
- Alcohol, wiet of een andere reden wordt nooit zelf genoemd of afgeleid (`werkbriefje lichaam-en-herstel`, Nooit). Een slaappatroon mag dus nooit een oorzaak raden.

Nieuw (rapport `docs/onderzoek/Slaappatroon en doeltijd 2026-12-14.md`, met zijn eigen lijst van wat niet gelezen of niet gevonden is):

- Een patroon van weken is minder goed onderzocht dan één nacht, maar wijst dezelfde kant op. Twee weken 6 uur per nacht geeft op aandachtstaken evenveel verlies als een of twee nachten zonder slaap, en je merkt het zelf nauwelijks (Van Dongen e.a. 2003; bewijs: matig, uit eerdere kennis, niet opnieuw gelezen). Bij duursporters ging gemiddeld minder dan 7 uur in de 14 dagen ervoor samen met ongeveer 1,5 keer zoveel nieuwe blessures (Johnston e.a. 2020; bewijs: zwak tot matig, de samenvatting drukt het interval omgekeerd af). Onder 6 uur als weekgemiddelde ging samen met ruim vier keer zoveel kans op verkoudheid (Prather e.a. 2015; bewijs: matig, brede marge). Alles observationeel.
- Studies gebruiken bijna altijd de grenzen 6 en 7 uur en vensters van 7 of 14 dagen (bewijs: matig). Het venster van 14 nachten is dus een verfijning van C1, geen tegenspraak.
- Hoeveel je moet terugschalen bij chronisch korte slaap is niet onderzocht (bewijs: ontbreekt). De effecten zitten vooral in hoe zwaar het voelt en in lang submaximaal werk, en een harde sessie lijdt meer later op de dag (Roberts 2019, Fullagar 2015, Craven 2022; bewijs: matig). Daaruit volgt een afgeleide keuze: de intensiteit beschermen, het volume laten staan.
- Slaapverlenging is de best onderbouwde ingreep (Bonnar 2018, Roberts 2019; bewijs: matig). Regelmaat voorspelt gezondheid op lange termijn, maar is voor sportprestatie niet onderzocht (Windred 2024; bewijs: matig, voor prestatie ontbreekt het).
- Een horloge meet de duur redelijk en de fasen slecht; een Garmin schatte de slaap gemiddeld 42 minuten te lang (Kainec 2024, ouder model, één nacht per persoon; bewijs: zwak tot matig). Daarom geen fasen, geen slaapscore en geen grens boven 7 uur. Dagelijks sturen op een horlogecijfer (orthosomnie) is dun onderbouwd (Baron 2017, drie patiënten) maar reden genoeg voor een doel zonder reeks en zonder score.

### A3. Het ontwerp

Wat blijft: alle bestaande korte-nachtregels (de vraag onder 4 uur of de helft, Niet goed gemeten, let op onder 6 uur, twee van drie, het feit "Kort geslapen"). Het oordeel Niet goed gemeten blijft de uitgang. Wat erbij komt, in drie lagen die elk los te bouwen zijn.

**Laag 1. Het patroon lezen en tonen.** Een nieuwe pure functie `engine/sleepPattern.ts#sleepPattern`. Zij leest de laatste 14 ochtenden uit `RecoveryMetric.sleepMinutes`, per dag één waarde (dezelfde ontdubbeling per bron als `restFromMornings`, zodat intervals.icu en Health Connect niet dubbel tellen), en laat nachten weg die je Niet goed gemeten noemde (`ignoredNightDates`) of die je horlogegebruik uitzet (`watchUse`). Een eigen schatting die je bij zo'n nacht gaf telt niet mee: dat is geen meting. Het oordeel:

- Minder dan 10 gemeten nachten van de 14: "te weinig gegevens". Geen regel, geen voorstel.
- Gemiddelde onder je grens (advies 7 uur), of 4 nachten of meer onder 6 uur in de laatste 7: "kort".
- Anders: "genoeg".

De getallen 14, 10 en 4 van 7 zijn eigen keuzes (afgeleid); 7 uur en 6 uur komen uit het onderzoek. De functie gebruikt een vaste grens en nooit je eigen gemiddelde van 28 dagen, want dat gemiddelde is precies waarom een patroon nu onzichtbaar blijft. Het resultaat wordt nergens opgeslagen: het is afgeleid van wat er ligt en kan dus nooit een log herschrijven.

Waar het staat: op Je stand een rij Slaap in de lijst (scherm `/stand/slaap`, gemaakt zoals de andere schermen onder `/stand`: lage lucht, terugknop, één zin en de weken als stipjes), met een amber stip alleen bij "kort". In de weekterugblik (`WeekReview`) één zin als feit. Niet op de ochtendkaart: een patroon verandert niet per ochtend, en elke ochtend herinneren is precies het zeuren dat de eigenaar niet wil. De ochtendkaart houdt zijn vraag voor de losse nacht.

Teksten (je/jij, het droge feit eerst):

- Stand, genoeg: "De laatste twee weken sliep je gemiddeld 7 u 20."
- Stand, kort: "De laatste twee weken sliep je gemiddeld 6 u 10, en 5 nachten onder 6 uur."
- Stand, te weinig gegevens: "Nog te weinig nachten van je horloge om een patroon te zien." Zonder horloge: "Je horloge geeft geen slaap door, dus hier staat niets."
- Uitleg achter de i: "Een korte nacht kost de volgende dag ongeveer 7 procent prestatie. Weken van minder dan 7 uur gaan samen met meer blessures en verkoudheid. Dat is een verband, geen bewijs dat het bij jou zo gaat. ASCEND telt alleen de duur; je horloge schat de fasen slecht."

**Laag 2. Laten meewegen: een voorstel met Akkoord.** Een nieuwe regel SLEEP-PATTERN, in een eigen bestand `engine/adviceSleep.ts` (zie de conflictlijst). Bij "kort" stelt ze voor om de komende zeven dagen de zwaarste loopprikkel te vervangen door een rustige versie. Niet het volume: het onderzoek zegt dat de schade zit in de intensiteit en in harde sessies laat op de dag, en het zegt niets over een percentage volume. Dat sluit aan bij regel C1 ("rustige aerobe training en wandelen blijven staan, intervallen en zware sets omlaag").

- Mechaniek: een `PlanChangeProposal` van het soort dat MORNING-CHECK en LEG-EASE al maken (`moveOptions`, trigger `plan_update`), met de bestaande `dayRules.mayPropose`. Geen nieuw opgeslagen veld voor het voorstel zelf, dus geen migratie voor deze laag. Akkoord, Liever niet en Ongedaan maken lopen door de bestaande voorstelpaden.
- Welke sessie: de eerstvolgende harde loop (`isHardRun`: tempo, intervallen, heuvels met afdaling) in de komende zeven dagen, als rustige versie. Een test of wedstrijd blijft altijd staan (`isTestOrRace`); de lange duurloop, wandelen en alles wat rustig is blijft staan. Kracht blijft in stap 2 buiten beschouwing, omdat Forge zijn eigen vermoeidheidsontwerp heeft (`2026-12-13-forge-leest-vermoeidheid-en-uitleg-kent-je.md`); een zware beenset minder kan later, na dat ontwerp.
- Wanneer niet: ziek of vakantie, een wedstrijdweek (`raceWeekGuard`), een test binnen die zeven dagen, een lopend REENTRY-voorstel, zonder programma, of met de instelling uit.
- Hoe vaak: één voorstel per patroon. Na Akkoord zwijgt de regel 14 dagen (het effect van een week lichter is dan nog niet te zien). Na Liever niet zwijgt ze 28 dagen. Beide zijn eigen aannames; het onderzoek geeft er geen. Het id is `sleep:<maandag van de week>`.
- Het is een voorstel, nooit stil: de planning verandert pas bij Akkoord.

Voorstelstekst: titel "Twee weken kort geslapen"; effect "Je sliep de laatste twee weken gemiddeld 6 u 10. Voorstel: de tempoloop van donderdag wordt een rustige loop. De rest van je week blijft staan."; waarom "Weken van minder dan 7 uur slaap gaan samen met meer blessures en verkoudheid, en een harde training lijdt het meest. Hoeveel rustiger je moet trainen is niet onderzocht; dit is een voorzichtige schatting, geen studie. Met Liever niet blijft je week zoals hij is en vraagt ASCEND hier de komende vier weken niet naar."

**Laag 3. Slaap als eigen doel.** Een eigen soort naast de Vaardigheid, geen `TrainingGoal`: geen datum, plant niets, wordt nooit hoofddoel, de planner leest het nergens. Eigen opslag (`MetaRepo`, sleutel `sleepGoal`, `payload.sleepGoal` in de back-up), model in `models/sleepGoal.ts`, rekenen in `engine/sleepGoal.ts`.

- Vorm: "X van 7 nachten minstens Y uur" (advies 5 van 7 en 7 uur; Y niet boven 7 u 30 aanbevolen, kiesbaar tot 9). Geen gemiddelde als doel: een gemiddelde schuift met één lange nacht, een aantal nachten beloont regelmaat zonder dat je een 9 uur moet halen.
- Standaard uit. Alleen op verzoek van de eigenaar aangemaakt, op Ascend onder Doel erbij. Eén tegelijk.
- Toont per week: "Deze week 3 van 4 nachten minstens 7 u." En de laatste vier weken als stipjes (gehaald of niet), geen reeks die breekt, geen percentage, geen score, geen fasen en geen melding. Dat past bij de regel dat een doel geen tweede percentage krijgt, en bij het orthosomnie-voorbehoud uit het onderzoek.
- Append-only: een afgesloten week wordt als rij `SleepWeekResult { weekStart, nights, of, goalMet }` toegevoegd (net als `SkillStepProgress`) en nooit herschreven, ook niet als je horloge later andere minuten doorgeeft (`sourceSync`). Wat nog loopt, wordt elke keer uit de nachten gelezen.
- Zonder horloge: "Je horloge geeft geen slaap door. Dit doel telt dan niet." Er komt geen handmatige uren-invoer: de ochtendcheck vraagt een gevoel, geen uren, en een tweede bron van waarheid maakt het doel onbetrouwbaar.
- Weghalen zet `removedAt`; gehaalde weken blijven staan. Eén zin met een verwijzing: "Slaap je al lang slecht terwijl je genoeg tijd in bed ligt? Praat erover met je huisarts." Geen medisch advies verder.
- Het doel en de regel in laag 2 zijn onafhankelijk: de grens van het patroon is de instelling "Genoeg slaap voor jou", niet het doel. Zo beweegt een streng doel nooit het plan.

**Instellingen** (één rij "Slaap" in de groep Lichaam, met een blad; de bouwer controleert het plafond van 12 rijen met `settingsDefs.scan.test.ts`). Advies als standaard, één zin uitleg:

- Slaap als patroon: aan. "ASCEND kijkt naar twee weken slaap, niet alleen naar één nacht."
- Genoeg slaap voor jou: 7 u (advies), of 6 u 30. "Onder deze grens telt een gemiddelde van twee weken als kort." Niets strengers dan 7 u wordt aangeboden (onderzoek).
- Voorstellen bij kort slapen: aan. "Zonder deze keuze zie je het patroon, maar verandert er niets aan je week."

Nieuwe optionele velden in `AppSettings` (`sleepPattern`, `sleepNeedMinutes`, `sleepProposals`) krijgen een leesbare migratie in `src/storage/migrationsBody.ts` (precedent `nightJudgments`), staan in `databaseSettings.ts`, `settingsSummary.ts`, `settingsDiff.ts` en `backupClean.ts`, en een onbekende waarde valt weg bij importeren. Het slaapdoel krijgt `migrateSleepGoal`; een beschadigde rij wordt weggelaten, niet gerepareerd.

**Adapters.** Niets nieuws nodig voor de lagen 1 tot en met 3: `fetchRecoveryMetrics` geeft `sleepMinutes` al generiek door met een `source`. Regelmaat (bedtijd en opstaantijd) kan nu niet: `RecoveryMetric` heeft geen begin of einde, en `intervalsIcu.ts` en `healthConnect.ts` geven alleen minuten door (gecontroleerd in de code). Dat vraagt optionele velden en een migratie; zie stap 4 en de keuzes.

### A4. Risico's en wat nooit mag

- Historie is append-only. Het patroon is afgeleid en wordt nooit bewaard; de weekuitkomsten van het doel zijn alleen toevoegen.
- Planning verandert nooit stil: SLEEP-PATTERN is een voorstel met Akkoord, en Liever niet verandert niets.
- De golden scenario's A en C bewegen niet. De regel leest `sleepMinutes`, en die staan niet in de goldens; zonder gegevens zegt ze niets. Een test legt dit vast (`src/storage/planGolden.test.ts` blijft ongewijzigd).
- Nooit `legFatigueOn` of de beenindex aanpassen vanuit een slaappatroon (werkbriefje lichaam-en-herstel, Nooit). Slaap blijft naast de beenindex staan, niet erin.
- Nooit een oorzaak raden (alcohol, wiet, stress); een patroon noemt alleen duur.
- Geen slaapscore en geen fasen in de tekst of de berekening: de horlogefasen zijn onbetrouwbaar en de score is een leveranciersgetal.
- Orthosomnie: geen dagelijkse regel op de ochtendkaart, geen reeks, geen melding. Het horlogegebruik "Slaap" in `watchUse` uitzetten haalt ook het patroon en het doel weg.
- Opgeslagen vorm veranderen is een migratiestap; oude back-ups blijven importeerbaar en het schemanummer blijft zoals bij andere optionele velden.
- Eén mint accent per scherm: de rij op Stand en de kaart op Ascend gebruiken geen mint voor "kort"; amber voor let op, zoals Benen.

### A5. Bouwstappen

Stap 1. Lezen en tonen. Bestanden: `engine/sleepPattern.ts` met test (`sleepPattern.test.ts`: te weinig nachten, eigen gemiddelde dat laag is blijft "kort", Niet goed gemeten telt niet, twee bronnen op één dag tellen één keer); `components/stand/useStandData.ts`, `engine/standPage.ts`, `pages/Standing.tsx`, `pages/StandScreen.tsx` voor de rij en het scherm Slaap; `WeekReview` en `engine/weekReview` voor de zin; het blad Slaap in `components/settings/groups/LichaamGroup.tsx` en `LichaamSheets.tsx` met `engine/settingsDefs/lichaam.ts` en de uitleg; opslagvelden en `migrationsBody.ts`. Tests: `npx vitest run src/engine/sleepPattern src/storage src/engine/settings`, `npm run kaart:vergelijk`. Poort: opslag, dus Warden; UI, dus Lookout; nieuw scherm, dus Pathfinder vooraf.

Stap 2. Het voorstel. Bestanden: `engine/adviceSleep.ts` met test, één regel in `engine/adviceCompute.ts` en een veld in `engine/adviceShared.ts` (`AdviceInputs`), tekst via `engine/adviceText.ts`. Test dat zonder `sleepMinutes` de uitvoer gelijk blijft aan nu en dat `planGolden.test.ts` niet beweegt. Poort: planner, dus Warden en Lookout. Bouwen pas na de wijzigingen aan `adviceCompute.ts` uit de planningsontwerpen.

Stap 3. Slaapdoel. Bestanden: `models/sleepGoal.ts`, `storage/sleepGoal.ts` (één put, alleen toevoegen), `engine/sleepGoal.ts` met test, `components/ascend/SleepGoalCard.tsx` en een keuze in het blad Doel erbij, `storage/backupNormalize.ts`, `migrationsBody.ts#migrateSleepGoal`. Tests: een gehaalde week blijft gehaald na een latere sync met andere minuten; een beschadigde rij valt weg. Poort: opslag en nieuwe flow: Warden, Lookout en Pathfinder.

Stap 4 (alleen na een ja van de eigenaar). Regelmaat: optionele velden begin en einde van de nacht in `RecoveryMetric`, in beide adapters, een migratie, en alleen een feit in de weekterugblik. Eigen besluit nodig.

Conflicten met andere ontwerpen. `engine/adviceCompute.ts`, `adviceShared.ts` en `adviceText.ts` (planning en Forge raken ze ook): stap 2 pas daarna, of als eigen module zoals gekozen. `databaseSettings.ts`, `settingsSummary.ts`, `settingsDiff.ts`, `backupClean.ts` en `settingsDefs/lichaam.ts` raken alle ontwerpen die een instelling toevoegen: klein houden en één voor één mergen. `standPage.ts` en `useStandData.ts` (Stand), `Ascend.tsx` (doelen) en `migrationsBody.ts`. Forge: slaap bevat niets dat Forge hoeft te lezen in deze ronde; later kan Forge `sleepPattern` lezen voor één set minder, na zijn eigen ontwerp.

### A6. Wat de eigenaar nog moet beslissen

Staat gebundeld onder "Vragen aan de eigenaar" onderaan dit document.

## Deel B. Doeltijd: de verwachte tijd zonder zeuren (I-435)

### B1. Wat de eigenaar nu ervaart en wat de code nu doet

De eigenaar heeft een doel van 10 km in 45 minuten op 20 maart 2027 en zegt dat de app na twee keer Liever niet niets meer zegt, terwijl de afstand tot dat doel groot is. Dit doet de code:

- `engine/adviceBlock.ts#targetTimeAdvice` (regel TARGET-TIME) stelt een andere doeltijd voor als een tellende test laat zien dat het doel buiten de band ligt (`engine/racePaces.ts#checkTargetTime`, `raceOutlook`, spreiding `PREDICTION_SPREAD` 2,5%, groei 0,3 tot 0,8% per week uit `data/goalGrowth.ts`). Het id is `goaltime:<doel>:<hele minuten van de doeltijd>`. Eén Liever niet geldt voor dat getal voor elke latere test, tot de doeltijd zelf verandert (`2026-10-28-klaar-voor-je-doel-snelheid.md`, en de aanvulling). Dat is dus bedoeld gedrag.
- De kaart op Ascend (`engine/raceReadiness.ts#speedAt`) zegt het droge feit: "Verwacht nu 55:40, doel 45:00. Nog 10:40, ongeveer 1:04 per km." en "Op 20 maart ongeveer 51:10", met de band. Alleen met een tellende test; anders "Nog geen testloop: loop er een om je tijd te kennen." of "Je testloop wacht nog op je Akkoord.".
- Racedag (`engine/raceDay.ts#raceDayView`) komt pas in de laatste week, beoordeelt de doeltijd niet en noemt alleen `expectedRaceTime`.
- Er is niets daartussen: tussen een Liever niet en de laatste week komt het gat alleen nog ter sprake als de eigenaar zelf naar de kaart op Ascend kijkt.

Dat is de kern van wat de eigenaar ervaart (afgeleid, [Guessing] voor de details): het voorstel zwijgt, wat hij zo bedoelde, en er is geen rustig moment dat het gat nog eens noemt, ook niet na een nieuwe test of halverwege. Voor een doel dat op 3 maanden ligt en een gat van tien minuten, is de enige plek de kaart die hij moet openen.

### B2. Wat onderzoek en bestaande besluiten zeggen

Bestaand en blijvend:

- "Het doel blijft het doel": een doel verandert alleen als de eigenaar het vraagt (CLAUDE.md, `2026-10-28-klaar-voor-je-doel-snelheid.md`). Haalbaarheid mag als droog feit en de gebruiker beslist zelf (aanvulling van 28 oktober). Racedag beoordeelt de doeltijd niet (`2026-11-14-racedag-10km.md`). Nooit "ambitieus", "onrealistisch" of "haalbaar" over het doel zelf.
- De rekening van het gat is één rekening: dezelfde gemiddelde groei en weken op de kaart, het voorstel en de meter (`2026-10-28-klaar-voor-je-doel-logisch.md`).

Nieuw (zelfde rapport, deel 3):

- Een 10 km uit één 5 km-test is ongeveer 3,5 tot 4% onzeker, zo'n 2 minuten op een uur; dat is een eigen optelsom van testspreiding en exponent, een gepubliceerde marge is niet gevonden (bewijs: afgeleid, uit matig tot zwak). De app gebruikt exponent 1,06 (Riegel) waar Vickers 2016 1,07 gebruikt, en een spreiding van 2,5% in de code; dat is nu geen reden om iets te veranderen.
- Moeilijke, specifieke doelen presteren beter dan "doe je best", maar alleen als ze binnen bereik voelen en er feedback is (Locke en Latham 2002; bewijs: sterk voor het principe, niet opnieuw gelezen). Steeds herinneren dat een doel ver weg ligt werkt als controle en drukt de motivatie (Ryan en Deci 2000; bewijs: sterk voor het principe). Conclusie van het rapport: niet vaker herinneren, maar op een paar vaste momenten één feitelijke zin en verder zwijgen (bewijs: afgeleid voor de momenten).
- Een A, B en C-doel (droom, realistisch, minimum) is gangbare coachpraktijk zonder toetsing bij lopers (bewijs: expert); bandbreedtedoelen laten zwak zien dat een band mensen langer bij een doel houdt (Scott en Nowlis 2013; bewijs: zwak, consumentenonderzoek).

### B3. Het ontwerp

Wat blijft: TARGET-TIME precies zoals het is, en Liever niet blijft definitief voor dat getal. Er komt geen tweede vraag. Wat erbij komt is GAP-MOMENTS: op vaste momenten één droge zin over het gat, zonder knop die iets verandert, zonder oordeel, op plekken waar de eigenaar toch al kijkt.

De vier momenten (naar het rapport):

1. **Bij het instellen of wijzigen van de doeltijd.** Onder het veld van `RaceTimeField` (wizard en blad): "Je verwachte tijd nu is 55:40. Rond 20 maart haal je bij gemiddelde groei ongeveer 51:10." Alleen met een tellende test, anders niets. De eigenaar opent het onderwerp zelf.
2. **Na een nieuwe test, alleen als hij echt iets nieuws zegt.** In het blad "Dit betekent je test" (`racePaces.ts#testMeaning`) één zin extra, als de verwachte tijd meer verschuift dan de testruis (3,5%, een nieuwe constante `GAP_NEWS_SHIFT`; ik raak `PREDICTION_SPREAD` niet aan, want die beslist wat de kaart "past" noemt) of als het doel van buiten naar binnen de band komt. Goed nieuws altijd. Een test gelijk aan de vorige levert niets op.
3. **Eén keer halverwege de resterende tijd, alleen als het doel nog buiten de band ligt.** Dit is het moment dat in de situatie van de eigenaar nu ontbreekt. Het rapport adviseert dit alleen na een apart besluit, omdat het raakt aan Liever niet op TARGET-TIME. Mijn ontwerp: geen voorstel en geen vraag, maar één rij op Vandaag, in de vorm van de afsluitrij (`GoalClosingLine`) en `HeartAnchorNotice`, met alleen Begrepen. Eén keer per doel en doeltijd (id `gap:<doel>:<doeltijd>:half`, bewaard in een eigen record zoals `firstSheet`, met een leesbare migratie). Staat dit niet in dit besluit, dan blijft het gat zonder test onzichtbaar; dat is dus precies het geval dat de eigenaar noemt.
4. **Het tempoplan vanaf het wedstrijdblok (8 weken ervoor) en in de wedstrijdweek.** Niet over het doel maar over de dag zelf: de tempo's voor de wedstrijd staan op de verwachte tijd, niet op een doeltijd die 15% sneller is. Racedag doet dit al in de laatste week met `expectedRaceTime`; stap 3 trekt het naar het begin van het blok (bewijs: expert, geen studie).

Rem: de momenten 2 en 3 samen zeggen hoogstens één zin per 28 dagen over het gat (eigen aanname uit het rapport). Moment 1 is op verzoek en moment 4 gaat over het tempo, niet over het gat.

Wanneer zwijgen: na een slechte training, op de ochtendkaart, in een melding, na een korte nacht, na Liever niet zonder nieuwe gegevens, en bij een doel dat binnen de band ligt (daar is niets te melden).

Teksten:

- Moment 1: "Je verwachte tijd nu is 55:40. Rond 20 maart haal je bij gemiddelde groei ongeveer 51:10. Je doeltijd blijft zoals jij hem kiest."
- Moment 2 (nieuw gegeven): "Deze test zet je verwachte tijd op 53:10, 2:30 sneller dan de vorige. Bij gemiddelde groei haal je rond 20 maart ongeveer 49:30."
- Moment 3: "Halverwege. Doel 45:00 op 20 maart. Je verwachte tijd is 52:40; bij gemiddelde groei haal je rond die dag ongeveer 49:30. Je doeltijd blijft staan, zoals jij hem koos." Knop: Begrepen.

Alle getallen komen uit dezelfde rekening als de kaart (`raceOutlook`, `outlookSaid`, `formatRaceTime`): geen tweede rekening. De woorden "onrealistisch", "ambitieus" en "haalbaar" komen er niet in. Geen gedachtestreepjes.

**Instelling.** Groep Doel: "Het gat tot je doeltijd noemen", met de keuzes Op vaste momenten (advies), Alleen als ik de doeltijd zet of wijzig, Nooit. Eén zin: "ASCEND noemt hoe ver je verwachte tijd van je doeltijd ligt, op een paar vaste momenten en nooit als vraag." Los van "Doeltijd aanpassen voorstellen" (`proposeTargetTime`), dat blijft zoals het is. De bestaande tellers: groep Doel heeft het plafond van 12 rijen; de bouwer controleert met `settingsDefs.scan.test.ts` en zet zo nodig dit in het blad bij de doeltijd.

**Wat ik niet voorstel.** Geen tussenpad of "op schema"-maat (dat is een tweede voortgangsmaat naast de meter, en de regel zegt: breid de bestaande engine-functie uit). Geen eigen B- of C-doel invullen door de app; dat is een keuze van de eigenaar en staat als vraag. De band op wedstrijddag mag in het blad wel als "rond" (midden) en "vrijwel zeker onder" (langzame kant) worden gezegd, zodat de eigenaar zijn eigen B en C kan lezen zonder dat er iets verandert; het rapport noemt dit expertpraktijk.

### B4. Risico's en wat nooit mag

- Het doel verandert nooit stil. Geen van de vier momenten schrijft iets op het doel; alleen de eigenaar zet de doeltijd.
- Liever niet blijft definitief voor het getal; GAP-MOMENTS is geen tweede vraag en heeft geen knop die iets verandert. Het risico: het kan als zeuren voelen. Daarom de rem van 28 dagen, de instelling Nooit, en alleen Begrepen.
- Historie append-only: niets in logs of mijlpalen verandert. Het record van gezien-momenten is een eigen optioneel veld, met migratie.
- Racedag beoordeelt de doeltijd niet en noemt alleen `expectedRaceTime`: blijft zo.
- De golden scenario's A en C bewegen niet: er verandert niets aan planning of planner; alleen tekst en een record. `planGolden.test.ts` blijft ongewijzigd.
- Eén rekening: elke zin gebruikt `raceOutlook`. Een tweede rekening zou kaart en zin tegenspreken.
- De spreiding 2,5% in de code tegenover 3,5% in het rapport: ik verander niets aan `PREDICTION_SPREAD`. Dat zou de kaart en TARGET-TIME laten schuiven tegen het besluit van 28 oktober in. Het is een vraag voor Warden en de eigenaar.

### B5. Bouwstappen

Stap 1. Moment 1 en 2 en de instelling. Bestanden: `engine/gapMoments.ts` (pure zinnen uit `raceOutlook` en `expectedRaceTime`, met test), `components/ascend/RaceTimeField.tsx`, `engine/racePaces.ts#testMeaning`, de instelling in `engine/settingsDefs/doel.ts`, `databaseSettings.ts`, `settingsSummary.ts`, `settingsDiff.ts`, `backupClean.ts`. Tests: `npx vitest run src/engine/racePaces src/engine/targetTimeAdvice src/engine/gapMoments src/storage/doelSettings`; `npm run kaart:vergelijk`. Poort: tekst en een instelling; Warden voor de opslag, Lookout voor het veld en het blad.

Stap 2. Moment 3, alleen na een ja van de eigenaar: de rij op Vandaag (`components/GapLine.tsx`, in `pages/Today.tsx` naast `GoalClosingLine`), het record `gapSeen` met migratie in `migrationsBody.ts`, de test dat Begrepen hem voor dat doel en die doeltijd verbergt en een andere doeltijd hem opnieuw toont. Poort: UI plus opslag: Warden en Lookout.

Stap 3. Moment 4: het tempoplan vanaf het wedstrijdblok in `engine/raceDay.ts` en de plek waar `paceLine` het tempo noemt. Poort: Lookout; Warden als de planning er iets van leest.

Conflicten: `engine/racePaces.ts` en `raceReadiness.ts` (lopen-en-tests en doelen), `pages/Today.tsx` (veel ontwerpen voegen er rijen aan toe, houd één rij), `engine/settingsDefs/doel.ts`, `databaseSettings.ts`. De Forge- en planningsontwerpen raken `adviceBlock.ts` en `adviceCompute.ts`; dit ontwerp raakt ze niet.

## Besluiten die hierbij horen

Alle drie met status voorgesteld, in `docs/beslissingen/`:

- `2026-12-14-slaap-als-patroon.md`: het patroon over 14 nachten, tonen op Stand en in de weekterugblik, het voorstel SLEEP-PATTERN met Akkoord, de instellingen.
- `2026-12-14-slaapdoel-als-eigen-soort.md`: slaap als eigen doel buiten `TrainingGoal`, append-only weken, standaard uit.
- `2026-12-14-doeltijd-vaste-momenten.md`: de vier momenten, de rem, Liever niet blijft definitief.

## Afwijkingen van bestaand onderzoek en besluiten

Er is niets stilgezwegen. Dit wijkt af of vult aan, bewust:

- Regel C1 (7 uur gemiddeld over 7 dagen als oranje signaal, `Aanvullend onderzoek GR5 voorbereiding.md`) krijgt een rustiger venster van 14 nachten ernaast; C1 zelf blijft. Het eerdere "Johnston: 7 dagen" is in het nieuwe rapport verfijnd naar 14.
- Besluit `2026-10-25-korte-nacht-vragen.md` blijft; de vraag onder 4 uur of de helft blijft. Alleen de blinde vlek (het eigen gemiddelde als norm) wordt aangevuld met een vaste grens in het patroon.
- Besluit `2026-10-28-klaar-voor-je-doel-snelheid.md` ("Liever niet vraagt niet opnieuw") blijft onaangetast. GAP-MOMENTS is bewust geen vraag. Moment 3 raakt de geest ervan, en staat daarom als keuze voor de eigenaar.
- Het onderzoeksrapport noemt 3,5% als testruis; de code gebruikt 2,5% (`PREDICTION_SPREAD`). Ik laat de code staan en noem het getal alleen als drempel voor "nieuw" in moment 2.
- Mijn eerste neiging was een volumevoorstel naar het model van REENTRY (`reentryWeeks`, duurregisters in `durationScope.ts`). Dat is afgevallen: het onderzoek geeft geen basis voor een volumepercentage, het zou een nieuw opgeslagen veld en een raakvlak met de planningsregisters kosten, en de effecten zitten in de intensiteit.
- Slaapregelmaat staat als stap 4, niet in de eerste ronde: voor prestatie is er geen bewijs en de adapters leveren geen begin- en eindtijd.

## Wat ik niet kon controleren

- Wat de eigenaar precies ziet na twee keer Liever niet (geen back-up, geen app in deze sessie).
- Of de Stand en de instellingengroepen nu onder hun plafond van 12 rijen zitten; het aantal in `settingsDefs` telt blokken en bladen mee.
- Veertien bronnen in het rapport zijn uit eerdere kennis genoemd en niet opnieuw gelezen; de exacte getallen moeten gecontroleerd voor ze in een uitlegtekst komen. De bovenstaande teksten gebruiken alleen de richting.
- Of een test van de drie lagen in jsdom haalbaar is zonder echte data; er is niets gebouwd of gedraaid.

## Vragen aan de eigenaar

Eén vraag per keuze, het advies voorop.

1. **Moet bij kort slapen het voorstel de zwaarste loop rustig maken?** Advies: ja, alleen de intensiteit (de zwaarste loopprikkel van de komende week), nooit het volume, en alleen na Akkoord. Alternatief: alleen het patroon tonen, zonder voorstel. Zonder antwoord bouw ik stap 1 (alleen tonen) en wacht stap 2.
2. **Wil je het slaapdoel zelf kunnen kiezen, en zo klein als hier staat?** Advies: ja, "5 van 7 nachten minstens 7 uur", geen reeks, geen score, geen melding, standaard uit. Zonder antwoord wacht stap 3.
3. **Mag de app één keer halverwege de resterende tijd één droge zin op Vandaag zetten als je doeltijd nog buiten de band ligt?** Advies: ja, met alleen Begrepen en nooit een vraag; dat dekt precies jouw geval. Zonder antwoord bouw ik moment 1, 2 en 4, en niet moment 3: het gat blijft dan zonder test onzichtbaar.
4. **Wat zag je precies na twee keer Liever niet?** Advies: schrijf kort op welke tijd het was en of er een testloop meetelde. Zonder antwoord ga ik uit van een doeltijd die twee keer anders was, of van een kaart die je niet opende.
5. **Wil je slaapregelmaat (bedtijd en opstaantijd) later ook?** Advies: nu niet. Voor prestatie is er geen bewijs en de bronnen geven die tijden niet door. Zonder antwoord bouw ik het niet.
6. **Wil je een eigen B- of C-doel naast je doeltijd kunnen noteren?** Advies: nu niet; de band op de kaart geeft al een midden en een langzame kant. Zonder antwoord komt het er niet.
7. **Moet de spreiding van 2,5% naar 3,5%?** Advies: laten staan. Het rapport noemt 3,5% als eigen optelsom, en veranderen verschuift de kaart en TARGET-TIME. Zonder antwoord blijft 2,5%.

