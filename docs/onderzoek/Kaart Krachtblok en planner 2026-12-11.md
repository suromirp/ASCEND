# Kaart Krachtblok en planner (Scout, 11 december 2026)

Alleen gelezen, niets gewijzigd. Basis: main op 3bca16e (ondiepe clone). Feiten hebben bestand:regel. Wat een aanname is staat als "Aanname". De Scout heeft geen echte data van de eigenaar gezien. I-382, I-385 en I-386 stonden nog niet in de backlog; de Scout werkte met de omschrijving uit de opdracht. Dit document is door de coördinator overgenomen uit het rapportbericht van de Scout (de tak `claude/scout-krachtblok-kaart` kon niet gepusht worden).

## 1. De kaart

Keten in een regel: wizard-keuze (KrachtblokDraft) naar voorbeeld (weekFromRules) naar trainingen (SessionTemplate tpl_kb_) en blok (StrengthProgramStrategy) naar Akkoord (acceptKrachtblok) naar activateStrengthProgram naar planner (computeStrengthPlacementPlan) naar PlannedSession naar Forge (sets uit template, bijgesneden op doel per spier) naar SessionLog.

Pagina en stappen: `src/pages/KrachtblokPage.tsx` kiest de stap uit `/forge/krachtblok/:stap`. Stappen in `src/components/krachtblok/` (AimStep, DaysStep, TimeStep, FocusStep, OverviewStep, DoneStep), allemaal via één hook, `useWizard.ts`. Ingang vanuit Forge: `components/forge/KrachtblokSheet.tsx` en `KrachtblokEntry.tsx`.

Concept: `engine/krachtblokDraft.ts:28` KrachtblokDraft (doel, aantal, opzet, minuten, weken, niveaus), bewaard in sessionStorage (`utils/krachtblokConcept.ts`), teruggelezen met parseConcept (`krachtblokWizard.ts:194`). Tot Akkoord niets in de database.

Wizard-logica zonder scherm: `engine/krachtblokWizard.ts` (498 regels): stappen :29-54, initialConcept :88, sameDraft :166, acceptOn :180, runDaysOfWeek :222, busyDaysOfWeek :247, wizardContext :270, layoutRows :329, levelOptions :406, settleLevels :422, placesView :462.

Voorbeeld: `krachtblokDraft.ts:118` draftPreview roept weekFromRules (`weekFromRules.ts:435`) aan; dat is de enige productie-aanroep (grep). weekFromRules in volgorde: dagsoorten (kindsFor :418, met niveaus focusDayKinds `focusPlan.ts:372`, anders layoutKinds `blockLayout.ts:42`), dagen plaatsen (placeDays :244, alle combinaties maal alle volgordes), doel per spier (:470-486), vullen (fillWeek :285, laagste vulgraad eerst), bij Maximale kracht kern minstens 3 sets (coreFirst :362), slots met herhalingen (toSlots :404, `aimPrescription.ts:40`).

Doel per spier en sets: `aimBudget.ts:15` RUN_HILLS, :27 RUN_HILLS_MAX, :32 slimMaxima, :57 slimTargets. `focusPlan.ts:230` focusPlan (niveaus Onderhouden, Normaal, Meer, tabel per doel :45-57). `aimPrescription.ts:28` AIM_MAX_SETS, :32 herhalingen, :49 fixedReps. `muscleBudget.ts:21` BUDGET_ADVICE (groei 10, kracht 8, onderhoud 4, minimum 4, sessiecap 10, stap 0,2).

Trainingen maken: `krachtblokDraft.ts:189` draftTemplates, id `tpl_kb_<blok-id>_<versie>_<n>` (:169 nextRevision, :166 prefix), belasting STRESS :150, naam FAMILY :138, oefening-id `kb_<oefening>`.

Blok maken: `krachtblokDraft.ts:233` draftStrategy (lopend blok houdt id en begin, schuift hooguit het einde; anders nieuw blok vanaf vandaag). Instellingen: :277 draftStrengthModel (strengthAim, forgePlan[blok].focus). Opgeloste opzet (nooit 'auto'): :83 resolveLayout, opgeslagen als splitType.

