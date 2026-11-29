# Ontwerp Ascend en Logboek minimaal

Ontwerpvoorstel van Cartographer Week, 29 november 2026. Geen code. Aanleiding: het backlogpunt "Week minimaal, rest". Week en Stand zijn in de nieuwe lijn; Ascend en Logboek nog niet. Wens van de eigenaar: logisch, weinig tekst, vernieuwend. Laten zien boven uitleggen, hoogstens één korte regel per onderdeel, uitleg achter de i.

Gelezen: `CLAUDE.md`, `docs/kennisindex/README.md`, `docs/werkbriefjes/week.md`, `docs/werkbriefjes/doelen.md`, `docs/werkbriefjes/bediening-en-beweging.md`, het besluit `docs/beslissingen/2026-11-12-stand-minimaal.md`, `docs/visie/Ontwerp Stand minimaal.md`, `docs/visie/Ontwerp Week minimaal.md`, hoofdstuk 6 van `docs/visie/Ontwerp trainingsscherm minimaal.md` (de acht regels gelden hier), `docs/onderhoud/2026-11-12-pathfinder-totaalplaatje-ui.md`, de delen over Ascend en Logboek in `docs/visie/Ontwerp en gebruik.md`, de tekstkaarten `docs/app-kaart/ascend.md`, `ascend-zonder-doel.md`, `ascend-algemeen.md` en `logboek.md`, en de code: `src/pages/Ascend.tsx`, `src/components/ascend/GoalCard.tsx`, `src/pages/History.tsx`, het begin van `src/engine/goalReadiness.ts`.

Pathfinder keek vooraf mee op de plek van elk onderdeel; zijn punten zijn verwerkt en staan per onderdeel aangegeven.

Niet gedaan en niet nagelopen: de app heb ik niet gedraaid, dus geen blik op 412 px. `GoalList.tsx`, `GoalSheet.tsx`, `SkillGoalCard.tsx`, `GeneralStrengthCard.tsx`, `LadderAddNotice.tsx`, `YourWeek.tsx`, `MonthCalendar.tsx`, `DaySheet` en `LogDetailSheet.tsx` ken ik alleen van hun gebruik in de pagina. Woordtellingen zijn geteld op de tekstkaart (zie hoofdstuk 4), niet op het scherm.

## 1. Wat elk scherm is

Ascend beantwoordt: waar werk ik naartoe, en hoe ver ben ik? Logboek beantwoordt: wat heb ik gedaan?

Wat er niet in hoort, volgens regel 1 (één thuis):

- Op Ascend: benen, belasting en ritme (Stand), wat je vandaag doet (Vandaag), wanneer wat staat (Week), en de beschrijving van een training (de Briefing).
- In Logboek: oordelen. Logboek telt en toont; hoe je ervoor staat woont op Stand.

## 2. Ascend van boven naar onder

### De lucht

`SkyBand` met de titel "Waar je naartoe werkt" en de + rechts. De zin "1 doel, en dat is over 20 weken" vervalt: de hartkaart zegt de datum. De + is de enige ingang voor Doel toevoegen; de omlijnde knop onder de lijst vervalt. De + houdt 44 bij 44 px en de naam "Doel toevoegen" (Pathfinder).

De seizoensstrook staat er alleen bij twee of meer doelen; bij één doel herhaalt hij de datum van de hartkaart. De instelling Seizoensstrook blijft en blijft gelden.

### Het hart: je hoofddoel

Eén `Card`, de hartkaart van dit scherm. Van boven naar onder:

- Links de ring met het percentage, rechts de naam in Marcellus 20 en één regel "20 mrt · 20 weken". Daaronder de label-pil. De greep voor slepen blijft rechts. Tik op ring of naam opent het doelblad; een pijltje bij de naam laat dat zien. De tekstknop "Meer over dit doel" vervalt.
- De meters als rijen: links het vaste woord gedempt, rechts de waarde, eronder de `Meter`. De volgorde blijft zoals nu. De meter met het meeste te winnen krijgt rechts van zijn woord gedempt "meeste winst"; de zin "Hier is nog het meeste te winnen: snelheid." vervalt.
- De verandering ("+3 in 4 weken") blijft het ene trendfeit, gedempt naast "Klaar voor je doel".
- Onderaan één rij "Sleuteltraining" met "zo 1 nov · Lange duurloop", zonder de duur. Hij opent hetzelfde blad als de dagrij in Week. De beschrijving woont in de Briefing (Pathfinder).

Een wedstrijd met doeltijd. Nu staan tijd en doel twee tot drie keer op de kaart (Pathfinder, 12 november). Nieuw:

