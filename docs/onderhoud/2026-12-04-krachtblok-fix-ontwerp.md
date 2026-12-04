# Krachtblok: wat er misgaat en de fix (bouwopdracht)

Cartographer, 4 december 2026. Aanleiding: de eigenaar over het blad Krachtblok (live sinds I-309): "Dit is niet logisch en werkt voor geen meter." Dit is een bouwopdracht voor een Sherpa. Niets hiervan staat al in de repo.

Gelezen: `CLAUDE.md`, `docs/werkbriefjes/forge.md`, besluit `2026-12-03-krachtblok-een-plek.md`, het bouwverslag van 3 december, de twee screenshots, de code hieronder en de back-up van de eigenaar (alleen gelezen, niets geciteerd). Ik kon geen code draaien: de naspeling is met de hand gedaan, door de opgeslagen waarden naast de code te leggen. Wat ik daarmee niet kon bewijzen staat erbij als waarschijnlijk of gok.

## 1. Diagnose per punt

Zekerheid: zeker (staat in de code en klopt met de back-up of het screenshot), waarschijnlijk (volgt uit de code, niet gedraaid), gok.

**D1. "Week 1 van 8" terwijl de eigenaar in week 6 van 18 zit. Zeker (code), waarschijnlijk (dat het zo gelopen is).**
- Ziet: "3 keer per week, week 1 van 8".
- Verwacht: zijn week in de opbouw (week 6 van 18), of in elk geval geen teller die opnieuw begon.
- Code: de teller is de week van het krachtblok, niet van het programma (`src/engine/strengthBlock.ts:83-84`, lengte uit `blockWeeks`, regel 53-61). Het programma (fase Opbouw, 18 weken) is een andere klok en komt in dit blad niet voor.
- Waarom week 1: in de back-up van vannacht is het blok begonnen op 26 september en geëindigd op 21 november, status nog actief. Het blad zei toen dus in amber "blok voorbij sinds 21 november". Op een voorbij blok staat Akkoord in de stap Dagen altijd aan (`same` is onwaar zodra `view.overSince` bestaat, `KrachtblokSheet.tsx:169`), en `blockWithDays` maakt dan een nieuw blok met begin vandaag en 8 weken (`strengthBlock.ts:135-148`). Het oude blok gaat op `completed` (`src/state/strengthAndReplan.ts:158-161`). Het screenshot past precies op die uitkomst: week 1 van 8, en de trainingen in de volgorde van de lijst (Benen A eerst) in plaats van de opgeslagen volgorde (Bovenlichaam A eerst).
- De fout: nergens stond dat Akkoord een nieuw blok start. De eigenaar wilde zijn dagen bekijken en heeft ongemerkt de teller teruggezet.
- Bijvangst: het nieuwe blok neemt `musclePriorities` niet mee (stond op het oude blok). Stap 5 van I-309 wil die eenmalig als focusvoorstel aanbieden; die moet dan het laatste afgesloten blok lezen.

**D2. Akkoord staat dof. Zeker.**
- Ziet: Liever niet en een doffe Akkoord, zonder reden.
- Verwacht: een knop die iets doet, of geen knop.
- Code: `disabled={ids.length === 0 || same}` (`KrachtblokSheet.tsx:223`). Na D1 is het blok niet meer voorbij en is de keuze gelijk aan wat er staat, dus `same` is waar. Er is niets om akkoord op te geven, maar het scherm ziet eruit als een vraag.
- Tweede fout in dezelfde regel: `same` vergelijkt de volgorde (`ids.join()`), en `toggle` zet de keuze in de volgorde van de lijst (`:155-158`). Een training uit en weer aan zetten geeft dus een "wijziging" en een actieve Akkoord terwijl er niets veranderde.

**D3. "Die weken kloppen al met je krachtblok." Zeker.**
- Ziet: een zin over "die weken" zonder dat er weken genoemd zijn.
- Verwacht: wat er verandert als hij iets kiest, of niets.
- Code: het is de vaste tekst van een voorstel zonder wijzigingen (`src/engine/strengthScheduling.ts:157`). Het blad toont `plan.consequences` altijd, ook als je niets koos (`KrachtblokSheet.tsx:216-221`). "Die weken" zijn de weken vanaf over twee weken (14 december en verder). De zin is geschreven voor de motor, niet voor iemand die net een blad opent. In de back-up hebben alle weken vanaf 14 december al precies de drie trainingen, dus de zin is waar, maar zegt de eigenaar niets.