Akkoord: `useWizard.ts:155` accept roept `storage/krachtblokAccept.ts:149` acceptKrachtblok. Volgorde: trainingen, instellingen (alleen veranderde velden; mergeForgePlan :92), dan activate (`state/AppDataContext.tsx:264`). Bij falen terugzetten (:231-237); bij gegooide fout in het blok niets verwijderen (:219-220, ACCEPT_FAILED_HALF).

Blok schrijven: `storage/strengthBlockWrite.ts:55` writeStrengthBlock, serieel via serialActivation (:31). Nieuw blok of bijwerken: `engine/strengthProgram.ts:39` strengthBlockWrite, binnen 10 minuten na aanmaken en zonder logs wordt het lopende blok bijgewerkt onder het oude id (:29, :52). Nadruk verhuist via `strengthBlockMerge.ts:11` moveForgePlanEntry.

Planner: `strengthScheduling.ts:177` computeStrengthPlacementPlan (voorspellingsbereik, week +2) en :220 ...ForCommittedRange (alleen bij "nu al"). Neemt de eerste sessionsPerWeek templates uit sessionTemplateIds en legt ze zelf op dagen; de weekdagen uit de wizard-preview worden niet doorgegeven (template heeft geen weekdag, alleen slot-id `regels:<weekdag>`: `weekFromRules.ts:413`). Herstel van de week: `weekReconciliation.ts:190` en :613 (blokwissel, I-354). `adaptiveReplanner.ts:78` doet alleen beschikbaarheid en raakt het Krachtblok niet inhoudelijk.

Forge op de dag: `forgeSlots.ts:22` forgeSlotsFor (programma of template plus toevoegingen en ruilen), `forgeTimeCap.ts:149` capSlots. Snijden op vulgraad alleen bij Slim: `forgeSlim.ts:161` slimBudgetFor geeft bij Vast undefined. Doel per spier voor Forge en Week per spier: `forgeSlim.ts:118` weekAimTargets en :134 aimTargets (drie wegen: focusPlan met niveaus, focusTargets met oude focus, slimTargets).

Blokeinde, lichte week, rustig terug: `engine/blockEnd.ts` (316), `storage/blockEndWrite.ts`, `components/forge/useBlockEnd.ts:153` (ook acceptKrachtblok, templates: []), `restartAfterBreak.ts:24` (week 1 helft, week 2 driekwart), `lightWeek.ts`. Klaar-status: `sessionStatus.ts`, een log wijst naar de PlannedSession.

Templates in opslag: SessionTemplatesRepo, prefix `tpl_kb_`. Nooit overschreven (nieuwe versie is nieuw id, `krachtblokDraft.ts:169-178`), nooit verwijderd behalve bij terugzetten van een mislukt Akkoord (`krachtblokAccept.ts:251`, enige plek). Het blok verwijst met sessionTemplateIds; wat daar niet meer in staat blijft in de opslag.

Waarom staat het Krachtblok meerdere keren als templates: de code ruimt oude `tpl_kb_` templates nooit op. Drie bronnen. (1) Elk Akkoord dat trainingen opnieuw maakt neemt de volgende versie (nextRevision) en laat de vorige staan. (2) De dubbele blokken van I-350: elk Akkoord maakte eigen trainingen onder eigen blok-id (`useWizard.ts:112-129`); het vangnet voorkomt een tweede blok maar niet de eerste set templates. (3) Het vangnet zelf maakt wezen: bij samenvoegen krijgt het blok het oude id (`strengthProgram.ts:55`) met de nieuwe sessionTemplateIds, terwijl draftTemplates de ids maakte met het nieuwe blok-id (`useWizard.ts:121-122`); de templates van het eerdere blok blijven achter, en nextRevision onder het blijvende id ziet ze niet. `storage/krachtblokRename.ts:1` noemt "verweesde van een eerder blok" al expliciet. Aanname: "4 keer" komt uit een combinatie van 1 tot 3; zonder de echte database niet te zien welke. Aanname: wezen zie je alleen waar alle templates getoond worden; niet gecontroleerd waar dat is.

Migraties: geen aparte stap voor het Krachtblok. `migrations.ts` (94 regels) is opmerkingen en re-exports; strengthModel wordt bij import genormaliseerd door `migrationsSettings.ts:262` FORGE_SLIM_KEYS en normalizeStrengthSettings (`strengthSettings.ts:1041` voor strengthAim). StrengthProgramStrategy heeft geen eigen stap (optioneel en additief). Enige opstartstap: restoreKrachtblokGymNames (`bootMigrations.ts:54`, `krachtblokRename.ts:11`), loopt elke start, schrijft alleen bij verschil.

