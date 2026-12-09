# Test schermen na een nieuw blok (10 december 2026)

Opdracht: zoek plekken waar een training van een eigen Krachtblok (`tpl_kb_strength_<id>_<versie>_<n>`) anders wordt behandeld dan een standaardtraining. Ik heb niets gerepareerd. Alle gegevens zijn nagemaakt (kit-stand `kracht`, een blok met de wizard gemaakt).

## Samenvatting

- Ernst stuk: 1 (derde training van het blok wordt nooit ingepland).
- Ernst verwarrend: 2 (geen Waarom deze training en geen uitleg; oude trainingen blijven als Overgeslagen in Week en Vandaag staan).
- Ernst klein of niet bevestigd: 2.
- Schoon: tikdoelen, tekst onder 12 px en overloop op 360, 390 en 412 px voor Vandaag, Week, Stand, Ascend, Logboek, Lichaam en Forge (audit uit de kit gaf overal lege lijsten). De Zone 2-fout uit de aanleiding is op main weg: de kaart op Vandaag toont 60 minuten en 6 oefeningen, geen zone, geen praatregel, geen hartslag.

## Bevindingen

### 1. [stuk] [Zeker] Full body C komt nooit in de planning

- Stappen: kit-stand `kracht` openen met vaste klok, Forge, Krachtblok, doel Spiermassa, 3 keer per week, Automatisch, 60 min, Verder, Akkoord. Daarna Week bekijken op di 10 november en de week erna.
- Verwacht: drie trainingen per week (Full body A, B en C), zoals het blok zegt.
- Gezien: het blok heeft `sessionsPerWeek: 3` en drie template-ids, maar er staan 0 geplande sessies van `..._1_3`. Alleen A (vr) en B (di) staan in de week, week 3 en week 4 zijn gelijk. Week toont "4 trainingen" met twee duurlopen. Het blok is 8 weken lang.
- Vermoedelijke oorzaak [Waarschijnlijk]: het patroon plant alleen sjablonen met een vaste dag (`defaultDayOfWeek`) of een dag uit de weekvorm. Een gemaakte training heeft geen van beide en erft alleen de dag van een standaardtraining die ze vervangt. `parseWeekShape` laat bovendien alleen de vaste ids toe, dus een eigen training kan ook niet in de weekvorm.
- Ernst: hoog. Wie 3 keer kiest krijgt er stil 2.
- Bestand: `src/engine/sports.ts:137` (`parseWeekShape` filtert op `WEEK_SHAPE_TEMPLATE_IDS`) en `src/engine/sports.ts:178` (`weeklyPatternTemplates` eist `defaultDayOfWeek`); `src/engine/programLayout.ts:759` (`SLOT_OF[templateId] ?? templateId`). Niet nagegaan welke van de drie de eigenlijke oorzaak is; ook kan de kit-stand met twee vaste krachtdagen het verschil maken. Een stand met drie vaste krachtdagen zou dit uitsluiten.

### 2. [verwarrend] [Zeker] Een eigen training heeft geen Waarom deze training en geen Hoe je het doet

- Stappen: Week, tik op Full body B (blad van de training), vergelijk met Bovenlichaam A in dezelfde stand.
- Verwacht: dezelfde ingang naar uitleg (Waarom staat dit hier, Hoe je het doet, Waarom deze training).
- Gezien: Bovenlichaam A heeft de rij Hoe je het doet en de knop met label Waarom deze training; Full body B heeft ze niet (blad toont alleen Waarom staat dit hier, Opwarmen, Training starten, Verplaatsen, Ruilen, Overslaan, Forge). Ook in Forge ontbreekt de knop (zelfde zoekplek, `ExerciseLogger`).
- Oorzaak: `getTrainingGuide(templateId)` zoekt op id in `TRAINING_GUIDES`; een eigen id staat er niet in.
- Ernst: middel. Een eigen blok verliest juist de uitleg die bij kracht hoort. Een korte algemene gids op basis van `template.type === 'strength'` zou het dichten.
- Bestand: `src/data/trainingGuide.ts:688`, gebruikt in `src/components/SessionActionSheet.tsx:168` en `:231`, `src/components/ExerciseLogger.tsx:182`, `:231`, `:449`, `src/components/TrainingBriefing.tsx:158`, `src/components/forge/ForgeSheets.tsx:98`.

### 3. [verwarrend] [Zeker] De vervangen standaardtrainingen blijven als Overgeslagen staan naast de eigen training

- Stappen: na Akkoord Week openen (di 10 en wo 11 november, ook week 4 di 17 en wo 18).
- Gezien: "Bovenlichaam A, Di 10, Overgeslagen" staat direct boven "Full body B, Vandaag" op dezelfde dag; wo 11 toont "Benen A (zwaar), Overgeslagen". Op Vandaag staat onder Je dag een regel "Bovenlichaam A · overgeslagen, Training · 60 min". De regel zegt "Training" in plaats van "Kracht" en de naam van de oude training.
- Verwacht: alleen wat nog gaat gebeuren; of een korte uitleg dat het blok ze verving.
- Ernst: laag tot middel. Het kan een bedoeld spoor van de historie zijn (append-only); dan hoort er een regel bij die dat zegt. [Gok] of dit bedoeld is.
- Bestand: niet gezocht; het is een weergavevraag op Week (`src/pages/Week.tsx`) en Vandaag.