**D4. De stap heet Dagen, maar je kiest geen dagen. Zeker.**
- Ziet: "Keer per week" met plus en min, en een lijst trainingen met vinkjes.
- Verwacht: bij "Dagen" de dagen van de week. Die kies je hier niet; de planner zet de trainingen op een dag.
- Code: twee losse knoppen voor één ding. De planner neemt de eerste N trainingen uit de lijst (`strengthScheduling.ts:50-52`). Staat de teller op 2 met drie vinkjes, dan valt de laatste in lijstvolgorde stil weg (hier Bovenlichaam B). Staat hij op 5, 6 of 7 (`MAX_PER_WEEK = 7`, er zijn vier trainingen), dan zegt de feitregel "7 keer per week" en plant de app er hoogstens vier. De teller kan dus liegen in beide richtingen.

**D5. Wat Akkoord doet en of het de planning raakt. Zeker (code), zeker voor de back-up.**
- `activateStrengthProgram` (`src/state/strengthAndReplan.ts:129-176`) slaat het blok op en past het voorstel meteen toe op alle weken vanaf over twee weken (`computeStrengthPlacementPlan`, `strengthScheduling.ts:169-201`). In de back-up loopt de planning door tot in de zomer van 2027, dus een andere keuze raakt ruim dertig weken. Deze en volgende week blijven staan; die komen pas na "Nu al toepassen" met een eigen Akkoord (`Applied`, `KrachtblokSheet.tsx:289-346`). Het is dus geen stille wijziging: er is een Akkoord.
- Maar het voorstel is niet te lezen: het blad toont de lange motorzin en dan hoogstens drie regels en "En 87 meer." (`MAX_LINES = 3`, `:32, :52-61`). Je geeft akkoord op tientallen wijzigingen waarvan je er drie ziet, met redenen als "hoort niet meer bij je krachtblok (boven en onder)".
- Daarna: "Je krachtblok staat. Het begint vanaf 14 december." Bij een nieuw blok klopt dat niet met "week 1 van 8" (het blok begon vandaag), en bij een lopend blok begint er niets, er verandert iets.
- Valse melding: weigert `activateStrengthProgram` het voorstel (`:147-152`), dan keert hij stil terug en zegt het blad toch "Je krachtblok staat." Kans klein, gevolg groot. Zeker in de code, gok of het ooit gebeurt.
- Er komt geen kaart "Weekplanning bijgewerkt" met Ongedaan maken, zoals bij andere voorstellen (`setRecentChange` ontbreekt hier). Gemeld, zie paragraaf 6.

**D6. De uitleg bij Slim of vast is stroef. Zeker.**
- Ziet: "Het advies. Eerst gaan sets bijwerk en extra weg, de kern blijft".
- Verwacht: wat deze schakelaar doet.
- Code: het blad plakt de `note` van de keuze uit Instellingen onder de knoppen (`KrachtblokSheet.tsx:120`, tekst in `src/engine/settingsDefs/forge.ts:121-122`). In Instellingen staat daar de vraag boven ("Hoe Forge een training korter maakt als je tijd op is."). Hier ontbreekt die vraag, dus "eerst gaan sets weg" heeft geen onderwerp: weg waaruit, en wanneer? "Het advies." leest als een advies van nu, er staat geen punt aan het eind, en "sets bijwerk en extra" is geen Nederlands.

