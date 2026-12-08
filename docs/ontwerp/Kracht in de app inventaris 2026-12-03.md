# Kracht in de app: inventaris (3 december 2026)

Pathfinder, alleen gelezen. Aanleiding: de eigenaar over het blad Krachtblok op Ascend: "van mij mag je dat hele blad weghalen en vervangen. Dat is het hele doel. Sowieso moet je wel ergens achterkomen wat er allemaal in deze app is." Backlog I-309. Dit is een inventaris met een voorstel, geen besluit en geen code.

Gelezen: de tekstkaart (`docs/app-kaart/`, 115 schermen, 45 noemen kracht, Forge of spier), `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` (11, 13, 14), `docs/ontwerp/Forge week per spier 2026-12-03.md`, `docs/visie/Forge zonder vast schema.md`, het besluit `2026-12-03-forge-slim-keuzes.md`, het werkbriefje Forge en de code. Niet gezien: de echte telefoon van de eigenaar. Het blad Krachtblok zelf staat niet in de tekstkaart (alleen de rij op Ascend), dus de gebreken van I-309 kon geen invariant vangen.

## 1. Waar kracht voorkomt

### Ascend

- **Rij Krachtblok** (`src/pages/Ascend.tsx:317`, tekst uit `engine/strengthTraining.ts#strengthBlockRowLine`). Opent het blad. Zonder waarde; met kracht uit "Kracht staat uit in je planning". Begrip: krachtblok.
- **Blad Krachtblok** (`Ascend.tsx:537`, inhoud `src/components/StrengthProgramCard.tsx`). Kop Krachtprogramma, "3× per week · boven / onder", de namen van de trainingen, "Loopt af" of "Gepland tot", Prioriteit, Onderhoud, de knoppen Schema aanpassen en Schema is afgelopen, en bij een open evaluatie het blok Krachtblok evalueren met Volgend blok bekijken, Huidig blok herhalen, Voorkeuren aanpassen en Niet nu. Begrippen op één blad: krachtblok, krachtprogramma, schema, blok, split, prioriteit, onderhoud, voorkeuren.
- **Wizard Nieuw krachtblok of Krachtblok aanpassen** (`src/components/StrengthProgramWizard.tsx`, drie stappen): sessies per week, indeling (keuzelijst, "Andere split"), sessietypes, bloklengte, Prioriteit en Onderhoud (acht woorden uit `data/bodyAreas.ts#MUSCLE_GROUP_OPTIONS`), notities, dan het voorstel voor de planning met Akkoord en daarna "ook deze en volgende week". Begrippen: krachtblok, indeling, split, sessietypes, prioriteit, onderhoud.
- **De evaluatie zelf** (`engine/strengthProgram.ts`, `state/strengthAndReplan.ts#runStrengthReviewCheck`): maakt een aanbeveling bij blokeinde binnen 14 dagen, een gewijzigd doel, een nieuwe fase, beenconflicten of een blessure. Ze is alleen in dit blad te zien. Begrip: strategie, evaluatie, review.
- **Kaart Je week en blad Richting** (zonder doel): "Kracht: 0 van 2 keer" (`engine/weekBudget.ts`, `directionStrength.ts`). Begrip: keer kracht per week, weekbudget, richting.
- **Doel Sterker worden** met doelgewichten per oefening en de meter Krachttrend (`strengthTargetsDraft.ts`, `strengthReadiness.ts`). Begrip: krachtdoel.
- **Vaardigheid** (calisthenics-ladder, `ascend-vaardigheid`). Begrip: ladder, stap.

### Vandaag en Week

- **Missiekaart van een krachttraining** met Training starten, het aantal oefeningen (`forgeShown.ts`), Korter vandaag (`shorterToday.ts`) en Elders gedaan (`StrengthDoneElsewhere.tsx`, ook in het trainingsblad).
- **De pil van een training die bleef liggen** (`SessionPill.tsx`) en het blad Training niet afgerond.
- **Week**: de dagrijen, het trainingsblad, en onder Meer over deze week de rij **Kracht per spier** (`MuscleWeekEntry.tsx`), die het blad Week per spier opent (`MuscleWeekSheet.tsx`, `engine/muscleWeek.ts`). Begrippen: sets per spier, doel, minimum 4, oordeel (Een gat, Scheef, In balans).
- **Weekterugblik**: het voorstel Kracht voor de berg (`MountainMuscleNotice.tsx`, `engine/mountainMuscles.ts`) en gemiste krachttrainingen.