- "55:40 en doel 45:00" staat één keer, als waarde in de rij Snelheid. De regel "Verwacht nu 55:40, doel 45:00. Nog 10:40, ongeveer 1:04 per km." vervalt op de kaart en staat in het blad.
- Eén droge regel blijft op de kaart: "Op 20 maart ongeveer 49:51." Dat is het eerlijke signaal dat Pathfinder op het scherm wilde houden. De tweede helft ("45:00 vraagt ongeveer 39 weken, er zijn er 20") staat in het doelblad.
- Geen amber en geen woord als "te ver" of "op koers". Het doel blijft het doel en de doeltijd wordt nooit beoordeeld (werkbriefje Doelen, Nooit). Pathfinder vroeg om zo'n woord; dat doe ik bewust niet.

### Andere doelen

Eén lijstkaart met een rij per doel: kleine ring, naam, wanneer, de greep rechts. Geen uitklap meer; tik opent het doelblad. Slepen blijft de enige plek om de volgorde te wijzigen (Pathfinder).

### Vaardigheid en Algemeen sterk: de trap laten zien

Nu is dit de langste kaart van de app (229 woorden op de tekstkaart met Algemeen sterk). Het vernieuwende stuk: de trap zelf is het beeld.

- Per ladder één rij: links de naam (Push-up), rechts een rij stippen, één per stap tot de doelstap. Gehaald is vol in `--color-progress`, je stap van nu heeft een rand in gewone inkt, de doelstap is open. Geen zin "Stap 4: Push-Up. Toets gehaald. Volgende stap: Decline Push-Up."
- Eronder in 12 px gedempt alleen de naam van de volgende stap ("Decline Push-Up"), of "Staat nog niet in je trainingen".
- Tik op een rij opent een blad met wat nu op de kaart staat: de stappen bij naam, de toets en wat je haalde.
- De stippen hebben een vaste grootte van 8 px met 6 px ertussen; bij meer stappen dan passen toont de rij de laatste vijf voor je stap en alle erna, met "…" vooraan. De rij zelf is het tikdoel.
- Een ladder-voorstel wordt een rij "Voorstel" met "Assisted Pistol Squat in Benen A" en een pijltje. Hij opent het blad met Liever niet en Akkoord, zoals de rij Voorstel in Week. De rij staat er zolang het voorstel open is, als eerste rij van de kaart (Pathfinder). Ongedaan maken na Akkoord blijft een melding onder de kaart, zoals nu.
- Weghalen gaat naar het blad.

### De lijst onderaan

Eén lijstkaart met Tochten, Krachtblok en Wandeling plannen. Elke rij één woord, rechts het pijltje. De uitlegregels ("Een tocht erbij? Er komen vrije dagen omheen.") vervallen op de rij en staan bovenaan het blad dat hij opent. Krachtblok houdt zijn korte waarde uit `strengthBlockRowLine` als die er is, want dat is een feit.

Eerdere doelen blijft een eigen rij in een eigen kaart, als laatste: het is een archief, geen bouwsteen (Pathfinder).

### Zonder doel

- De lucht: de titel, en onder de titel niets. "Geen doel, wel een richting: fit blijven." vervalt, want de rij Richting zegt het.
- Het hart is Je week (de ring), ongewijzigd. Hij opent het blad Je week tot nu.
- De golfterugblik blijft een beslissingskaart onder de lucht, zoals nu.
- Je richting wordt de eerste rij van de lijst onderaan: "Richting" met "Fit blijven". Hij opent het blad Richting, met bovenaan de zin "Een vaste week die je kunt volhouden." en de keuze. Richting wijzigen verdwijnt dus niet (Pathfinder). Doel toevoegen staat alleen in de lucht.

### Standen

- Leeg, een nieuwe installatie: zoals nu, de kaart "Nog niets gepland" met Nieuw beginnen als de ene mint knop en de chips. Hier geen + in de lucht.
- Laden: alles komt van het toestel. Een voorstel dat rekent zegt "Even rekenen…" binnen de bestaande tijdsgrens.
- Fout: opslaan van een doel, een label of een ladder houdt zijn bestaande melding.

## 3. Logboek van boven naar onder

### De lucht

De maand en de pijltjes zoals nu. Daaronder twee getallen in de lichte kaart: "7:32 uur getraind" en "10 trainingen". Onder elk getal één gedempte pil: "5:32 meer" en "8 meer". Pathfinder: "8 meer" staat onder Trainingen en leest dus als een aantal; schrijf nooit "+8". De regel "dan 1 tot 30 september" vervalt en staat achter de i van de kaart: "Vergeleken met dezelfde dagen van september."