**D7. Doel, Focus en Slim of vast staan door elkaar, en twee ervan doen nu niets. Zeker (code), waarschijnlijk (voor de eigenaar).**
- Doel wordt alleen gelezen als Slim aan staat: `slimBudgetFor` geeft bij Vast meteen niets terug (`src/engine/forgeSlim.ts:113`), en `strengthAim` wordt alleen daar gebruikt (`:122`). Met Vast is Doel een knop zonder gevolg. De eigenaar heeft na de back-up Kracht gekozen; er veranderde niets.
- Focus idem voor Forge: `focusOn` wordt alleen in `slimBudgetFor` gelezen (`forgeSlim.ts:93-98, :122`). Met Vast vraagt het blad Akkoord op "Focus rug, 8 weken" en verandert er in een training niets. (`weekFromRules.ts` leest ook een focus; de bouwer kijkt of dat pad bij Vast iets zichtbaars doet, zie E7.)
- Slim of vast zelf doet alleen iets als er een tijdsgrens is: het advies is 0, Tonen, niet inkorten (`src/engine/forgeTimeCap.ts:37, :51-53`). In de back-up is geen grens gekozen. Waarschijnlijk doet dus ook deze schakelaar voor de eigenaar niets, tenzij de tijd per training uit Planning een grens geeft (`capForTemplate`, `:59`).
- De volgorde verbergt de afhankelijkheid: Focus staat boven bij Dagen, Doel in het midden, Slim of vast onderaan, terwijl Doel en Focus onder Slim horen.

**D8. Dode of misleidende knoppen, op een rij.**
- Akkoord dof zonder reden (D2).
- Plus en min tot 7 keer per week (D4).
- Doel bij Vast (D7). Focus bij Vast (D7). Slim of vast zonder tijdsgrens (D7).
- "Nu al toepassen" en "Begrepen" naast elkaar als twee gelijke tekstknoppen; welke de gewone weg is, zie je niet.

**D9. Risico in het voorstel zelf, niet in deze opdracht. Zeker (code), gok (of het voorkomt).**
- De familie voor het krachtblok is elk sjabloon met type kracht (`strengthScheduling.ts:86`), dus ook Eigen gewicht. Staat er in een week vanaf over twee weken een training Eigen gewicht (een periode zonder sportschool), dan stelt het voorstel voor die weg te halen. De nieuwe samenvatting (E4) laat dat tenminste zien. De regel zelf wijzigen hoort bij de planner en dus niet hier.

## 2. De fix in het kort

Eén gedachte: het blad vraagt alleen Akkoord als er iets verandert, zegt dan in gewone woorden wat, en toont geen knop die niets doet.

1. De stap heet Trainingen. De teller verdwijnt: het aantal per week is het aantal vinkjes.
2. Zonder wijziging is er geen Akkoord, geen Liever niet en geen gevolgzin, alleen Terug.
3. Met een wijziging: één regel wat er verandert, één regel waar, de eerste week als voorbeeld, dan Liever niet en Akkoord.
4. Een nieuw blok is een zichtbare keuze: het staat erbij voordat je Akkoord geeft.
5. De feitregel noemt het einde van het blok, geen tweede weekteller (na akkoord van de eigenaar, zie Vragen).
6. Slim of vast krijgt zijn vraag erboven. Doel en Focus staan eronder en alleen als ze iets doen.

## 3. Schermen, van boven naar beneden

Alles in `ForgeSheet` (heeft al `useSheetClose`, `ref={sheetRef}` en `SheetGrip`), titel Krachtblok. Onderdelen: `SheetRows`, `SheetRow`, `Segmented`, `Eyebrow`, `PrimaryButton`, `TextButton`. Geen nieuwe kleur, geen nieuw onderdeel. De enige gevulde knop is Akkoord. Tikdoelen minstens 44 px, niets onder 12 px, knoppen in zinsletters.

### 3.1 Hoofdblad

1. Feitregel, `font-display text-xl`, inkt. Voorbij: amber (bestaat al).
   - Lopend: "3 keer per week, blok tot 29 januari 2027" (jaar alleen als het een ander jaar is, zoals `dayMonth` al doet). Met focus: "3 keer per week, focus rug, blok tot 29 januari 2027".
   - Voorbij: "3 keer per week, blok voorbij sinds 21 november" (ongewijzigd).
   - Zonder blok: `NO_BLOCK_LINE` (ongewijzigd). Kracht uit: "Kracht staat uit in je planning" (ongewijzigd).
2. `SheetRows` met één rij:
   - Lopend blok: titel "Trainingen", sub "Benen A (zwaar), Bovenlichaam A, Bovenlichaam B".
   - Voorbij of geen blok: titel "Nieuw blok", sub "Kies je trainingen, 8 weken".
