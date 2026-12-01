# Forge zonder vast schema

Cartographer Forge, 1 december 2026, herzien dezelfde dag na de review van Warden (`docs/onderhoud/i240-warden-concept.md`) en de keuzes van de eigenaar. Status: voorstel voor I-240 (met I-238 erin), er is niets gebouwd. Het besluitvoorstel staat in `docs/beslissingen/2026-12-01-forge-zonder-vast-schema.md`.

Bronnen: `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` (regels G1 tot G14), de bijlagen `Forge ... 2026-12-01.md`, `docs/onderzoek/Weekindeling en split per doel 2026-12-01.md` (de keuzeboom), `docs/werkbriefjes/forge.md` en `planning.md`, `docs/visie/Ontwerprapport Forge.md`, `docs/visie/Kracht en berg in één plan.md`, de stemgids, en de code zoals twee Scouts, Warden en ik die op 1 december nalazen.

Zekerheid: wat over de code staat is gelezen, niet gedraaid. Wat over training staat komt uit het onderzoek en draagt het label van daar; bijna elk getal is daar een [Gok] en is hier dus een instelling met het advies als standaard.

## 1. In het kort

1. **Het ongemakkelijke eerst.** Een generator maakt je niet sterker dan een vast schema. Het onderzoek vond geen studie die dat laat zien, en dezelfde oefeningen houden is niet slechter dan wisselen. De winst is praktisch: een week die past bij je doel, je dagen, je sportschool, je benen en je tijd, en een planner die op een tik laat zien waarom.
2. **Er is al een krachtblok, en daar bouwt dit op.** `StrengthProgramStrategy` (`src/models/strengthProgram.ts`) heeft al een indeling (`splitType`), een aantal dagen (`sessionsPerWeek`), een duur (`plannedBlockWeeks`) en de krachtdagen (`sessionTemplateIds`); de planner zet daaruit de krachtsessies. Dit concept maakt daar geen tweede indeling of tweede blok naast. De indeling is de strategie; Forge voegt alleen de bezetting toe: welke oefening op welke plek.
3. **Drie lagen, elk met een eigen tempo.** De indeling verandert zelden. Het blok staat vast voor zijn looptijd (advies 8 weken). De dag raakt alleen de training van vandaag.
4. **Elk blok heeft een looptijd.** Aan het eind stelt Forge één nieuw blok voor; verlengen kan. Dat is ook het enige moment waarop Forge oefeningen wisselt, behalve bij pijn en ontbrekend materiaal.
5. **Minder tekst.** Waar een cijfer, balk of pictogram kan, staat geen zin. Spiervolume is een vulbalk met "7/10". Waarom deze staat achter een tik.
6. **Wie niets kiest, merkt niets.** Zonder opgeslagen bezetting loopt alles zoals nu: dezelfde drie sjablonen, dezelfde inhoud, golden A tot en met E gelijk. Alleen de telling van sets per spier wordt preciezer (stap 1), en dat zegt de app één keer.

## 2. Het idee: indeling, blok en dag

De wens heeft twee helften die elkaar lijken te bijten. "Forge plant zelf wat past" vraagt een planner die beweegt. "Elke inhoudelijke wijziging is een voorstel met Akkoord" en "het anker blijft staan" vragen een plan dat stilstaat. De oplossing is een scheiding in drie lagen.

**De indeling** is het raamwerk van je krachtweek: hoeveel dagen, welke dagslots, welke patroonslots per dag en hoe zwaar de benen per dag. In de code is dat de actieve `StrengthProgramStrategy`: `splitType` is de sleutel van de indeling, `sessionsPerWeek` het aantal dagen, `sessionTemplateIds` de dagslots. Ze verandert alleen bij een faseovergang, als je dagen veranderen of als je het vraagt, en altijd als voorstel.

**Het blok** is de bezetting: welke oefening in welk patroonslot staat, met sets en herhalingen, voor de looptijd van de strategie (`plannedBlockWeeks`, advies 8). Forge stelt een bezetting samen, jij geeft Akkoord, en daarna rekent Forge binnen het blok niets opnieuw uit. Dezelfde dinsdag is volgende week dezelfde dinsdag. Een nieuw blok is een nieuwe strategie-rij, zoals de app nu al doet bij "Volgend blok bekijken"; de oude krijgt status `completed`.

**De dag** is wat er vandaag anders is: vermoeide benen, pijn, een halfuur, een andere sportschool. Forge doet een voorstel voor deze ene training. Het blok verandert er niet door, net als nu bij Ruilen en Lichter.

Hier wijk ik bewust af van een letterlijke lezing van G3. Daar is het weektekort per spier de eerste sorteersleutel. Reken je dat elke week opnieuw uit op wat je logde, dan schuiven oefeningen elke week, en dat is een stille wijziging. Hier telt G3 op het geplande blok, op het moment dat een blok wordt samengesteld. Een tekort in wat je echt deed leidt hooguit tot een voorstel.

## 3. Hoe het voelt

De schetsen zijn bewust kaal. Elke regel is nagelopen met de vraag: begeleidt deze zin, of kan een cijfer, balk of pictogram het zeggen? Wat bleef staan, staat er omdat het een keuze uitlegt die je anders niet kunt maken, of omdat het zorg is (zorg staat nooit achter een tik).

Tekens in de schetsen: `⚓` is het pictogram voor anker, `◇` voor hulp, `↑` voor vooruitgang, `→` voor een wissel, `●` voor een volle set per spier, `◐` voor een halve en `·` voor een lichte. De bouwer kiest de echte pictogrammen uit wat de app al heeft; nieuwe tekens alleen met Lookout.

### De eerste keer

Er verandert niets tot je zelf iets opent. De bestaande kaart Krachtblok (`StrengthProgramCard.tsx`) krijgt één regel extra, geen mint:

```
KRACHTBLOK
Forge kan je week samenstellen.          Bekijk   Niet nu
```

"Bekijk" opent drie vragen, elk met het advies voorgevuld en gemarkeerd met een klein label "advies" onder de chip:

```
Dagen per week    [ 2 ] [ 3 ] [ 4 ] [ 5 ]
                        advies
Minuten           [ 30 ] [ 45 ] [ 60 ]
Sportschool       Centrum                 Wat staat er ›
```

Daarna komen twee voorstellen achter elkaar: de indeling (scherm B) en de bezetting (scherm D). Twee keer Akkoord, omdat het twee dingen zijn: het eerste verplaatst sessies in je week, het tweede vult ze.

Een nieuwe gebruiker (eerste start) krijgt de indeling voor zijn doel ook als voorstel, niet als standaard (keuze eigenaar c). Zonder Akkoord houdt hij de week van nu.

### Elke week

Niets. De week staat er, de oefeningen zijn die van vorige week, de gewichten schuiven op zoals Forge dat nu al doet. In de weekterugblik staat één rij:

```
Je spieren        17/19 op minimum        ›
```

### Op de dag zelf

In het voorbeeld van de training, voor je start, staat onder elke oefening een pictogram en de spier:

```
Barbell Back Squat        4 × 5
⚓ bovenbeen

Seated Leg Curl           3 × 10
◇ hamstring
```

Onderaan drie kleine knoppen met pictogram en twee woorden: "Weinig tijd", "Pijn", "Andere sportschool".

Zijn je benen volgens de beenindex nog zwaar, dan staat boven de lijst één kaart:

```
VANDAAG ANDERS                       alleen vandaag
Benen nog vermoeid
Bulgarian split squat → Split squat, 2 ×

Liever niet                          [ Akkoord ]
```

Beenvermoeidheid is een rem en geen blokkade (G7): de dag blijft staan, de klasse gaat omlaag.

### Aan het eind van een blok

Eén voorstel voor het hele volgende blok (keuze eigenaar b), als regel op Vandaag en op de kaart Krachtblok, nooit iets dat vanzelf opent:

