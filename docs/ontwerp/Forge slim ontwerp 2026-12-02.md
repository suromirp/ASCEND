# Forge slim: ontwerp (2 december 2026)

Ontwerp voor de bouw van "Forge slim": Forge stelt krachttrainingen zelf samen uit wat hij weet over oefeningen, met een focus die je kiest, een volume per spier dat bij jou past en voorbeeldweken die live uit de regels komen. Dit is een ontwerp, geen code en geen besluit.

Bouwt voort op, en herhaalt niet: het concept `docs/visie/Forge zonder vast schema.md` (indeling, blok, dag; bouwstappen 1 tot 10), het besluit `docs/beslissingen/2026-12-01-forge-zonder-vast-schema.md` (voorgesteld), de samenvatting `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` (G1 tot G14), `Forge volume frequentie en onderhoud`, `Weekindeling en split per doel`, `Forge lopen bergen en kracht`, `Forge spierkaart trekken en armen`, `Forge variatie en rotatie` en `Forge progressie deload en stagnatie`. Backlog: I-238, I-240, I-257, I-259, I-278. I-295 stond op geen enkele tak in de repo (ook niet op `claude/ronde5-2dec-proef`); de coördinator vult aan wat het is.

Labels: [Zeker] meta-analyse of meerdere consistente studies, [Waarschijnlijk] één studie of sterke afleiding, [Gok] eigen invulling. Bijna alles is op samenvattingsniveau gelezen.

## 1. Het antwoord op de vraag van de eigenaar

Vraag: 3 krachtdagen, boven, boven, onder; benen bewust 1 keer per week omdat er hardgelopen en ander gesport wordt; geen armoefeningen. Goed, of is heel lichaam beter? Is geen armen erg?

Gerekend met de engine (`weightOf` in `src/engine/muscleVolume.ts`, drijver 1, helper 0,5, lichte helper 0,25) op het standaardschema: Bovenlichaam A plus Bovenlichaam B plus Benen A, sets zoals voorgeschreven, alle sets hard. Het eigen schema van de eigenaar kan afwijken; de vorm is dezelfde. Per spier per week, met en zonder de optionele oefeningen (armen, kuitheffing, plank):

- Borst 11, lats 14, bovenrug 11, delts voor 8,5, delts zij 7,5, delts achter 6,25. Met en zonder gelijk.
- Biceps 13 met, 7 zonder. Triceps 13 met, 7 zonder. Onderarm 7,25 met, 4,25 zonder.
- Quadriceps 10, hamstrings 7,75, bilspieren 11,5, adductoren 3,5, onderrug 3,5. Allemaal in die ene beensessie.
- Kuit 4,5 met, 1,5 zonder. Core 4,75 met, 3,25 zonder. Tibialis 0.

Tegen de doelen uit het volume-onderzoek (groei 10 tot 14, bandbreedte 6 tot 20, minimum 4, onderhoud 3 tot 4, zacht plafond 8 tot 10 per spier per sessie):

- **Boven, boven, onder is goed voor jouw doel.** Bij gelijk volume maakt de indeling niet uit (Ramos-Campo 2024, 10.1519/JSC.0000000000004774) [Zeker], en voor groei maakt 1 of 2 keer per week bij gelijk volume niet uit (Schoenfeld 2019, Pelland 2026) [Zeker]. Met lopen ernaast houdt één zware beendag de 48 en 72 uur rond de loop vrij (Forge lopen bergen en kracht) [Waarschijnlijk].
- **De prijs van benen 1 keer:** beenkracht groeit langzamer, want voor kracht helpt frequentie wel (Pelland 2026) [Waarschijnlijk]. En de beendag zit op of boven het plafond: bil 11,5 en quadriceps 10 in één sessie. Wat erboven zit levert weinig extra (Remmert 2025, preprint 10.51224/SRXIV.537) [Gok voor het getal].
- **Heel lichaam is niet beter, wel anders.** Drie keer heel lichaam spreidt de benen over drie dagen, goed voor beenkracht, maar geeft drie dagen met beenvermoeidheid in een week met lopen. Advies: houden zolang berg of lopen het hoofddoel is; heel lichaam alleen als beenkracht of beenmassa het doel wordt [Waarschijnlijk].
- **Geen armen is niet erg.** Zonder directe armoefeningen krijgen biceps en triceps 7 sets via roeien, trekken en drukken: binnen de bandbreedte en boven het minimum, onder het groeidoel van 10 [Waarschijnlijk]. Bij getrainde mannen gaf curls toevoegen aan samengestelde oefeningen geen extra armgroei in 8 weken (de França 2015, 10.1139/apnm-2015-0109; al in Forge spierkaart trekken en armen) [Waarschijnlijk]. Wie grotere armen wil, heeft wel baat bij direct werk: een curl gaf meer groei van de armbuigers dan roeien bij beginners (Mannarino 2021, 10.1519/JSC.0000000000003234) en een triceps-oefening boven het hoofd groeit meer dan langs het lijf (Maeo 2023, 10.1080/17461391.2022.2100279) [Waarschijnlijk].
- **Let op de kuit:** zonder de optionele kuitheffing 1,5 sets, onder het minimum van 4. Lopen belast de kuit wel, maar telt niet als harde set [Gok dat lopen het gat dekt].

**Bevinding coördinator, bevestigd.** De armoefeningen staan als `priority: 'optional'` in `src/data/defaultProgram.ts:75`, `:76`, `:125` en `:126`. Ze vallen als eerste weg:

- `src/engine/forgeTimeCap.ts:155` zet de lagen in volgorde `['optional', 'accessory']`; regel `:177` haalt eerst sets bij `optional` weg, regel `:180` laat daarna hele `optional`-oefeningen vallen, van achteren af (`drop` neemt `indices.at(-1)`, regel `:168`). De armen staan achteraan Bovenlichaam A en B, dus zij gaan eerst.
- Bij een bergdoel beschermt `keep` (`src/components/forge/ForgeWorkout.tsx:244`, `forgeTimeCap.ts:304`) kuit, scheen en bil, nooit de armen.
- Ook `src/engine/substitutions.ts:22` (Korter vandaag, variant `short`, alle `optional` weg) en `forgeTimeCap.ts:213` (beginnersladder, `optional` eerst).
- Voorbehoud: de Forge-grens staat standaard op 0, "Tonen, niet inkorten" (`forgeTimeCap.ts:33`). De armen vallen dus weg zodra er een grens is: een eigen Forge-grens, de tijd per training uit Planning (`src/engine/sessionCap.ts`), de rustige instap, of Korter vandaag.
- Gevolg: met een tijdsgrens snijdt Forge in de spier met het meeste tekort (biceps en triceps van 13 naar 7), terwijl bil (11,5) en lats (14) heel blijven. Dat is snijden op etiket, niet op behoefte. Regel B4 hieronder lost het op.