### Forge

- **De sessie** (`src/components/forge/ForgeWorkout.tsx` en de rest van die map): oefeningen met rol Kern, Bijwerk of Extra, sets, rust, Lichter, Ruilen, Oefening erbij met "Vaker in deze training?", IJkset, stapvoorstel, Afronden, Verloop.
- **Bovenaan de sessie** (`ForgeIntro.tsx`): de melding Spieren voor de berg en het stapvoorstel.
- **De pagina Forge** (`src/pages/Forge.tsx`, vanaf de kaart Kracht op Je stand): vooruitgang per oefening, de kaart Week per spier, Hoe goed kent Forge je.
- **Programma uit MacroFactor** (`forge/ProgramProposal.tsx`, `engine/strengthProgramStore.ts`, `forgeSlots.ts`): een ingelezen programma met cycli vult de trainingen. Kop Trainingsprogramma. De pagina `/koppelen/macrofactor` bestaat nog; in Instellingen staat alleen Gewicht inlezen.
- **Onzichtbaar, Forge slim**: `muscleBudget.ts` (richtdoel, inkorten op vulgraad), `budgetShadow.ts`, `forgeSlim.ts`, en in de opslag `forgeMode`, `strengthAim`, `forgePlan[strategyId].focus` en `budgetChanges` (`strengthSettings.ts`). De focus wordt nog nergens gelezen (I-304).

### Instellingen

- **Overzicht**: rij Forge, Aan.
- **Forge** (`settingsDefs/forge.ts`, kaart `instellingen-forge`): Kracht meerekenen, Eerst ophogen, Opwarmen (waarde Slim), Opwarmen per, Weergave, IJkset, **Inkorten** (Vast of Slim; dit is de schakelaar slim of vast van het besluit), **Waar train je kracht voor** (Uiterlijk, Kracht, Lopen en bergen), Rusttimer, Scherm aan, Bijsturen, Zonder spotter, Afvinken telt als het doel, Hoeveel over, Je sportschool.
- **Forge, Geavanceerd**: Trainingsduur, Hoogstens per krachttraining (gewone training en beendag), Rekenmodel, Bij het invullen, Spieren voor de berg.
- **Planning**: Krachttraining aan of uit (op Sporten), Hoeveel per soort, Kracht zonder sportschool, Beenkracht de dag na de lange duurloop.
- **Doel en tochten**: Zonder doel en Weekbudget, met het aantal keer kracht.

### Elders

- **Je stand**: de kaart Kracht en Soorten op Belasting. **Logboek**: krachtlogs met sets. **Lichaam**: een klacht dempt oefeningen in Forge (`painForge.ts`). **Jaaroverzicht**: golven van vier weken met een rustweek.
- **Meldingen**: de rustbel, "Je krachtblok is toegepast (3x per week)" na opnieuw opbouwen, en de regels "volgens je krachtblok" in planvoorstellen (`strengthScheduling.ts`, die nog zegt dat de oefeningen uit MacroFactor komen).

## 2. Dubbelingen en botsingen