```
NIEUW BLOK                              8/8 weken

BLIJFT
⚓ Barbell Back Squat        ↑
⚓ Barbell Bench Press       ↑
⚓ Pull-up                   ↑

WISSELT
◇ Seated Leg Curl → Romanian Deadlift     Houden
◇ Cable Fly → Incline Dumbbell Press      Houden

Eerst een voorstel, pas na Akkoord verandert er iets.

Verlengen                            [ Akkoord ]
```

Een tik op een wisselregel klapt de reden open (één zin, hoogstens zestig tekens): "Hamstring nu via de heup in plaats van de knie." "Houden" zet die ene wissel uit. "Verlengen" laat het blok doorlopen met het ingestelde aantal weken (advies 4) en vraagt dan opnieuw; het is de "Liever niet" van dit voorstel, maar het woord zegt wat er gebeurt. De vaste zin over Akkoord blijft, omdat alle voorstellen in de app hem hebben.

Een nieuwe oefening krijgt twee trainingen inloop: lichte start, niet tot falen, en ze telt nog niet mee voor stagnatie. In Forge zie je dat aan een klein label "inloop 1/2" naast de naam, geen zin.

### Bij pijn

"Pijn" opent een blad met het bestaande figuur voor de plek en één schaal van 0 tot 10. Dit stuk sluit aan op wat I-243 (pijn stuurt niet bij) bouwt; stap 7 gebruikt dat en bouwt geen tweede pijnblad.

- 0 tot 2: "Training blijft zoals hij is." Begrepen.
- 3 tot 5 en stabiel: een ontziende variant voor vandaag, als kaart zoals Vandaag anders: "Diepe squat → Leg press, kleiner bereik".
- Boven 5, of erger tijdens de set: de oefening wordt vervangen of de spier valt vandaag weg: "Vandaag geen bovenbeen. Beter dan door de pijn heen."
- Een rode vlag (uitstraling, gevoelloosheid, een gewricht dat blokkeert of dik wordt): geen vervanger. "Hier kiest Forge niets. Laat een arts of fysiotherapeut ernaar kijken." De oefeningen die de plek belasten blijven weg tot jij het opheft.

Twee keer in veertien dagen dezelfde plek: direct een voorstel om de oefening in het blok te vervangen (uitzondering op één voorstel per blok), en een regel naar Blessures. De zorgzinnen hierboven blijven volledig op het scherm; dat is de regel uit de werkverdeling en de reden dat ze niet korter worden.

### Bij weinig tijd

"Weinig tijd" vraagt alleen hoeveel: [ 20 ] [ 30 ] [ 45 ]. Forge laat zien wat blijft en wat vervalt, in de volgorde van G11:

```
30 MIN
Squat            3 → 2 ×
Bench press      3 → 2 ×
Pull-up          3 → 2 ×
Leg curl         3 → 2 ×
Cable fly        vervalt
Calf raise       vervalt
Kuit deze week   3/10

Annuleren                            [ Akkoord ]
```

De laatste regel verschijnt alleen als een spier door de inkorting onder het minimum komt; het getal staat in amber, zonder zin.

### Bij een faseovergang

Eén voorstel met wat de fase vraagt. Het doel blijft het doel.

```
NIEUWE FASE: BERGCAPACITEIT
Kracht       3 → 2 dagen        vrijdag vervalt
⚓ ankers     blijven, zelfde gewicht
+ Step-down met rugzak    2 × 15    woensdag

Eerst een voorstel, pas na Akkoord verandert er iets.

Liever niet                          [ Akkoord ]
```

Waarom de fase dit vraagt ("Je tochten worden nu de zware prikkel voor je benen.") staat achter een tik op de kop. In Expeditieklaar en in de afbouw komt er geen nieuwe oefening meer in je plan, ook niet als het blok om is. De afbouw toont de laatste zware beendag als datum op de kaart: "Laatste zware beendag  wo 14 jul  (11 d voor start)".

## 4. Schermen en bladen

Alles gebruikt de bestaande onderdelen: `Card`, `Eyebrow`, `Chip`, `Segmented`, `Stepper`, `Meter`, `PrimaryButton`, `SecondaryButton`, `InfoButton`, `MenuRow`, `MuscleFigure`, `ProposalSheet`; elk blad gaat door `useSheetClose` met `ref={sheetRef}` en `<SheetGrip />`. Geen nieuw token. Per scherm één mint accent: Akkoord, of anders de vulling van de balk op scherm G (zie daar). IJsblauw alleen voor "hier ben je in het blok".

### A. De kaart Krachtblok (bestaand, op Ascend)

Er komt geen tweede kaart in Forge. De bestaande `StrengthProgramCard.tsx` op Ascend is al de plek van het blok, met "Krachtblok starten", "Volgend blok bekijken" en "Huidig blok herhalen". Die drie krijgen de nieuwe betekenis:

- "Krachtblok starten" opent de drie vragen en de voorstellen B en D.
- "Volgend blok bekijken" opent het voorstel Nieuw blok (scherm H).
- "Huidig blok herhalen" wordt "Verlengen": de looptijd van de lopende strategie gaat met het ingestelde aantal weken omhoog, als voorstel met Akkoord.

Met een blok toont de kaart:

```
KRACHTBLOK
Boven, benen, boven                  3 d
▮▮▮▯▯▯▯▯  3/8
Indeling ›    Blok ›    Je spieren ›
```

Leeg (geen blok): de kaart zoals nu, met de regel "Forge kan je week samenstellen". Laden: de vorige stand, nooit een leeg vlak. Fout bij het samenstellen: "Forge kon geen blok maken met wat er staat. Je schema blijft." met "Wat staat er" als uitweg. In Forge zelf staat alleen "3/8" klein in de kop van het voorbeeld van de dag.

De wizard `StrengthProgramWizard.tsx` (vrije tekst voor de split, sjablonen met de hand kiezen) gaat in stap 6 op in de bladen B en D en verdwijnt dan. Pathfinder bevestigt vooraf dat de kaart op Ascend de plek blijft.

### B. Blad Indeling

Bovenaan een `Segmented`: Aangeraden, Zelf kiezen, Eigen.

**Aangeraden** toont één advies en hoogstens twee alternatieven. Elke kaart is een tekening van de week in zeven vakjes (krachtdagen gevuld, beenzwaar in sage) met de naam en het aantal dagen:

```
ADVIES
Boven, benen, boven             3 d
▫ ■ ▫ ▣ ▫ ■ ▫
 ma di wo do vr za zo

OOK GOED
Heel lichaam ×2                 2 d
Benen en boven ×2               4 d   ⚠ harde loop
```

Waarom het advies (bijvoorbeeld "één zware beendag, 72 uur voor je weekend") staat achter een tik op de kaart, net als de regel "Bij gelijk volume werken alle indelingen even goed", die achter de i bovenaan staat. Een tik op een kaart opent het voorstel met wat er in je week verschuift, via `ProposalSheet`.

**Zelf kiezen** toont alle indelingen voor het gekozen aantal dagen (2 tot 5) in een vaste volgorde. Een indeling die elke spiergroep maar één keer per week geeft, is te kiezen maar staat bij een spier- of krachtdoel nooit bij Aangeraden en krijgt het label "1× per spier".

**Eigen** opent scherm C.

Leeg kan dit blad niet zijn: er is altijd een advies.

### C. Eigen indeling

Een lijst dagen. Per dag een kaart:

```
DINSDAG                               45 min
Benen  [ zwaar | licht | geen ]

[Knie] [Heup] [Eenbenig] [Duwen hor] [Duwen vert]
[Trekken hor] [Trekken vert] [Romp] [Kuit en scheen]

→ Heel lichaam
```

De patronen zijn `Chip`s. De naam volgt uit de inhoud en is niet vrij in te vullen. Onder de dagen de toets, live.

Hard (Akkoord kan niet; de reden staat erbij, want zonder reden weet je niet wat je moet veranderen):

- "Zware benen binnen 48 uur: di en wo."
- "Zware benen op vr, de dag voor je tocht."
- "Di past niet in 45 min: 9 oefeningen."