3. Kopje (`Eyebrow`) "Als je training te lang is", daaronder `Segmented` Vast, Slim (ongewijzigd, geldt meteen), daaronder één dim regel:
   - Geen tijdsgrens actief: "Je hebt geen tijdsgrens. Forge kort nu niets in."
   - Vast: "Eerst gaan sets van bijwerk en extra weg. De kern blijft."
   - Slim: "Eerst gaan sets weg bij spieren die deze week al genoeg kregen."
4. Alleen bij Slim: `SheetRows` met twee rijen.
   - "Doel", sub de gekozen waarde ("Uiterlijk", "Kracht", "Lopen en bergen"). Opent de stap Doel (3.4).
   - "Focus", sub "Geen" of "Rug, week 2 van 8". Opent de bestaande stap Focus. Alleen bij een lopend blok (bestaande regel).
5. Bij Vast, in plaats van punt 4: één dim regel "Doel en focus tellen alleen bij Slim." Staat er nog een focus opgeslagen, dan staat de rij Focus er wel, zodat je hem weg kunt halen.
6. `TextButton` "Week per spier" (ongewijzigd).

Weg van het hoofdblad: de kopjes Doel en Slim of vast als twee losse blokken met elk een eigen rij knoppen, en de uitleg zonder vraag.

### 3.2 Stap Trainingen (was Dagen)

1. `Eyebrow` "Trainingen".
2. Eén regel inkt, `tabular-nums`: "3 keer per week". Telt de vinkjes en verandert mee.
3. De lijst met trainingen (de bestaande knoppen met `aria-pressed`, 44 px). Bij openen staan aan: de trainingen die de planner nu echt gebruikt, dus de eerste `sessionsPerWeek` uit de opgeslagen lijst. Bij een nieuw blok zonder vorig blok: niets aan.
4. Eén dim regel: "Op welke dag bepaalt je planning. Schuiven doe je in Week."
5. Daaronder één van vier standen:
   - Niets veranderd, lopend blok: alleen `TextButton` "Terug". Geen gevolg, geen Akkoord.
   - Geen vinkje: dim "Kies minstens één training." en `TextButton` "Terug".
   - Veranderd: het gevolg (3.3), dan Liever niet links en Akkoord rechts.
   - Nieuw blok (voorbij of geen blok), met minstens één vinkje: eerst inkt "Dit start een nieuw blok van 8 weken, tot 29 januari 2027.", dan het gevolg (3.3), dan Liever niet en Akkoord. Ook als de trainingen gelijk zijn aan die van het oude blok.
6. Fout bij opslaan: de bestaande amber regel (`saveFailed`), het blad blijft op deze stap. Tijdens opslaan staat op Akkoord "Bezig…" (bestaand) en is Liever niet uit.

Weg: de teller Keer per week, de doffe Akkoord, de zin "Die weken kloppen al met je krachtblok."

### 3.3 Het gevolg (tekst uit de motor, niet uit het blad)

Hoogstens vijf regels, in deze volgorde. Regels zonder inhoud vallen weg.

1. Inkt, wat er verandert in de keuze: "Vanaf ma 14 december: Benen B erbij." of "Vanaf ma 14 december: Bovenlichaam B weg." of beide: "Vanaf ma 14 december: Benen B erbij, Bovenlichaam B weg." Bij een nieuw blok met dezelfde trainingen vervalt deze regel.
2. Dim, waar: "31 weken veranderen. Deze en volgende week blijven staan." Bij één week "1 week verandert." Verandert er niets in de planning: "Je planning klopt hier al mee."
3. Dim, de eerste week die verandert, hoogstens drie regels, met de naam van de training in plaats van de reden van de motor: "Erbij: do 17 dec, Benen B", "Weg: vr 18 dec, Bovenlichaam B", "vr 18 dec naar za 19 dec: Bovenlichaam B".
4. Amber, alleen als het in sommige weken niet past: "In 2 weken past niet alles. Die weken krijgen minder krachttrainingen."

Getallen hebben zo hun uitleg in dezelfde regel (wat er telt en vanaf wanneer).

### 3.4 Stap Doel (nieuw, klein)