1. **Zeven woorden voor één ding.** Krachtblok (rij, blad, wizard), Krachtprogramma (kop), schema (knoppen), strategie (code), indeling en split (wizard, zelfs binnen één veld), en Trainingsprogramma (MacroFactor). Het Forge slim ontwerp voegt Je krachtweek en focusblok toe. De gebruiker weet niet of "Schema is afgelopen" over zijn oefeningen of over zijn weekindeling gaat.
2. **Prioriteit en Onderhoud naast focus en stand.** Prioriteit en Onderhoud in het krachtblok doen niets: geen regel in `src/engine/` leest `musclePriorities` of `muscleMaintenance`, ze staan alleen op het blad. Ze gebruiken acht eigen woorden (Rug, Core, Nek). Forge slim kent 19 spieren, 11 doelspieren, zeven focuskeuzes en de stand Groei, Kracht of Onderhoud per spier. "Prioriteit: Rug, Core" belooft dus iets wat de app niet doet, terwijl de echte focus nog geen scherm heeft.
3. **Het blokeinde heeft vier klokken en geen moment.** De einddatum van het krachtblok (evaluatie, alleen in het blad op Ascend), de laatste cyclus van een ingelezen programma (herhaalt stil de eerste, A6), de focus van 6 tot 8 weken (`focus.from`) en de golf van vier weken van de planning (I-257). Geen van de vier meldt zich op Vandaag of Week. De eigenaar zag "Gepland tot 21 november" pas toen hij toevallig het blad opende.
4. **Zes knoppen voor één keuze.** Schema aanpassen en Voorkeuren aanpassen openen dezelfde wizard; Volgend blok bekijken opent hem met andere beginwaarden; Huidig blok herhalen en Schema is afgelopen zijn twee kanten van dezelfde vraag; Niet nu is de enige die niets doet. Alle zes zijn even zwaar (regel: één mint accent, de hoofdknop is wat je echt doet).
5. **Hoe vaak kracht per week staat op vier plekken**: het krachtblok (sessies per week), de richting en het weekbudget (zonder doel), Hoeveel per soort, en de eerste start. I-256 (4 keer wordt 3) kwam uit die naad.
6. **Het woord Slim betekent twee dingen**: de waarde van Opwarmen en de modus slim of vast. En de modus heet op het scherm Inkorten, terwijl het besluit er de hele werkwijze van Forge mee bedoelt.
7. **Drie regels over tijd**: Trainingsduur, Hoogstens per krachttraining en Inkorten, plus Korter vandaag op de dag zelf. Samen één vraag: hoe lang mag het duren en wat gaat er dan af.
8. **Twee voorstellen die een oefening toevoegen bij te weinig sets**: Spieren voor de berg (onder 4 sets, drie spieren, alleen bij een bergdoel) en straks het budgetvoorstel van Forge slim (onder 4 sets, elke doelspier, met het doel Lopen en bergen). Zelfde drempel, twee plekken.
9. **Kracht aan of uit op twee plekken**: Krachttraining (Planning) en Kracht meerekenen (Forge). Het eerste gaat over plannen, het tweede over meerekenen, maar de rij Forge, Aan in het overzicht leest als de hoofdschakelaar.
10. **Oude flow met oude aannames.** De wizard en `strengthScheduling.ts` gaan uit van "ASCEND bepaalt de strategie, MacroFactor de oefeningen". Sinds I-213 en besluit punt 13 is Forge de enige logplek.

## 3. Oordeel per plek

- **Blad Krachtblok en de wizard: weg, vervangen** (zie hieronder).
- **Rij Krachtblok op Ascend: blijft als ingang**, met een nieuwe naam en een waarde, en opent de nieuwe plek. Ascend gaat over doelen; kracht hoort er als één regel, niet als eigen blad.
- **De evaluatie (`strengthProgram.ts`): gaat op in het blokeinde-voorstel** van Forge slim stap 5 (`budgetTuning`). De triggers blijven bruikbaar.
- **Prioriteit: gaat op in focus. Onderhoud: gaat op in de stand per spier.** De acht woorden verdwijnen.
- **Split en indeling als invoerveld: weg.** De indeling volgt uit het aantal dagen en de trainingen; als tekst is ze hoogstens een afgeleide regel.
- **Week per spier: blijft**, en is het venster op de nieuwe plek.
- **Inkorten en Waar train je kracht voor: gaan op in Je krachtweek**, de rijen in Instellingen blijven als dezelfde waarde op een tweede ingang. Inkorten krijgt de naam Slim of vast.
- **Trainingsduur, Hoogstens per krachttraining, Korter vandaag: blijven**, later onder één kopje Tijd (mag, eigen punt).
- **Spieren voor de berg: gaat op in het budgetvoorstel** zodra dat er is, met een eigen besluit; tot dan blijft het.
- **Programma uit MacroFactor: blijft lezen wat is opgeslagen**; het uitlopen ervan wordt hetzelfde blokeinde-voorstel (A6). De pagina zonder ingang is een onderhoudspunt.
- **Krachttraining aan of uit, Kracht zonder sportschool, Beenkracht na de lange loop, Hoeveel per soort: blijven** (planning). Het aantal keer kracht krijgt wel één bron: het krachtblok; de andere plekken lezen het.
- **De sessie in Forge, de pagina Forge, Je stand, Logboek, Lichaam, doel Sterker worden, Vaardigheid, Je week zonder doel: blijven.**

### De vervanging van het blad Krachtblok