Lege maanden houden hun ene zin, zoals nu.

### Het hart: de kalender

`MonthCalendar` blijft het hart, ongewijzigd in beeld. Vernieuwend is de tik, één tik minder:

- Een dag met één training opent meteen het logblad. Wat speelde er staat daar al.
- Een dag met meer dan één training, of met geen, opent het dagblad zoals nu. Een lege dag opent het blad omdat je daar Wat speelde er voor die dag vastlegt; dat is geen lege tik.
- De regel "Gedaan: een stip in de kleur van je sport" vervalt onder de kalender en staat achter de i. De stip spreekt na één keer voor zich.

Vegen opzij voor de vorige maand doe ik niet. Er is geen regel voor gebaren opzij in `docs/werkbriefjes/bediening-en-beweging.md`, en het botst met terugvegen op de telefoon en met het slepen van bladen. De pijltjes volstaan (Pathfinder).

### Per sport

Blijft één lijstkaart onder de kalender: "Lopen, 8 keer, 51 km". Dit totaal per maand staat nergens anders (Pathfinder). De zin "Samen 420 meter omhoog en 380 meter omlaag." blijft als laatste regel, want het is een feit en geen uitleg.

### De trainingen per week

Nu is elke training een eigen omlijnd vak: zes kaartstijlen in één lijst. Nieuw, volgens regel 3:

- Per week één lijstkaart met rijen, gescheiden door haarlijnen. Een rij: links dag en maand onder elkaar, dan de naam met het hart-teken als dat er is, eronder de ene regel ("Hardlopen · 56 min · 8,6 km"), rechts het pijltje. Minstens 52 px hoog, zoals nu.
- De streep in de kleur van de sport blijft links in de rij; het is de enige kleur en hij betekent de soort.
- Een weging is een rij in dezelfde kaart, gedempt, zonder pijltje.
- Boven de kaart de weekkop als gedempte tekst met pijltje, geen `Eyebrow`: "Week van 26 oktober". Tik opent Je week tot nu. De tweedeling in de knoptekst blijft: een lopende week zegt "Je week tot nu", een voorbije "Je week" (Pathfinder).

## 4. Woordtelling per scherm

Geteld op de tekstkaart: alle woorden van de pagina behalve regels met `aria:`, `[label:`, `[link:`, kopregels en scheidingsregels; een getal of datum telt als woord. Nu, met de telling van 29 november: Ascend 137, Ascend zonder doel 82, Ascend met Algemeen sterk 229, Logboek 162 (waarvan 31 dagnummers en de lijst van trainingen).

Doel:

- Ascend met een wedstrijddoel: hoogstens 70 voor de hele pagina, hoogstens 45 boven de vouw op 412 px.
- Ascend zonder doel: hoogstens 45.
- Ascend met Algemeen sterk: hoogstens 110.
- Logboek: hoogstens 25 woorden boven de lijst van trainingen, de 31 dagnummers niet meegeteld. De lijst zelf telt per rij hoogstens 10 woorden.

De bouwer legt de telling vast als invariant naast `npm run kaart:vergelijk`, zodat een nieuwe zin zichtbaar wordt.

## 5. Voor de bouwer

Sporen, elk alleen weergave en met een eigen einde. Ascend en Logboek zijn los van elkaar te bouwen; binnen Ascend raken A2, A3 en A4 dezelfde pagina, dus één bouwer of na elkaar.

A1. Ascend, de lucht en de lijst. Bestanden: `src/pages/Ascend.tsx`. De zin onder de titel weg, de knop Doel toevoegen onder de lijst weg, de seizoensstrook pas bij twee doelen, de lijst Tochten, Krachtblok, Wandeling plannen zonder uitlegregels (de regels naar de kop van hun blad), Eerdere doelen ongewijzigd. Zonder doel: Je richting als eerste rij, `YourDirectionCard` vervalt, het blad Richting krijgt de zin bovenaan. Testen: tekstkaart van ascend, ascend-zonder-doel, ascend-zonder-kracht en ascend-tocht; de + heeft 44 px en een naam. Niet: geen richting of doel stil wijzigen, `useDirectionChange` blijft de enige weg; de instelling Seizoensstrook en Wandeling plannen blijven gelden.

