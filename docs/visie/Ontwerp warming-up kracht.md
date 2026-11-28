# Ontwerp warming-up kracht

Ontwerpvoorstel van 28 november 2026 voor I-176. Nog niet besloten: na een akkoord van de eigenaar komt er een besluit in `docs/beslissingen/`. Mockup op 412 px: `warmup-mockup.html` in de scratchpad van de ontwerper (niet in de repo).

## Aanleiding

De eigenaar: "ik heb geen band in de gym, wat moet ik dan; er moeten alternatieve oefeningen komen, er moet een timer zijn die je optioneel kunt aanzetten, en afvinken moet op een mooie manier met mooie UI en UX."

Nu toont `src/components/WarmupSheet.tsx` een vaste lijst uit `src/data/strengthWarmup.ts`, met "Band pull-aparts" en "Externe rotatie met band". Geen vervanger, geen timer, geen vinkje. Het blad opent vanuit `src/components/WarmupRow.tsx` op een krachtdag.

Bevestigde lijn: de app kiest zelf wat in de gym kan, per stap is er Ruilen, de timer is optioneel per stap, en afvinken is mooi.

## Wat er al staat en wat het onderzoek zegt

- `docs/onderzoek/Warming up voor krachttraining.md`: het meeste effect hebben de opwarmsets van je eerste oefening (ongeveer 50% en 80%). Dat deel doet Forge zelf (`docs/beslissingen/2026-10-23-opwarmen-per-spiergroep.md`, `src/engine/warmup.ts`). Cardio vooraf voegt weinig toe. Kort dynamisch losmaken is onschadelijk. Lang statisch rekken kost kracht.
- De bandoefeningen komen uit het schouderprogramma voor handballers (Andersson e.a. 2017, matig bewijs, voor jou afgeleid). Wat telt is schouderblad en rotator cuff op gang brengen. De band zelf is niet het punt. Elke vervanger hieronder doet hetzelfde werk met ander gereedschap, en het blad zegt eerlijk dat de vervangers niet los zijn onderzocht (afgeleid).
- Het tijdsbudget blijft: ongeveer drie minuten. Een vervanger mag niet langer duren dan wat hij vervangt.

## Wat de eigenaar ziet, in woorden

Op Vandaag staat de rij "Opwarmen" zoals nu. Eronder staat in dezelfde rij hoe ver je bent ("1 van 2 gedaan"), en als alles klaar is een mint vinkje en "Opgewarmd". Tik je erop, dan opent het blad met drie stappen en de opwarmsets in Forge. Elke stap heeft links een vinkcirkel, in het midden de oefening met het aantal, en rechts een timerknop en een wisselknop. Is de band er niet, dan staat er al een andere oefening: de app koos hem.

## Opbouw van het blad, van boven naar beneden

Het blad is `WarmupSheet`, met `ref={sheetRef}`, `<SheetGrip />`, `useSheetClose` en `Portal`, zoals nu. Eén kolom, `max-w-md`.

1. `SheetHeader` met eyebrow "Opwarmen", titel de naam van de training (zoals nu). Rechts naast de titel geen i; de uitleg staat onderaan.
2. De voortgangsregel: een `Meter` (mint) over de volle breedte met rechts "1 van 2". De meter loopt met `mx-meter` mee bij elk vinkje (`transition: width 0.4s ease-out`). Onder de meter geen tekst. De regel zegt zelf wat hij telt.
3. De blokken, in volgorde:
   - Op temperatuur (alleen als je koud bent). Eén stap. Het blokje heet zoals nu, met "als je koud bent" gedimd erachter. Wie al warm is slaat het over: dit blok telt niet mee in "1 van 2" (hij heeft wel een eigen vinkje) en een niet gedaan blok blokkeert het eindscherm niet.
   - Schouders klaar of Enkels en heupen los. Twee stappen.
   - Opwarmsets van je eerste oefening. Geen vinkje en geen timer. Eén gedimde regel: "Die doe je in Forge, bij je eerste oefening." Forge rekent de gewichten (`engine/warmup.ts`); de warming-up verdubbelt dat niet en zet er geen tweede vinkje naast. De drie minuten in de kop tellen dit blok wel mee zoals nu.