## 2. De kern: één munt, het spierbudget

Per spier een weekdoel in fractionele harde sets (de telling van `muscleVolume.ts`). Alles rekent in die munt: samenstellen, inkorten, ruilen, focus, rustweek en lopen. Geen etiketten meer als beslisser; `core`, `accessory` en `optional` blijven alleen als weergave en als laatste tiebreak.

**B1. Drie standen per spier** (bron: Forge volume frequentie en onderhoud):

- Groei: doel 10, bandbreedte 6 tot 20 [Waarschijnlijk].
- Kracht: 4 tot 8 directe sets over 2 sessies, op de hoofdoefening [Waarschijnlijk richting, Gok getal].
- Onderhoud: 4, met dezelfde zwaarte (Bickel 2011, Spiering 2021) [Waarschijnlijk]. Nooit onder 4 voor een spier die de gebruiker traint.

**B2. Plafond per sessie:** 10 fractionele sets per spier (concept, besluit regel 8). Daarboven gaat het tekort naar een andere dag; is er geen, dan blijft het weekdoel lager en zegt Forge dat met een getal ("8/10").

**B3. Maand:** het maandgetal is de som van de vier laatste weken, het maanddoel 4 keer het weekdoel, een lichte week telt voor de helft van het doel [Gok]. Alleen weergave; sturen gebeurt per week en per blok.

**B4. Inkorten op tekort, niet op etiket.** Moet een training korter, dan haalt Forge telkens één set weg waar het minst gemist wordt: de set die het kleinste deel van een weekdoel kost, gemeten als `waarde van de set voor spier m / doel van m`, opgeteld over de spieren, met als harde rand dat geen spier onder zijn minimum zakt (4) en de hoofdoefening minstens 2 sets houdt. Gelijke stand: eerst wat al boven zijn weekdoel zit, dan de laagste beenklasse, dan het etiket, dan het id. Deterministisch. Dit vervangt de laagvolgorde in `capSlots` en `capWorkSets`, en bergspieren (`keep`) worden gewoon een hoger gewicht in het doel.

**B5. Tijd:** werksets per sessie ongeveer (minuten min 8) gedeeld door 3 voor samengesteld en door 2 voor isolatie (Forge volume frequentie en onderhoud, rekensom) [Gok]. 60 minuten is ongeveer 17 werksets.

## 3. Leren per persoon

Bewijs dat persoonlijk volume ertoe doet:

- Volume op maat (1,2 keer wat iemand al deed) gaf meer groei dan een vast getal van 22 sets per week bij getrainden (Scarpelli 2022, 10.1519/jsc.0000000000003558; 16 mensen, been tegen been) [Waarschijnlijk].
- 30 of 60 procent meer sets dan je al deed gaf bij getrainde mannen niet meer groei en minder kracht dan gelijk houden (Barsuhn 2025, 10.1152/japplphysiol.00476.2024; 29 mensen) [Waarschijnlijk].
- De verschillen tussen mensen zijn veel groter dan tussen twee protocollen binnen één persoon (Damas 2019, 10.1152/japplphysiol.00350.2019) [Waarschijnlijk]. Bij beginners had ongeveer een derde duidelijk baat bij meer volume, een deel niet (Hammarström 2020, 10.1113/JP278455) [Waarschijnlijk].

Regels:

- **L1. Startpunt** per spier: de mediaan van de laatste vier volle weken uit de logs (`muscleVolumeByWeek`), begrensd op 6 tot 14. Zonder vier weken logs: het midden van de bandbreedte, 10 [Gok voor de grenzen].
- **L2. Bijsturen per blok, per spier**, aan het eind van een blok (6 tot 8 weken). Kijken naar twee dingen: progressie op de hoofdoefening (e1RM-trend, met de stagnatieregel van 3 procent, G9) en herstel (beenindex, pijn, gemiste herhalingen, de tik na de training). Uitkomst:
  - vooruit en herstel goed: houden (Barsuhn) [Waarschijnlijk];
  - stil, herstel goed, tijd over: plus 20 procent, afgerond op hele sets (Scarpelli, 1,2 keer) [Waarschijnlijk richting, Gok stap];
  - herstel slecht of pijn: min 20 procent, nooit onder 4;
  - tijd te krap: de spieren buiten de focus naar onderhoud, niet de focus.
- **L3. Persoonlijk optimum:** na drie blokken met dezelfde stand per spier het doel waarbij de e1RM het hardst ging, binnen de bandbreedte. Dat getal heet "jouw getal" en is het nieuwe startpunt [Gok].
- **L4. Eén tik na de training:** "Hoe zwaar was dit?" is de bestaande `SessionLog.rpe` (`src/models/training.ts:521`), hoogstens één vraag, geen nieuw veld. Hoger dan gepland twee keer achter elkaar telt als slecht herstel voor de spieren van die dag [Gok].
- **L5. Rustweek op signalen**, met een maximum: voorstel bij twee of meer hoofdoefeningen met een ander patroon tegelijk vast (G9), of drie trainingen achter elkaar zwaarder dan gepland. Hoogstens één per blok, ten vroegste na 4 weken; volume de helft, zwaarte gelijk (Bosquet 2007) [Gok voor de grenzen]. Lost I-259 op: een gekozen rustweek is geen gemiste week.
- **L6. Per niveau, eerst de eigenaar:** gevorderd (meer dan 1 jaar logs) gebruikt L1 tot L5. Beginner: vaste 10, geen bijsturen in de eerste 8 weken, de beginnersladder blijft. Na de eigenaar volgen de testpersonen.

## 4. Focus als draaiknop