1. `Eyebrow` "Doel".
2. Dim: "Bepaalt bij Slim hoeveel sets elke spier per week krijgt."
3. `SheetRows` met de drie keuzes uit `CHOICES.krachtDoel` (label en de `note` als sub, het woord "Het advies." blijft daar staan zoals in Instellingen), de gekozen met sub-voorvoegsel "Nu". Een tik slaat op en gaat terug naar het hoofdblad (het is een instelling, geen voorstel).
4. `TextButton` "Terug".

### 3.5 Stap Focus en Focus bevestigen

Ongewijzigd, op één ding na: de regel in `FocusAsk` voor Geen focus wordt "Zonder focus krijgt elke spier weer zijn gewone aantal sets."

### 3.6 Stap Opgeslagen (was "Je krachtblok staat")

1. `font-display text-xl`: "Opgeslagen."
2. Dim, één regel:
   - Lopend blok gewijzigd: "Geldt vanaf ma 14 december."
   - Nieuw blok: "Je nieuwe blok loopt tot 29 januari 2027."
   - Na toepassen op deze en volgende week: "Deze en volgende week zijn aangepast."
3. Alleen als deze en volgende week nog afwijken: `TextButton` (inkt) "Ook deze en volgende week". Past het daar niet: de amber regel van het voorstel (bestaand gedrag, `blocked`).
4. `TextButton` "Begrepen", sluit het blad.

Tik op "Ook deze en volgende week": `Eyebrow` "Deze en volgende week", alle wijzigingen als regels (zelfde vorm als 3.3 punt 3, hier zonder afkappen tot zes regels, daarna "En 2 meer."), dim "Wat je al deed blijft staan.", Liever niet en Akkoord. Liever niet gaat terug naar Opgeslagen.

Meldt `activateStrengthProgram` dat er niets is opgeslagen: geen stap Opgeslagen, maar de amber regel "Dat lukte niet. Er is niets veranderd. Probeer het zo nog eens." op de stap Trainingen.

### 3.7 Lege, laad- en foutstand

- Leeg (geen krachttrainingen): de bestaande regel "Je hebt nog geen krachttrainingen om uit te kiezen." en Terug.
- Laden: het blad rekent alles uit wat al in het geheugen staat, er is geen laadstand. Opslaan heeft de bestaande grens van 15 seconden met een zichtbare uitkomst.
- Fout: zie 3.2 punt 6 en 3.6.
- Kracht uit: hoofdblad met de regel "Kracht staat uit in je planning", geen rij Trainingen, de rest zoals 3.1 punt 3 tot 6.

## 4. Eisen, controleerbaar

**E1. Feitregel met einddatum (alleen na akkoord eigenaar, zie Vragen).** `strengthBlockView` geeft bij een lopend blok met einde "blok tot <dag maand>" in plaats van "week n van m"; bij een open blok zonder einde valt het deel weg. `week` en `weeks` blijven als velden bestaan. De rij op Ascend, op Forge, in Instellingen en het blad tonen dezelfde regel (de invariant van de kaart blijft groen). Zonder akkoord: sla E1 over, de rest staat los.

**E2. Aantal is het aantal vinkjes.** `Stepper` en `MAX_PER_WEEK` verdwijnen uit het blad. `blockWithDays` krijgt geen los `perWeek` meer van het blad: `sessionsPerWeek === sessionTemplateIds.length` voor elk blok dat dit blad opslaat. De beginkeuze is `sessionTemplateIds.slice(0, sessionsPerWeek)`.

**E3. Gelijk is gelijk, ongeacht volgorde.** Een nieuwe pure functie in `strengthBlock.ts`, bijvoorbeeld `daysChange(current, over, pickedIds)`, geeft `{ changed, newBlock, added, removed }`. `changed` vergelijkt als verzameling. Bij een lopend blok met ongewijzigde keuze houdt de opgeslagen lijst zijn volgorde; nieuwe trainingen komen achteraan in lijstvolgorde. Het blad leest alleen dit resultaat.

