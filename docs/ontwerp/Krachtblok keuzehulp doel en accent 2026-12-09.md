# Krachtblok: keuzehulp bij het doel en een accent los van het doel (I-342)

Ontwerp van de Cartographer, niet gebouwd. Alleen tekst; `src/` is niet aangeraakt. Bouwen op het bouwmoment, met Warden en Lookout (engine plus UI).

## 0. Waarom

De eigenaar vindt de vier doelen vaag en wil extra borst. Bij Sterk voor de berg staat Meer voor borst en bil uit (`LEVEL_SETS.lopen_bergen`: `borst: big(6)`, `bil` zonder `meer`), met een goede reden: dat doel houdt borst en bil op peil. Twee losse problemen:

- De rij op stap 1 zegt wat het doel doet in woorden ("Alles een beetje"), niet voor wie het is en niet in sets.
- Wie bij de berg toch extra borst wil, kan nu alleen het doel veranderen. Dat is te groot: het doel blijft het doel.

Het ontwerp heeft twee delen: (a) een keuzehulp op stap 1, (b) een accent los van het doel.

## 1. Wat er nu staat (gelezen)

- Stap 1: `src/components/krachtblok/AimStep.tsx`. Vier `ChoiceRow`s uit `CHOICES.krachtDoel` (`src/engine/settingsDefs/forge.ts`, veld `note`), daaronder `AIM_BOTH_LINE`.
- Stap 4: `src/components/krachtblok/FocusStep.tsx`. Per groep `Segmented` Onderhouden, Normaal, Meer, met `levelOptions` (`src/engine/krachtblokWizard.ts`). Een groep zonder Meer krijgt de weigering `geen_meer`: "Borst heeft bij dit doel geen Meer."
- De sets per niveau staan in `LEVEL_SETS` in `src/engine/focusPlan.ts` (niet geëxporteerd). `setsOf` past het Beginner-niveau toe, `moreBlocked` weigert Meer zonder waarde, `focusPlaces` telt de plekken (nooit meer dan drie, nooit meer dan trainingen min één).
- Het concept is `KrachtblokDraft` (`src/engine/krachtblokDraft.ts`); `draftStrengthModel` schrijft pas na Akkoord `strengthAim` en `forgePlan[id].focus` (`muscles`, `from`, `levels`).

## 2. Deel a: keuzehulp op stap 1

### 2.1 Opbouw van boven naar beneden (360 px, één kolom)

Alles wat er al staat blijft in volgorde: `StepFrame`, de regel "Nu: ...", de niveauregel met Aanpassen. Nieuw of veranderd:

1. Vier `ChoiceRow`s. De `sub` krijgt twee korte regels in plaats van één:
   - regel 1 begint met "Past bij jou als": voor wie dit doel is;
   - regel 2: wat het doet met de sets, in getallen met één uitleg ("per grote groep per week").
2. Onder de rijen een `TextButton` (tone ink) "Vergelijk de doelen". Die opent een eigen blad (2.3).
3. De bestaande regel `AIM_BOTH_LINE` ("Wil je allebei? Kies Spiermassa...").
4. Het onderdeel Accent (deel b, hoofdstuk 3).
5. Verder (het ene mint accent, ongewijzigd).

### 2.2 Teksten per doel

De getallen komen uit de engine (`aimCompareView`, 2.4), niet uit de tekst. Voorbeeld voor een gevorderde gebruiker:

- Spiermassa (het advies): "Past bij jou als je groter en steviger wilt worden." / "Rug, borst en benen krijgen 10 sets per week, op Meer tot 15."
- Maximale kracht: "Past bij jou als je zwaarder wilt tillen." / "Rug, borst en benen krijgen 8 sets per week, zwaar en met weinig herhalingen. Op Meer tot 10."
- Sterk voor de berg: "Past bij jou als je veel loopt of trekt en een sterke rug, benen en romp wilt." / "Benen 8 sets, kuit en romp erbij. Borst en bil blijven op peil."
- Algemene fitheid: "Past bij jou als je kort en breed wilt trainen en niets wilt missen." / "Alles 6 sets per week, nergens meer dan 9."