### 4. [klein] [Waarschijnlijk] Rustweek maakt de eigen krachttraining niet korter

- Gezien: in week 4 (Rustweek, "Minder uren") staan de duurlopen korter (lange duurloop 70 naar 45 min, rustige loop 40 naar 27 min) maar Full body A en B blijven op 60 min.
- Vergelijk met standaard krachttraining in een rustweek niet gedaan [niet nagegaan]; het kan ook bedoeld zijn dat kracht in rustweek gelijk blijft. Alleen melden als het bij standaard anders is.
- Bestand: niet gezocht.

### 5. [klein] [Zeker] Oefeningnamen zijn Engels

- Gezien: "Barbell Romanian Deadlift", "Pin-Loaded Machine Chest Press", "Hack Squat", "Chest-Supported Dumbbell Row" in overzicht, Forge en Week.
- Dit geldt ook voor de standaardtrainingen (Barbell Bench Press, Barbell Back Squat in `state-kracht`), dus het is geen verschil met een eigen blok; alleen genoemd omdat de opdracht Engelse namen noemt. Ernst: laag, bestaand en gelijk.

## Wat in orde was

- Vandaag-kaart van Full body B: titel, 60 minuten, 6 oefeningen, Training starten, Verplaatsen, Niet fit?, Opwarmen 3 min. Geen zone, hartslag, tempo of weer. [Zeker]
- Opwarmblad: eigen opwarming met Fiets rustig, Knie naar de muur, Squat met pauze, "Opwarmsets: in Forge". [Zeker]
- Forge: start, 6 oefeningen met plaatjes, 21 sets, opwarm- en werksets, "Hoeveel over?", Afronden met Duur, Zwaarte, Pijn, Notitie. Afvinken van vier sets werkte. [Zeker]
- Audit op 360, 390 en 412 px: geen kleine tikdoelen, geen tekst onder 12 px, geen overloop; geen console-fouten. [Zeker voor de geopende schermen]

## Code die op id of vaste lijst werkt (bekeken, niet allemaal in de app bevestigd)

Alle zoeken op `template.id`; een eigen training valt dan terug op het type of op niets.
- `src/engine/watchFields.ts:175` en `src/engine/clothing.ts:74`: vallen goed terug op type (kracht geeft geen advies). Geen fout.
- `src/engine/weather.ts:344`: `SESSION_STYLE[template.id]?.weather` met type als terugval. Geen fout.
- `src/engine/stressProfile.ts:22`: oude lijst `tpl_lower_a` enzovoort, maar een eigen training heeft altijd een `baseStressProfile` (`krachtblokDraft.ts`). Geen fout.
- `src/engine/coach.ts:107`: de Tip voor vandaag voor een eigen krachtdag is "Techniek eerst." in plaats van de beendag-zin ("Zware beendag", met waarschuwing voor morgen) die `tpl_lower_a` krijgt. [Zeker dat de tekst verschilt: Vandaag toont "Techniek eerst." bij Full body B; het gaat om een training met zware benen op vr 13, niet nagegaan.] Ernst: laag.
- `src/data/modalities.ts:428`, `src/data/workoutStructure.ts`, `src/engine/activityText.ts:84`, `src/engine/workoutDetails.ts`: op id; voor krachttrainingen niet relevant voor zover gezien. Niet in de app bevestigd.
- `src/components/logForm/useLogForm.ts:26`: `GUIDANCE_MODE_DAYS` alleen duurlopen. Geen fout.

## Wat ik niet kon testen

- Afronden met Opslaan, daarna Logboek, Stand, Ascend en Lichaam met een gelogde eigen training, de volgende keer, de pil tijdens een training, de MacroFactor-variant. Ik kwam in de tijd niet verder dan Afronden; de schermen Stand, Ascend, Logboek en Lichaam zijn alleen op overloop en maten geaudit, niet op inhoud met een eigen training.
- Beendag-stand (Full body A is "zware benen") op Vandaag en de Tip voor vandaag.
- Een stand met drie vaste krachtdagen om bevinding 1 af te bakenen.

## Werkwijze

- Tijd kostte: de repo vinden (de sessie begon zonder kopie), de wizard met een script doorlopen, en de blokkerende melding "Rustiger instap" op de gekozen datum (di 10 november met de stand-klok verschuiven geeft een gat van 20 dagen). Per scherm eerst "Niet nu" tikken.
- Werkte: een stand na de wizard bewaren met `ctx.storageState({ indexedDB: true })` en die als `stand` met pad en een `klok` openen; `data-sheet-from` rijen in Week; aria-labels van sets ("Set 1 gedaan").
- Tip: kies een klok binnen de week waarin de stand is opgeslagen, of zet "Rustiger instap" meteen weg, en laat de wizard met "Automatisch" een blok met meer dagen kiezen dan de stand al heeft; dat is waar bevinding 1 zichtbaar wordt.