**E4. Het gevolg komt uit de motor.** Een pure functie (in `strengthBlock.ts` of een nieuw `src/engine/strengthBlockChange.ts`, niet in `strengthTraining.ts` en zonder importkring, zie het werkbriefje) maakt uit het voorstel, de sjablonen en de keuze de regels van 3.3: de koptekst, het aantal weken dat verandert (unieke weken in `changes`), de regels van de eerste week, en het aantal weken waar het niet past. Dat laatste telt hij zelf: pas de wijzigingen toe op een kopie met `applyPlanChangeItems` en tel de weken waar minder niet-overgeslagen krachttrainingen uit de keuze staan dan gekozen. `strengthScheduling.ts` wordt niet gewijzigd en het blad toont `plan.consequences` en `c.reason` niet meer.

**E5. Geen dode Akkoord.** In het blad staat Akkoord alleen als een tik iets opslaat. `disabled` blijft alleen voor Bezig.

**E6. Nieuw blok is zichtbaar.** Bij `newBlock` staat de regel "Dit start een nieuw blok van 8 weken, tot …" boven de knoppen, en de rij op het hoofdblad heet Nieuw blok. Een lopend blok krijgt via dit blad nooit een nieuw id, begin of einde.

**E7. Doel en Focus alleen waar ze iets doen.** De bouwer controleert eerst met een zoekopdracht of `strengthAim` en `forgePlan[..].focus` bij Vast ergens een zichtbaar gevolg hebben (verwacht: nee, `forgeSlim.ts:113`; kijk naar `weekFromRules.ts` en `muscleWeek.ts`). Zo nee: bouw 3.1 punt 4 en 5. Zo ja voor één van de twee: die rij blijft altijd staan en de regel bij Vast noemt alleen de andere. Meld de uitkomst in het verslag.

**E8. Slim of vast zegt eerlijk of het iets doet.** `StrengthBlockView` krijgt een veld `capActive` (waar als voor minstens één krachttraining van het blok `capForTemplate` groter dan 0 geeft). De drie teksten van 3.1 punt 3 staan als constanten in de motor, niet in het blad. De `note`-teksten in `settingsDefs/forge.ts` blijven ongewijzigd (zoekwoorden en `instellingen-foto.json` bewegen niet).

**E9. Opslaan meldt de waarheid.** `activateStrengthProgram` geeft `Promise<boolean>` terug: onwaar als hij weigert, waar na opslaan. `appDataTypes.ts` mee, de aanroep in `AppDataProvider.tsx:443` mag het resultaat negeren. Het blad gaat alleen bij waar naar Opgeslagen.

**E10. Teksten.** Precies de teksten uit paragraaf 3. Geen gedachtestreepjes, je en jij, geen woord krachtprogramma, schema, strategie, split, indeling of prioriteit. De uitleg `forge-slim` in `settingsDefs/uitleg/forge.ts` krijgt bij Vast "het advies: eerst gaan sets van bijwerk en extra weg, de kern blijft." (alleen "van" erbij en de staart "Zoals altijd." weg); verder blijft dat bestand staan.

**E11. Werkbriefje en index.** `docs/werkbriefjes/forge.md`: de zin "alleen dagen en focus gaan via Akkoord" wordt "alleen trainingen en focus", en erbij: het aantal per week is het aantal trainingen, en het gevolg in het blad komt uit de nieuwe functie. Een nieuw besluit als E1 doorgaat (het haalt het voorbeeld van de feitregel in `2026-12-03-krachtblok-een-plek.md` deels in), met een regel in `docs/kennisindex/bronnen.json`.

## 5. Randgevallen, elk met een test