Zacht: geen zinnen, maar een amber stip op de dag of op de patroonchip, met de reden achter een tik: trekken ontbreekt in de week, bil één keer per week, meer dan 10 sets voor één spier op één dag (het plafond, zie deel 5).

Eén omlijnde knop: "Forge vult aan". Die vult de slots zo dat er geen stip overblijft en markeert wat hij toevoegde.

### D. Blad Blok (voorstel en daarna stand)

Als voorstel: bovenaan drie chips met wat Forge wist (`Centrum` `45 min` `3 d`), dan per dag de oefeningen met pictogram en sets:

```
DINSDAG
⚓ Barbell Back Squat        4 × 5
◇ Seated Leg Curl           3 × 10
◇ Standing Calf Raise       3 × 12
```

Een tik op een oefening geeft de reden (één zin). Achter de i bovenaan, hoogstens veertig woorden: "Forge kiest met vaste regels. Eerst valt af wat niet kan: materiaal, wat jij uitsloot, pijn. Dan telt wat je spieren nog missen. Bij gelijke stand wint wat er al stond. Nooit toeval." Onderaan de vaste zin, Liever niet en Akkoord.

Neemt het eerste blok een ladderstap of een toevoeging over die je eerder met Akkoord koos, dan staat die oefening vastgezet (speldpictogram) in het voorstel. Zo zie je dat hij blijft (M6).

Na Akkoord is hetzelfde blad de stand van het blok, met bovenaan acht streepjes, de huidige week in ijsblauw, en "3/8".

### E. Het voorbeeld van de dag (bestaand scherm, `ForgeIntro`)

Nieuw zijn alleen de tweede regel per oefening (pictogram en spier), "3/8" in de kop en de drie kleine knoppen onderaan. De kaart Vandaag anders verschijnt alleen met een reden; dan is Akkoord daarop het mint accent en is Start omlijnd tot je kiest.

### F. Blad Oefening (bestaand), met Waarom deze

Het blad heeft al "Waarom zo". Daaronder één regel, ingeklapt:

```
Waarom deze                                    ›
```

Een tik toont één zin en de resterende looptijd: "Hulp voor je hamstring, in de lange stand.  nog 5 wk".

Daaronder de groep IN JE BLOK, drie `MenuRow`s zonder onderregel:

```
IN JE BLOK
📌 Vastzetten                             [ aan/uit ]
⊘ Deze niet meer                                 ›
⇄ Andere oefening in je blok                     ›
```

Wat elke rij doet staat achter de i van de groep. "Andere oefening in je blok" opent een voorstel met de beste vervanger; dat is jouw vraag en geen wissel van Forge, dus het mag midden in een blok. Ruilen blijft wat het is: alleen deze training.

Uitleg en tekening krijgt onder de bestaande spierkaart:

```
SPIEREN
Bovenbeen      ●
Bil            ●
Binnenkant     ◐
Hamstring      ·
Onderrug       ·

BEWEGING
[Knie + heup] [Twee benen] [Lange stand]

HERSTEL
Benen  ~2 d     tot falen ~3 d
```

De figuur en deze lijst komen uit één bron (deel 5, M5): een spier met `●` licht op als hoofdspier, `◐` en `·` als helper. Het teken `~` betekent schatting; de legenda van `●`, `◐` en `·` staat achter de i.

### G. Blad Je spieren deze week

Bovenaan het bestaande figuur (`MuscleFigure`), voor en achter, in drie tinten marine tot mint naar hoeveel de spier kreeg. Daaronder per spier een vulbalk met getal (keuze eigenaar a), gegroepeerd in Benen, Romp, Duwen, Trekken:

```
JE SPIEREN                       ■ gedaan  ┄ gepland
Bovenbeen     ███████┄┄┊┄        7/10
Hamstring     ████┄┊             5/10
Bil           ██  ┊              2/10
Borst         ██████████┊        10/10
Rug           ████████████┊███   16/10
```

De balk loopt tot het weekdoel (10, instelbaar per spier) en heeft een dun merkje `┊` op het minimum (4). Boven het weekdoel loopt de balk door in een dunnere lijn; het getal zegt hoeveel. Gedaan is gevuld, gepland (sessies die nog komen deze week) gestippeld. Onder het minimum staat het getal in amber; verder geen kleur, geen rood, geen woord.

De mint zit in de vulling van de balken; dit blad heeft geen Akkoord, dus dat is het ene accent. Lookout toetst of veertig mint-balken niet te druk zijn; is het te druk, dan wordt de vulling marine en alleen het figuur mint.

Een tik op een spier: welke oefeningen bijdroegen, met `●`, `◐` of `·` en het aantal sets. Bij de benen een regel "+ 2 lopen, 1 tocht (niet geteld)".

Achter de i: "Sets per spier per week. Een helper telt half of licht. Ongeveer 4 houdt vast, rond 10 bouwt op. Meer is niet vanzelf beter. Houdingen tellen niet."

### H. Voorstel Nieuw blok en I. Voorstel Nieuwe fase

Zoals geschetst in deel 3. Beide met Akkoord als enige mint knop, beide als één regel op Vandaag ("Blok om. Bekijk ›") en op de kaart Krachtblok.

### J. Bericht bij de nieuwe telling

Eén keer, als `ChangeNotice` in Forge, op de dag dat stap 2 live gaat (niet eerder, Z6):

```
Sets per spier tellen nu preciezer. Logs ongewijzigd.        Begrepen
```

Met een i: "Een helper telt nu half of licht. Een deadlift telt voor je hamstring half."

### K. Instellingen, Forge, Je krachtweek

Een eigen bundel met per keuze het advies als standaard en één zin (deel 6). Bovenaan "Terug naar het vaste schema", met "Je blokken blijven bewaard. Je logs veranderen niet." De ene zin per instelling blijft: dat is de regel voor alles wat instelbaar is.

## 5. Techniek: waar het in de code landt

Dit deel lost M1 tot en met M7 en Z8, Z11 op. Per punt staat erbij of ik Warden volg of het anders doe.

### De indeling is `StrengthProgramStrategy` (M1, zoals Warden)

- `splitType` krijgt de sleutel van de indeling uit de catalogus (`upper_lower` blijft de sleutel van het vaste schema; nieuw onder meer `full_body_2`, `full_body_3`, `upper_lower_4`, `push_pull_legs`, `own`). Het veld is al een vrije tekst; er komt geen nieuw type.
- `sessionTemplateIds` zijn de dagslots van de indeling, in de volgorde waarin `strengthScheduling.ts` ze plaatst. Voor het vaste schema blijven dat `tpl_upper_a`, `tpl_lower_a`, `tpl_upper_b`.
- `sessionsPerWeek` is het aantal dagen; `plannedBlockWeeks` de looptijd van het blok (advies 8, instelbaar 4 tot 12, keuze eigenaar d); `plannedEndDate` volgt eruit.
- Een nieuw blok is een nieuwe strategie-rij; de vorige krijgt `completed`. Verlengen verhoogt `plannedBlockWeeks` en `plannedEndDate` van de lopende rij, na Akkoord. Dat is planning, geen historie, en mag.
- De bezetting staat apart in `AppSettings.strengthModel.forgePlan`: per strategie-id een record met per plek de oefening, `pinned`, de redencode van de oorspronkelijke keuze (`origin`) en, als hij later veranderde, de redencode van die verandering (`changed`). `forgePlan` verwijst naar de strategie en bevat geen eigen indeling, duur of dagen.
- De bestaande evaluatie blijft de motor: `computeStrengthReviewTriggers` (`src/engine/strengthProgram.ts`) geeft al `block_ending_soon`; dat wordt de aanleiding voor het voorstel Nieuw blok (stap 8).

### Eén naad voor de plekken van een training (M2, zoals Warden, plus de datum)

Eén functie `slotsOn(template, model, date)` in `src/engine/forgeSlots.ts` geeft de plekken van een krachttraining op een datum: eerst de bezetting van de strategie die op die datum loopt, dan het ingelezen programma, dan het sjabloon. `baseSlotsFor` wordt deze functie. `withProgramExercises` in `AppDataProvider.tsx` wordt `withPlannedExercises(templates, model, date)` en roept dezelfde functie per krachtsjabloon aan. Een test zegt dat beide voor dezelfde invoer hetzelfde geven.