Regels voor de tekst: je/jij, het droge feit eerst, geen gedachtestreepjes, een getal krijgt altijd zijn eenheid ("sets per week"). De oude `note` blijft bestaan voor het instellingenblad `forge-doel` (`ForgeGroup.tsx`) en voor de snapshot `instellingen-foto.json`; de nieuwe teksten staan als `AIM_FITS` en `aimFactLine` in `krachtblokWizard.ts`, niet in `settingsDefs`. Zo verandert Instellingen niet als bijwerking.

### 2.3 Het blad "Vergelijk de doelen" (de kleine visuele vergelijking)

Een eigen blad, geen uitklapblokje: `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, in dezelfde stijl als `LevelSheet`. Titel "Sets per week per spiergroep".

Opbouw:

1. Eén uitlegregel: "Normaal is wat je elke week krijgt. Meer is het meeste dat een groep kan krijgen."
2. Een raster. Linkerkolom: de acht groepen (Rug, Borst, Schouders, Armen, Benen, Bil, Kuit, Romp), ongeveer 88 px. Vier kolommen van ongeveer 56 px, kop: Massa, Kracht, Berg, Fit (de volledige namen staan in de legenda eronder, want 360 px is smal).
3. Elke cel: het getal bij Normaal (16 px, `tabular-nums`) met daaronder in 12 px `ink-dim` "tot 15". Een groep zonder Meer zegt "vast"; een groep die dat doel niet traint zegt "geen". Achter elk getal een staafje van `Meter`-hoogte is niet nodig: de getallen zelf zijn het plaatje. Wel een stille achtergrond (`--color-track`) achter de kolom van het doel dat nu gekozen is, zodat je ziet waar je staat. Geen mint, geen kleur per doel.
4. Rijhoogte minstens 44 px. Het blad scrolt als het niet past.
5. Onder het raster de legenda ("Massa is Spiermassa, Kracht is Maximale kracht, Berg is Sterk voor de berg, Fit is Algemene fitheid") en één zin: "Bij Sterk voor de berg kan je borst of bil toch op Meer zetten met een accent."
6. Eén `TextButton` "Begrepen" onderaan (vaste woord).

De getallen volgen het niveau van de gebruiker (`setsOf` met `groupLevels`): een beginner ziet 8 en 12 bij de grote groepen. Dat staat in de uitlegregel: "Voor jouw niveau (gevorderd)."

Waarden nu (gevorderd, uit `LEVEL_SETS`): rug 10/15, 8/10, 6/15, 6/9; borst 10/15, 8/10, 6/vast, 6/9; schouders 6/9 bij alle vier; armen 4/6 bij alle vier; benen 10/15, 8/10, 8/10, 6/9; bil 4/6, 4/6, 4/vast, 4/6; kuit 4/6, 4/6, 6/8, 4/6; romp alleen bij de berg 2/4.

### 2.4 Engine

- `focusPlan.ts`: een kleine uitgevoerde functie `aimSetsTable(groupLevels?)` die `LEVEL_SETS` leest via `setsOf` (geen tweede tabel, nooit een kopie). Alleen lezen.
- Nieuw bestand `src/engine/aimCompare.ts` met `aimCompareView({ groupLevels })`: rijen per groep, cellen per doel `{ normaal, meer | 'vast' | 'geen' }`. Puur, geen klok.
- Een test dat het raster precies uit `LEVEL_SETS` komt (als iemand een getal verandert, verandert het blad mee).

## 3. Deel b: een accent los van het doel

### 3.1 Wat het is

Een accent is één spiergroep waaraan je extra sets geeft, boven op het doel. Het doel verandert niet: `strengthAim` blijft Sterk voor de berg, alle andere groepen houden hun waarden. Het accent is een instelbare uitzondering op `LEVEL_SETS`: waar de tabel voor die groep geen Meer kent (borst en bil bij de berg) komt er door het accent een Meer bij.

Naam op het scherm: "Accent". In code `accent` (niet `subgoal`, het scherm spreekt niet van subdoel).

### 3.2 Waarden

Nieuwe tabel `ACCENT_SETS` naast `LEVEL_SETS` in `focusPlan.ts`, alleen waar `LEVEL_SETS` geen Meer heeft:

- `lopen_bergen`: borst Meer 10, bil Meer 6.

Gekozen omdat benen bij hetzelfde doel op Meer 10 staan (`big(8, 10)`) en bil bij de andere doelen op 6. Het zijn nieuwe getallen waar het ontwerp van 5 december geen onderzoek voor heeft (gok, gangbare verdeling, zegt de pagina al in `NADRUK_HONEST`). Bij de andere drie doelen bestaat Meer voor elke groep al, en doet het accent alleen het volgende: de groep begint op stap 4 al op Meer.

### 3.3 Opbouw op stap 1 (onder de doelrijen en de vergelijking)

1. Een kopregel in 16 px: "Accent erbij". Eronder één regel in `ink-dim`: "Extra sets voor één spiergroep. Je doel blijft hetzelfde."
2. Een rij `Chip`s met `tone="quiet"`: Geen, Borst, Rug, Schouders, Armen, Benen, Bil. Ze lopen door naar een tweede regel (flex-wrap). Elke chip minstens 44 px hoog. Kuit en romp zijn geen accent (geen Meer-keuze die de moeite waard is, en de romp heeft geen Onderhouden). Geen is gekozen bij de start.
3. Bij een gekozen accent één regel eronder, berekend door de engine (`accentLine`):
   - "Borst op Meer: 10 sets per week in plaats van 6. Dat kost 4 sets en één van je plekken voor Meer."
   - Alleen bij een uitzondering (de tabel kent geen Meer): erachter "Sterk voor de berg houdt borst anders op peil. Dit kies jij zelf."
   - Past het niet (fase, twee of meer zware loopdagen, geen plek): dezelfde weigering als stap 4, in amber, en "Dan blijft borst op Normaal."
4. Verder blijft mint; de chips zijn stil (rand en vet, geen mint).

Het ene mint accent per scherm blijft Verder.

### 3.4 Wat het accent doet op de andere stappen

- Stap 4 (`FocusStep.tsx`): de groep van het accent staat bij het openen op Meer (voorgevuld, je kunt het daar nog veranderen). Onder die groep, bij een accent: "Meer door je accent." Een groep zonder Meer (borst of bil bij de berg, zonder accent) krijgt onder de bestaande reden een `TextButton` "Accent kiezen" naar stap 1 (`stepPath('doel')`), zodat de weg bij de plek is waar je de beperking ziet. De regel `MOUNTAIN_LINE` blijft.
- Stap 5 (Overzicht): de feitregel krijgt "accent borst" achter "focus", via de ene functie voor de feitregel (`strengthBlockView.factLine`), niet via een tweede opmaak.
- Verandert het doel op stap 1 terwijl een accent staat: het accent blijft, want elke accentgroep bestaat bij elk doel. Verandert de uitkomst, dan zegt `accentLine` het opnieuw.
- Het accent telt als één van de maximaal drie groepen op Meer en als een plek (`placesUsed`); benen en bil samen blijven één plek (R1).

### 3.5 Engine: wat er moet gebeuren

Planner deterministisch, geen AI, niets stil. Een nieuw veld, geen nieuwe regels in de planner zelf.

1. `src/engine/strengthSettings.ts`: `ForgePlanEntry.focus.accent?: FocusLevelGroup`; `cleanFocusAccent(raw)` die alleen toont als de waarde een van de acht groepen is (de opslag houdt de ruwe waarde, het tonen toetst; zie werkbriefje doelen).
2. `src/engine/focusPlan.ts`: `FocusPlanInput.accent?`; `setsOf` en `moreBlocked` lezen `ACCENT_SETS` alleen als `input.accent === g`; `groupsOf` blijft. Zonder `accent` loopt elke regel exact zoals nu.
3. Doorgeven van `accent`: `krachtblokDraft.ts` (`KrachtblokDraft.accent`, `draftWeekInput`, `draftStrengthModel` schrijft `focus.accent`), `weekFromRules.ts` (`WeekRulesInput`, `planInput`, regel 481), `krachtblokWizard.ts` (`planInput`, `initialConcept` leest `kept.accent`, `levelOptions`), `forgeSlim.ts` (regel 130 tot 154: het blok leest `focus.accent`, anders rekent de week anders dan de wizard liet zien).
4. `krachtblokWizard.ts`: `ACCENT_GROUPS`, `accentOptions(aim)`, `setAccent(draft, group | undefined)` (zet de groep op Meer als dat past, haalt het vorige accent terug naar Normaal), `accentLine(draft, ctx)`, `AIM_FITS`, `aimFactLine`.
5. Andere lezers van `focus.levels` of `forgePlan`: `src/engine/strengthBlock.ts`, `settingsSummary.ts`, `levelSheet.ts`, `backupClean.ts`, `migrationsSettings.ts`. De bouwer loopt `grep "focus.levels\|focus?.levels"` na; geen enkele mag het veld laten vallen bij lezen en terugschrijven.
6. Opslag: een optioneel veld. Geen waarde betekent geen accent, dus oude back-ups importeren zoals nu. Of er toch een migratiestap in `src/storage/migrations.ts` nodig is (schemaVersion) beslist de bouwer met Warden aan de hand van de regel "valideert om te tonen, nooit om op te schonen". Mijn voorstel: geen versieverhoging, wel een test op import van een back-up zonder en met `accent`, en een export-import-rondje.

### 3.6 Voorstel met Akkoord en de golden scenario's

- Het accent verandert de planning alleen via Akkoord op stap 5 (`krachtblokAccept.ts`, alles of niets), dezelfde weg als elke andere nadruk. Er komt geen tweede weg bij en niets verandert in een lopend blok zonder Akkoord.
- Een lopend blok met accent houdt het accent. Het voorstel aan het blokeinde start met het accent als voorgevuld ("Accent houden: borst"), nooit stil gewist, nooit stil herhaald zonder dat het getoond wordt.
- Golden scenario's A en C bewegen niet: zonder `accent` is elk pad ongewijzigd, en geen golden scenario heeft een Krachtblok-wizardblok met accent. Test: `src/storage/planGolden.test.ts` ongewijzigd groen, plus een nieuwe test dat `focusPlan` voor alle vier doelen en een rooster van dagen en minuten identiek is met `accent: undefined` en zonder het veld.
- Het doel verandert nooit door het accent (`strengthAim` is onaangeroerd). Test daarop.

## 4. Lege, laad- en foutstand

- Laden: de wizard-laadstand van stap 1 blijft (kop, balk, grijze rijen, Verder uit). `AimStep` geeft nu `null` zolang het concept er niet is; de bouwer controleert dat de stap dan de bestaande laadstand toont en niet leeg blijft.
- Leeg: geen accent is "Geen", gekozen. Zonder krachtlogs staat in de niveauregel nog "Je niveau: gevorderd. Klopt dit?"; het vergelijkingsblad rekent dan met gevorderd en zegt dat.
- Fout: een onbekende accentwaarde uit een back-up wordt niet getoond en niet gewist (geen accent in beeld, ruwe waarde blijft in de opslag). Een accent dat niet past (fase, loopdagen, geen plek) staat in amber met de reden en blijft op Normaal; Verder blijft aan, zoals bij de bestaande weigeringen.
- Het blad Vergelijk de doelen heeft geen eigen laad- of foutstand: het rekent uit constanten.
- Tijdsgrens: geen knop wacht hier op iets buiten het apparaat.

## 5. Tokens, onderdelen, bediening

- Alleen tokens uit `src/index.css`: `--color-ink`, `--color-ink-dim`, `--color-track`, `--color-card-border`, `--color-warning`. Geen nieuwe kleur nodig.
- Hergebruik: `StepFrame`, `ChoiceRow`/`ChoiceRows`, `Chip` met `tone="quiet"`, `TextButton`, `LevelSheet` als model voor het blad, `useSheetClose`, `SheetGrip`.
- Mint: alleen Verder. IJsblauw alleen voor status (de bestaande `MOUNTAIN_LINE`). Amber alleen voor "let op" bij een weigering.
- Niets kleiner dan 12 px; chips en rijen minstens 44 px; geen `uppercase` op knoppen; vaste woorden Begrepen en Annuleren waar van toepassing.
- Beweging: het blad schuift met de bestaande bladbeweging in (150 tot 400 ms, ease-out), netjes op de eindstand in Rustig en Uit. Geen lus.

## 6. Bewust niet

- Geen vijfde doel en geen "subdoel" als eigen woord op het scherm.
- Geen punten, geen budget in sets op stap 1 (zoals stap 4: geen punten).
- Geen plaatjes van lichamen, geen rangen, geen RPG-taal ("build", "class").
- Geen tweede accent of meerdere accenten (zie vraag 1); geen accent voor kuit en romp.
- Geen verandering van `LEVEL_SETS` voor de bestaande Meer-waarden en niets aan de Instellingen-rij `forge-doel`.
- Geen automatische keuze op basis van je logs. De keuzehulp wijst niet aan; het advies blijft Spiermassa.
- Geen stille wijziging van een lopend blok.

## 7. Tests (voor de bouwer)

- `npx vitest run src/engine/focusPlan src/engine/krachtblok src/engine/weekFromRules src/engine/forgeSlim src/components/krachtblok src/storage/planGolden`
- Nieuw: `aimCompare` volgt `LEVEL_SETS`; accent borst bij de berg geeft Meer 10 en kost één plek en 4 sets; zonder accent is `geen_meer` ongewijzigd; accent met twee zware loopdagen bij benen wordt geweigerd met de bestaande reden; export en import met en zonder accent; render van stap 1 en het blad (geen gedachtestreepje, `oneMintPerLayer`); `AimStep` toont de zin "Past bij jou als" vier keer.
- Daarna `npm run kaart:vergelijk`, `npm run kennisindex:vergelijk`, `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npm run build`.

## 8. Bouwvolgorde

1. Engine: `ACCENT_SETS`, `accent` door de keten, tests (zonder UI). Warden.
2. `aimCompare` en `AIM_FITS`.
3. UI: stap 1 (regels, vergelijkblad, accentchips), stap 4 (voorgevuld, "Accent kiezen"), stap 5 (feitregel). Lookout met screenshots op 360 px.

## 9. Vragen voor de eigenaar

1. Eén accent of tot twee? Advies: één. Dat houdt de zin over wat het kost kort, en je hebt toch hoogstens drie plekken voor Meer. Zonder antwoord geldt één.
2. Bij Sterk voor de berg: borst Meer 10 en bil Meer 6 als accentwaarde, goed? Advies: ja. Zonder antwoord geldt dit.
3. Accent bij elk doel (voorgevuld op stap 4) of alleen waar Meer nu dicht zit (borst en bil bij de berg)? Advies: bij elk doel, want je wilde extra borst ook elders kunnen kiezen zonder naar stap 4 te zoeken. Zonder antwoord geldt dit.
4. De zin "Past bij jou als ..." per doel: kloppen de vier teksten in 2.2 met hoe jij ze zou zeggen?