## 2. Waar het dubbel, omslachtig of fragiel is

Dode of bijna dode code
- `strengthBlock.ts:172` blockWithDays, :200 initialPicks, :219 daysChange, DEFAULT_SPLIT (:167): in productie nergens aangeroepen (grep zonder tests leeg). Alleen BLOCK_WEEKS wordt gebruikt (`KrachtblokSheet.tsx:11`). Tweede manier om een blok te bouwen naast draftStrategy, met andere standaard (upper_lower tegenover auto).
- `muscleBudget.ts:184` tuneTarget: geen productiegebruik, alleen tests.
- `muscleBudget.ts:87` currentLevel: geen productie-aanroeper. :114 stepTargets: alleen `budgetShadow.ts:171`, een console-ontwikkelregel achter een vlag. Dit zijn precies de bouwstenen voor I-385 en ze doen nu niets voor de eigenaar.

Dubbele rekenwegen voor het doel per spier
- Drie antwoorden op "wat is het weekdoel": weekFromRules (:470-486, plan.targets of slimTargets + focusTargets + capFocus), aimTargets (`forgeSlim.ts:134-157`) en draftPreview (`krachtblokDraft.ts:118-133`) die daar weer een afwijking op rekent. Werkbriefje forge.md regel 37 noemt weekAimTargets de enige bron voor Forge en Week per spier; de wizard heeft een eigen pad.
- planInput bestaat twee keer: `weekFromRules.ts:514` en `krachtblokWizard.ts:370`. draftWeekInput (`krachtblokDraft.ts:59`) is een derde kopie van dezelfde optionele spread. Een nieuw veld (bijvoorbeeld start-volume) moet op minstens vier plekken mee: DraftContext (`krachtblokDraft.ts:42`), WeekRulesInput (`weekFromRules.ts:42`), beide planInput en aimTargets.

Dubbele tabellen
- DAY_LABEL (`weekFromRules.ts:107`) en FAMILY (`krachtblokDraft.ts:138`) beschrijven dezelfde dagsoorten, plus STRESS (:150), PATTERNS (`weekFromRules.ts:126`) en UPPER_KINDS/LOWER_KINDS (`blockLayout.ts:63-64`). `krachtblokNames.ts:11` zet I-352-omschrijvingen terug naar DAY_LABEL woord voor woord; elke labelwijziging breekt die terugzetter.
- Sets en herhalingen per doel in drie tabellen die elkaar niet kennen: AIM_MAX_SETS en REPS (`aimPrescription.ts:28-37`), niveau-tabel (`focusPlan.ts:45-57`), RUN_HILLS/RUN_HILLS_MAX (`aimBudget.ts`).

Complexiteit in weekFromRules
- placeDays (:244) probeert tot 21 maal 120 combinaties, herhaald door de tries-lus (hooguit twee pogingen, elk met "zware dag licht maken", :447-460). De uitkomst (weekdagen) gebruikt de planner niet, dus de wizard belooft dagen die de planner zelf opnieuw kiest. Aanname: meestal gelijk omdat beide de 48-uurregel volgen (werkbriefje planning regel 32); de Scout zag geen test die ze naast elkaar legt.
- fits (:476) roept fillWeek binnen focusTargets: het vullen draait meerdere keren per berekening, en het voorbeeld rekent bij elke keuze opnieuw (`useWizard.ts:116`).
- resolvedKinds (:424) en kindsFor (:418) rekenen dagsoorten die weekFromRules daarna nog eens rekent (:443); resolveLayout (`krachtblokDraft.ts:83`) doet dus dubbel werk.

Fragiel bij Akkoord
- `krachtblokAccept.ts` (269 regels) schrijft in drie winkels zonder transactie en repareert met handmatig terugzetten, epoch-teller (:147) en late stappen (:167-245). Elke nieuwe stap moet in dat terugzetten passen.
- Het 10-minutenvenster (`strengthProgram.ts:29`) vangt een gevolg, niet de oorzaak; de oorzaak is aangepakt met accepting (`useWizard.ts:152`) en serialActivation. Beide staan er nu naast elkaar.
- `useWizard.ts:179-181` leest het actieve blok opnieuw om te weten of er samengevoegd is, met `.catch(() => [])`; mislukt dat, dan meldt de pagina een nieuw blok terwijl er samengevoegd is. Aanname: zeldzaam.