Het datumprobleem: de lijst `templates` in `AppDataProvider` rekent met vandaag. Dat blijft zo voor lezers zonder eigen datum (`sportKind.ts`, `useExerciseArtPrefetch.ts`). Lezers die een sessie op een andere dag tonen, vragen de plekken op met de datum van die sessie: `sessionBrief.ts` (de Briefing van een geplande sessie), `macrofactorSets.ts` en `strengthHistory.ts` (de datum van het log), `shorterToday.ts` en `substitutions.ts` (de datum van de sessie). Een nieuw blok begint altijd op een maandag; een test zet een blok dat volgende maandag begint en kijkt of de Briefing van volgende week het nieuwe blok toont en die van deze week het oude.

### Dagslots zijn afgeleide sjablonen met een id die zijn lading draagt (M3 en M4, anders dan Warden)

Warden stelt afgeleide sjablonen voor (zoals `sportTemplate.ts`) en voor een eigen indeling een id per blok (`fd_<blok>_<n>`). Het eerste volg ik. Het tweede doe ik anders: het id van een dagslot wordt gemaakt uit zijn inhoud, voor de catalogus en voor een eigen indeling op dezelfde manier.

- Vorm: `fd_<been>_<patronen>`, bijvoorbeeld `fd_z_knie-heup-dh-dv-th-tv-romp` (benen zwaar, zeven patronen in vaste volgorde). `<been>` is `z`, `l` of `g`.
- Een `src/engine/daySlots.ts#daySlotTemplate(id)` maakt uit dat id het hele sjabloon: naam (uit de inhoud), `type: 'strength'`, `baseStressProfile` uit de beenbelasting, rollen (zie M7), duur uit de patronen. Het sjabloon wordt nooit opgeslagen, en `ensureDefaultTemplates` en `syncTemplateAndScheduleDefinitions` zien het dus nooit.
- `withDaySlots(templates, strategy)` zet alleen de dagslots van de actieve strategie in de lijst. Gebruikers zonder blok krijgen er niets bij; `mountainMuscles.ts`, `adHocGroups.ts`, `activityImport.ts`, `macrofactorNames.ts`, `macrofactorContent.ts` en `ForgeSheets.tsx` zien geen extra keuzes.
- Een oud log of een geplande sessie met een `fd_`-id van een afgesloten blok vindt zijn sjabloon terug via `daySlotTemplate(id)`, zonder dat het in de lijst staat.

Waarom dit beter is dan een id per blok: regel 2 eist dat een id nooit een andere lading krijgt. Een id uit de inhoud kan dat per definitie niet. Een id per blok kan het wel bij hergebruik, en het geeft een nieuw id voor dezelfde dag bij elk nieuw blok, waardoor `stepSwaps`, `addedExercises` en de historie per sjabloon bij elke blokwissel breken. Met een id uit de inhoud houdt "heel lichaam, benen zwaar" over blokken en indelingen heen hetzelfde id, en een oud log heeft altijd een sjabloon. Het nadeel: twee dagen met precies dezelfde inhoud in één week krijgen hetzelfde id, en `parseWeekShape` houdt per id één dag. Daarom krijgt de tweede gelijke dag een volgnummer erachter (`..._2`); dat staat als Nooit in het werkbriefje Planning (Mag-punt van Warden): "twee dagen met hetzelfde id in één week".

Het vaste schema verandert niet: de indeling `upper_lower` wijst naar `tpl_upper_a`, `tpl_lower_a`, `tpl_upper_b`, opgeslagen zoals nu. `tpl_lower_b` blijft gepensioneerd; een tweede zware beendag is een `fd_`-dagslot.

Tekstdata (Z11): `trainingGuide.ts`, `sessionStyle.ts` en `workoutStructure.ts` zijn per sjabloon-id gevuld. Een dagslot krijgt zijn tekst uit een terugval per soort dag (boven, benen, heel lichaam, duwen, trekken) in `daySlots.ts`, kort volgens keuze a. De Briefing valt zo nooit terug op niets; een test loopt elk dagslot uit de catalogus langs.

### Rollen, geen id's (M7, zoals Warden)

`daySlotTemplate` zet altijd `strength` en `baseStressProfile`; bij benen zwaar ook `before_race_out`, zoals `tpl_lower_a` die nu heeft. De test wordt: "elk dagslot uit de catalogus en elke eigen dagslot heeft een `baseStressProfile` en zijn rollen in `roles`, en een beenzware dag heeft `before_race_out`".

De vier plekken met id-herkenning en wat stap 3b ermee doet:

- `src/engine/coach.ts:104` (`case 'tpl_lower_a'`, "Zware beendag"): wordt een rol- of stresstoets, zodat een beenzware dagslot dezelfde tekst krijgt.
- `src/engine/weekShape.ts` (`STRENGTH_ORDER`): leest de dagslots van de actieve strategie, met de drie vaste id's als terugval zonder strategie.
- `src/engine/stressProfile.ts:22` (`LEGACY_LEG_HEAVY_TEMPLATE_IDS`): blijft bewust staan; het is de terugval voor een opgeslagen sjabloon zonder `baseStressProfile`, en een dagslot heeft er altijd een.
- `src/data/templateRoles.ts` (`strength`, `before_race_out`): blijft bewust staan voor de opgeslagen sjablonen; dagslots dragen hun rollen zelf.

Daarnaast lezen `sports.ts#WEEK_SHAPE_STRENGTH`, `directionStrength.ts#STRENGTH_PRIORITY` en `programLayout.ts#patternForWeek` de krachtdagen via `activeStrengthStrategy` in plaats van een eigen lijst.

### Eén bron voor spiergewichten en figuur (M5, anders dan Warden)

Warden geeft twee wegen: gewichten vervangen `primary` en `secondary`, of een test die zegt dat gewicht 1 precies `primary` is. Ik kies een derde die beide nadelen mist: de lijsten blijven de bron, en er komt één lijst bij.

- `Exercise` in `src/data/exercises.ts` houdt `primary` (telt 1) en `secondary` (telt 0,5) en krijgt `light` (telt 0,25). Het gewicht is de lijst waarin een spier staat; er is geen tweede record met getallen.
- Wat de bijlagen verlagen, verhuist van lijst: bij de deadlift gaat hamstring van `primary` naar `secondary`, bij de scapular pull-up gaat lats naar `light`. De figuur (`muscleMarks`), `forgeCrossFatigue.ts`, `forgeWorkout.ts` (doneBefore, swapOptions) en `muscleVolume.ts` lezen dezelfde lijsten en lopen dus nooit uit elkaar. `muscleMarks` tekent `light` niet of zwak; dat beslist Lookout.
- De andere kenmerken (lengte, houding of halve houding, beenklasse 1 tot 4, links-rechts, techniekniveau, pijnkenmerken, bewijssterkte, `region`) gaan in een nieuw record `src/data/exerciseTraits.ts` op oefening-id. Geen tweede `muscleMap.ts`.
- `muscleVolume.ts` vervangt `PRIMARY_WEIGHT` en `SECONDARY_WEIGHT` door één functie `weightOf(exercise, muscle)` die de lijst leest, met de houdingsvlag uit `exerciseTraits.ts` (houding 0, halve houding de helft).

Waarom niet Wardens eerste weg: een `muscles`-record met getallen in alle 161 regels vraagt elke lezer van `primary` om te bouwen. Waarom niet de tweede: een test die twee bronnen gelijk houdt is een bron te veel. Gevolg dat ik wel noem: omdat de lijsten veranderen, verandert ook Ruilen ("Zelfde spier, anders") en de vermoeidheid tussen oefeningen voor elke oefening die van lijst wisselt. Dat staat in stap 1 onder Wat beweegt.

### Ladderstappen en toevoegingen gaan mee (M6, zoals Warden)