Er is geen studie die een focusblok (meer voor één spier, minder voor de rest) direct test [Zeker dat ik er geen vond]. Het ontwerp leunt op drie stukken: meer sets geven meer groei voor die spier (Schoenfeld 2017, Pelland 2026) [Zeker]; behoud is goedkoop (Bickel 2011, Spiering 2021) [Waarschijnlijk]; en kracht groeit het meest op wat vooraan in de sessie staat (Nunes 2021, 10.1080/17461391.2020.1733672) [Waarschijnlijk].

- **F1. Eén focus tegelijk**, gekozen uit: rug (lats, bovenrug, delts achter), borst, schouders (delts zij en achter), armen (biceps, triceps), benen (quadriceps, hamstrings, bil), bil, kuit. Zonder focus: alles op groei of het eigen getal.
- **F2. Focusspier** naar de bovenkant van zijn persoonlijke bandbreedte: eigen getal plus 50 procent, hoogstens 20, minstens 2 sessies per week, nooit boven 10 per sessie [Gok voor 50 procent, Waarschijnlijk voor de grens 20].
- **F3. De rest** naar onderhoud (4 tot 6) zolang de week anders niet in de tijd past; past het wel, dan blijven ze op hun eigen getal. Eerst onderhoud voor wat het verst van de focus staat [Gok].
- **F4. Volgorde in de sessie:** focusoefeningen vooraan, direct na de warming-up (Nunes 2021).
- **F5. Looptijd 6 tot 8 weken** (advies 8, gelijk aan het blok). Aan het eind een voorstel voor een nieuwe focus, met de spier die het laatst focus was en het verst onder zijn getal zit bovenaan. Een nieuwe focus brengt nieuwe hulpoefeningen; de hoofdoefeningen blijven. Zo is focus de bron van variatie (Baz-Valle 2019: wisselen is niet beter, wel prettiger) [Waarschijnlijk].
- **F6. Wat Forge erbij zegt over de rest van de week**, één regel per gevolg:
  - Focus benen: harde loop minstens 48 uur na de beendag, 72 na een nieuwe prikkel; lange loop niet de dag erna; hoogstens één intervaltraining in die week; alleen in basis en opbouw, niet in Bergcapaciteit, Expeditieklaar of de afbouw (G8, G10) [Waarschijnlijk]. Lopen naast kracht kost geen spier (Schumann 2022), maar hardlopen remt beengroei iets meer dan fietsen (Wilson 2012, al in Forge lopen bergen en kracht) [Waarschijnlijk].
  - Focus bovenlijf of armen: lopen blijft zoals het is.
  - Andere sport (padel, zwemmen, fietsen): telt via de bestaande sportbelasting; een armfocus naast veel zwemmen of padel krijgt één zin over schouders [Gok].

## 5. Kracht kent het lopen

- **K1. Zware loopweek:** drie of meer beenzware duurdagen (lange loop, intervallen, heuvels, tocht) in een week zetten de benen voor die week naar onderhoud (4 tot 6), de rest blijft (Weekindeling, stap 2) [Waarschijnlijk richting, Gok grens].
- **K2. Plaats:** de beendag niet de dag voor de lange loop, intervallen of een tocht; 48 uur na beenzwaar, 72 na afdalen (bestaande `legSpacingDays`, G8) [Waarschijnlijk].
- **K3. Kuit en scheen:** lopen telt niet als harde set. Bij een berg- of loopdoel staat kuit op minimaal 4 en tibialis op 2 harde sets [Gok].

## 6. Advies per aantal dagen, met lopen

R is het aantal beenzware loop- of tochtdagen per week. Bouwt op Weekindeling stap 3; dit is de korte regel voor de generator.

- 2 dagen: twee keer heel lichaam, A met zware benen, B met lichte benen. Bij R van 3 of meer is B zonder zware benen.
- 3 dagen: bij R van 2 of meer boven, onder, boven (zoals nu). Bij R van 0 of 1 en een kracht- of massadoel heel lichaam drie keer, of boven, onder, heel lichaam.
- 4 dagen: boven en onder twee keer; bij R van 1 of meer is onder B licht.
- 5 dagen of meer: boven en onder twee keer plus een dag zonder benen. Die vijfde dag is de natuurlijke plek voor de focus.

Elk advies toont één regel bewijs: "Bij gelijk volume werken alle indelingen even goed." De score en volgorde bij gelijke stand staan in Weekindeling stap 4.

## 7. Bladeren: wat als

Geen handgemaakte catalogus. Dit wijkt af van het concept (stap 3b, `src/data/forgeLayouts.ts`): de dagslots komen uit regels.

- Je kiest dagen (2 tot 5), tijd (30, 45, 60, 75) en focus (of geen). Forge bouwt live een week: per dag de patronen, de oefeningen en per spier een balkje met getal tegen het doel ("7/10", merkje op het minimum).
- De week volgt uit regels, niet uit een lijst: (1) welke patronen per week nodig zijn voor de doelen (B1, F2), (2) hoe vaak per week (2 bij groei boven 12 of bij kracht), (3) hoeveel zware beendagen passen (K1, K2), (4) verdeling over de dagen met het plafond per sessie (B2) en de tijd (B5).
- Bladeren slaat niets op. "Zo wil ik het" maakt een voorstel; pas Akkoord maakt een nieuwe strategie-rij.

## 8. Autonomie: wat de app zelf mag

Advies van de coördinator, als keuze voor de eigenaar (keuze 1). Tot er Akkoord is, bouwen we alles als voorstel met Akkoord.

- Klein (na Akkoord op deze keuze: zelf doen, melden, terugdraaiknop): een set erbij of eraf binnen het blok (L2 binnen 20 procent), een hulpoefening wisselen aan het eind van een blok.
- Groot (altijd voorstel met Akkoord): focus, aantal dagen, indeling, een hoofdoefening, een rustweek.
- Altijd: elke wijziging komt in een append-only lijst met datum, oude en nieuwe waarde en reden, zodat terugdraaien een nieuwe regel is en niets wordt overschreven.

## 9. Gaten in het bestaande onderzoek