**Eén begrip.** Wat je instelt heet **Je krachtweek**. De tijd erin heet **blok** ("week 3 van 8"). Van het scherm verdwijnen: krachtprogramma, schema, strategie, split, indeling, prioriteit, voorkeuren. In de code blijft `StrengthProgramStrategy` het anker; de focus hangt al aan zijn id.

**Eén plek.** Het blad Je krachtweek (in het ontwerp Week per spier al genoemd als `MuscleSetupSheet`, nog niet gebouwd). Van boven naar beneden:

- Eén feitregel: "3 keer per week · focus rug · week 3 van 8".
- Dagen: hoe vaak en welke trainingen (uit stap 1 van de wizard, zonder het veld split).
- Doel: Uiterlijk, Kracht, Lopen en bergen.
- Focus: geen of één tegelijk, 6 tot 8 weken.
- Slim of vast.
- Onderaan de tekstknop Week per spier.

Doel en slim of vast gelden meteen. Dagen en focus zijn groot en tonen eerst het gevolg met Akkoord en Liever niet. Het blad heeft dus hoogstens één mint knop, en alleen als er iets te beslissen valt.

**Ingangen, geen kopieën.** De rij op Ascend (nieuwe titel Kracht, waarde de feitregel), de rij in het blad Week per spier, en de rijen in Instellingen onder Forge. Alle drie openen hetzelfde blad.

**Eén keuze aan het blokeinde.** Loopt het blok af (of het ingelezen programma, of de focus), dan komt er één voorstel **Nieuw blok**. Het zegt in hoogstens drie regels wat blijft en wat verandert: dezelfde dagen en hoofdoefeningen, de tekorten gedicht, een nieuwe focus als advies. Knoppen: **Akkoord** (de enige mint knop), **Liever niet** (het blok loopt vier weken door en vraagt dan opnieuw; de zin zegt dat erbij) en **Niet nu**. Daarmee vervallen Volgend blok bekijken, Huidig blok herhalen, Schema is afgelopen, Voorkeuren aanpassen en het kopje Krachtblok evalueren.

**Op het juiste moment.** Het voorstel staat als één rij op Vandaag (soort beslissing, `engine/todayCards.ts`), in het blad Week per spier en als waarde op de rij van Ascend ("Blok om. Bekijk"). Nooit alleen achter een rij op Ascend. Is het blok al voorbij, dan zegt de regel dat eerlijk ("Blok voorbij sinds 21 november"), in amber, niet neutraal.

**Getrapte autonomie.** Het nieuwe blok, de focus, het aantal dagen en een hoofdoefening zijn altijd dit voorstel. Wat Forge in slim daartussen zelf doet (volgende week klein en zeker, verder weg meer) staat in Week per spier onder "Forge paste aan" met Terugdraaien, en niet in Je krachtweek.

Afwijking van eerder werk: `docs/visie/Forge zonder vast schema.md` (deel 4, A) hield de kaart Krachtblok op Ascend als plek van het blok. De eigenaar zegt nu dat het blad weg mag; dit voorstel houdt op Ascend alleen de ingang.

## 4. Bouwvolgorde

Elke stap klein, eigen bestanden, de vaste controles en `npm run kaart:vergelijk`. Golden scenario's bewegen niet. Eerst een besluit in `docs/beslissingen/` met de naam (Je krachtweek, blok) en Liever niet als vier weken doorlopen.

**Stap 1. Leesmodel, onzichtbaar (engine, Warden).** Nieuw `src/engine/strengthBlock.ts` met test: uit de actieve strategie, `forgePlan`, `forgeMode`, `strengthAim` en een ingelezen programma één beeld (keer per week, trainingen, doel, focus, modus, week n van m, voorbij sinds). Vervangt `daysUntilBlockEnd` en `strengthBlockLabel` als bron van tekst. Kaart: geen verschil.

**Stap 2. Blad Je krachtweek (UI, Lookout, Pathfinder).** Nieuw `src/components/forge/MuscleSetupSheet.tsx` (fase 2 van Week per spier), de rij erheen in `MuscleWeekSheet.tsx`, en in `settingsDefs/forge.ts` de titel Inkorten naar Slim of vast (ook `uitleg`, `settingsSummary.ts`, `ForgeGroup.tsx`). Het kiezen van dagen hergebruikt `activateStrengthProgram` en het voorstelpad van `strengthScheduling.ts`. Kaart: nieuw scherm `forge-je-krachtweek`; nieuw scherm `week-per-spier` (het blad staat nog niet in de kaart); `instellingen-forge` verandert (rijtitel).