De generator neemt elke ladderstap (`stepSwaps`, de `to`) en elke toevoeging (`addedExercises`) van de sjablonen in de oude strategie mee als vastgezette oefening in het eerste blok, op het patroonslot dat het best past (zelfde patroon, dan zelfde hoofdspier). Past er geen, dan komt hij als extra plek op die dag. Het voorstel D toont ze met het speldpictogram. Daarna gelden ladderstappen en toevoegingen per dagslot-id zoals nu per sjabloon-id. Ook een plek met `mf-`-id uit een ingelezen programma gaat zo mee.

### Wat een lopend blok mag veranderen (Z8)

Een blok is planning, geen historie. Na Akkoord mogen alleen deze velden veranderen: `pinned` (Vastzetten), één plek na een voorstel bij pijn of ontbrekend materiaal of op jouw vraag (`changed` krijgt de reden, `origin` blijft), en `plannedBlockWeeks` en `plannedEndDate` (Verlengen). Deze niet meer schrijft in `StrengthSettings.excluded` en raakt het lopende blok pas bij het volgende voorstel, tenzij de oefening nu op een plek staat: dan is het een voorstel op jouw vraag. `forgePlan` houdt de bezetting van de lopende en de vijf vorige strategieën; oudere vallen eruit (de logs hebben de oefeningen zelf).

### Het ingelezen programma loopt uit (Z4, besluit coördinator, keuze eigenaar e)

Het pad is dood: `ProgramProposalSheet` wordt nergens geïmporteerd en geen code schrijft nog `strengthModel.program`. Een opgeslagen programma komt alleen uit oude opslag of een oude back-up. Daarom:

- Lezen zolang het er is: `slotsOn` leest het programma na de bezetting en voor het sjabloon, zoals nu.
- Niets omzetten naar een blok. Een programma heeft een cyclus per week; een blok met één oefening per plek kan dat niet dragen.
- `forgePlan`, de generator en elk ander nieuw Forge-bestand importeren niets uit `macrofactorProgram.ts` (besluit 2026-10-25, regel 14). Een scantest bewaakt dat.
- Uitlopen: het programma is om als `startMonday` plus `cycleCount` weken voorbij is. Een kleine functie `programEnded(program, date)` naast `programCycle` in `macrofactorProgram.ts` geeft dat als signaal aan `computeStrengthReviewTriggers`, dat er `block_ending_soon` van maakt. Dan stelt Forge een blok voor zoals bij d. Tot je Akkoord geeft blijft het programma lopen zoals nu (het herhaalt zijn cycli); niets valt stil weg. Na Akkoord gaat de bezetting voor en wordt het programma niet meer gelezen; het blijft in de opslag tot een apart besluit het weghaalt.

### Telling en plafond

Sets per spier tellen met 1, 0,5 en 0,25 volgens de lijsten; houdingen 0, planks en dead bug half. Weekdoel 10 sets per spier, minimum 4. Plafond per sessie: 10 sets per spier, één instelling, gebruikt door de generator en door de zachte toets op scherm C (Z9). De bron noemt rond 11 fractionele sets als punt waar de opbrengst per sessie afvlakt (Remmert 2025, een preprint, [Gok]); 10 blijft daar met een kleine marge onder. Nergens in de app staat dat getal bij Pelland.

## 6. De regels achter het gevoel

Dit zijn G1 tot G14, vertaald naar de drie lagen. Getallen zijn het advies en instelbaar.

**Bij het samenstellen van een blok.** Filters eerst, in vaste volgorde: wat er in je sportschool staat, wat jij uitsloot, een pijnkenmerk op een plek die je meldde, techniek boven je niveau, de tijd van de dag. Dan de score op het geplande weekvolume per spier tegen het weekdoel, dan wat er al stond, dan een andere lengte dan de andere oefening voor dezelfde spier. Gelijke stand: wat er al stond, dan de laagste beenklasse, dan het id op alfabet. Nooit toeval. Per dag verschillende families, hoogstens één oefening van beenklasse 3 of 4, en per spier per sessie hoogstens het plafond (10).

**Vastgezet gaat voor.** Een vastgezette oefening, een ladderstap en een toevoeging staan buiten de keuze. Forge telt ze mee en bouwt eromheen.

**Wisselen.** Eén voorstel per blok, aan het eind van de looptijd (keuze eigenaar b). Direct, midden in een blok, alleen bij pijn (herhaald, of boven 5) en bij ontbrekend materiaal. "Andere oefening in je blok" is jouw vraag en mag altijd. Hoogstens één hulpoefening per spiergroep per voorstel, en hoogstens één nieuwe beenoefening van klasse 3 of 4. Niet in Expeditieklaar, niet in de afbouw en niet in de 14 dagen voor een sleuteltocht; dan loopt het blok door zoals het is en komt het voorstel pas daarna; de kaart toont "8/8 +" zonder zin. Dat is geen stille wijziging: de inhoud blijft gelijk.

**Stagnatie.** Drie trainingen zonder winst boven 3 procent, met minstens zes trainingen in acht weken, en niet op zware benen, na een pauze, in een behoudfase of met pijn. De ladder, elke trede een voorstel: kleinere stap, ander herhalingsbereik, 10 procent terug en opbouwen. Dat zijn geen wissels en ze mogen midden in een blok. Pas daarna een andere oefening, en die wacht op het voorstel aan het eind van het blok. Dit is nieuw gedrag; de oude regel (vier trainingen, 1 procent) stond alleen in een onderzoeksdocument.

**Onder het minimum.** Twee weken achter elkaar een spier onder het minimum, terwijl je de trainingen deed: één voorstel om een set toe te voegen aan een oefening die al in het blok staat. Dat is geen wissel en mag midden in het blok. Een extra oefening wacht op het eind van het blok. Miste je trainingen, dan geen voorstel.

**Spieren voor de berg** (Mag-punt, nu beslist): zonder blok blijft `mountainMuscles.ts` zoals hij is. Met een blok verschijnt hij niet; zijn drempels (kuit, tibialis, bil) gaan op in "onder het minimum" met dezelfde getallen. Zo is er altijd hoogstens één voorstel over spieren tegelijk.

**De fase.** Basis en opbouw: het aantal dagen van je indeling. Bergcapaciteit en Expeditieklaar: een voorstel naar één of twee dagen, met één zware beensessie. Afbouw: de laatste veertien dagen 40 tot 60 procent minder sets op hetzelfde gewicht (Bosquet 2007), de laatste zware beendag minstens 7 dagen voor de start. Elke overgang is een voorstel.

**De dag.** Vermoeide benen: een lagere klasse of minder sets, het slot blijft. Pijn: de P-regels. Weinig tijd: de volgorde van G11. Andere sportschool: zelfde familie met ander materiaal. Alles alleen voor deze training.

**De reden.** Elke keuze levert een redencode met gegevens op, en één plek maakt daar een zin van. De zin is hoogstens zestig tekens, noemt het feit en staat achter een tik.

## 7. Wat instelbaar is

Elk met het advies als standaard en één zin uitleg, in `src/engine/settingsDefs/forge.ts`, de waarde in `engine/settingsSummary.ts`, de bundel in `ForgeGroup.tsx`.

- Wie stelt samen: het vaste schema (standaard tot je kiest) of Forge. "Forge kiest de oefeningen, jij geeft Akkoord."
- Dagen kracht per week: 2 tot 5, advies uit doel en fase.
- Tijd per training: 30, 45 of 60 minuten.
- Indeling: aangeraden, gekozen of eigen.
- Looptijd van een blok: 8 weken, 4 tot 12 (`plannedBlockWeeks`). "Aan het eind stelt Forge een nieuw blok voor." Mesocycli van 4 tot 12 weken zijn gangbaar; de precieze lengte is niet onderzocht, daarom instelbaar.
- Verlengen met: 4 weken, 2 tot 8.
- Nieuw blok voorstellen aan het eind: aan. Uit betekent dat het blok doorloopt tot jij Volgend blok bekijken kiest; pijn en materiaal blijven direct.
- Weekdoel per spier: 10 sets, minimum 4, per spier aan te passen.
- Hoogstens per training per spier: 10 sets.
- Stagnatie: drie trainingen, 3 procent.
- Minder kracht in de specifieke fase en de afbouw voorstellen: aan.
- Laatste zware beendag voor de start: 7 dagen, 5 tot 10.
- Lichte helpers meetellen: aan (een kwart set). Uit telt ze niet. "Dit verandert ook je weekcijfers van vorige weken." (Mag-punt: de telling is afgeleid, dus een andere instelling rekent het verleden anders; de logs veranderen niet.)
- Wat staat er, per sportschool: het materiaal dat er is.
- Deze niet: je lijst met oefeningen die Forge niet kiest.