- Persoonlijk volume bepalen: gevuld met Scarpelli 2022, Barsuhn 2025, Damas 2019, Hammarström 2020 (paragraaf 3). Geen studie test een regel per blok; L2 is [Gok] op die basis.
- Focus of specialisatie: geen directe studie gevonden. Gevuld met dosis-respons, onderhoud en volgorde (Nunes 2021). F2 en F3 zijn [Gok].
- Directe armtraining bij getrainden: al deels in Forge spierkaart trekken en armen (de França 2015). Aangevuld: Gentil 2017 (review, 23 studies, 10.1007/s40279-016-0627-5): samengesteld alleen geeft bij de meeste mensen vergelijkbare groei [Waarschijnlijk]; Mannarino 2021 (beginners, curl beter dan roeien) [Waarschijnlijk].
- Benen 1 keer per week naast lopen: gevuld met frequentie bij gelijk volume (al in de repo), het plafond per sessie (preprint) en Wilson 2012. Geen studie bij recreatieve lopers met één beendag [Zeker dat ik er geen vond].
- Niet gevonden: studies naar rustweken op signalen en naar een maandvolume.

## 10. Keuzes voor de eigenaar

Zonder antwoord geldt het advies.

1. **Wat mag de app zelf?** Advies: kleine dingen (set erbij of eraf, hulpoefening wisselen aan het blokeinde) zelf, met melding en terugdraaiknop; grote dingen (focus, dagen, hoofdoefening, rustweek) als voorstel. Tot uw Akkoord bouwen we alles als voorstel.
2. **Inkorten op tekort in plaats van op etiket (B4).** Advies: ja, ook voor het vaste schema; uw armen blijven dan staan als de tijd krap is. Alternatief: alleen voor Forge-blokken, het vaste schema houdt de oude volgorde.
3. **Hoe hard draait de focus?** Advies: focusspier plus 50 procent (hoogstens 20), de rest alleen naar onderhoud als de tijd anders niet past. Alternatief: de rest altijd naar onderhoud (meer focus, korter).
4. **Benen als focus naast lopen.** Advies: alleen in basis en opbouw, met hoogstens één intervaltraining die week. Alternatief: altijd toegestaan, met alleen de afstandsregels.
5. **Voorbeeldweken uit regels in plaats van een catalogus.** Advies: ja; dat wijkt af van stap 3b van het concept. Alternatief: de catalogus van het concept, met bladeren daarover.

## 11. Bouwplan

Uitrol in drie fasen: eerst de rekenkern onzichtbaar en getest; dan schaduwmodus (de nieuwe motor rekent mee naast de oude, uitkomsten worden vergeleken in tests en een ontwikkelscherm, de gebruiker ziet niets); daarna stap voor stap zichtbaar. Per ronde hoogstens 3 bouwers, nooit twee aan hetzelfde bestand. Elke stap: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`; golden A tot en met E bewegen niet. Migraties alleen additief (optionele velden, oude back-ups lezen zoals altijd); logs veranderen nooit.

### Stap 1. De spierbudget-rekenkern (vannacht, één bouwer, opus)

Puur, geen UI, geen opslag, niet aangesloten. Leest alleen bestaande data.

Nieuw `src/engine/muscleBudget.ts`:

- `export type MuscleStand = 'groei' | 'kracht' | 'onderhoud';`
- `export const BUDGET_ADVICE = { groei: 10, groeiMin: 6, groeiMax: 20, onderhoud: 4, minimum: 4, sessionCap: 10, focusFactor: 1.5, stepFactor: 0.2 } as const;`
- `export type Budget = Record<MuscleGroup, number>;`
- `export function slotValue(slot: Pick<ExercisePrescription, 'id' | 'exerciseName' | 'sets' | 'setTargets'>): Budget` per spier `prescribedSets × weightOf` (via `exerciseKey` en `prescribedSets`); onbekende oefening geeft nullen.
- `export function sessionValue(slots: readonly ExercisePrescription[]): Budget` en `export function weekValue(sessions: readonly (readonly ExercisePrescription[])[]): Budget`.
- `export function startTargets(weeks: readonly WeekVolume[], today: string): Budget`: L1, mediaan van de laatste vier volle weken voor `today`, begrensd op 6 tot 14, anders 10; spieren die nooit getraind werden 0 met minimum 0.
- `export function focusTargets(base: Budget, focus: readonly MuscleGroup[] | undefined, fits: (t: Budget) => boolean): Budget`: F2 en F3, deterministisch (spieren in de volgorde van `MUSCLE_GROUPS`).
- `export function legsForRunLoad(targets: Budget, legHeavyEnduranceDays: number): Budget`: K1.
- `export function tuneTarget(args: { target: number; progress: 'vooruit' | 'stil' | 'achteruit'; recovery: 'goed' | 'slecht'; timeLeft: boolean }): { next: number; reason: 'houden' | 'erbij' | 'eraf' }`: L2.
- `export function trimByBudget(args: { slots: ExercisePrescription[]; maxSets: number; targets: Budget; weekSoFar: Budget }): { slots: ExercisePrescription[]; removed: { id: string; sets: number }[] }`: B4, zelfde vorm als `capWorkSets` zodat hij in de schaduw naast `capSlots` kan draaien.
- `export function budgetLine(value: Budget, targets: Budget, muscle: MuscleGroup): { done: number; target: number; belowMin: boolean }` voor de balkjes later.

Tests in nieuw `src/engine/muscleBudget.test.ts`:

- De rekensom van paragraaf 1: Bovenlichaam A plus B plus Benen A uit `buildDefaultProgramData()` geeft biceps 13 en triceps 13, zonder `optional` 7 en 7, bil 11,5, kuit 4,5 en 1,5 (vastgelegd als snapshot van alle 19 spieren).
- `trimByBudget` op Bovenlichaam A met 12 werksets en armen op 7 laat de curl en pushdown staan en haalt eerst sets bij lats of borst weg zolang die boven hun doel blijven; nooit een spier onder 4; de hoofdoefening houdt 2 sets; dezelfde invoer geeft dezelfde uitvoer; de volgorde van `EXERCISES` omgooien verandert niets.
- `startTargets`: minder dan vier weken geeft 10; uitschieters worden 6 en 14; een week van na `today` telt niet.
- `focusTargets`: focus biceps geeft 15 bij basis 10, hoogstens 20; past het niet, dan zakken andere spieren naar 4, nooit eronder; zonder focus verandert niets.
- `legsForRunLoad`: 3 beenzware duurdagen zet quadriceps, hamstrings en bil op hoogstens 6.
- `tuneTarget`: elk van de vier gevallen uit L2, met de grenzen 4 en 20.

Wat beweegt: niets. Warden op opus kijkt mee (engine).

### Stap 2. Schaduwmodus (één bouwer, opus)

Nieuw `src/engine/budgetShadow.ts`: voor een sessie zowel `capSlots` als `trimByBudget` draaien en het verschil per spier teruggeven. Nieuw `src/engine/budgetShadow.test.ts` met golden A tot en met E en de testpersonen (gevorderd, beginner, calisthenics) als vergelijking. Een ontwikkelregel achter de bestaande debugvlag, niets voor de gebruiker. Raakt geen bestand van stap 1 behalve een import.

### Stap 3. Zichtbaar, deel 1 (drie bouwers, aparte bestanden)

- Bouwer A (opus): `forgeTimeCap.ts` gebruikt `trimByBudget` als keuze 2 ja is; `substitutions.ts#exercisesForVariant` voor `short` idem. Tests: bestaande `forgeTimeCap.test.ts` aangepast met reden in de commit.
- Bouwer B (sonnet): stap 2 van het concept (`MuscleWeekSheet.tsx`, `muscleWeek.ts`), met de balkjes uit `budgetLine` en het maandgetal (B3).
- Bouwer C (opus): opslag, additief: `strengthModel.forgePlan[strategyId].focus?: { muscles: MuscleGroup[]; from: string }` en `strengthModel.budgetChanges?: { date: string; muscle: MuscleGroup; from: number; to: number; reason: string }[]` (append-only), in `src/engine/strengthSettings.ts` en `src/storage/migrationsSettings.ts`; instellingen in `src/engine/settingsDefs/forge.ts` en `settingsSummary.ts`. Migratietest met een oude back-up.