Motor (`src/engine/strengthBlock.test.ts`, uit te breiden):
1. Lopend blok, zelfde trainingen in andere volgorde: `changed` onwaar, opgeslagen volgorde blijft.
2. Lopend blok, één training erbij: `added` heeft die ene, id, begin en einde van het blok gelijk, `sessionsPerWeek` één hoger.
3. Voorbij blok, zelfde trainingen: `newBlock` waar, `changed` waar, nieuw id, begin vandaag, einde over 56 dagen.
4. Op de einddag zelf: het blok loopt nog, `newBlock` onwaar (bestaande regel, blijft).
5. Geen blok: `newBlock` waar, beginkeuze leeg.
6. Opgeslagen blok met `sessionsPerWeek` 2 en drie trainingen in de lijst (oude back-up): de beginkeuze is de eerste twee; opslaan zonder wijziging kan niet (geen Akkoord); één erbij geeft `sessionsPerWeek` 3 en drie trainingen.
7. Opgeslagen blok met `sessionsPerWeek` 5 en drie trainingen: beginkeuze drie, feitregel blijft lezen wat is opgeslagen tot de eigenaar zelf iets wijzigt (niets stil rechtzetten).
8. Een training uit het blok bestaat niet meer als sjabloon: hij staat niet in de lijst en telt niet mee in de beginkeuze.
9. Het gevolg: voorstel zonder wijzigingen geeft "Je planning klopt hier al mee."; voorstel met wijzigingen in 31 weken geeft "31 weken veranderen" en hoogstens drie regels van de eerste week; één week geeft enkelvoud; een week waar het niet past geeft de amber regel met het juiste aantal.
10. Het gevolg bevat nooit de woorden van de motor ("hoort niet meer bij", "Krachtblok-herverdeling", "Die weken kloppen").
11. Feitregel (als E1 doorgaat): lopend met einde in een ander jaar noemt het jaar; open blok zonder einde heeft geen deel over het einde; voorbij ongewijzigd.
12. `capActive`: geen grens en geen tijd per training geeft onwaar; een gekozen grens van 60 geeft waar.

Blad (render-test naast de bestaande in `src/components/forge/`, bijvoorbeeld `krachtblok.render.test.ts`):
13. Lopend blok, stap Trainingen geopend, niets aangeraakt: geen knop Akkoord, geen Liever niet, wel Terug, en de tekst "Die weken kloppen" komt niet voor.
14. Eén vinkje erbij: Akkoord en Liever niet staan er, de koptekst noemt de training.
15. Vinkje erbij en weer weg: terug naar stand 13.
16. Voorbij blok: de rij heet Nieuw blok en de stap toont "Dit start een nieuw blok van 8 weken".
17. Vast: geen rij Doel; Slim: rij Doel en rij Focus. Vast met opgeslagen focus: rij Focus staat er.
18. `activateStrengthProgram` geeft onwaar: de stap blijft Trainingen met de amber regel, niet Opgeslagen.
19. Geen `Stepper` in het blad (scan op de import).

Naspelen: zet in een nagemaakte stand het blok van de back-up na (begin 26 september, einde 21 november, drie trainingen, planning tot de zomer met die drie per week) en loop het pad van de eigenaar: openen, Nieuw blok, Akkoord. Verwacht: de regel over het nieuwe blok voor Akkoord, daarna "Je nieuwe blok loopt tot 29 januari 2027", geen wijziging in `plannedSessions`. Geen echte gegevens in de test.

## 6. Bestanden

Wijzigen:
- `src/components/forge/KrachtblokSheet.tsx` (stappen Trainingen, Doel, Opgeslagen; het gevolg lezen in plaats van maken)
- `src/engine/strengthBlock.ts` (`daysChange`, `capActive`, teksten Slim of vast, feitregel bij E1) en eventueel nieuw `src/engine/strengthBlockChange.ts` (het gevolg)
- `src/engine/strengthBlock.test.ts`, nieuwe render-test
- `src/state/strengthAndReplan.ts` en `src/state/appDataTypes.ts` (alleen het teruggeven van waar of onwaar, E9)
- `src/engine/settingsDefs/uitleg/forge.ts` (één regel, E10)
- `docs/werkbriefjes/forge.md`, bij E1 een besluit en `docs/kennisindex/bronnen.json`
- `scripts/app-kaart/` alleen als de kaart de oude feitregel of de stap Dagen letterlijk noemt; elk verschil verklaren

Lezen, niet wijzigen: `KrachtblokEntry.tsx`, `useStrengthBlock.ts`, `strengthScheduling.ts`, `weekReconciliation.ts`, `forgeSlim.ts`, `forgeTimeCap.ts`, `focusAdvice.ts`.

## 7. Wat niet mag bewegen