## 8. Bouwstappen

Elke stap is los te bouwen en te squashen en laat de app in een goede staat achter. Voor elke stap: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` en `npm run kaart:vergelijk` groen.

Over de golden: `src/storage/__snapshots__/planGolden.test.ts.snap` bevat datum, sjabloon-id, status en minuten, geen oefeningen. Golden C kan door I-244 al bewogen zijn op main; elke stap gaat uit van de golden op main op het moment van bouwen. In elke stap blijven scenario A tot en met E gelijk. Scenario F komt erbij in stap 9, als bewuste nieuwe golden. Vanaf stap 3a is er daarnaast een inhoudsgolden (Z1) die de oefeningen per krachtsjabloon vastlegt; die is de echte toets voor "wie niets kiest, merkt niets".

De rol en het model volgen de skill `werkverdeling`: engine, opslag en planner is Sherpa op opus met het plan eerst langs Warden op opus; de rest sonnet.

Volgorde: 1 en 2 in één bouwmoment; 4 mag voor 3a; 3a voor 3b; 5 na 3b en 4; daarna 6 tot en met 10 op volgorde.

### Stap 1. De spierkaart als data

Eerst, voor er code komt: een lijst open keuzes uit de zeven bijlagen voor de coördinator (Z7). De bijlagen zijn geen tabel om over te tikken: ze geven bereiken ("0,5 tot 1, voorstel 0,5"), keuzes ("0,25 of 0", "niet meetellen voor rug-volume", "skill als etiket") en tellen ongeveer 150 kopjes voor 161 oefeningen. Een Scout op sonnet zet per bijlage elke twijfel als één regel met het advies uit de bijlage in `docs/onderzoek/Forge spierkaart open keuzes 2026-12.md`, plus de oefeningen zonder kopje. De coördinator beslist met het advies als standaard. Pas daarna tikt Sherpa over.

Bestanden: `src/data/exercises.ts` (`light` erbij, spieren die van lijst wisselen volgens de bijlagen, het commentaar op regel 12 over de telling), nieuw `src/data/exerciseTraits.ts`, `src/models/exercise.ts` (types), `src/engine/muscleVolume.ts` (`weightOf` in plaats van de twee constanten), `src/engine/muscleMap.ts#muscleMarks` (`light`), `src/engine/mountainMuscles.ts:356` (de zin "Helpt de spier alleen mee, dan half." wordt de nieuwe telling), `src/data/goalKinds.ts:713` (de beschrijving van de telling), `docs/onderzoek/Kracht loggen en progressie.md` en het commentaar in `src/engine/strengthModel.ts:55` (de correcties uit deel 11, als de coördinator ze hier wil; anders een eigen Inbox-regel).

Wat beweegt: golden A tot en met E gelijk. Het weekvolume per spier, de melding Spieren voor de berg (vaker bij helpers van 0,5 naar 0,25, Z5), de groep "Zelfde spier, anders" in Ruilen en de vermoeidheid tussen oefeningen voor elke oefening die van lijst wisselt. Het spierkaartje in Uitleg en tekening voor die oefeningen. Logs niet. Het bericht J komt nog niet (Z6).

Tests: elke oefening in `EXERCISES` heeft een regel in `exerciseTraits.ts`; geen spier staat in twee lijsten van dezelfde oefening; een houding telt 0; `muscleMarks` en `weightOf` geven voor elke oefening dezelfde hoofdspieren; een vaste week uit de testdata met de volumes voor en na als nieuwe golden van het volume; dezelfde week met de melding Spieren voor de berg voor en na (Z5); de bestaande append-only tests blijven groen.

Wie: Scout op sonnet voor de lijst; Sherpa op sonnet voor het overtikken per bijlage; Sherpa op opus voor `muscleVolume.ts`, `muscleMap.ts` en `mountainMuscles.ts`; Warden op opus.

### Stap 2. Je spieren deze week en de kaart van de oefening

Wat: scherm G, het onderste deel van scherm F (spieren, beweging, herstel), de rij in de weekterugblik, en het bericht J. Alleen lezen, werkt ook op het vaste schema. Beantwoordt I-238.

Bestanden: nieuw `src/components/forge/MuscleWeekSheet.tsx`, `src/engine/muscleWeek.ts` (gedaan en gepland per spier, minimum en weekdoel), het bestaande blad Uitleg en tekening, één rij in `src/components/WeekReview.tsx`, het bericht als `ChangeNotice` met een vlag in de instellingen, instellingen weekdoel, minimum en lichte helpers.

Wat beweegt: golden A tot en met E gelijk. Nieuw blad, nieuwe rij, een eenmalig bericht. Tekstkaart en app-kaart bewegen.

Tests: gepland telt alleen sessies die nog komen; het getal onder het minimum is amber en verder geen kleur; geen woord als "genoeg" of "onder het minimum" op het blad; een rendertest op `useSheetClose`, `ref={sheetRef}` en `<SheetGrip />`; het bericht verschijnt één keer; de tekstkaart.

Wie: Sherpa op sonnet, Pathfinder vooraf (waar hoort het blad), Lookout op 360, 390 en 412 px (ook de vraag of de mint-balken te druk zijn).

### Stap 3a. Eén naad en de opslag van de bezetting

Wat: `slotsOn` als enige bron voor de plekken, `withPlannedExercises`, `forgePlan` in de opslag, de inhoudsgolden. Geen nieuwe sjablonen, geen indelingen, geen scherm.

Bestanden: `src/engine/forgeSlots.ts` (`slotsOn`, `baseSlotsFor` wordt die functie), `src/engine/macrofactorProgram.ts` (`withProgramExercises` maakt plaats voor `withPlannedExercises` in een nieuw `src/engine/plannedExercises.ts`; `programEnded` erbij), `src/state/AppDataProvider.tsx`, de lezers met een eigen datum (`sessionBrief.ts`, `shorterToday.ts`, `substitutions.ts`, `macrofactorSets.ts`, `strengthHistory.ts`), `src/engine/strengthSettings.ts` (`forgePlan` met normalisatie), `src/storage/migrationsSettings.ts` (leeg `forgePlan` is geldig), export en import, nieuw `src/storage/forgeContentGolden.test.ts`.

Wat beweegt: niets. Golden A tot en met E gelijk; de nieuwe inhoudsgolden legt voor scenario A en D zonder blok de oefeningen van elk krachtsjabloon vast (`forgeSlotsFor`) en is na deze stap het ijkpunt.

Tests: `slotsOn` en `withPlannedExercises` geven hetzelfde voor dezelfde invoer; zonder `forgePlan` is de uitkomst die van nu (inhoudsgolden); een blok dat volgende maandag begint verschijnt in de Briefing van volgende week en niet van deze; een bezetting met de hand in een test gezet toont die dag in Forge de oefeningen van het blok; migratietest met een back-up van voor deze stap; een scantest dat geen nieuw Forge-bestand iets uit `macrofactorProgram.ts` importeert.

Wie: Sherpa op opus in een losse chat, plan eerst langs Warden op opus.

### Stap 3b. Indelingen als afgeleide dagslots

Wat: de catalogus van indelingen, `daySlotTemplate` en `withDaySlots`, rollen, de krachtdagen via de strategie.