### Stap 4. Wat als en focus (drie bouwers)

- Bouwer A (opus): nieuw `src/engine/weekFromRules.ts` (paragraaf 6 en 7, vervangt `forgeLayouts.ts` als keuze 5 ja is) en `src/engine/focusAdvice.ts` (F5, F6). Tests: deterministisch, nooit een zware beendag de dag voor een lange loop, nooit boven 10 per sessie.
- Bouwer B (sonnet): nieuw `src/components/forge/WhatIfSheet.tsx` (dagen, tijd, focus, live week met balkjes), met `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`. Lookout op 360, 390 en 412 px.
- Bouwer C (sonnet): nieuw `src/components/forge/FocusProposal.tsx` en de tekstregels van F6 in `src/engine/forgeReasons.ts` (nieuw als het concept hem nog niet bouwde).

### Stap 5. Leren per persoon (twee bouwers)

- Bouwer A (opus): nieuw `src/engine/budgetTuning.ts`: aan het blokeinde per spier `tuneTarget` met e1RM uit `strengthHistory.ts`, herstel uit `legFatigue.ts` en `SessionLog.rpe`; rustweek L5; voorstel via het bestaande voorstelpad. Aansluiten op `computeStrengthReviewTriggers` (`block_ending_soon`, concept stap 8). Lost I-257 en I-259 mee op.
- Bouwer B (sonnet): het voorstelblad en de melding met terugdraaiknop (keuze 1), in eigen nieuwe bestanden.

Volgorde: 1, 2, 3, 4, 5. Stap 1 en 2 raken geen scherm. Stap 3 tot 5 sluiten aan op concept-stappen 2, 3a, 5 en 8; wie een concept-stap bouwt, neemt het spierbudget als enige munt. Na elke stap een regel in `.claude/kosten/logboek.md`.

## 12. Bronnen (nieuw in dit document)

DOI's gecontroleerd via Crossref of Europe PMC op 2 december 2026; samenvattingen gelezen.

- Scarpelli MC e.a. Muscle Hypertrophy Response Is Affected by Previous Resistance Training Volume in Trained Individuals. J Strength Cond Res 2022;36(4):1153-1157. 10.1519/jsc.0000000000003558
- Barsuhn A e.a. Training volume increases or maintenance based on previous volume: the effects on muscular adaptations in trained males. J Appl Physiol 2025. 10.1152/japplphysiol.00476.2024
- Damas F e.a. Myofibrillar protein synthesis and muscle hypertrophy individualized responses to systematically changing resistance training variables in trained young men. J Appl Physiol 2019. 10.1152/japplphysiol.00350.2019
- Hammarström D e.a. Benefits of higher resistance-training volume are related to ribosome biogenesis. J Physiol 2020. 10.1113/JP278455
- Nunes JP e.a. What influence does resistance exercise order have on muscular strength gains and muscle hypertrophy? Eur J Sport Sci 2021. 10.1080/17461391.2020.1733672
- Mannarino P e.a. Single-Joint Exercise Results in Higher Hypertrophy of Elbow Flexors Than Multijoint Exercise. J Strength Cond Res 2021;35(10):2677-2681. 10.1519/JSC.0000000000003234 (beginners, 10 mensen)
- Gentil P, Fisher J, Steele J. A Review of the Acute Effects and Long-Term Adaptations of Single- and Multi-Joint Exercises during Resistance Training. Sports Med 2017. 10.1007/s40279-016-0627-5
- Al in de repo en hier hergebruikt: Ramos-Campo 2024, Pelland 2026, Schoenfeld 2017 en 2019, Bickel 2011, Spiering 2021, Schumann 2022, Wilson 2012, de França 2015, Maeo 2023, Baz-Valle 2019, Bosquet 2007; preprint Remmert 2025 (10.51224/SRXIV.537).

Geen medisch advies. Bij pijn of klachten: een arts of fysiotherapeut.

## 13. Aanvulling 3 december (na de antwoorden van de eigenaar)

Besluit: `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`. Dat besluit gaat voor waar het afwijkt van paragraaf 8 en 10.

**A1. Voor iedereen, alles instelbaar.** Elke aanname over de persoon wordt een instelling of profielvraag met het advies als standaard: doel van krachttraining (uiterlijk, kracht, lopen en bergen), slim of vast, lengte van het focusblok, rustweek, plek en materiaal, ervaring.