**Stap 3. Ascend wijst ernaar (UI klein).** In `src/pages/Ascend.tsx` de rij (regel 317) met titel Kracht en de feitregel, en het blad (regel 537 tot 540) opent Je krachtweek in plaats van `StrengthProgramCard`. `strengthBlockRowLine` aanpassen; de invariant in `scripts/app-kaart/invarianten.mjs:566` herschrijven op de nieuwe rij, plus een nieuwe invariant: de feitregel op Ascend is gelijk aan die in Je krachtweek. Kaart, één regel per scherm: `ascend`, `ascend-afsluiten`, `ascend-algemeen`, `ascend-tocht`, `ascend-vaardigheid`, `ascend-zonder-doel`, `ascend-zonder-kracht`; `ascend-zonder-kracht-geen-blok` verandert niet (de rij staat er niet).

**Stap 4. Blokeinde als voorstel (engine en UI, Warden, Lookout, Pathfinder).** Nieuw `src/engine/budgetTuning.ts` (ontwerp stap 5, bouwer A) en `src/engine/forgeReasons.ts`; `runStrengthReviewCheck` in `src/state/strengthAndReplan.ts` levert het voorstel; nieuw `src/components/forge/BlockEndProposal.tsx`; een regel in `engine/todayCards.ts`. Nieuwe stand `blokeinde` in `maak-standen.mjs`. Kaart: nieuw `vandaag-blokeinde` en `blokeinde-blad`; `forge-je-krachtweek` en de rij op Ascend krijgen in die stand de regel Blok om.

**Stap 5. Opruimen (klein, Warden).** Weg: `src/components/StrengthProgramCard.tsx`, `src/components/StrengthProgramWizard.tsx`, `MUSCLE_GROUP_OPTIONS` in `src/data/bodyAreas.ts`, `reportStrengthSchemaEnded` (in `strengthAndReplan.ts`, `AppDataProvider.tsx`, `appDataTypes.ts`), en de zin over MacroFactor in `strengthScheduling.ts`. `musclePriorities`, `muscleMaintenance`, `splitType` en `notes` blijven in het model en in back-ups leesbaar maar worden niet meer getoond. Een bestaande Prioriteit wordt één keer een focusvoorstel (Rug naar focus rug; Core en Nek hebben geen focus en vervallen met één regel uitleg), nooit stil. Kaart: geen scherm verdwijnt, want het blad en de wizard stonden er niet in; dat verklaart waarom `kaart:vergelijk` hier niets toont.

**Stap 6. Later, elk met een eigen besluit.** Spieren voor de berg in het budgetvoorstel (weg: `MountainMuscleNotice.tsx`, `useMountainMuscleProposal.ts`, de rij en het blad `forge-bergspieren`; kaart: `weekterugblik-voorstel`, `instellingen-blad-forge-bergspieren`, `instellingen-forge-geavanceerd`). Eén kopje Tijd voor Trainingsduur, Hoogstens per krachttraining en Korter vandaag. Opwarmen krijgt een ander woord dan Slim. Eén bron voor het aantal keer kracht.

## Open voor de eigenaar

- De naam: Je krachtweek met blok als tijdwoord (advies), of Krachtblok houden als enige woord.
- Liever niet bij Nieuw blok: vier weken doorlopen en dan opnieuw vragen (advies), of doorlopen zonder einde.
- De rij op Ascend houden als ingang (advies) of ook daar weg, met alleen Week en Forge als ingang.

## Stand na Krachtblok-wizard fase 7 (8 december 2026)

- **Blad Krachtblok**: de feitregel, Doel en de nadruk in woorden als feit, één rij Krachtblok aanpassen (Nieuw blok bij een voorbij blok), Slim of vast, Week per spier. De rijen Doel, Trainingen en Focus zijn weg. Na het afsluiten van een bergdoel bij Sterk voor de berg staat er één regel (`engine/blockGoalClosed.ts`).
- **Uitleg**: `forge-slim` zegt bij Vast "eerst gaan sets van bijwerk en extra weg, de kern blijft" (I-313).
- **Bewust blijven staan**: `focusTargets` in `muscleBudget.ts` voor een blok zonder niveaus per groep, en de velden `musclePriorities` en `muscleMaintenance` in het model.