Bestanden: nieuw `src/data/forgeLayouts.ts` (de catalogus: per indeling de dagslots met patroonslots, doelspier, anker of hulp, standaard sets; `upper_lower` wijst naar de drie bestaande id's), nieuw `src/engine/daySlots.ts` (`daySlotTemplate`, `withDaySlots`, de tekstterugval voor Z11), `src/state/AppDataProvider.tsx` (`withDaySlots` naast `withCountingSports`), de lezers van de krachtdagen (`sports.ts#WEEK_SHAPE_STRENGTH`, `weekShape.ts#STRENGTH_ORDER`, `directionStrength.ts#STRENGTH_PRIORITY`, `programLayout.ts#patternForWeek`), `src/engine/coach.ts:104`, de opzoeking van een sjabloon voor een log (een `fd_`-id via `daySlotTemplate`), `docs/werkbriefjes/planning.md` (de Nooit over twee gelijke id's in een week) en `docs/werkbriefjes/forge.md` (de valkuil uit de review van Warden over één bron voor blok en indeling).

Wat beweegt: niets voor wie geen strategie met `fd_`-id's heeft. Golden A tot en met E gelijk, inhoudsgolden gelijk. Geen nieuw sjabloon in de opslag.

Tests: zonder strategie met dagslots geeft elke lezer de drie vaste id's; `daySlotTemplate(id)` geeft voor elk id uit de catalogus een sjabloon met `baseStressProfile`, rollen en een tekst voor de Briefing; een beenzware dag heeft `before_race_out`; hetzelfde id geeft altijd hetzelfde sjabloon; `ensureDefaultTemplates` schrijft geen `fd_`-sjabloon; een oud log met een `fd_`-id van een afgesloten strategie toont zijn naam; een strategie met dagslots plaatst ze via `strengthScheduling.ts` en `isLegHeavyTemplate` ziet de zware dag; de ongeveer 210 testbestanden met de vier sjabloon-id's blijven groen zonder aanpassing.

Wie: Sherpa op opus, Warden op opus, Lookout een rondje door Week en Forge met een strategie die met de hand in de testdata staat.

### Stap 4. Wat staat er en Deze niet

Wat: per sportschoolprofiel het aanwezige materiaal (de acht soorten weerstand van `Exercise.resistance`, standaard alles aan) en een lijst uitgesloten oefeningen. Ruilen wordt er vandaag al beter van. Mag voor 3a.

Bestanden: `src/engine/strengthSettings.ts` (`GymProfile.has`, `StrengthSettings.excluded`), `src/components/settings/groups/ToestelSheets.tsx`, `src/engine/forgeWorkout.ts#swapGroups`, migratiestap in `migrationsSettings.ts`.

Wat beweegt: golden A tot en met E gelijk. Met de standaard niets aan de vervangers; een nieuw blad in de instellingen.

Tests: een uitgesloten oefening komt nooit in de vervangers; standaard veranderen de vervangers niet (de bestaande ruiltests blijven groen); een sportschoolprofiel uit een oude back-up heeft na de migratie alles aan.

Wie: Sherpa op sonnet voor het blad, de migratie op opus; Warden en Lookout gebundeld met stap 5.

### Stap 5. De generator

Wat: een pure functie, niet aangesloten.

Bestanden: nieuw `src/engine/forgeGenerator.ts#composeBlock` (invoer: indeling, oefeningen met lijsten en kenmerken, profiel, uitsluitingen, vastgezette oefeningen, ladderstappen en toevoegingen, het vorige blok, weekdoelen, plafond, tijd, fase; uitvoer: de bezetting en per plek het spoor met de redencode), `src/engine/forgeReasons.ts` (code naar zin), `src/engine/forgeLayoutAdvice.ts#adviseLayout` (de keuzeboom met vaste score en volgorde).

Wat beweegt: niets in de app. Golden A tot en met E gelijk; een eigen generatorgolden komt erbij.

Tests, vooral eigenschappen: dezelfde invoer geeft dezelfde uitvoer; de volgorde van `EXERCISES` omgooien verandert niets; nooit een uitgesloten of niet aanwezige oefening; een vastgezette oefening, een ladderstap en een toevoeging blijven staan (M6); per dag verschillende families en hoogstens één klasse 3 of 4; nooit boven het plafond per sessie; elke keuze heeft een redencode en elke code een zin zonder gedachtestreepje en binnen zestig tekens. De generatorgolden: voor het standaardprofiel en elke indeling uit de catalogus de bezetting als snapshot. En één toets tegen het vaste schema: voor `upper_lower` met het huidige schema als vorig blok stelt de generator geen wissel van een anker voor.

Wie: Sherpa op opus, Warden op opus. Daarna de testpersonen (skill `testpersoon`, Forge beginner, gevorderd en calisthenics) een blok lang.

### Stap 6. Kiezen en Akkoord

Wat: de drie vragen, de bladen B en D, de nieuwe stand op de kaart Krachtblok, de twee voorstellen, Verlengen, en "Terug naar het vaste schema". De wizard gaat op in B en D en verdwijnt.

Bestanden: `src/components/StrengthProgramCard.tsx`, weg: `src/components/StrengthProgramWizard.tsx` (en zijn regel in `oneMintPerLayer.scan.test.ts`), nieuw `src/components/forge/LayoutSheet.tsx` en `BlockSheet.tsx`, `src/state/strengthAndReplan.ts` (een nieuwe strategie-rij en de bezetting in één schrijfactie, alles of niets), `src/engine/firstPlan.ts` (de indeling voor een nieuwe gebruiker als voorstel), de instellingen uit deel 7.

Wat beweegt: golden A tot en met E gelijk. B en C zijn nieuwe gebruikers met kracht aan (Z2); zij krijgen het advies als voorstel en zonder Akkoord dezelfde week als nu. Tekstkaart en app-kaart bewegen.

Tests: zonder Akkoord verandert er niets in de opslag; een fout halverwege de schrijfactie laat strategie en bezetting allebei zoals ze waren; Akkoord op een blok terwijl er een training openstaat: `mergeDraft` houdt aangeraakte oefeningen als "gone" en zet de nieuwe erbij, en er gaat niets verloren (Mag-punt); Verlengen past alleen `plannedBlockWeeks` en `plannedEndDate` aan; elke knop die wacht heeft een tijdsgrens en een uitkomst; de scan op één mint per scherm; Lookout op 360, 390 en 412 px.

Wie: Sherpa op sonnet voor de schermen, op opus voor `strengthAndReplan.ts` en `firstPlan.ts`; Pathfinder vooraf en na (nieuwe flow); Warden; Lookout.

### Stap 7. Waarom deze en de dag zelf

Wat: de tweede regel per oefening en Waarom deze achter een tik (schermen E en F), Vastzetten, Deze niet meer, en de dagkaarten: vermoeide benen, pijn, weinig tijd. Alles in de sessie, niets in het blok, behalve Vastzetten (een toegestaan veld, Z8).

Bestanden: nieuw `src/engine/forgeToday.ts#adjustForToday`, `src/components/forge/ForgeIntro.tsx`, `ForgeMenus.tsx`, het pijnblad van I-243 (hergebruik, geen tweede).

Wat beweegt: golden A tot en met E gelijk. Forge toont meer bij een blok; zonder blok niets nieuws behalve de drie kleine knoppen.

Tests: na een dagvoorstel is `forgePlan` byte voor byte gelijk; Vastzetten verandert alleen `pinned`; een rode vlag geeft nooit een vervanger; de zorgzinnen staan op het scherm en niet achter een tik.

Wie: Sherpa op sonnet, Warden (engine), Lookout.

### Stap 8. Het voorstel Nieuw blok en de wissels

Wat: het voorstel Nieuw blok aan het eind van de looptijd, de directe wissel bij pijn en materiaal, de stagnatieladder, onder het minimum, "Andere oefening in je blok", en Spieren voor de berg met een blok.

Bestanden: nieuw `src/engine/forgeRotation.ts#blockProposal`, nieuw `src/engine/forgeStall.ts`, `src/engine/strengthProgram.ts#computeStrengthReviewTriggers` (`block_ending_soon` als aanleiding; die triggers horen al bij de strategie), `src/engine/mountainMuscles.ts` (zwijgt met een blok), het blad H.