- `src/storage/planGolden.test.ts`, scenario's A en C.
- De planner: `scheduler.ts`, `weekReconciliation.ts`, `candidatePlacement.ts`, `strengthScheduling.ts` (ook de teksten daar; ze staan in opgeslagen voorstellen). `strengthScheduling.test.ts` blijft ongewijzigd groen, ook de test rond regel 656 die eist dat het blad en `activateStrengthProgram` het voorstel met dezelfde argumenten uitrekenen.
- Historie: geen log, geen `MilestoneProgress`, geen bestaand `PlanChangeProposal` wordt herschreven. Een afgesloten blok blijft staan.
- De opgeslagen vorm: geen nieuw veld in `StrengthProgramStrategy`, `PlanChangeProposal` of de instellingen, dus geen migratie. Oude back-ups blijven importeerbaar.
- `src/engine/settingsDefs/forge.ts` en `src/engine/__snapshots__/instellingen-foto.json`.
- De planning zelf: alles blijft een voorstel met Akkoord. Deze en volgende week alleen via de tweede vraag.
- Geen herontwerp van kleur, letter of indeling buiten dit blad.

Controles voor de bouwer: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`, `npm run kennisindex:vergelijk`, plus `src/components/sheetDrag.scan.test.ts` en `oneMintPerLayer.scan.test.ts`. Poort: UI-wijziging met een aanraking van de staat (E9), dus Warden en Lookout. Screenshots op 360 px breed van: hoofdblad Vast, hoofdblad Slim, Trainingen ongewijzigd, Trainingen met wijziging, Nieuw blok, Opgeslagen.

## 8. Bewust niet

- Geen dagen van de week kiezen in dit blad. Dat is de planner en de tab Week; een tweede plek daarvoor laat ze uit elkaar lopen.
- Geen Ongedaan maken na Akkoord (D5). Het is wenselijk, maar raakt `setRecentChange` en de kaart op Week: eigen punt voor de backlog.
- Niet de regel wijzigen dat Eigen gewicht bij het krachtblok hoort (D9): planner, eigen punt voor de backlog met Warden.
- Niet stap 4 van I-309 (het voorstel Nieuw blok aan het einde, met Liever niet voor vier weken). Deze fix maakt alleen de handmatige weg eerlijk.
- Niet Doel of Focus laten werken bij Vast. Dat is een keuze over wat Forge doet, niet over dit blad.
- Geen link naar de tijdsgrens vanuit het blad; één eerlijke regel is genoeg voor nu.
- `musclePriorities` van het oude blok niet overzetten; stap 5 van I-309 leest het laatste afgesloten blok.

## 9. Samenvatting

Het blad vraagt Akkoord op momenten dat er niets te beslissen is, en zwijgt op het ene moment dat er wel iets groots gebeurt: een voorbij blok wordt met Akkoord stil een nieuw blok, vandaar week 1 van 8. De stap Dagen kiest geen dagen en heeft twee knoppen die elkaar kunnen tegenspreken. Doel, Focus en Slim of vast doen in de stand van de eigenaar waarschijnlijk alle drie niets, en de uitleg mist zijn vraag. De fix: aantal is het aantal vinkjes, Akkoord alleen bij een echte wijziging met een leesbaar gevolg, een nieuw blok staat erbij voor je tikt, en Doel en Focus staan onder Slim.

## 10. Vragen voor de eigenaar

1. De feitregel. Advies: "3 keer per week, blok tot 29 januari" in plaats van "week 1 van 8", zodat er maar één weekteller in de app is (die van je opbouw). Andere keuze: "blokweek 1 van 8". Zonder antwoord: de coördinator beslist met het advies en legt het vast in een besluit; tot dan blijft de regel zoals hij is.
2. Het blok dat gisteren opnieuw begon. Advies: laten staan (het loopt nu tot 29 januari, je planning is niet veranderd). Andere keuze: het oude blok terugzetten als voorbij, dan vraagt de app bij stap 4 om een nieuw blok. Zonder antwoord: laten staan.
3. Doel en Focus bij Vast. Advies: alleen tonen bij Slim, met één regel bij Vast. Andere keuze: altijd tonen met de regel "telt alleen bij Slim" eronder. Zonder antwoord: het advies.
4. Wil je dat Doel meer wordt dan een instelling van Slim (bijvoorbeeld ook herhalingen en zwaarte sturen)? Dat is een nieuw onderwerp met eigen onderzoek. Zonder antwoord: niet nu.
