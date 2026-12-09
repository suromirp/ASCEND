# Test Krachtblok-wizard, 10 december 2026

Testpersoon, geen bouwer. Niets is gerepareerd. Stand: main op d8860fc, preview op poort 5237, nagemaakte stand `kit/state-kracht.json` met de vaste klok (31 oktober 2026), Chromium op 360, 390 en 412 px met vertraagde processor en touch. Alle gegevens zijn nagemaakt. Zekerheid per bewering: [Zeker], [Waarschijnlijk], [Gok].

## Samenvatting

Negen bevindingen: 1 hoog, 3 middel, 5 laag.

Wat goed ging [Zeker]: dubbel tikken op Akkoord (twee taps en een echte dubbele klik in dezelfde taak) maakt één blok, niet twee. Na Akkoord staat Akkoord uit bij terugkeren naar stap 5, dus opnieuw opslaan kan niet. Weggooien in het blad haalt "Je was bezig" weg. Een lopend blok aanpassen maakt geen tweede actief blok en zet vervangen sessies op overgeslagen. Op 360, 390 en 412 px vond de audit op alle vijf stappen en het blad geen tikdoel onder 44 px, geen tekst onder 12 px en geen horizontale overloop. Geen gedachtestreepjes in de doorlopen teksten.

## Bevindingen

### 1. Engelse namen in de wizard, naast Nederlandse (hoog)

Dit is bug 3 van de eigenaar, en hij staat nog open op main [Zeker].

Herhalen: stand kracht, `#/forge/krachtblok/trainingen`, kies 3, 4 of 5 keer. Of ga door naar stap 5.

Verwacht: Nederlandse namen, passend bij "Bovenlichaam A" en "Benen A (zwaar)".

Gezien:
- Stap 2, keuzerijen: "Full body, 3 keer", "Upper/lower, 2 keer", "Upper, lower, upper", "Full body, zware benen", "Lower licht", "Het advies. Nu: full body, 2 keer."
- Stap 5, Je week: "Upper A", "Lower A", "Lower B", "Full body A", "Zonder benen A".
- Stap 5, Wat verandert in je planning: "Upper A, Lower A, Lower B en Upper B erbij, Bovenlichaam A en Benen A (zwaar) weg." Engels en Nederlands in één zin.
- De naam komt echt in de opslag: na Akkoord staan `tpl_kb_..._1_1:Upper A` en `Lower A` in de sessionTemplates en daarna in Week en Vandaag.

Bestanden: `src/engine/krachtblokDraft.ts:136-141` (FAMILY: Full body, Upper, Lower), `src/engine/krachtblokWizard.ts:142` (UPPER_HEAVY_GONE_LINE met "Upper/lower") en `:273-284` (de rijtitels), `src/engine/weekFromRules.ts:104-109` (dezelfde woorden).

### 2. Trainingen van 75 minuten met twee oefeningen (middel)

Herhalen: stand kracht, doel Spiermassa, kies 4 keer, ga naar stap 3 en daarna stap 5.

Verwacht: een training van 75 minuten is een volle training.

Gezien: stap 3 zegt "In 75 minuten doe je 2 tot 5 oefeningen" (bij 5 keer "2 tot 6"). In stap 5 heeft "Lower A, 75 min" alleen Leg Extension en Seated Hamstring Curl, geen grote beenoefening. Hetzelfde patroon bij 4 en 5 keer voor alle vier doelen (Maximale kracht 4 keer: "2 tot 8"). Een gebruiker die 75 minuten kiest krijgt zo een training van waarschijnlijk 25 minuten [Waarschijnlijk].

Bestand: `src/engine/krachtblokDraft.ts` (de slots per dagsoort, `draftPreview`). Regel niet bepaald.

### 3. "15 weken bijgewerkt" bij een blok van 8 weken (middel)

Herhalen: stand kracht, kies 3 of 4 keer, Nieuw blok starten, Akkoord.

Verwacht: een feit dat klopt met de gekozen lengte (8 weken, tot 26 december).

Gezien: stap 5 zegt "15 weken veranderen", stap 6 "15 weken bijgewerkt" en de melding in Week "57 trainingen aangepast". In de opslag staan 56 geplande sessies van het nieuwe blok, van 10 november 2026 tot 21 maart 2027 (ongeveer 19 weken), terwijl het blok op 26 december afloopt. De regel "blok tot 26 december" en "15 weken" spreken elkaar tegen. Mogelijk bewust (de horizonplanning loopt door na het blokeinde), maar de tekst legt het niet uit [Waarschijnlijk]. Bij een accent op Rug (2 keer) zegt het overzicht "1 week verandert. Erbij: ma 15 maart 2027", terwijl het blok nu loopt. Ook dat is voor een gebruiker niet te volgen [Gok].

Bestanden: `src/engine/strengthBlockChange.ts:70-73` (de zin), `src/components/krachtblok/DoneStep.tsx` (`what`).

### 4. Het blad Krachtblok belooft een nieuw blok dat er niet is (middel)

Herhalen: stand kracht, Forge, tik op Krachtblok. Ook zonder concept en zonder Akkoord.

Verwacht: alleen een zin over een nieuw blok als er een nieuw blok is gekozen.

Gezien: het blad zegt "Deze en volgende week staan nog je oude trainingen. Je nieuwe blok begint over twee weken." met de knop "Nu al laten ingaan". Er is geen nieuw blok; het lopende blok staat er gewoon (2 keer per week). De zin is vast tekst in `CommittedRangeOffer.tsx:47` en verschijnt zodra er verschillen zijn in het bevestigde bereik. Dat de stand zelf zo'n verschil heeft, kan een eigenaardigheid van de nagemaakte stand zijn [Gok]; de vaste tekst is hoe dan ook niet gekoppeld aan een gekozen nieuw blok [Waarschijnlijk]. In Klaar na een Akkoord is dezelfde knop wel op zijn plaats.