**A2. Schakelaar slim of vast.** Vast: het schema of programma van de gebruiker blijft zoals het is; het spierbudget meet en toont alleen, en wijzigingen komen als voorstel. Slim: de app vult tekorten zelf aan binnen de tijd (bijvoorbeeld een kort blok kuit of benen bij een boventraining), binnen de grenzen van A3. Standaard: vast, tot de gebruiker slim kiest.

**A3. Autonomie naar afstand in de tijd** (vervangt keuze 1):

- Lopende week: nooit zelf; alleen een voorstel met Akkoord.
- Volgende week: alleen kleine, zekere wijzigingen (één set erbij of eraf, een hulpoefening wisselen) met melding en terugdraaiknop; bij twijfel een voorstel.
- Verder weg: de app past zelf aan met melding en terugdraaiknop.
- Altijd een voorstel: doel, focus, aantal dagen, hoofdoefening, rustweek.
- "Zeker" is een regel, geen gevoel: de wijziging dicht een tekort onder het minimum of volgt een drempel uit paragraaf 3, en raakt geen hoofdoefening. Elke zelfstandige wijziging komt in `budgetChanges` (append-only) met reden.

**A4. Het programmapad.** Niet iedereen traint op `template.exercises`. Een opgeslagen programma (`strengthModel.program`, met cycli) vult de sessie via `forgeSlotsFor` (`src/engine/forgeSlots.ts`). De rekenkern werkt op `ExercisePrescription[]` en dekt dat pad dus; de schaduwmodus (stap 2) moet de week altijd opbouwen via `forgeSlotsFor` en nooit rechtstreeks uit de templates. De startdoelen (L1) komen uit de echte logs.

**A5. Eerste zichtbare waarde.** Vóór iets verandert: het blad "week per spier" met per spier gedaan tegen doel en een stip bij een spier onder het minimum. Een schema kan op papier boven en onder heten en in de praktijk elke spier één keer raken, met grote verschillen tussen spieren; dat moet de gebruiker in één blik zien.

**A6. Blokeinde als moment.** Loopt het programma of blok af (laatste cyclus voorbij), dan komt het eerste voorstel: dezelfde hoofdoefeningen en dagen, de tekorten gedicht binnen de tijd. Na de laatste cyclus herhaalt `programExercisesFor` nu stil de eerste gevulde cyclus; dat blijft zo tot de gebruiker het voorstel aanneemt.

**A7. Hoofdoefeningen en andere sport** komen uit `docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md` (in de maak). Tot dan gelden paragraaf 4 en 5.

Gevolg voor het bouwplan: stap 3 bouwer B (week per spier) gaat voor bouwer A; stap 3 bouwer C slaat ook `mode: 'slim' | 'vast'` en het doel op; stap 5 krijgt de regels van A3 en het blokeinde van A6.

## 14. Aanvulling stap 2: regels en eerste scherm

Na de bouw van de rekenkern (stap 1, `src/engine/muscleBudget.ts`). De bouwer vond vier problemen: B4 letterlijk laat isolatiesets altijd eerst gaan; met doelen gelijk aan de eigen mediaan heeft niemand overschot; de rand van 4 blokkeert ook op lichte helpers; de beenklasse bestaat nog niet. Deze paragraaf gaat voor waar hij afwijkt van B4, L1 en A5. Voorbeelden zijn nagemaakt.

### 14.1 Wat is het doel

- **D1. Twee soorten spieren.** Doelspieren (11) hebben een eigen weekdoel: quadriceps, hamstrings, bil, kuit, borst, lats, bovenrug, delts zij, delts achter, biceps, triceps. Meelifters (8) hebben er geen: tibialis, heupabductoren, adductoren, onderrug, core, delts voor, onderarmen, monnikskap. Een meelifter wordt gemeten en getoond, maar telt niet in de kosten, niet in de rand en wordt nooit amber. Hij wordt doelspier zodra een regel of de gebruiker hem een doel geeft (K3: tibialis 2 bij een berg- of loopdoel) [Gok voor de indeling; delts voor krijgt genoeg van drukken, Waarschijnlijk].
- **D2. Drie getallen per doelspier, elk met één taak.**
  - Richtdoel: het advies bij de stand van de spier (B1: groei 10, onderhoud 4, K1 en K3 erbovenop), of het getal dat de gebruiker zelf instelt. Hangt niet af van wat je nu doet.
  - Huidig: de mediaan van de laatste vier volle weken, zonder begrenzing, 0 mag.
  - Werkdoel van dit blok: de stap van huidig naar richtdoel (D4).
- **D3. De eigen mediaan is nooit het doel.** Hij is alleen het vertrekpunt en de rem. Dit vervangt L1 als doel: een schema dat de rug veel geeft en de kuit niets, zou anders "rug hoog, kuit 0" als doel krijgen en zichzelf bevestigen. Een spier die je nooit trainde krijgt dus gewoon het richtdoel van zijn stand, niet 0. Alleen de gebruiker zet een spier op 0 ("train ik niet"); dan verdwijnt hij uit kosten, rand en amber [Zeker voor de redenering, Gok voor de getallen].
- **D4. Werkdoel.** Huidig onder richtdoel: omhoog met 2 sets of 20 procent per blok, wat groter is, afgerond op hele sets, nooit voorbij het richtdoel; een spier onder het minimum gaat in één keer naar 4 (Scarpelli: 1,2 keer; Barsuhn: grote sprongen helpen niet) [Waarschijnlijk richting, Gok stap]. Huidig boven richtdoel: het werkdoel is het richtdoel; wat erboven zit heet overschot. Overschot is geen fout en wordt niet uit zichzelf weggehaald, het is wel de eerste bron bij inkorten en ruilen.
- **D5. Welk getal waar.** Inkorten en het scherm rekenen tegen het richtdoel. Aanvullen vult tot het werkdoel. L2 en L3 (bijsturen, jouw getal) verschuiven later het richtdoel per persoon, binnen 6 tot 20; dat blijft zoals het stond.
- Voorbeeld: drie dagen die in de praktijk duwen, trekken en benen zijn. Rug ruim boven 10, borst rond de helft, zijkant schouder en kuit bijna niets. Met D3 ziet het systeem overschot bij de rug en tekort bij vier spieren; met de oude L1 zag het niets.