Namen en id's
- Doel-id's (uiterlijk, kracht, lopen_bergen, fitheid) wijken bewust af van de labels (`strengthSettings.ts:726-727`: hernoemen zet oude back-ups stil op het advies, :1041-1042).
- `tpl_kb_` en `kb_` zijn harde prefixen waar isGeneratedTemplateId, deleteGeneratedTemplate, de rename-opstartstap en `krachtblokNames.ts` op leunen; elke tweede soort gegenereerde template moet dat herhalen.

## 3. Volume per week nu, en waar I-385, I-382 en I-386 ingrijpen

Nu is het volume per spier per week een vast doel, niet iets uit je historie.
1. Doel uit slimTargets (`aimBudget.ts:57`): Spiermassa elke doelspier 10, Maximale kracht 8, Algemene fitheid 6, Sterk voor de berg eigen lijst (:15). Met niveaus bepaalt `focusPlan.ts` de sets per groep.
2. K1 (`muscleBudget.ts` legsForRunLoad): bij drie of meer beenzware loopdagen gaan de benen naar hoogstens 6.
3. fillWeek (`weekFromRules.ts:285`) vult tot dat doel, begrensd op 10 sets per spier per training, 5 per oefening en de tijd (3 min per samengestelde set, 2 per isolatie, 8 warming-up, :163).
4. Bij Akkoord wordt dat een vaste lijst sets in de templates (draftTemplates). Week 1 is dus meteen het volle volume en elke week daarna ook; er is geen weekteller die het laat oplopen.
5. Op de dag snijdt Forge alleen bij Slim (`forgeSlim.ts:161-164`) en het advies is Vast (`strengthSettings.ts:731`). Bij Vast verandert het weekdoel alleen wat Week per spier en de wizard tonen.
6. Na een pauze is er een aparte factor: Rustig terug beginnen, week 1 de helft, week 2 driekwart (`restartAfterBreak.ts:24`), niet in de templates maar in forgePlan[blok].lightWeeks, gelezen door Forge en Week per spier. Lichte week werkt hetzelfde (`lightWeek.ts`).

Echt gedaan volume: `muscleVolume.ts:133` muscleVolumeByWeek (harde sets, countsAsHardSet :66, gewogen weightOf :44).

### I-385 (start bij echt volume van laatste 4 weken, hooguit 10 tot 20 procent per week)