Bestand: `src/components/krachtblok/CommittedRangeOffer.tsx:47`.

### 5. Maar drie tijden: 45, 60 en 75 minuten (laag)

Herhalen: `#/forge/krachtblok/tijd`.

Verwacht (opdracht): tijden van 30 tot 120 om te testen.

Gezien: alleen 45, 60 en 75 [Zeker]. De instelling "Hoogstens per krachttraining" kent ook 90 (`src/engine/forgeTimeCap.ts:7`). Wie 90 of 30 minuten heeft, kan dat in de wizard niet kiezen. Of dat bewust is, weet ik niet. Daardoor heb ik 30, 90 en 120 niet kunnen testen. Ook kiest de stap bij binnenkomst 75 (de lengte van het blok van nu) terwijl `ADVICE_MINUTES` 60 is en de stap niet zegt welke het advies is.

Bestand: `src/engine/krachtblokDraft.ts:25` (`DRAFT_MINUTES`), `krachtblokWizard.ts:75`.

### 6. "11 van 10" en een volle balk bij "te weinig" (laag)

Herhalen: stap 5, blok Spiermassa 3 keer.

Gezien: "Rug 11 van 10", "Bil 6,5 van 4", "Kuit 4 van 3". Het getal na "van" is wat gevraagd werd, maar leest als een maximum dat overschreden is. Bij Armen staat "3 van 3" met een volle balk en de tekst "te weinig". De balk zegt dus klaar en de tekst zegt tekort [Waarschijnlijk]. Uitleg ontbreekt in de zin eronder.

Bestand: `src/components/krachtblok/OverviewStep.tsx` (regel met `van ${l.asked}` en `Meter`).

### 7. Oefeningnamen in het Engels in een Nederlands overzicht (laag)

Stap 5, Je week: "Barbell Bench Press, Bent-Over Underhand Grip Barbell Row, Pin-Loaded Leg Press". Dit is de bibliotheek van de hele app, dus waarschijnlijk bewust [Gok]. Ik meld het omdat de eigenaar Engels in Nederlandse tekst als fout ziet.

Bestand: `src/components/krachtblok/OverviewStep.tsx` (sub van `SheetRow`).

### 8. Bij Aanpassen komen dubbele namen in de bibliotheek (laag)

Herhalen: Nieuw blok met 4 keer, Akkoord. Daarna in de wizard 3 keer, Dit blok aanpassen, Akkoord.

Gezien: in sessionTemplates staan nu zeven gemaakte trainingen: `Upper A`, `Lower A`, `Lower B`, `Upper B` (versie 1) en `Upper A`, `Upper B`, `Lower A` (versie 2), dus drie namen dubbel. De oude sessies staan als overgeslagen, de planning zelf is niet dubbel [Zeker]. Of de dubbele namen ergens in een lijst voor de gebruiker verschijnen (bijvoorbeeld een training toevoegen of vervangen) heb ik niet gecontroleerd [Gok].

Bestand: `src/engine/krachtblokDraft.ts` (`draftTemplates`, `nextRevision`).

### 9. Nadruk: een tik die niets doet zonder uitleg bij de knop (laag)

Herhalen: stap 4 met 2 keer, zet Rug op Meer, tik daarna Benen op Meer.

Gezien: de tik doet niets. De reden staat op de pagina ("Geen plek meer. Zet een groep op Onderhouden of train een keer vaker.", met "Naar 3 keer per week") maar staat als een regel onder de groep, niet bij de knop zelf. Rug 13 van 15 "meer past niet": de keuze Meer geeft dan 13 sets terwijl 15 gevraagd waren, zonder zin die zegt waarom. Niet stuk, wel traag te begrijpen [Gok].

Bestand: `src/components/krachtblok/FocusStep.tsx`.

## Wat ik niet kon testen

- Een voorbij blok: de kit-stand `afsluiten` toonde in de wizard dezelfde stand als `kracht` (geen "voorbij"); ik heb geen eigen stand gemaakt. Hierdoor is de route "Nieuw blok" na een voorbij blok niet gezien.
- Tijden 30, 90 en 120 (zie 5) en een eigen stand met 4 en 5 keer plus een eigen training houden.
- Een trage of mislukte opslag bij Akkoord (de tijdsgrens van 15 seconden en het terugzetten); alleen de normale route is gespeeld.
- Het scherm "Je Krachtblok staat" met de knop "Nu al laten ingaan" is niet doorgetikt na Akkoord.
- De stand `concept` opent bij het laden al een blad en blokkeerde mijn script; die is niet gebruikt.
- Dit rapport staat niet in `docs/kennisindex/bronnen.json`; dat heb ik niet bijgewerkt omdat ik geen bouwer ben (`npm run kennisindex:vergelijk` zal dit document dus melden).

## Werkwijze

- Tijd kostte: de Playwright-selectoren. De keuzerijen in de wizard zijn `role=radio`, het aantal keer en de tijd zijn knoppen met `aria-pressed`. De database heet `ascend-db` en is pas uit te lezen nadat de app geladen is (op `about:blank` weigert IndexedDB).
- Werkte goed: de kit (`open`, `audit`) en direct naar `#/forge/krachtblok/<stap>` gaan; het concept blijft in sessionStorage staan, dus je kunt keuzes zetten en op elke stap lezen.
- Tip voor de volgende tester: lees na elke Akkoord ook de opslag (strengthProgramStrategies, sessionTemplates, plannedSessions) met een kleine `page.evaluate`; alleen de tekst op het scherm toont geen dubbele blokken.