A2. Ascend, de hartkaart. Bestanden: `src/components/ascend/GoalCard.tsx`, `NextStep`, en voor de tekst `src/engine/raceReadiness.ts` of `racePaces.ts`: de bandregel in twee velden (de korte regel voor de kaart, de rest voor het blad), zonder één getal te veranderen. Testen: `npx vitest run src/engine/goal src/engine/raceReadiness src/engine/racePaces src/components/ascend`; op de tekstkaart staat de doeltijd één keer op de kaart; "meeste winst" staat bij dezelfde meter als `readiness.weakest`; een meter zonder gewicht krijgt het nooit. Niet: geen tweede percentage, geen oordeel over de doeltijd, `expectedRaceTime` blijft de enige verwachte tijd, `src/engine/gr5Readiness.test.ts` beweegt niet.

A3. Ascend, andere doelen als rijen. Bestanden: `src/components/ascend/GoalList.tsx`, `GoalCard.tsx`. Testen: slepen met vinger en toetsenbord, de strook en de lijst in dezelfde volgorde, een verplaatsing die een conflict raakt geeft een voorstel. Niet: `moveGoal`, `useVerticalDrag` (gedeeld met Week) en de kenmerken waar slepen op leunt blijven gelijk.

A4. Ascend, de trap. Bestanden: `src/components/ascend/SkillGoalCard.tsx`, `GeneralStrengthCard.tsx`, `LadderAddNotice.tsx`, een nieuw blad per ladder in `src/components/ascend/`. Testen: de stippen voor gehaald, nu en doel uit `skillReadinessFor` en `generalReadinessFor`; een ladder met meer dan tien stappen; de rij Voorstel zolang het voorstel open is, Akkoord en Liever niet in het blad, Ongedaan maken daarna; `src/components/ascend/ladderAdd.scan.test.ts` en `skillGoal.scan.test.ts` groen. Niet: een gehaalde stap blijft gehaald (`SkillStepProgress` nooit herschreven); geen percentage voor een vaardigheid; één voorstel tegelijk.

L1. Logboek, lucht en kalender. Bestanden: `src/pages/History.tsx`, `src/components/MonthCalendar.tsx`. De periode achter de i, de regel onder de kalender achter de i, één training op een dag opent het logblad. Testen: een dag met nul, één en twee trainingen; een dag met alleen een weging; een maand vóór de eerste training; de herstelmaand (`docs/app-kaart/logboek-herstel.md`). Niet: geen vegen opzij; de berekening van de vergelijking blijft gelijk.

L2. Logboek, de lijst per week. Bestanden: `src/pages/History.tsx`. Per week één lijstkaart met rijen, de weekkop gedempt met pijltje en de tweedeling in de tekst. Testen: tekstkaart van logboek en logboek-herstel, een rij met hart-teken, een weging in de week, `data-sheet-from` op elke rij die een blad opent. Niet: het logblad en wat het mag aanpassen veranderen niet; historie blijft append-only, het Logboek leest alleen.

Voor elk spoor: hoogstens één gevulde mint knop, elke amber plek een waarschuwing, hoogstens drie kopjes in beeld, niets onder 12 px, tikdoelen minstens 44 px, en Lookout op 360, 390 en 412 px. `src/storage/planGolden.test.ts` beweegt niet. Er komt geen keuze van de app bij, dus geen nieuwe instelling; geen nieuwe token.

## 6. Later, niet in deze ronde

- Een lijn van "Klaar voor je doel" over de weken in het doelblad, in de stijl van Stand. Vernieuwend, maar `computeGoalReadiness` op een eerdere datum moet eerst hetzelfde betekenen (meters die er toen niet waren, een test erbij). Eerst een vraag voor Scout (Pathfinder).
- Zoeken of filteren op sport in het Logboek (Pathfinder). Nu alleen bladeren per maand.

## Samenvatting

Ascend wordt de lucht met de +, één hartkaart voor je hoofddoel met de doeltijd één keer en één droge regel, de andere doelen als rijen, de trap van een vaardigheid als stippen in plaats van zinnen, en één lijst onderaan. Zonder doel is Je week het hart en Richting een rij. Logboek houdt de kalender als hart, met één tik minder naar een training, de vergelijking als twee gedempte pillen en de trainingen per week in één lijstkaart. Uitleg staat achter de i of in het blad. Geen berekening, instelling of planning beweegt.

## Vragen

1. De seizoensstrook bij één doel: weg (de hartkaart zegt de datum), of laten staan? Advies: weg; de instelling blijft voor wie meer doelen heeft.
2. Een wedstrijddoel dat niet haalbaar lijkt: alleen de droge regel "Op 20 maart ongeveer 49:51", of ook een woord als "achter"? Advies: alleen de droge regel. Het doel blijft het doel en de app beoordeelt de doeltijd niet.