4. Een stap (rij van minstens 64 px, `rounded-xl`, achtergrond `--color-charcoal`):
   - Links de vinkcirkel van 44 bij 44 px. Leeg: een ring in `--color-control-border`. Gedaan: gevuld in `--color-action-muted` met mint rand en een mint vinkje dat zich tekent (`mx-check-draw`, 280 ms).
   - Midden: naam in 14 px `--color-ink`, de hoeveelheid in `--color-action` tabular, de notitie in 12 px `--color-ink-dim`. De notitie staat altijd, geen uitklap.
   - Rechts twee knoppen van 44 bij 44 px: de timer (icoon `timer`) en Ruilen (icoon `ruilen`). Met de timerinstelling Uit is er geen timerknop. Elke knop heeft een `aria-label` ("Timer starten", "Ruilen").
   - De eerste stap die nog niet gedaan is, krijgt een mint streepje links (`forge-row[data-active]`, het patroon van de volgende set in Forge). Dat is het enige mint accent op de lijst naast de gedane vinkjes en de meter, en dat is toegestaan: voortgang en vinkjes zijn mint.
   - Een gedane stap wordt gedimd (`--color-ink-dim`), niet doorgestreept, en blijft staan. Tik je op het vinkje nog eens, dan haal je het weg.
5. De onderste regel, zoals nu: "Daarna" en "Weinig tijd" in 12 px gedimd, en de WhyToggle met bronnen. De uitleg-tekst krijgt één zin erbij: dat de vervangers hetzelfde doel dienen (schouderblad of enkel en heup aan het werk) en niet los zijn onderzocht.
6. De afsluiting, alleen als alles gedaan is: zie Afvinken.

Wie zijn tijd wil houden hoeft niets te doen: de lijst is leesbaar zonder één tik.

## Datamodel

De huidige lijst heeft stappen met een vaste naam. Nieuw: een stap is een plek (`slot`) met een geordende lijst oefeningen die erin passen. Alles in `src/data/strengthWarmup.ts`; geen logica in een component.

```
type WarmupGear = 'band' | 'kabel' | 'roeier' | 'fiets' | 'loopband';
// Dumbbells en eigen gewicht zijn altijd er: een sportschoolprofiel heeft altijd een dumbbellrek.

interface WarmupMove {
  id: string;            // stabiel, bv. 'pull-apart-band'
  name: string;
  amount: string;        // '15 keer', '12 per arm'
  seconds: number;       // werktijd voor de timer
  sides?: 2;             // per kant: de timer geeft halverwege een teken
  note?: string;
  needs?: WarmupGear;    // afwezig: eigen gewicht of dumbbell
  why?: string;          // één regel in het blad Ruilen
  videoUrl?: string;
}

interface WarmupSlot {
  id: string;            // 'schouder-blad', 'schouder-rotatie', 'enkel', 'heup', 'temperatuur'
  moves: WarmupMove[];   // beste eerst; de eerste die kan wordt het advies
}
```

`WarmupBlock.steps` wordt `slots: WarmupSlot[]`. `warmupTotalMinutes` telt de werktijd van het advies per plek.

### Welke oefening vervangt wat

Volgorde per plek is de voorkeur: eerst wat de bron noemt, dan dichtbij, dan zonder gereedschap.

- Schouderblad (nu Band pull-aparts, 15 keer, 30 s):
  1. Band pull-apart (band)
  2. Face pull aan de kabel, heel licht (kabel), 15 keer, 40 s. Reden: zelfde trek naar achter, in een lijn met je oren.
  3. Omgekeerde fly met lichte dumbbells (dumbbell), 12 keer, 35 s. Reden: zelfde schouderblad naar achter, voorovergebogen.
  4. Muurglijders (eigen gewicht), 10 keer, 30 s. Reden: schouderblad en schouder open, zonder iets.