Er ligt al, ongebruikt: currentLevel (`muscleBudget.ts:87`, mediaan van de laatste vier weken met logs, 0 als alles ouder is dan vier kalenderweken) en stepTargets (:114, stap van 2 sets of 20 procent, naar boven afgerond, nooit voorbij het doel, onder het minimum meteen naar 4). Bijna letterlijk I-385, maar alleen in de schaduwregel. Ingrijppunten:
- Het weekdoel voor week n, min(richtdoel, start maal stap tot de n), moet op één plek. Natuurlijke plek: aimTargets (`forgeSlim.ts:134`), want Forge en Week per spier lezen dat. Het kent nu geen logs en geen blokstart; nieuwe argumenten op minstens drie aanroepen (`useMuscleWeek.ts:110`, slimBudgetFor :161, de wizard).
- De wizard (weekFromRules) rekent week 1 als volle week; zonder aanpassing toont het voorbeeld volume dat je niet krijgt. Raakt WeekRulesInput (:42), DraftContext (`krachtblokDraft.ts:42`), draftPreview (:118) en de regel "15 sets per week, ruim" (:129). Aanname: je wilt start en eindstand allebei zien; ontwerpkeuze.
- Templates bakken sets in op Akkoord, dus oplopend volume kan er niet in zonder per week nieuwe templates (verergert het wezenprobleem). Het kan wel zoals Rustig terug beginnen: een factor of weekdoel dat Forge bij de sessie toepast, via `lightWeek.ts#lightPlanOn`, de bestaande geteste route.
- Grootste punt: bij Vast (het advies) snijdt Forge niet op het doel. Een stap per week werkt dan alleen als de factor los van slimBudgetFor werkt. Dat is een gedragswijziging voor iedereen op het advies en past bij CLAUDE.md "inhoudelijke planningswijziging is een voorstel met Akkoord": voorstel, of instelling met advies als standaard.
- stepTargets neemt minstens 2 sets per stap (bij 5 sets 40 procent). Wil je echt hooguit 10 tot 20 procent, dan moet die ondergrens weg of afronden per week; hele sets laten een doel van 4 nooit met 10 procent groeien (`muscleBudget.ts:109` noemt I-299, dat dit al eens was). Aanname: liever "20 procent of minstens 1 set".
- Na een pauze: currentLevel geeft 0 na meer dan vier weken, stepTargets zet dat op 4. Rustig terug beginnen (`restartAfterBreak.ts`) doet bij 28 dagen zonder log iets anders. Twee regels voor hetzelfde moment: kies er één of laat rustig-terug voorrang houden.
- Spier zonder logs (nieuwe groep op Meer): start 0, week 1 op minimum 4. Inhoudelijke keuze voor de eigenaar.
- Raakt: `aimBudget.ts`, `forgeSlim.ts` (aimTargets, slimBudgetFor), `muscleBudget.ts`, `weekFromRules.ts`, `krachtblokDraft.ts`, `useMuscleWeek.ts`, `lightWeek.ts` of nieuwe markering in forgePlan, `blockEnd.ts` (tuneTarget zegt hetzelfde "plus 20 procent" en is ongebruikt), werkbriefje forge.md regel 37. Opslag: nieuw optioneel veld in forgePlan[blok] via cleanForgePlan (`migrationsSettings.ts`) en mergeForgePlan (`krachtblokAccept.ts:92`); PLAN_HISTORY (:87) als het historie is. Geen schemaversie nodig als het optioneel blijft.
- Tests: snapshots weekFromRulesFase1 en Romp, `weekFromRulesFase2.test.ts`, `krachtblokDraft.test.ts`, `aimPrescription.test.ts`, golden scenario's als die het doel lezen.

### I-382 (gemiste Upper en Lower samenvoegen, alleen kernoefeningen)

Bestaat niet: een gemiste sessie wordt gekoppeld (linkCandidates, `missedTraining.ts:200`), gevraagd (planMissed :229) of ingehaald op een andere dag (MISSED-CATCH-UP, `adviceCompute.ts:344`, `adviceShared.ts` catchUpMinutes). Geen voorstel dat twee templates in één sessie stopt. Kernoefeningen: toSlots (`weekFromRules.ts:408-413`) geeft alleen de eerste samengestelde oefening per dag priority core, de rest accessory. "Alleen kernoefeningen" geeft dus een sessie van twee oefeningen; capSlots (`forgeTimeCap.ts:149`) werkt al op die prioriteit. Aanname: je bedoelt de belangrijkste oefening per spiergroep; daarvoor is de core-vlag te grof en bestaat geen veld. Ingrijppunten:
- Besluit bij `missedTraining.ts` planMissed en `adviceCompute.ts` MISSED-CATCH-UP; een voorstel met Akkoord, dus een nieuwe soort in `models/planChange.ts` (254 regels).
- Uitvoering: (a) tijdelijk SessionTemplate met kernoefeningen van beide: derde soort template, isGeneratedTemplateId en deleteGeneratedTemplate laten het niet toe, vergroot het wezenprobleem. (b) Bestaande PlannedSession met trim (trim/undoTrim is al een erkende uitzondering op append-only, migrateSessionTrim, `migrations.ts:86`) plus addedExercises (`forgeSlots.ts`). Aanname: (b) past beter, maar het verandert wat "Upper" die dag is en laat de andere PlannedSession open.
- Klaar-status: een log wijst naar één PlannedSession (`sessionStatus.ts`), een samengevoegde sessie dekt er twee. Dat vraagt linkedLater of een tweede log. Lastigste punt: anders staat de andere sessie op gemist terwijl hij gedaan is.
- Weekvolume: zonder accessoires komen spieren onder hun doel; Week per spier toont dat als tekort. Bewuste keuze, moet in de uitleg.
- Raakt: `missedTraining.ts`, `adviceCompute.ts`, `adviceShared.ts`, `planChange.ts` en migratePlanChangeProposal, `weekValidator.ts` (samengevoegde dag met Lower is zwaar voor de benen, 48 uur), `scheduler.ts`, `forgeSlots.ts`, `stepSwaps.ts`, `addedExercises.ts`, `sessionStatus.ts`, `historie-en-logs.md`.