### 14.2 Inkorten: de kostenregel

- **I1. Vulgraad.** Per doelspier: wat de week geeft (gedaan plus gepland) gedeeld door het richtdoel. 1,4 is ruim boven doel, 0,5 is de helft.
- **I2. De regel.** Er gaat telkens één set af. Voor elke set die weg mag: reken de week zonder die set uit en neem de laagste vulgraad onder de doelspieren die de set raakt (hoofdspier en helpers, elk met zijn eigen gewicht). De set met de hoogste uitkomst gaat. In woorden: haal weg bij wat het volst blijft. Een set die geen doelspier raakt (onbekende oefening, alleen meelifters) gaat eerst.
- **I3. Gelijke stand** (binnen 1e-9), in deze volgorde: de set waarvan de hoofdspier (gewicht 1) het volst blijft; dan het etiket (extra, bijwerk, kern); dan de oefening met de meeste sets over; dan de achterste in de sessie; dan het id. De beenklasse vervalt als tiebreak tot AL-6 bestaat; de regel heeft hem niet nodig.
- **I4. Waarom dit de bedoeling haalt.** Er wordt niet opgeteld over spieren, dus een samengestelde set is niet duurder dan een isolatieset alleen omdat hij meer spieren raakt (probleem 1). Er is geen drempel "boven doel", dus de regel werkt ook als niemand overschot heeft: dan gaat de set bij de spier die er naar verhouding het minst van merkt, niet de set met het etiket extra (probleem 2). Armen gaan alleen eerst als ze werkelijk het volst zijn [Waarschijnlijk; met de hand nagerekend op Bovenlichaam A, nog niet in code].
- **I5. Harde randen.**
  - De hoofdoefening houdt minstens 2 sets (of wat hij had). Altijd.
  - Minimum: een set gaat niet weg als een doelspier die hij als hoofdspier raakt (gewicht 1) daardoor onder 4 komt of er al onder zit. Helpers van 0,5 en 0,25 blokkeren niet; zij tellen alleen in I2, waar een lage vulgraad de set vanzelf duur maakt. Meelifters blokkeren nooit. Dit lost probleem 3 op: monnikskap en onderrug houden roeien en drukken niet meer vast [Waarschijnlijk].
- **I6. Als de grens niet haalbaar is**, drie treden, deterministisch:
  - Trede 1: I2 met beide randen.
  - Trede 2: nog te lang, dan valt de minimumrand weg en geldt alleen I2. Zo breekt de regel de rand waar het het minst kwaad doet. Elke spier die daardoor onder 4 komt wordt gemeld en gaat als tekort naar 14.3, als voorstel voor een andere dag.
  - Trede 3: de hoofdoefening gaat nooit onder 2 sets. Past het dan nog niet, dan blijft de training langer en zegt Forge dat met een getal.
  - Instelling "Als het niet past": Tijd gaat voor (advies, trede 2 aan) of Minimum gaat voor (stopt na trede 1, zoals stap 1 nu doet). Reden voor het advies: de tijdsgrens is een keuze van de gebruiker, het minimum een advies van de app, en de tijd per set is zelf een schatting [Gok; keuze voor de eigenaar].
- Inkorten gebeurt alleen op een grens die de gebruiker zelf zette of op Korter vandaag. Het is dus geen zelfstandige wijziging in de lopende week (A3).

### 14.3 Aanvullen

- **V1. Welke spier eerst.** De doelspier met de laagste vulgraad tegen zijn werkdoel; spieren onder het minimum gaan voor alles. Gelijk: de volgorde van `MUSCLE_GROUPS`. Per blok hoogstens 3 spieren tegelijk, zodat de week herkenbaar blijft [Gok].
- **V2. Hoeveel.** Tot het werkdoel (D4), niet in één keer naar het richtdoel.
- **V3. Welke oefening**, in deze volgorde:
  - Eén set erbij op een oefening die al in het programma staat, de spier als hoofdspier raakt en geen hoofdoefening is. Hoogstens 1 set per oefening per stap, hoogstens 5 sets per oefening.
  - Anders een nieuwe isolatieoefening voor die spier, 2 sets, passend bij het materiaal; vaste keuze: de eerste op id die past. Isolatie omdat hij andere spieren niet over hun doel duwt en 2 minuten per set kost in plaats van 3 (B5) [Waarschijnlijk]. Welke oefening per spier het beste is, volgt uit A7.
  - Nooit een set erbij op een hoofdoefening, en nooit een hoofdoefening vervangen; dat blijft een eigen voorstel (A3).
- **V4. Waar in de week.** Alleen dagen waar het past: tijd over (B5), de spier na toevoegen hoogstens 10 in die sessie (B2), en voor beenspieren de afstand tot lopen (K2). Daarbinnen: eerst een dag waar de spier nog niet als hoofdspier zit (spreiding, en het plafond komt niet in beeld), dan de dag met de meeste tijd over, dan de vroegste. In de sessie achteraan, behalve bij focus (F4). Zo komt een kort blok kuit bij een boventraining terecht (besluit, punt 4).
- **V5. Geen tijd over: ruilen.** Dan betaalt het overschot. Met I2 gaat één set weg bij de volste spier, alleen als die spier op of boven zijn richtdoel blijft en de hoofdoefening 2 sets houdt. Is er geen overschot, dan stopt het aanvullen en staat het tekort eerlijk op het scherm. Zo wordt scheefheid rechtgezet zonder de hoofdoefeningen te slopen.
- **V6. Wie beslist** (A2, A3). Vast: alles samen als één voorstel, vanaf het scherm of aan het blokeinde (A6). Slim: lopende week alleen een voorstel; volgende week mag een set erbij op een bestaande hulpoefening zelf, als die een tekort onder het minimum dicht; een nieuwe oefening of een ruil is volgende week een voorstel en verder weg zelf, met melding en terugdraaiknop. Alles komt in `budgetChanges`.

### 14.4 Wat de gebruiker leest