- Schouderrotatie (nu Externe rotatie met band, 12 per arm, 45 s):
  1. Externe rotatie met band (band)
  2. Externe rotatie aan de kabel, elleboog tegen je zij (kabel), 12 per arm, 45 s
  3. Externe rotatie liggend op je zij met een lichte dumbbell, 1 tot 2 kg (dumbbell), 12 per arm, 50 s
  4. Isometrische rotatie tegen de muur (eigen gewicht): elleboog 90 graden, buitenkant van je hand tegen de muur, 5 keer 5 seconden per arm, 45 s. Reden: de rotatoren doen werk zonder gewicht. Dit is de zwakste vervanger; hij staat achteraan.
- Op temperatuur boven (nu Roeitrainer, 60 s): Roeitrainer (roeier), Fiets (fiets), Loopband op wandeltempo (loopband), "Armen zwaaien en op de plaats marcheren" (eigen gewicht). Alle vier 60 s, optioneel.
- Op temperatuur benen (nu Fiets of loopband): Fiets, Loopband, Roeitrainer, "Op de plaats marcheren met hoge knieën" (eigen gewicht). Alle vier 60 s, optioneel.
- Enkel (nu Knie naar de muur, 8 per kant, 40 s): Knie naar de muur (eigen gewicht); als tweede "Wiegen in de diepe squat, handen op een rek" (eigen gewicht), 40 s.
- Heup (nu Squat met pauze onderin, 8 keer, 40 s): Squat met pauze onderin (eigen gewicht); Goblet squat met pauze, lichte dumbbell (dumbbell), 8 keer, 40 s; Beenzwaaien voor en achter (eigen gewicht), 10 per been, 30 s.

De exacte teksten en volgorde stelt de bouwer op uit dit document; elke nieuwe oefening krijgt een korte `note` in de stem van `docs/beslissingen/2026-11-09-stem-van-ascend.md`. Geen oefening kost meer dan de oorspronkelijke tijd plus 10 seconden.

### Wat de app weet over je sportschool

Er is nu geen apparatuurlijst in het sportschoolprofiel; `GymProfile` (`src/engine/strengthSettings.ts`) kent alleen stangen, schijven, dumbbells, stapgrootte van de kabel en veiligheidsarmen. Voorstel, zoals `spotterRack`: twee optionele velden op `GymProfile`.

- `warmupGear?: WarmupGear[]`. Afwezig geldt als `['kabel', 'roeier', 'fiets', 'loopband']`: wat een gewone sportschool heeft, zonder band. Aanwezig geldt precies zoals opgeslagen. Een lege lijst betekent alleen dumbbells en eigen gewicht.
- `warmupPicks?: Record<string, string>`: plek-id naar de oefening die je zelf koos met Ruilen.

Beide per profiel, dus per sportschool. De bewaking in `cleanProfile` (`strengthSettings.ts`, rond regel 508) laat onbekende waarden weg en kapt lijsten af. Het zijn optionele velden zonder verandering van bestaande waarden; de bouwer controleert of `src/storage/migrations.ts` hier toch een stap wil, en noemt dat in de commit.

In Instellingen, onder Forge, bundel Je sportschool: één rij "Opwarmen" (in `ToestelSheets.tsx`-stijl, eigen blad) met vijf `Toggle`-rijen: Elastiek, Kabel, Roeitrainer, Fiets, Loopband. Verklaring in `src/engine/settingsDefs/forge.ts`, waarde in `engine/settingsSummary.ts` ("Zonder elastiek" of "Met elastiek"), uitleg in `settingsDefs/uitleg/forge.ts`, en de foto `src/engine/__snapshots__/instellingen-foto.json` bewust opnieuw (`docs/werkbriefjes/bediening-en-beweging.md`, sectie Testen). Standaard is dit geen vraag: de app begint zonder elastiek, want dat is wat de eigenaar zegt van zijn sportschool.

Een tweede, kleine instelling: Timer bij opwarmen met drie keuzes: Zelf starten (standaard), Vanzelf, Uit. In `StrengthSettings` als `warmupTimer`, zelfde route (verklaring, samenvatting, foto).

## Hoe de app kiest

Eén pure functie `planWarmup(warmup, profile, picks)` in `src/engine/warmupPlan.ts`, deterministisch, zonder AI (regel uit CLAUDE.md):