### I-386 (Uiterlijk naar Hypertrofie, ook id's)

In de app heet het doel al Spiermassa (`settingsDefs/forge.ts:134`). "Uiterlijk" leeft alleen als id 'uiterlijk' in de code, commentaar en docs. Niet-test plekken met de id: `strengthSettings.ts:73` (type), :728 (STRENGTH_AIMS), :732 (advies), `focusPlan.ts:57`, `aimBudget.ts:36` en :59, `aimPrescription.ts:28` en :33, `settingsDefs/forge.ts:131`, :134, :1340 (zoekwoorden), `krachtblokWizard.ts:207` (parseConcept) en :478, plus commentaar `strengthBlock.ts:6` en `backupMerge.ts:174`. Zeven echte codebestanden; 33 bestanden in src bevatten "uiterlijk", het meeste tests. (`Journey.tsx:90`, `missedTraining.ts:126` en `VandaagGroup.tsx:114` zijn andere betekenissen.)

Opgeslagen in: settings.strengthModel.strengthAim (database en elke back-up, FORGE_SLIM_KEYS `migrationsSettings.ts:262`), het concept in sessionStorage (parseConcept :207 gooit een concept met onbekende aim hele weg, zonder melding), en oude back-ups bij import.

Alleen de id hernoemen: normalizeStrengthSettings (`strengthSettings.ts:1041`) laat een onbekende waarde vallen, dus elke opgeslagen of geïmporteerde 'uiterlijk' valt stil terug op het advies; een expliciet opgeslagen keuze verdwijnt (Aanname: ook uit de instellingensamenvatting). Dat is wat de opmerking op :726 wil voorkomen.

Veilige route (Aanname, ontwerpkeuze): lees beide id's, zet 'uiterlijk' bij het lezen om naar de nieuwe id in normalizeStrengthSettings, schrijf alleen de nieuwe; hetzelfde in parseConcept en de back-upimport. Geen schemastap nodig (veld blijft optioneel), wel een regel in de kop van `migrations.ts`. Worden ook kracht, lopen_bergen en fitheid hernoemd, dan een alias-tabel in plaats van vier losse. Tests: `krachtblok.scan.test.ts`, strengthSettings-tests, `aimPrescription.test.ts`, focusPlan-tests, `bootMigrations.test.ts`, back-uptests. Docs: kennisindex bronnen.json, werkbriefje forge.md, wizard-ontwerpen (besluiten niet herschrijven, nieuw besluit met vervangenDoor).

## 4. Volgorde die de Scout aanraadt

1. I-386 eerst, beide id's lezen, nieuwe schrijven. Klein, raakt de planning niet.
2. I-385: eerst één functie voor het weekdoel per spier (aimTargets met logs, blokstart en weeknummer) waar de wizard op leunt; daarna pas de stap per week. Anders komt dezelfde regel op vier plekken. Eerst besluiten: ook bij Vast, en voorstel met Akkoord of niet.
3. I-382: eerst beslissen hoe "klaar" werkt voor een samengevoegde sessie; de rest volgt.
4. Los daarvan goedkoop: dode code weg (`strengthBlock.ts:172-240`, tuneTarget) en wees-templates opruimen via voorstel of opstartstap die alleen `tpl_kb_` verwijdert waar geen blok, PlannedSession of log (templateId) naar wijst; controleer eerst dat laatste.

## Niet gecontroleerd

Niets gebouwd of getest (geen npm ci, geen vitest). Geen echte data; de oorzaak van "4 keer" is uit de code afgeleid. De planner-kant van placeDays niet tot het eind gevolgd (grep in `scheduler.ts` en `strengthScheduling.ts` geeft niets; de wizard-weekdagen lijken niet doorgegeven). `weekReconciliation.ts` (640), `weekValidator.ts` en `planPass.ts` alleen via de werkbriefjes gelezen.