Wat beweegt: golden A tot en met E gelijk. Met een blok: een voorstel aan het eind, en Spieren voor de berg zwijgt.

Tests: nooit een wisselvoorstel midden in een blok, behalve pijn en materiaal; nooit in Expeditieklaar, afbouw of veertien dagen voor een sleuteltocht, en het blok loopt dan ongewijzigd door tot het voorstel mag; hoogstens één hulp per spiergroep; Verlengen wordt onthouden en vraagt pas na de verlenging opnieuw; een inloopoefening telt niet voor stagnatie, een training op zware benen ook niet; met een blok geeft `mountainMuscleProposal` null en "onder het minimum" gebruikt dezelfde drempels.

Wie: Sherpa op opus, Warden op opus, Lookout.

### Stap 9. De fase en het einde van het ingelezen programma

Wat: het voorstel bij een faseovergang (minder dagen, onderhoud, afbouw met de laatste zware beendag) en het voorstel voor een blok als een ingelezen programma uitgelopen is.

Bestanden: nieuw `src/engine/forgePhase.ts`, `src/engine/programLayout.ts` (alleen lezen van de fase), `src/engine/macrofactorProgram.ts#programEnded` als signaal voor `computeStrengthReviewTriggers` (gebouwd in 3a, hier aangesloten), `src/storage/planGolden.test.ts` (scenario F).

Wat beweegt: A tot en met E gelijk, F komt erbij (Z3): bergdoel, een Forge-blok, alle fasevoorstellen aangenomen. Dat is een bewuste nieuwe golden met de reden in de commit.

Tests: zonder Akkoord beweegt het aantal krachtsessies niet; een programma dat uitliep blijft lopen tot Akkoord; na Akkoord gaat de bezetting voor en leest `slotsOn` het programma niet meer; geen nieuw bestand importeert uit `macrofactorProgram.ts` behalve `slotsOn` en de trigger.

Wie: Sherpa op opus, Warden op opus, Lookout.

### Stap 10. Eigen indeling

Wat: scherm C met de toets en "Forge vult aan".

Bestanden: nieuw `src/components/forge/OwnLayoutSheet.tsx`, nieuw `src/engine/forgeLayoutCheck.ts` (de harde en zachte regels, dezelfde functie die de generator gebruikt), de id's uit de inhoud van stap 3b.

Wat beweegt: golden A tot en met E gelijk. Een eigen dagslot is een `fd_`-id uit de inhoud, nooit een opgeslagen sjabloon.

Tests: een harde regel blokkeert Akkoord met een zin; een zachte nooit; "Forge vult aan" laat geen stip over of markeert welke niet op te lossen is; de naam volgt altijd uit de inhoud; twee indelingen met dezelfde dag geven hetzelfde id, een andere beenbelasting een ander id; een tweede gelijke dag in één week krijgt `_2`.

Wie: Sherpa op sonnet voor het scherm, opus voor de toets; Pathfinder, Warden, Lookout.

## 9. Wat ik bewust niet doe

- Geen tweede indeling of tweede blok naast `StrengthProgramStrategy`.
- Geen nieuwe sjablonen in de ingebouwde lijst; dagslots zijn afgeleid.
- Geen herstelpercentage per spier. ASCEND heeft al één beenindex.
- Geen willekeur, geen "verras me", geen AI in de planner, geen woord als "slim" op het scherm.
- Geen score, streak, level of badge voor volume. "7/10" is een stand, geen opdracht.
- Geen vrije namen voor dagen en geen vrije lijst oefeningen per dag. Wie zijn eigen oefeningen wil, zet ze vast.
- Geen zes dagen kracht in de catalogus.
- Geen omzetting van een ingelezen programma naar een blok, en geen afhankelijkheid van `macrofactorProgram.ts` in iets nieuws van Forge.
- Geen nieuwe spiergroepen in de telling; deelspieren zijn een kenmerk (`region`) voor de keuze van een wissel.
- Geen regel, getal of spiertoekenning uit MacroFactor, en niets uit AGPL-projecten.

## 10. Waar ik afwijk

Van het advies van de coördinator (eerste versie): G3 telt op het plan; de wissel zwijgt in Expeditieklaar, de afbouw en veertien dagen voor een sleuteltocht; geen nieuwe spiergroepen; één dag kracht alleen als fase-uitkomst.

Van de review van Warden, met reden in deel 5:

- M4: geen id per blok maar een id uit de inhoud. Een id per blok breekt ladderstappen, toevoegingen en historie bij elke blokwissel; een id uit de inhoud kan nooit een andere lading krijgen.
- M5: geen getallenrecord en geen gelijkheidstest, maar een derde lijst `light` naast `primary` en `secondary`. Eén bron, geen ombouw van alle lezers.
- Z8: geen vaste grens op het aantal voorstellen, wel op de opslag: de bezetting van de lopende en de vijf vorige strategieën.
- Mag over `mountainMuscles.ts`: beslist in het concept (zwijgt met een blok), niet overgelaten aan bouwer en Warden.

Van de eerste versie van dit concept, na de keuzes van de eigenaar: het weekvolume is een vulbalk met "7/10" in plaats van vier woorden; Waarom deze staat achter een tik; elk blok heeft een looptijd met een voorstel aan het eind en Verlengen; het ingelezen programma wordt geen blok maar loopt uit.

## 11. Bekende fouten in de bronnen

- **Remmert.** `docs/onderzoek/Kracht loggen en progressie.md` noemt "2 directe en 11 fractionele sets per sessie" bij Pelland. Dat getal komt uit Remmert 2025, een preprint zonder peer review (10.51224/SRXIV.537). Dit concept gebruikt 10 als plafond en noemt 11 als de afvlakking uit die preprint, als [Gok]. Geen tekst in de app schrijft het aan Pelland toe.
- **Bickel.** Hetzelfde document noemt bij Bickel 2011 "39 jonge deelnemers"; volgens de samenvatting waren het 70 deelnemers, jong en oud. Dit concept gebruikt Bickel niet voor een getal.
- **Bosquet.** `src/engine/strengthModel.ts:55` schrijft "weinig verlies tot vier weken" toe aan Bosquet; de gelezen samenvatting bevestigt die grens niet. Dit concept gebruikt Bosquet 2007 alleen voor de afbouw (ongeveer 2 weken, 41 tot 60 procent minder volume bij gelijke zwaarte), en dat klopt met de bron.
- Herstel: één Inbox-regel voor het onderzoeksdocument en het commentaar in `strengthModel.ts`, los van I-240, of mee in stap 1 als de coördinator dat kiest.

## 12. Wat onzeker is

- Of dit beter traint dan het vaste schema weet niemand. De toets is praktisch: de testpersonen en de eigenaar, een blok lang.
- Bijna elk getal (8 weken, 10 sets, 3 procent, 7 dagen, de beenklassen in uren) is een [Gok] uit het onderzoek. Daarom is elk getal een instelling.
- De spiergewichten steunen grotendeels op EMG en anatomie, niet op gemeten groei.
- Of veertig mint-balken op scherm G te druk zijn, en of de pictogrammen zonder woorden te lezen zijn, ziet pas Lookout op een telefoon.
- Of `weeklyPrescriptionEngine` en `strengthAndReplan` bij dagslots uit de strategie nog iets anders raken dan de lezers in stap 3b; Warden noemde dat als niet gecontroleerd. De bouwer van 3b loopt het na voor zijn plan naar Warden gaat.

## 13. Beslist

De vier vragen van de eerste versie zijn beantwoord en hierboven verwerkt:

1. Weekvolume als getal: ja, als vulbalk met "7/10" (eigenaar).
2. Eén wisselvoorstel per blok, pijn en ontbrekend materiaal direct (eigenaar).
3. De indeling voor een nieuwe gebruiker als voorstel (eigenaar).
4. Het ingelezen programma loopt uit; lezen zolang het er is, niets omzetten, aan het eind een voorstel voor een blok (eigenaar, uitgewerkt door de coördinator).