1. Voor elke plek: `available` zijn de oefeningen waarvan `needs` ontbreekt of in `profile.warmupGear` staat.
2. Staat er een `warmupPicks[slot]` die in `available` zit, dan geldt die. Staat hij er niet meer in (je zette de elastiek uit), dan valt hij stil terug op de eerste van `available`. Er is geen melding: er verandert niets in je planning, alleen een oefening in een lijstje.
3. Anders is het advies de eerste van `available`. Er is altijd minstens één, want elke plek heeft een oefening zonder gereedschap.
4. Het resultaat per plek: `{ slot, move, alternatives, others }`. `alternatives` zijn de overige beschikbare oefeningen, `others` de oefeningen waarvan het gereedschap niet in het profiel staat (voor "Heb je er een bij je?").
5. Zonder sportschool (een dag in `engine/leaveWeek.ts`, week "Zonder sportschool") geldt `warmupGear = []`, behalve dat dumbbells dan ook weg zijn; de eigen-gewichtkeuze blijft. De bouwer controleert hoe `leaveWeek.ts` dat uitdrukt en haakt daar op aan.

Het advies wisselt dus nooit tijdens het blad; alleen Ruilen of een andere sportschool (profielwissel) verandert het.

## Ruilen

Per stap staat een wisselknop (icoon `ruilen`, 44 bij 44). Hij opent een eigen blad boven het warming-upblad (`ForgeSheet`-patroon, z-index zoals de andere bladen boven een blad; `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de terugknop sluit alleen dit blad, `data-sheet-from` op de knop zodat het blad uit de rij groeit).

Opbouw van boven naar beneden:

1. `SheetHeader`: eyebrow "Ruilen", titel de naam van de plek ("Schouderblad open"), met `onBack`.
2. Eén gedimde regel: wat de huidige oefening doet, in één zin ("Trek je schouderbladen naar elkaar").
3. Groep "Kan in je sportschool": een kaart per oefening (`Card`, 64 px, hele kaart is de knop). Links naam en hoeveelheid, eronder de `why`-regel in 12 px gedimd. Rechts de gekozen oefening met een mint vinkje; het advies heeft een `StatusPill` "Advies". De eerste staat bovenaan.
4. Groep "Heb je er een bij je?": oefeningen waarvan `needs` niet in het profiel staat, gedimd, met erbij welk gereedschap ("elastiek"). Kiezen mag; de keuze geldt voor deze dag en verandert je profiel niet. Onder de groep één `TextButton` "Elastiek in je sportschool zetten" die naar het blad Opwarmen in Instellingen gaat (via het bestaande pad voor Pagina in een blad: eerst `closeSheet`, daarna navigeren).
5. Onderaan, als er een eigen keuze staat: `TextButton` "Terug naar advies".

Een tik op een oefening kiest hem, sluit het blad en laat de stap in het warming-upblad met `mx-row-in` (240 ms, stil in Rustig en Uit) verschijnen. Een gekozen oefening wordt voor die plek onthouden (`warmupPicks`), tenzij je hem koos uit "Heb je er een bij je?": die keuze geldt alleen vandaag en komt in `warmupStore` (hieronder).

Een stap die al gedaan was en geruild wordt, blijft gedaan. Het vinkje hoort bij de plek, niet bij de oefening.

## De timer

Optioneel per stap, nooit verplicht, nooit automatisch tenzij de instelling dat zegt.

- Knop: het icoon `timer` rechts in de rij, met `aria-label`. Met de instelling Uit is hij er niet. Met Vanzelf start de timer van de volgende stap zodra je een stap afvinkt. Het vinkje blijft zo altijd jouw handeling, en de eerste stap start je zelf.
- Duur: `seconds` van de gekozen oefening. Per kant (`sides: 2`) is dat de totale tijd, de timer geeft halverwege een korte trilling en de tekst "Andere kant". Je kunt hem tijdens het lopen met `+15 s` verlengen (`TextButton`, 44 px). Verkorten kan niet: stoppen is korter.
- Weergave tijdens het lopen: de rij wordt hoger (een nieuwe stand, geen uitklap van extra tekst). Links het vinkje (nu nog leeg), midden een `Ring` van 56 px in mint die leegloopt per seconde en de resterende tijd in het midden (`formatClock`, `src/utils/clock.ts`, Inter tabular), rechts "Pauze" (icoon `pauze`) en "Stop" als `TextButton`. De notitie blijft eronder zodat je hem kunt lezen terwijl je oefent. Er loopt maar één timer tegelijk; een tweede timer starten stopt de eerste.
- Einde: een korte bel en trilling, de ring loopt vol, en de stap vinkt zichzelf af. Het vinkje tekent zich (280 ms). Deze ene keer is het afvinken door de app goed te verdedigen: de gebruiker koos zelf de timer, en hij kan het vinkje met een tik weghalen. De bel gebruikt `src/utils/restBell.ts#playRestBell` met de gekozen rustklank, `vibrateInstead` bij een geblokkeerd geluid en `haptics`; de klank en de instelling Trillen volgen dus wat de eigenaar al koos (`docs/beslissingen/2026-11-11-rusttimer-geluiden.md`). Staat de rustklank uit, dan trilt alleen.
- Tijd is een eindtijdstip, geen teller: de timer bewaart `endsAt` (milliseconden) en rekent bij elke tik en bij `visibilitychange` het verschil uit. Een telefoon die tussendoor slaapt of een app op de achtergrond loopt dus niet achter. Bij het afgaan toetst hij opnieuw of de stap nog niet gedaan is (valkuil Forge: plannen alleen is niet genoeg).
- Sluit je het blad, dan stopt de timer. Geen melding op de achtergrond, geen lus; de ring beweegt per seconde door tekenen op de eindstand, zonder animatie in Rustig en Uit (de tijd tikt, de ring springt per seconde).
- Een knop die wacht: de timer wacht niet op iets, dus geen `withTimeout`. Er is niets dat kan mislukken buiten het geluid, en dat valt terug op trillen.

## Afvinken, mooi

Doel: elke tik voelt als iets dat je doet, en het eind voelt als een klein moment, niet als een formulier.

- De vinkcirkel is 44 bij 44 px en zit links, onder de duim. Tik: korte `haptics.tap()`, de ring vult zich mint-gedempt (150 ms) en het vinkje tekent zich (280 ms, `mx-check-draw`). In Rustig vult hij meteen en tekent het vinkje; in Uit staat alles op de eindstand.
- De meter bovenaan loopt mee (400 ms, ease-out). Het getal "2 van 2" verandert zonder animatie.
- Het mint streepje (de actieve stap) schuift niet, hij verschijnt op de volgende stap (`transition: opacity 0.25s`, zoals `.forge-row`).
- Een gedane stap dimt; hij verdwijnt niet en verspringt niet, zodat je nooit een plek op het scherm kwijtraakt.
- Alles gedaan: de meter staat vol, onder de lijst verschijnt met `mx-row-in` een regel "Opgewarmd. De eerste echte set kan." en de enige `PrimaryButton` van het blad: "Klaar". Dat is het ene gevulde mint van dit scherm. Voor die tijd staat er geen gevulde knop. Een tik sluit het blad (`requestClose`).
- De rij op Vandaag (`WarmupRow`) toont daarna "Opgewarmd" met een mint vinkje in plaats van "Opwarmen · 3 min", gedimd, en opent het blad nog steeds. Hij houdt zijn 44 px.
- Niet alles hoeft: sluiten met een halve lijst is gewoon. Er is geen waarschuwing en geen "weet je het zeker".

### Wat er onthouden wordt

`src/utils/warmupStore.ts` (nieuw, `localStorage`, patroon van `forgeSessionStore.ts`): per training-id en dag (`jjjj-mm-dd`, Amsterdamse tijd) de gedane plekken en de eenmalige keuzes uit "Heb je er een bij je?". Bij het lezen worden dagen van voor vandaag weggegooid. Het is geen log en gaat nooit in het logboek, niet in de export en niet in `SessionLog`; een warming-up is geen `SessionLog`, en historie blijft append-only omdat er niets in geschreven wordt. Schrijf- en leesfouten vallen stil terug op een lege stand met de lijst gewoon bruikbaar (geen vinkjes onthouden is geen ramp).

## Lege, laad- en foutstand

- Laden: de lijst is statische data en de profielen staan al in het geheugen van de instellingen; er is geen wachttoestand. Zijn de instellingen nog niet gelezen, dan toont het blad meteen het advies zonder band (de standaard) en past zich niet nog eens aan na het laden, want `useStandIo`-achtig verspringen is erger dan één verkeerde oefening. Bij een traag profiel (grens volgens de instellingenbronnen, `settingsFactsParts.ts`) wordt het standaardprofiel gebruikt.
- Leeg: er is geen lege stand. Elke plek heeft een oefening zonder gereedschap, dus altijd een lijst. Een template van type `strength` zonder herkenbaar dagtype (`isLegHeavyTemplate` is onwaar) valt terug op de bovenlichaamlijst, zoals nu.
- Fout: `warmupStore` of `GymProfile.warmupGear` is beschadigd: de bewaking laat het weg en het blad toont het advies zonder elastiek. Er verschijnt geen foutmelding; er is niets om te herstellen.
- Geen training van type `strength`: de rij bestaat niet (zoals nu).

## Randgevallen

- Je zet de elastiek in de instellingen aan terwijl het blad open staat: het blad leest de profielen bij het openen. Wat je net koos blijft staan; een volgend bezoek toont het nieuwe advies.
- Een andere sportschool (`activeProfileId`): `warmupPicks` hoort bij het profiel, dus de keuze volgt het profiel.
- De timer loopt en je tikt het vinkje van dezelfde stap: de timer stopt, het vinkje blijft.
- Je ruilt de stap terwijl zijn timer loopt: de timer stopt, de nieuwe oefening krijgt zijn eigen duur.
- De app gaat naar de achtergrond: de timer rekent door met `endsAt`. Komt de gebruiker na het eindtijdstip terug, dan staat de stap als gedaan alleen als de timer echt afliep terwijl het blad open was; anders niet raden (zelfde regel als bij de rusttimer).
- Dubbele tik op de wisselknop: één blad; `data-sheet-from` en `useSheetClose` zorgen voor één laag.
- Geen geluid mogelijk (Android blokkeert audio zonder tik): trillen, en als dat ook niet kan zichtbaar aflopen. De ring en het vinkje zijn de uitkomst.
- De tekst op 360 px: een naam die niet past breekt af op meerdere regels, nooit `truncate`.
- Een training die niet vandaag is (je opent het blad van een geplande dag later): de vinkjes horen bij die dag, niet bij vandaag.
- Een oude back-up zonder `warmupGear`: geldt de standaard.

## Wat ik bewust niet doe

- Geen verplichte volgorde en geen "volgende" die je dwingt. De lijst is een lijst.
- Geen opwarmsets in de warming-up afvinken: Forge heeft ze al.
- Geen punten, reeksen, badges of "streak" voor opwarmen. Dat is RPG, en een warming-up hoeft geen prestatie te zijn.
- Geen automatische planning of verandering van je trainingen op grond van overgeslagen opwarmingen. Niets verandert in je plan; dit blad schrijft niets terug.
- Geen video's of tekeningen voor de nieuwe oefeningen in deze ronde; de `videoUrl` blijft zoals nu waar hij er is. Wel een `guide` toevoegen is geen eis: dit zijn losmaakoefeningen, geen Forge-oefeningen.
- Geen AI-keuze en geen leren uit je gedrag: advies volgt uit het profiel, de keuze is van jou.
- Geen uitklapblokjes. De notitie staat altijd, de timer verandert de rij zelf.
- Geen nieuwe kleur, geen losse hex, geen nieuw pictogram: `timer`, `ruilen`, `pauze`, `vinkje`, `verder` bestaan al in `src/components/icons.tsx`.
- Geen timer op de achtergrond of als melding. Het blad dicht betekent de timer uit.

## Hergebruik

`Card`, `Eyebrow`, `Meter`, `Ring`, `PrimaryButton`, `StatusPill`, `SheetGrip`, `Toggle`, `SheetHeader`, `Portal`, `TextButton`, `Icon` (`timer`, `ruilen`, `pauze`, `vinkje`), `WhyToggle` en `WhyPanel`, `useSheetClose`, `haptics`, `playRestBell`, `formatClock`, `mx-check-draw`, `mx-meter`, `mx-row-in`, `forge-row[data-active]`.

## Bouwstappen met bestanden

1. Data en keuze (engine, geen UI).
   - `src/data/strengthWarmup.ts`: sloten, oefeningen, `needs`, `why`, `sides`, `seconds`.
   - `src/engine/warmupPlan.ts` (nieuw) en `warmupPlan.test.ts`: `planWarmup`, met tests voor geen band, met band, een keuze die niet meer kan, een lege lijst, en dat elke plek altijd minstens één oefening zonder gereedschap heeft (een scan-test over de data, zoals de familiecheck in `forgeWorkout.test.ts`).
   - `src/engine/strengthSettings.ts`: `GymProfile.warmupGear` en `warmupPicks`, `cleanProfile`, `withProfile` kent ze; tests voor rommelige invoer.
2. Onthouden.
   - `src/utils/warmupStore.ts` (nieuw) met test: dag in Amsterdamse tijd, oude dagen weg, stille terugval.
3. Instellingen.
   - `src/components/settings/groups/ForgeGroup.tsx` en `ToestelSheets.tsx` (of een nieuw blad `WarmupGearSheet.tsx`), `src/engine/settingsDefs/forge.ts`, `settingsDefs/uitleg/forge.ts`, `src/engine/settingsSummary.ts`, de foto `instellingen-foto.json` bewust opnieuw; instelling `warmupTimer` in `StrengthSettings`.
4. Het blad.
   - `src/components/WarmupSheet.tsx` herschreven, met kleine onderdelen in `src/components/warmup/`: `WarmupStep.tsx` (rij met vinkje, timer, wissel), `WarmupSwapSheet.tsx` (Ruilen), `useWarmupTimer.ts` (`endsAt`, `visibilitychange`, één timer), `WarmupDone.tsx` (de afsluiting).
   - `src/components/WarmupRow.tsx`: toont de voortgang en "Opgewarmd", leest `warmupStore`.
   - Beweging in `src/index.css` alleen als er niets bestaands past; verwacht niets nieuws (`mx-check-draw`, `mx-meter`, `mx-row-in` bestaan). Elke nieuwe animatie ook netjes op de eindstand in Rustig en Uit.
5. Controles.
   - `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run` (met `sheetDrag.scan.test.ts`), `npm run build`, `npm run kaart:vergelijk` en `npm run kennisindex:vergelijk`.
   - Lookout kijkt op 360 en 390 px, in Normaal, Rustig en Uit, en met een screenshot van lijst, timer, Ruilen en klaar. Dit is een UI-wijziging met instellingen in de opslag van het profiel: UI plus Lookout, en omdat `GymProfile` verandert ook Warden.

## Open vragen

Voor het besluit, met het advies erbij.

1. Standaard zonder elastiek, ja of nee? Advies: ja, met een rij in Je sportschool om hem aan te zetten.
2. Onthoud je een geruilde oefening per sportschool, of geldt Ruilen alleen vandaag? Advies: onthouden, met Terug naar advies.
3. Vinkt de timer de stap zelf af als hij afloopt? Advies: ja, met een tik om het te herstellen.
4. Telt "Op temperatuur" mee in "1 van 2"? Advies: nee, want het is er alleen als je koud bent.
5. De drie teksten voor de zwakste vervangers (isometrische rotatie, muurglijders, wiegen in de diepe squat) vragen een korte controle op juistheid door de eigenaar of een trainer voor ze live gaan.

## Keuzes van de eigenaar (29 november)

- Bouwen, maar de tekst korter en bondiger: alleen tekst waar de UI het niet kan zeggen, en wel duidelijk. De uitleg per oefening en de regel "Daarna" gaan achter de i.
- Ruilen wordt onthouden per sportschool, met "Terug naar advies".
- De timer start je zelf; als hij afloopt, vinkt de stap zichzelf af.
- Zonder antwoord, volgens het advies: elastiek staat standaard uit, "Op temperatuur" telt niet mee in de teller.