Eén zin per wijziging. Vorm: wat verandert met het getal, dubbele punt, de spier met gedaan tegen doel. Geen uitleg van de regel zelf. De engine geeft een redencode mee (`overschot`, `volst`, `tekort`, `onder_minimum`, `ruil`, `rand_gebroken`, `grens_niet_haalbaar`); de tekst komt uit één plek (`forgeReasons.ts`).

- Set eraf, overschot: "Roeien van 4 naar 3 sets: je rug zit deze week boven doel."
- Set eraf, geen overschot: "Curl van 3 naar 2 sets: je biceps houdt het meeste over."
- Set erbij: "Lateral raise van 2 naar 3 sets: je schouder zit op 2 van 10."
- Nieuwe oefening: "Kuitheffing erbij op dinsdag, 2 sets: je kuit krijgt nu niets."
- Ruil: "Eén set roeien wordt lateral raise: rug boven doel, schouder op 2 van 10."
- Rand gebroken: "Ingekort tot 30 minuten: je kuit komt deze week op 3 van 4."
- Grens niet haalbaar: "Korter dan 12 sets kan niet: elke hoofdoefening houdt 2 sets."
- Bij meer dan 3 wijzigingen in één training: de 3 grootste als zin, de rest achter "Nog 2 wijzigingen".

### 14.5 Het scherm "week per spier"

Vult A5 in. Tekstschets, geen code.

- **Bovenaan:** de titel, de keuze Week of 4 weken (B3), en één zin met het scheefste feit: "Rug krijgt het meest, kuit niets." Is alles in orde: "Elke spier op of boven 4 sets." Daaronder klein: "Sets per week. Een helper telt half."
- **Groepen:** alleen de 11 doelspieren, in vier vaste groepen met een kopje: Rug (lats, bovenrug, delts achter), Borst en schouders (borst, delts zij), Armen (biceps, triceps), Benen (quadriceps, hamstrings, bil, kuit). Vaste volgorde, niet gesorteerd op tekort: wie het scherm elke week ziet, vindt een spier op dezelfde plek; de zin bovenaan wijst de uitschieter aan. De 8 meelifters zitten onderaan achter één dichte rij "Overig, 8 spieren" [Waarschijnlijk].
- **Een rij:** naam links, getal rechts ("8,5 / 10", halve sets met een komma), daartussen één balk. Alle balken delen dezelfde schaal (0 tot het hoogste getal op het scherm, minstens 14), zodat scheefheid zichtbaar is zonder te lezen. Gedaan is de volle vulling, nog gepland deze week een gedimde vulling erachter, het doel een dun streepje op de balk. Zonder de geplande vulling lijkt op maandag alles tekort.
- **Kleur:** de balken zijn neutraal. Mint is alleen de ene knop onderaan. Boven doel krijgt geen kleur; de balk loopt gewoon voorbij het streepje. IJsblauw alleen voor de status van een lopende wijziging ("Ingepland voor volgende week").
- **Amber:** alleen een stip voor de naam als gedaan plus gepland onder 4 blijft bij een doelspier met een doel boven 0. Niet voor "onder doel maar boven 4", niet voor meelifters, niet zolang een geplande training het nog dicht. Amber betekent hier één ding: deze week eindigt onder het minimum.
- **Tik op een rij** (rij 44 px hoog): klapt open met per dag welke oefening hoeveel gaf ("Di: roeien 4, pulldown 3"). Geen apart blad.
- **Onderaan:** is er een voorstel, één regel met het aantal en de mint knop "Voorstel bekijken". In slim met een wijziging die al gedaan is: de zin uit 14.4 met "Terugdraaien". Anders niets.
- **Leeg:** zonder logs toont het scherm het plan tegen het doel, met "Nog geen training deze week."
- Maten: getallen en kopjes minstens 12 px, dark-only, tokens uit `src/index.css`.

### 14.6 Gevolg voor stap 1 en stap 2

- Stap 1 aanpassen in `src/engine/muscleBudget.ts`, voor de schaduwmodus begint:
  - Nieuw `TARGET_MUSCLES` (D1) en `minimumOf` geeft 0 voor een meelifter zonder doel.
  - `startTargets` splitsen: `currentLevel(weeks, today)` (mediaan zonder begrenzing, 0 mag), `referenceTargets(stands)` (D2) en `stepTargets(current, reference)` (D4). Een nooit getrainde doelspier krijgt geen 0 meer.
  - `trimByBudget`: kosten volgens I2 en I3, rand volgens I5, treden volgens I6 met een argument `whenStuck: 'tijd' | 'minimum'`; de uitkomst krijgt per weggehaalde set een `reason` en `muscle`, plus `broken: MuscleGroup[]` en `over: number` (sets boven de grens).
  - `budgetLine` krijgt `planned` erbij; `belowMin` rekent op gedaan plus gepland.
  - Tests: de test met 12 werksets haalt nu 12; nieuw: doelen gelijk aan de eigen mediaan laten de armen niet als eerste gaan; een scheve week (één spier ruim boven doel, één op 0) haalt eerst bij het overschot weg; trede 2 en 3.
- Nieuw voor stap 2 of 3: `fillByBudget` (14.3), puur, zelfde vorm als `trimByBudget`.
- De schaduwmodus (stap 2) vergelijkt `capSlots` met `trimByBudget` tegen het richtdoel, bouwt de week via `forgeSlotsFor` (A4) en legt per verschil de redencode vast. Een nagemaakte scheve week van drie dagen hoort bij de vergelijking.
- Open voor de eigenaar: de indeling van D1 en het advies "Tijd gaat voor" in I6. Zonder antwoord geldt het advies.

## Aanvulling 2026-12-03 (herstelronde stap 4)

- Een focus heeft geen einde in de engine. Is het blok klaar (`focusBlock(...).state === 'klaar'`), dan blijft de focus gelden tot je met Akkoord een nieuwe kiest (F5 stelt die voor); Forge plant nooit zelf. `focusOn` is hierop getest.
- K1, de weekstand en de datum worden bij het openen van de training eenmalig gelezen en blijven staan tot de training klaar is: een horlogeloop of middernacht verandert de oefeningen of aantallen niet onder je handen.
- De ontwikkelregel van de schaduwmodus rekent met dezelfde doelen als Slim echt toont (K1 en focus erin).
