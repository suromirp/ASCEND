# Forge zonder vast schema

Cartographer Forge, 1 december 2026. Status: voorstel voor I-240 (met I-238 erin), er is niets gebouwd. Het besluitvoorstel staat in `docs/beslissingen/2026-12-01-forge-zonder-vast-schema.md`.

Bronnen: `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` (regels G1 tot G14), de bijlagen `Forge ... 2026-12-01.md`, `docs/onderzoek/Weekindeling en split per doel 2026-12-01.md` (de keuzeboom), `docs/werkbriefjes/forge.md` en `planning.md`, `docs/visie/Ontwerprapport Forge.md`, `docs/visie/Kracht en berg in één plan.md`, de stemgids, en de code zoals twee Scouts die op 1 december nalazen (`src/engine/forgeSlots.ts`, `src/data/defaultProgram.ts`, `src/engine/muscleVolume.ts`, `src/engine/weekShape.ts`, `src/engine/macrofactorProgram.ts`, `src/engine/strengthSettings.ts`).

Zekerheid: wat over de code staat is gelezen, niet gedraaid. Wat over training staat komt uit het onderzoek en draagt het label van daar; bijna elk getal is daar een [Gok] en is hier dus een instelling met het advies als standaard.

## 1. In het kort

1. **Het ongemakkelijke eerst.** Een generator maakt je niet sterker dan een vast schema. Het onderzoek vond geen enkele studie die dat laat zien, en dezelfde oefeningen houden is niet slechter dan wisselen. Wat je wint is praktisch: een week die past bij je doel, je dagen, je sportschool, je benen en je tijd, en een planner die zegt waarom. Het concept belooft dus geen betere training maar een passende, en dat staat ook zo in de app.
2. **Drie lagen, elk met een eigen tempo.** De indeling (welke dagen, welke bewegingen) verandert zelden. Het blok (welke oefening op welke plaats) staat vast voor een aantal weken. De dag (vermoeide benen, pijn, weinig tijd) raakt alleen de training van vandaag. Zo kan Forge zelf plannen zonder dat er ooit iets stil onder je verschuift.
3. **Een dag vraagt bewegingen, geen oefeningen.** Een dagslot bestaat uit patroonslots ("Knie, zwaar", "Trekken, verticaal"). Forge kiest per patroonslot een oefening met vaste regels en bewaart bij elke keuze één zin reden.
4. **Anker en hulp.** Per spiergroep blijft één ankeroefening staan zolang ze vooruitgaat en geen pijn doet. Hulpoefeningen wisselen per blok, alleen als voorstel, en liefst naar een andere lengte of een ander deel van de spier.
5. **De planner laat zijn werk zien.** Bij elke oefening staat waarom deze, bij elke week staat wat je spieren kregen. Geen andere app die het onderzoek las doet dat. Dit is waar ASCEND zich onderscheidt, niet in het kiezen zelf.
6. **Wie niets kiest, merkt niets.** Zonder opgeslagen blok loopt alles zoals nu: dezelfde drie sjablonen, dezelfde inhoud, dezelfde golden. De generator bestaat pas voor je na Akkoord.

## 2. Het idee: indeling, blok en dag

De wens heeft twee helften die elkaar lijken te bijten. "Forge plant zelf wat past" vraagt een planner die beweegt. "Elke inhoudelijke wijziging is een voorstel met Akkoord" en "anker blijft staan" vragen een plan dat stilstaat. De oplossing is niet een compromis maar een scheiding in drie lagen.

**De indeling** is het raamwerk van je krachtweek: hoeveel dagen, welke dagslots, welke patroonslots per dag en hoe zwaar de benen per dag. Ze verandert alleen bij een faseovergang, als je dagen veranderen of als je het vraagt, en altijd als voorstel.

**Het blok** is de bezetting: welke oefening in welk patroonslot staat, met sets en herhalingen. Forge stelt een blok samen, jij geeft Akkoord, en daarna staat het vast voor het blok (advies 8 weken). Binnen een blok rekent Forge niets opnieuw uit. Dezelfde dinsdag is volgende week dezelfde dinsdag. Dat is ook wat progressie nodig heeft.

**De dag** is wat er vandaag anders is: je benen zijn nog vermoeid, je schouder doet pijn, je hebt een halfuur, of de sportschool is een andere. Forge doet een voorstel voor deze ene training. Het blok verandert er niet door. Dit is dezelfde regel die Forge nu al heeft voor Ruilen en Lichter: het raakt alleen het scherm.

Hier wijk ik bewust af van een letterlijke lezing van G3. Daar is het weektekort per spier de eerste sorteersleutel. Reken je dat elke week opnieuw uit op wat je logde, dan schuiven oefeningen elke week, en dat is een stille wijziging van de planning. In dit concept telt G3 op het geplande blok, op het moment dat een blok wordt samengesteld, en verder niet. Een tekort in wat je echt deed leidt hooguit tot een voorstel, nooit tot een andere dinsdag.

## 3. Hoe het voelt

### De eerste keer

Er verandert niets tot je zelf iets opent. In Forge staat boven Je stand één rustige kaart, geen mint:

```
JE KRACHTWEEK
Forge kan je krachtweek nu zelf samenstellen.
Je huidige schema blijft staan tot je Akkoord geeft.

[ Bekijk hoe ]        Niet nu
```

"Niet nu" haalt de kaart weg; hij blijft bereikbaar via Instellingen, Forge, Je krachtweek. "Bekijk hoe" opent drie vragen, elk met het advies voorgevuld en elk één regel:

```
Hoeveel dagen kracht per week?
[ 2 ] [ 3 ] [ 4 ] [ 5 ]        Advies voor je doel: 3

Hoe lang per training?
[ 30 min ] [ 45 min ] [ 60 min ]

Waar train je?
Sportschool Centrum        Wat staat er
```

Daarna komt het voorstel voor de indeling (deel 4, scherm B) en direct erachter het voorstel voor het eerste blok (scherm D). Twee keer Akkoord, omdat het twee verschillende dingen zijn: het eerste verplaatst sessies in je week, het tweede vult ze.

Had je een eigen programma ingelezen, dan zegt de kaart: "Je eigen programma blijft staan. Forge kan het overnemen en je eigen oefeningen laten staan waar ze passen."

### Elke week

Niets. Dat is de bedoeling. De week staat er, de oefeningen zijn die van vorige week, de gewichten schuiven op zoals Forge dat nu al doet. In de weekterugblik staat één regel erbij:

```
Je spieren deze week: alles boven het minimum.        Bekijk
```

of, droog: "Je spieren deze week: bil en kuit onder het minimum." Zonder amber, zonder uitroep. Pas bij twee weken achter elkaar onder het minimum komt er een voorstel (deel 5), en dat is het bestaande voorstel Spieren voor de berg, breder gemaakt.

### Op de dag zelf

In het voorbeeld van de training, voor je start, staat onder elke oefening klein de plaats in het blok:

```
Barbell Back Squat        4 x 5
Anker voor bovenbeen

Seated Leg Curl           3 x 10
Hulp: hamstring in de lange stand

Standing Calf Raise       3 x 12
Kuit, gestrekt been
```

Onderaan drie rustige regels, geen knoppenrij: "Weinig tijd", "Iets doet pijn", "Andere sportschool". Wie ze niet nodig heeft, ziet ze nauwelijks.

Zijn je benen volgens de beenindex nog zwaar, dan staat boven de lijst één voorstel:

```
VANDAAG ANDERS
Je benen zijn nog vermoeid van zondag.
Split squat in plaats van Bulgarian split squat, 2 sets.
Alleen voor deze training.

[ Akkoord ]        Liever niet
```

Beenvermoeidheid is een rem en geen blokkade (G7): de dag blijft staan, de klasse gaat omlaag.

### Bij een wissel

Aan het eind van een blok, en nooit vaker dan eens per vier weken, komt één voorstel voor het hele volgende blok. Niet losse wissels verspreid over weken, maar één moment:

```
NIEUW BLOK
Je blok van 8 weken is om.
Wisselen hoeft niet. Het houdt het fris en raakt
soms een ander deel van de spier.

BLIJFT
Barbell Back Squat           anker, gaat vooruit
Barbell Bench Press          anker, gaat vooruit
Pull-up                      anker, gaat vooruit

WISSELT
Seated Leg Curl  naar  Romanian Deadlift
Hamstring nu via de heup in plaats van de knie.      Houden

Cable Fly  naar  Incline Dumbbell Press
Meer bovenste borst dan de afgelopen weken.          Houden

Eerst een voorstel, pas na Akkoord verandert er iets.

[ Akkoord ]        Liever niet        Niet nu
```

"Houden" per regel zet die ene wissel uit. "Liever niet" laat het blok zoals het is doorlopen en vraagt het na het ingestelde aantal weken opnieuw. Een nieuwe oefening krijgt twee trainingen inloop: lichte start, niet tot falen, en ze telt nog niet mee voor stagnatie. Dat staat erbij: "De eerste twee keer rustig: Forge leert je gewicht."

### Bij pijn

"Iets doet pijn" opent een blad met de plek (het bestaande figuur) en één schaal van 0 tot 10.

- 0 tot 2: "Je training blijft zoals hij is." Begrepen.
- 3 tot 5 en stabiel: een ontziende variant als voorstel, alleen voor vandaag. "Leg press met kleiner bereik in plaats van diepe squat. Zelfde spieren, minder druk op de knie."
- Boven 5, of erger tijdens de set: de oefening wordt vervangen of de spier valt vandaag weg, en dat staat er: "Geen oefening voor je bovenbeen vandaag. Dat is beter dan door de pijn heen."
- Een rode vlag (uitstraling, gevoelloosheid, een gewricht dat blokkeert of dik wordt): geen vervanger. "Hiervoor kan Forge niets kiezen. Laat een arts of fysiotherapeut ernaar kijken." De oefeningen die de plek belasten blijven weg tot jij het opheft.

Twee keer in veertien dagen dezelfde plek: een voorstel om de oefening in het blok te vervangen, en een regel naar Blessures. Zorg staat op het scherm, droog, nooit achter een i. Forge zegt "kan helpen", nooit "voorkomt".

### Bij weinig tijd

"Weinig tijd" vraagt alleen hoeveel: 20, 30 of 45 minuten. Forge laat zien wat blijft en wat vervalt, in de volgorde van G11:

```
30 MINUTEN
Blijft: squat, bench press, pull-up, leg curl.
Elk 2 sets in plaats van 3.
Vervalt vandaag: cable fly, calf raise.
Je week blijft boven het minimum.

[ Akkoord ]        Annuleren
```

De laatste zin is eerlijk: komt een spier door de inkorting onder het minimum, dan staat dat er ("Kuit komt deze week onder het minimum."), zonder dat het een verwijt is.

### Bij een faseovergang

Gaat je programma een nieuwe fase in, dan doet Forge één voorstel met wat de fase vraagt. Het doel blijft het doel; alleen de kracht eromheen verandert.

```
NIEUWE FASE: BERGCAPACITEIT
Je tochten worden nu de zware prikkel voor je benen.
Kracht gaat van 3 naar 2 dagen. Vrijdag vervalt.

BLIJFT
Je ankers, op hetzelfde gewicht.

NIEUW
Step-down met rugzak, 2 x 15, op woensdag.
Went je benen aan dalen met last.

Eerst een voorstel, pas na Akkoord verandert er iets.

[ Akkoord ]        Liever niet
```

In Expeditieklaar en in de afbouw komt er geen nieuwe oefening meer in je plan, ook niet als het blok om is: een nieuwe oefening is een nieuwe prikkel, en die wil je niet vlak voor de start. De afbouw zegt wanneer de laatste zware beentraining is: "Je laatste zware beendag is woensdag 14 juli, 11 dagen voor de start."

## 4. Schermen en bladen

Alles hieronder gebruikt de bestaande onderdelen: `Card`, `Eyebrow`, `Chip`, `Segmented`, `Stepper`, `Meter`, `PrimaryButton`, `SecondaryButton`, `InfoButton`, `MenuRow`, `MuscleFigure`, en elk blad gaat door `useSheetClose` met `ref={sheetRef}` en `<SheetGrip />`. Geen nieuw token nodig. Per scherm is er één mint accent: Akkoord. De rest is marine; ijsblauw alleen voor "hier ben je in het blok".

### A. Kaart Je krachtweek (Forge, boven Je stand)

Na het eerste Akkoord wordt de aanbodkaart een stille standkaart:

```
JE KRACHTWEEK
Bovenlijf, benen, bovenlijf        3 dagen
Blok 1, week 3 van 8

Indeling        Blok        Je spieren deze week
```

Drie `MenuRow`-regels naar de bladen B, D en G. Leeg (geen blok): de aanbodkaart, of na "Niet nu" niets. Laden: de kaart met de vorige stand, nooit een leeg vlak. Fout bij het samenstellen: "Forge kon geen blok samenstellen met wat er staat. Je huidige schema blijft." met "Wat staat er" als uitweg.

### B. Blad Indeling

Bovenaan een `Segmented` met drie standen: Aangeraden, Zelf kiezen, Eigen indeling.

**Aangeraden** toont één advies en hoogstens twee alternatieven, elk een kaart met een tekening van de week in zeven vakjes (krachtdagen gevuld, beenzwaar in sage):

```
AANGERADEN VOOR JE DOEL
Bovenlijf, benen, bovenlijf
Di  Wo  Vr
Eén zware beendag, 72 uur voor je weekend.

OOK GOED
Heel lichaam, twee keer
Di  Vr
Korter per week, je benen krijgen één zware dag.

Benen en bovenlijf, twee keer
Ma  Di  Do  Vr
Kan pas als er geen harde loop in de week staat.

Bij gelijk volume werken alle indelingen even goed.
```

De laatste zin staat er altijd, zodat de keuze niet zwaarder lijkt dan hij is. Tik op een kaart opent het voorstel met wat er in je week verschuift, via het bestaande `ProposalSheet`.

**Zelf kiezen** toont alle indelingen voor het aantal dagen dat je kiest (2 tot 5), in een vaste volgorde, elk met dezelfde ene zin. Een indeling die elke spiergroep maar één keer per week geeft (bijvoorbeeld duwen, trekken, benen in drie dagen) is te kiezen, maar staat bij een spier- of krachtdoel nooit bij Aangeraden en krijgt de regel: "Elke spier één keer per week. Goed als onderhoud, mager voor kracht."

**Eigen indeling** opent scherm C.

Leeg kan dit blad niet zijn: er is altijd een advies. Past het advies niet in je dagen, dan staat dat er in één zin: "Voor je doel is 3 het advies. Met 2 dagen houd je vast wat je hebt."

### C. Eigen indeling

Een lijst dagen. Per dag een kaart:

```
DINSDAG                                   45 min
Benen: zwaar

[Knie] [Heup] [Eenbenig] [Duwen, horizontaal]
[Duwen, verticaal] [Trekken, horizontaal]
[Trekken, verticaal] [Romp] [Kuit en scheen]

Wordt: Heel lichaam
```

De patronen zijn `Chip`s die je aan en uit zet. De beenbelasting is een `Segmented` (zwaar, licht, geen). De naam van de dag volgt uit de inhoud en is niet vrij in te vullen: vier duwpatronen en geen benen heet "Duwen", alles aan heet "Heel lichaam". Zo blijft een eigen indeling leesbaar voor Forge en voor jou.

Onder de dagen staat de toets, live. Hard (dan kan Akkoord niet, met de reden):

- "Twee zware beendagen binnen 48 uur: dinsdag en woensdag."
- "Zware benen op vrijdag, de dag voor je bergtocht."
- "Dinsdag past niet in 45 minuten: 9 oefeningen."

Zacht (melding, de keuze blijft bij jou):

- "Trekken ontbreekt in je week."
- "Bil komt één keer per week aan bod."
- "Meer dan 11 sets voor borst op dinsdag. Verdelen kan."

En één knop, omlijnd: "Forge vult aan". Die vult de slots zo dat er geen melding overblijft, en laat zien wat hij toevoegde. Dat is "door Forge samengesteld": dezelfde toets in omgekeerde richting.

### D. Blad Blok (het voorstel en daarna de stand)

Als voorstel: per dag de oefeningen met hun plaats en één zin, zoals de schets in deel 3. Bovenaan staat wat Forge wist: "Voor Sportschool Centrum, 45 minuten, 3 dagen." Onderaan de vaste zin en Akkoord, Liever niet.

Achter de i bovenaan, hoogstens veertig woorden: "Forge kiest met vaste regels. Eerst valt af wat niet kan: materiaal, wat jij uitsloot, pijn. Dan telt wat je spieren deze week nog missen. Bij gelijke stand wint wat er al stond. Nooit toeval."

Na Akkoord is hetzelfde blad de stand van het blok, met bovenaan een rustige lijn: acht streepjes, de huidige week in ijsblauw, "Week 3 van 8".

### E. Het voorbeeld van de dag (bestaand scherm, `ForgeIntro`)

Nieuw zijn alleen de tweede regel per oefening (de plaats in het blok) en de drie regels onderaan. De kaart Vandaag anders verschijnt alleen als er een reden is. Staat hij er, dan is Akkoord op die kaart het mint accent en is Start omlijnd tot je kiest; anders blijft Start het accent.

### F. Blad Oefening (bestaand), met Waarom deze

Het blad heeft al "Waarom zo" bovenaan. Daar komt de keuze bij, in dezelfde vorm:

```
WAAROM DEZE
Hulp voor je hamstring, in de lange stand.
Je squat en deadlift raken de hamstring maar half.

Blijft tot het eind van dit blok, nog 5 weken.
```

Daaronder een nieuwe groep, boven OEFENING:

```
IN JE BLOK
Vastzetten
Forge stelt voor deze oefening geen wissel meer voor.

Deze niet meer
Forge kiest deze oefening niet meer, in geen enkel blok.

Andere oefening in je blok
Eerst een voorstel met wat Forge zou kiezen.
```

Ruilen blijft wat het is: alleen voor deze training. "Andere oefening in je blok" is de vijfde reden uit G6 (je vraagt om afwisseling) en opent een voorstel met de beste vervanger en zijn zin.

Uitleg en tekening krijgt er de kaart van de oefening bij, onder de bestaande spierkaart:

```
SPIEREN
Bovenbeen          telt als hele set
Bil                telt als hele set
Binnenkant been    telt als halve set
Hamstring, onderrug, romp     tellen licht mee

BEWEGING
Knie en heup tegelijk, twee benen, last op de rug.
Zwaarst onderin, in de lange stand.

HERSTEL
Je benen hebben hierna ongeveer 2 dagen nodig.
Tot falen: 3 dagen. Dat is een schatting.
```

Geen getallen als 0,25 op het scherm. "Hele set", "halve set" en "licht" zeggen hetzelfde en lezen als taal. Waar het onderzoek een [Gok] is, staat "schatting".

### G. Blad Je spieren deze week

Bovenaan het bestaande figuur (`MuscleFigure`), voor en achter, in drie tinten marine tot mint naar hoeveel de spier deze week kreeg. Daaronder de lijst, gegroepeerd in Benen, Romp, Duwen, Trekken:

```
JE SPIEREN DEZE WEEK
gedaan is vol, gepland is gestippeld

Bovenbeen     ████████┄┄┄        genoeg
Hamstring     █████┄┄            onderhoud
Bil           ██                 onder het minimum
Borst         ██████████┄┄       genoeg
Rug           ████████████████   veel
```

Vier woorden, altijd dezelfde: onder het minimum (onder 4), onderhoud (4 tot onder het weekdoel), genoeg (vanaf het weekdoel), veel (boven 20). De balk heeft een dun merkje op het minimum en geen eindstreep. Er is geen "7 van 10" en geen percentage: het weekdoel is een vuldoel voor de generator, geen opdracht voor jou.

Tik op een spier: welke oefeningen eraan bijdroegen, met hele, halve en lichte sets, en bij de benen één extra regel: "Je benen kregen deze week ook 2 lopen en 1 tocht. Die tellen hier niet mee, wel voor je herstel."

Achter de i: "Sets per spier per week, geteld met hele en halve sets. Ongeveer 4 houdt vast wat je hebt, rond 10 bouwt op. Meer is niet vanzelf beter. Houdingen zoals een handstand tellen niet mee."

Wat dit blad niet doet: geen rood, geen streak, geen vergelijking met vorige week als score, geen melding dat je iets "mist". Een week met weinig is een feit.

### H. Voorstel Nieuw blok en I. Voorstel Nieuwe fase

Zoals geschetst in deel 3. Beide zijn bladen met Akkoord als enige mint knop. Beide verschijnen als één regel op Vandaag en in Forge ("Je blok is om. Bekijk het voorstel."), nooit als iets dat vanzelf opent.

### J. Bericht bij de nieuwe spierkaart

Eén keer, als `ChangeNotice` in Forge, op de dag dat de nieuwe telling ingaat:

```
Forge telt je sets per spier vanaf nu preciezer.
Je logs zijn niet veranderd. Je weekcijfers wel.        Begrepen
```

Met een i: "Kleine helpers tellen nu licht mee in plaats van half. Een deadlift telt voor je hamstring bijvoorbeeld half in plaats van heel. Het onderzoek erachter staat in de app onder Bronnen."

### K. Instellingen, Forge, Je krachtweek

Een eigen bundel met per keuze het advies als standaard en één zin (deel 6 noemt ze allemaal). Bovenaan altijd de uitweg: "Terug naar het vaste schema", met "Je blokken blijven bewaard. Je logs veranderen niet."

## 5. De regels achter het gevoel

Dit zijn G1 tot G14, vertaald naar de drie lagen. Getallen zijn het advies en instelbaar.

**Bij het samenstellen van een blok.** Filters eerst, in vaste volgorde: wat er in je sportschool staat, wat jij uitsloot, een pijnkenmerk op een plek die je meldde, techniek boven je niveau, de tijd van de dag. Dan de score op het geplande weekvolume per spier tegen het weekdoel (10, minimum 4), dan wat er al stond, dan een andere lengte dan de andere oefening voor dezelfde spier. Gelijke stand: wat er al stond, dan de laagste beenklasse, dan het id op alfabet. Nooit toeval. Per dag verschillende families, hoogstens één oefening van beenklasse 3 of 4, en per spier per sessie hoogstens 10 sets.

**Vastgezet gaat voor.** Een oefening die jij vastzette, staat buiten de keuze. Forge telt haar mee en bouwt eromheen.

**Wisselen, alleen als voorstel, in deze volgorde van redenen:** pijn, materiaal ontbreekt, stagnatie na de ladder, het blok is om, je vraagt erom. Hoogstens één hulpoefening per spiergroep per voorstel, en hoogstens één nieuwe beenoefening van klasse 3 of 4 per voorstel. Niet in Expeditieklaar, niet in de afbouw en niet in de 14 dagen voor een sleuteltocht.

**Stagnatie.** Drie trainingen zonder winst boven 3 procent, met minstens zes trainingen in acht weken, en niet op zware benen, na een pauze, in een behoudfase of met pijn. De reactie is een ladder, elke trede een voorstel: kleinere stap, ander herhalingsbereik, 10 procent terug en opbouwen, en pas dan een andere oefening. Twee hoofdoefeningen met een ander patroon tegelijk: een lichte week als voorstel. De Scouts vonden de oude regel (vier trainingen, 1 procent) alleen in een onderzoeksdocument en niet in de code; dit is dus nieuw gedrag en geen wijziging van bestaand gedrag.

**Onder het minimum.** Twee weken achter elkaar een spier onder het minimum, terwijl je de trainingen wel deed: één voorstel om een set of een oefening toe te voegen. Miste je trainingen, dan komt er geen voorstel: dat is geen fout in het blok.

**De fase.** Basis en opbouw: het aantal dagen van je indeling. Bergcapaciteit en Expeditieklaar: een voorstel naar één of twee dagen, met één zware beensessie. Afbouw: de laatste veertien dagen 40 tot 60 procent minder sets op hetzelfde gewicht, de laatste zware beendag minstens 7 dagen voor de start. Elke overgang is een voorstel.

**De dag.** Vermoeide benen: een lagere klasse of minder sets, het slot blijft. Pijn: de P-regels. Weinig tijd: de volgorde van G11. Andere sportschool: zelfde familie met ander materiaal. Alles alleen voor deze training.

**De reden.** Elke keuze levert een redencode met gegevens op, en één plek maakt daar een zin van. De zin is nooit langer dan ongeveer zestig tekens en noemt het feit, niet de regel: "Meer bovenste borst dan de afgelopen weken.", niet "Gekozen op G3, derde sleutel."

## 6. Wat instelbaar is

Elk met het advies als standaard en één zin uitleg, in `src/engine/settingsDefs/forge.ts`, de waarde in `engine/settingsSummary.ts`, de bundel in `ForgeGroup.tsx`.

- Wie stelt samen: het vaste schema (standaard tot je kiest), Forge, of je eigen programma. "Forge kiest de oefeningen, jij geeft Akkoord."
- Dagen kracht per week: 2 tot 5, advies uit doel en fase.
- Tijd per training: 30, 45 of 60 minuten.
- Indeling: aangeraden, gekozen of eigen.
- Blokduur: 8 weken, 4 tot 12. "Na een blok stelt Forge een wissel van hulpoefeningen voor."
- Wissel voorstellen aan het eind van een blok: aan. Uit betekent alleen bij pijn, materiaal, stagnatie of op verzoek.
- Weekdoel per spier: 10 sets, minimum 4, per spier aan te passen.
- Hoogstens per training per spier: 10 sets.
- Stagnatie: drie trainingen, 3 procent.
- Minder kracht in de specifieke fase en de afbouw voorstellen: aan.
- Laatste zware beendag voor de start: 7 dagen, 5 tot 10.
- Lichte helpers meetellen: aan (een kwart set). Uit telt ze niet.
- Wat staat er, per sportschool: het materiaal dat er is.
- Deze niet: je lijst met oefeningen die Forge niet kiest.

## 7. Het ingelezen programma

De import in `src/engine/macrofactorProgram.ts` leest een programma en legt het over de sjablonen heen via `programExercisesFor`. De Scout vond de bijbehorende kaart en het blad (`ProgramProposal.tsx`) nergens geïmporteerd; of de import nu nog te bereiken is, moet de bouwer van stap 9 nalopen.

Mijn advies: maak er geen aparte wereld van. Een ingelezen programma is een blok met als bron "eigen programma" waarin alle oefeningen vastgezet zijn. Dat geeft drie dingen:

- Het is jouw programma, jouw gegevens. Forge neemt de oefeningen over, en niets van hoe de andere app rekent of spieren toekent. De spierkaart is die van ASCEND, uit het eigen onderzoek. Dat is precies de grens van het besluit van 25 oktober.
- Je krijgt meteen "Je spieren deze week" en "Waarom deze" (bij een vastgezette oefening: "Door jou gekozen.").
- Loslaten kan per oefening. Zet je er één los, dan mag Forge die aan het eind van het blok in een voorstel meenemen. Zo ga je van een vast schema naar Forge in je eigen tempo, zonder sprong.

De import zelf krijgt geen nieuw werk en geen nieuwe bronnen. Past dit bij "Los van MacroFactor": ja, het is de brug waar dat stuk om vraagt, en hij kan weg zodra niemand hem meer gebruikt.

## 8. Techniek in bouwstappen

Elke stap is los te bouwen en te squashen, en laat de app in een goede staat achter. Geen stap voor stap 5 verandert iets voor wie niets kiest, behalve stap 1 (de telling) en die zegt dat zichtbaar. Voor alle stappen geldt: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build` en `npm run kaart:vergelijk` groen, en de snapshot `src/storage/__snapshots__/planGolden.test.ts.snap` beweegt niet (scenario A tot en met E), tenzij de stap dat uitdrukkelijk zegt. Geen enkele stap zegt dat.

De rol en het model volgen de skill `werkverdeling`: engine, opslag en planner is Sherpa op opus met het plan eerst langs Warden op opus; de rest sonnet.

### Stap 1. De spierkaart als data

Wat: per oefening spiergewichten 1, 0,5 of 0,25, de lengte per hoofdspier, een vlag voor houding (telt niet) of halve houding (planks, dead bug), de beenklasse 1 tot 4, links-rechts, techniekniveau, pijnkenmerken en de bewijssterkte. Overgenomen uit de zeven bijlagen `Forge spierkaart ...`, regel "Afwijking van de app".

Bestanden: nieuw `src/data/muscleMap.ts` (een record op oefening-id, naast `exercises.ts`, zodat de 161 regels daar niet omgegooid worden) en `src/engine/muscleMap.ts#weightsOf`; `src/engine/muscleVolume.ts` leest de gewichten via `weightsOf` in plaats van `PRIMARY_WEIGHT` en `SECONDARY_WEIGHT`; `src/models/exercise.ts` krijgt de types; een eenmalig bericht (scherm J) met een vlag in de instellingen.

De 19 spiergroepen blijven. De deelspieren uit het onderzoek (rectus femoris, soleus, heupbuigers) komen als kenmerk `region` op de oefening, alleen voor de keuze van een goede wissel, niet als nieuwe groepen in de telling. Een twintigste groep raakt het figuur, de logs-weergave en elke test die de lijst noemt, voor een onderscheid dat het onderzoek zelf grotendeels [Gok] noemt.

Risico: `engine/mountainMuscles.ts` is de enige lezer van het weekvolume en doet er voorstellen mee. Andere gewichten geven andere voorstellen. Dat is bedoeld, maar moet in de tests zichtbaar zijn en in het bericht staan.

Tests: elke oefening in `EXERCISES` heeft een regel in de kaart; alleen de waarden 1, 0,5 en 0,25 komen voor; een houding telt 0; een vaste week uit de testdata geeft de verwachte nieuwe volumes (golden voor het volume, nieuw); logs worden niet aangeraakt (de bestaande append-only tests blijven groen).

Klaar als: het weekvolume met de nieuwe kaart telt, het bericht één keer verschijnt met Begrepen, en `planGolden` niet beweegt.

Wie: het overtikken per bijlage kan Sherpa op sonnet (zeven kleine, gelijke taken met de bijlage als bron); het omzetten van `muscleVolume.ts` en `mountainMuscles.ts` is engine, dus Sherpa op opus, Warden op opus, Lookout voor het bericht.

### Stap 2. Je spieren deze week en de kaart van de oefening

Wat: scherm G, de uitbreiding in Uitleg en tekening (scherm F, onderste deel) en de regel in de weekterugblik. Alleen lezen, werkt ook op het vaste schema. Dit levert meteen iets zichtbaars, en het beantwoordt I-238.

Bestanden: nieuw `src/components/forge/MuscleWeekSheet.tsx`, `src/engine/muscleWeek.ts` (de vier woorden uit minimum en weekdoel, gedaan en gepland), aanvulling in het bestaande blad met tekening, één regel in `src/components/WeekReview.tsx`, instellingen weekdoel en minimum.

Risico: druk. De toets is de tekst: geen breuk als "7 van 10", geen rood, geen amber.

Tests: de woorden per grens; gepland telt alleen sessies die nog komen; een rendertest dat het blad `useSheetClose`, `ref={sheetRef}` en `<SheetGrip />` heeft; de tekstkaart.

Klaar als: het blad op 360, 390 en 412 px leesbaar is, elk tikdoel 44 px haalt, en niets kleiner is dan 12 px.

Wie: Sherpa op sonnet, Pathfinder vooraf (nieuw blad: waar hoort het), Lookout.

### Stap 3. Indelingen en dagslots, zonder dat er iets beweegt

Wat: de catalogus van indelingen en de opslag van een blok, nog zonder generator en zonder scherm.

Het kernpunt: een dagslot blijft een `SessionTemplate` met een vast id, een dag en een beenbelasting, precies zoals nu. De drie bestaande id's blijven de standaard. `tpl_lower_b` bestaat al als gepensioneerd sjabloon en komt terug als tweede zware beendag. Nieuw komen erbij, elk met een eigen `baseStressProfile` zodat `scheduler.ts#isLegHeavyTemplate` zonder lijst van id's blijft werken: `tpl_full_a` (benen zwaar), `tpl_full_b` en `tpl_full_c` (benen licht), `tpl_push_a` en `tpl_pull_a` (geen benen), `tpl_lower_light` (benen licht), en `tpl_own_1` tot `tpl_own_5` voor een eigen indeling. Een dag die in de ene indeling zwaar en in de andere licht is, is dus een ander slot met een ander id, nooit hetzelfde id met een andere lading.

Een indeling is data: `src/data/forgeLayouts.ts`, een lijst van dagslots met per slot de patroonslots (patroon, doelspier, anker of hulp, standaard sets). De indeling "bovenlijf, benen, bovenlijf" wijst naar de drie bestaande id's.

Het blok wordt bewaard in `AppSettings.strengthModel.forgePlan`: een lijst blokken die alleen groeit (een nieuw blok sluit het vorige af, niets wordt herschreven), elk met de indeling, de begindatum, de duur, de bron (Forge, eigen indeling, eigen programma) en per patroonslot de oefening, vastgezet of niet, en de redencode. De slot-id's in een blok zijn stabiel per patroonslot (`fp-<sjabloon>-<patroonslot>`), zodat een wissel van oefening het id niet verandert en `stepSwaps` en `addedExercises` blijven kloppen.

`forgeSlots.ts#baseSlotsFor` krijgt één bron ervoor: eerst het blok dat op die datum loopt, dan het ingelezen programma, dan het sjabloon. Zonder `forgePlan` is de uitkomst letterlijk die van nu.

`engine/sports.ts#WEEK_SHAPE_STRENGTH`, `weekShape.ts#STRENGTH_ORDER`, `directionStrength.ts#STRENGTH_PRIORITY` en `programLayout.ts#patternForWeek` lezen de krachtsloten via één functie `strengthSlotsFor(model)` die zonder blok de drie vaste id's teruggeeft. `data/templateRoles.ts` krijgt de nieuwe id's onder `strength`.

Opslag: een migratiestap in `src/storage/migrationsSettings.ts` (leeg `forgePlan` is geldig, oude back-ups blijven importeerbaar), export met het blok erin.

Risico's: dit is de stap die de planner raakt. `storage/databaseSeed.ts#syncTemplateAndScheduleDefinitions` zet ingebouwde sjablonen bij elke start gelijk aan hun definitie; de eigen slots `tpl_own_n` dragen inhoud van de gebruiker en mogen daar niet door overschreven worden. De bouwer loopt dit eerst na. `parseWeekShape` laat alleen bekende id's door en moet de nieuwe kennen.

Tests: een nieuwe invariant "zonder `forgePlan` geeft `strengthSlotsFor` de drie vaste id's en `baseSlotsFor` het sjabloon"; `planGolden` A tot en met E ongewijzigd; de ongeveer 210 testbestanden die de vier sjabloon-id's noemen blijven groen zonder aanpassing (moet er één aangepast worden, dan is dat een signaal en geen klusje); een migratietest met een back-up van voor deze stap; een test dat elk dagslot een beenbelasting heeft en dat geen code een krachttraining aan een id herkent.

Klaar als: er een blok met de hand in een test gezet kan worden en Forge die dag de oefeningen van het blok toont, en verder niets anders is.

Wie: Sherpa op opus in een losse chat (opslag en migratie), plan eerst langs Warden op opus, Lookout voor een rondje door Week en Forge.

### Stap 4. Wat staat er en Deze niet

Wat: per sportschoolprofiel het aanwezige materiaal (de acht soorten weerstand die `Exercise.resistance` kent, standaard alles aan) en een lijst uitgesloten oefeningen. Het profiel kent nu alleen gewichten en geen toestellen; de generator heeft dit filter nodig, en Ruilen wordt er vandaag al beter van.

Bestanden: `engine/strengthSettings.ts` (`GymProfile.has`, `StrengthSettings.excluded`), `components/settings/groups/ToestelSheets.tsx`, `engine/forgeWorkout.ts#swapGroups` leest het filter, migratiestap.

Tests: een uitgesloten oefening komt nooit in de vervangers; standaard verandert er niets aan de huidige vervangers (de bestaande ruiltests blijven groen).

Wie: Sherpa op sonnet voor het blad, de migratie op opus; Warden en Lookout gebundeld met stap 5.

### Stap 5. De generator

Wat: een pure functie zonder scherm en nog niet aangesloten.

Bestanden: nieuw `src/engine/forgeGenerator.ts#composeBlock` (invoer: indeling, oefeningen met kaart, profiel, uitsluitingen, vastgezette oefeningen, het vorige blok, weekdoelen, tijd, fase; uitvoer: het blok en per patroonslot het spoor: hoeveel kandidaten, waarop er afvielen, de redencode), `src/engine/forgeReasons.ts` (code naar zin), `src/engine/forgeLayoutAdvice.ts#adviseLayout` (de keuzeboom in vier stappen met de vaste score en volgorde).

Risico: schijnprecisie. De regels zijn grotendeels [Gok]; de code moet ze als instelbare getallen dragen, niet als waarheden in commentaar.

Tests, vooral eigenschappen: dezelfde invoer geeft dezelfde uitvoer; de volgorde van `EXERCISES` omgooien verandert niets; nooit een uitgesloten of niet aanwezige oefening; een vastgezette oefening blijft staan; per dag verschillende families en hoogstens één klasse 3 of 4; nooit boven het plafond per sessie; elke keuze heeft een redencode en elke code een zin zonder gedachtestreepje en binnen de lengte. Daarnaast een eigen golden: voor het standaardprofiel en elke indeling uit de catalogus het blok als snapshot, zodat een regelwijziging zichtbaar wordt. En één toets tegen het bestaande schema: voor "bovenlijf, benen, bovenlijf" met het huidige schema als vorig blok stelt de generator geen enkele wissel van een anker voor.

Wie: Sherpa op opus, Warden op opus. De testpersonen (skill `testpersoon`, profielen Forge beginner, gevorderd en calisthenics) lopen er daarna een blok mee.

### Stap 6. Je krachtweek: kiezen en Akkoord

Wat: de schermen A, B en D, de drie vragen, en de twee voorstellen. De indeling gaat door het bestaande `PlanChangeProposal` en `ProposalSheet` (het verplaatst sessies); het blok krijgt een eigen licht voorstel dat pas bij Akkoord in `forgePlan` komt. "Terug naar het vaste schema" sluit het blok af.

Bestanden: `src/components/forge/StrengthWeekCard.tsx`, `LayoutSheet.tsx`, `BlockSheet.tsx`, `src/engine/firstPlan.ts` (een nieuwe gebruiker krijgt het advies voor zijn doel als voorstel, zoals nu: eerst vragen, dan een voorstel), de instellingen uit deel 6.

Risico: golden scenario C is een nieuwe gebruiker. Die krijgt in deze stap nog dezelfde week als nu; het advies voor een nieuw doel is een voorstel dat hij kan aannemen, geen andere standaard. Een andere standaard voor nieuwe gebruikers is een apart besluit met een bewuste nieuwe golden.

Tests: zonder Akkoord verandert er niets in de opslag; elke knop die wacht heeft een tijdsgrens en een uitkomst; de scan op één mint per scherm; de tekstkaart; Lookout op 360, 390 en 412 px.

Wie: Sherpa op sonnet voor de schermen, op opus voor het stuk in `firstPlan.ts`; Pathfinder vooraf en na (nieuwe flow); Warden; Lookout.

### Stap 7. Waarom deze en de dag zelf

Wat: de tweede regel per oefening en het blok Waarom deze (schermen E en F), Vastzetten, Deze niet meer, en de drie dagregels: vermoeide benen, pijn, weinig tijd. Alles in de sessie, niets in het blok.

Bestanden: `src/engine/forgeToday.ts#adjustForToday`, `components/forge/ForgeIntro.tsx`, `ForgeMenus.tsx`, een pijnblad dat de bestaande plekken van Lichaam hergebruikt.

Nooit: de planning of het blok wijzigen vanuit de sessie. Dat staat al in het werkbriefje en blijft zo.

Tests: na een dagvoorstel is `forgePlan` byte voor byte gelijk; een rode vlag geeft nooit een vervanger; de zorgteksten staan op het scherm en niet alleen achter een i.

Wie: Sherpa op sonnet, Warden (engine), Lookout.

### Stap 8. Wisselen als voorstel

Wat: het voorstel Nieuw blok, de stagnatieladder, herhaalde pijn, onder het minimum, en "Andere oefening in je blok".

Bestanden: `src/engine/forgeRotation.ts#blockProposal`, `src/engine/forgeStall.ts`, aansluiting op de bestaande `computeStrengthReviewTriggers`, het blad H. `mountainMuscles.ts` gaat op in de regel "onder het minimum" of blijft ernaast; dat beslist de bouwer met Warden, het gedrag voor de gebruiker blijft één voorstel tegelijk.

Tests: nooit vaker dan eens per vier weken; nooit in Expeditieklaar, afbouw of veertien dagen voor een sleuteltocht; hoogstens één hulp per spiergroep; Liever niet wordt onthouden en vraagt niet de volgende dag opnieuw; een inloopoefening telt niet voor stagnatie; een training op zware benen ook niet.

Wie: Sherpa op opus, Warden op opus, Lookout.

### Stap 9. De fase en het eigen programma

Wat: het voorstel bij een faseovergang (minder dagen, onderhoud, afbouw met de laatste zware beendag) en het ingelezen programma als blok met alles vastgezet (deel 7).

Bestanden: `src/engine/forgePhase.ts`, `engine/programLayout.ts` (alleen lezen van de fase), `engine/macrofactorProgram.ts#buildStoredProgram` naar een blok, en nalopen of `ProgramProposal.tsx` nog ergens hangt.

Risico: dit raakt het aantal krachtsessies per week en dus de planner. Zonder Akkoord beweegt er niets; de golden blijft staan omdat geen scenario een aangenomen voorstel bevat. Een nieuw golden scenario F (bergdoel, Forge-blok, alle fasevoorstellen aangenomen) legt het nieuwe gedrag vast.

Wie: Sherpa op opus, Warden op opus, Lookout.

### Stap 10. Eigen indeling

Wat: scherm C met de toets en "Forge vult aan".

Bestanden: `src/components/forge/OwnLayoutSheet.tsx`, `src/engine/forgeLayoutCheck.ts` (de drie harde en de zachte regels, dezelfde functie die de generator gebruikt), de eigen slots uit stap 3.

Tests: een harde regel blokkeert Akkoord met een zin; een zachte nooit; "Forge vult aan" laat geen melding over of zegt welke niet op te lossen is; de naam volgt altijd uit de inhoud.

Wie: Sherpa op sonnet voor het scherm, opus voor de toets; Pathfinder, Warden, Lookout.

## 9. Wat ik bewust niet doe

- Geen herstelpercentage per spier. Dat is een keuze van een bedrijf zonder bewijs, en ASCEND heeft al één beenindex.
- Geen willekeur, geen "verras me". Dezelfde invoer geeft hetzelfde blok.
- Geen AI in de planner, en geen woord als "slim" of "AI" op het scherm.
- Geen score, streak, level of badge voor volume. Het blad met spieren is een kaart, geen spel.
- Geen vrije namen voor dagen en geen vrije lijst oefeningen per dag als eigen indeling. Wie zijn eigen oefeningen wil, zet ze vast.
- Geen zes dagen kracht in de catalogus. Naast lopen en tochten raadt geen enkele regel het aan; het kan later als de eigenaar het vraagt.
- Geen nieuwe kleur, letter of indeling van Forge. Alles past in de onderdelen die er zijn.
- Geen regel, getal of spiertoekenning uit MacroFactor, en niets overgenomen uit AGPL-projecten.

## 10. Waar ik afwijk van het advies

Ik volg alle tien adviezen van de coördinator. Op vijf plekken scherp ik aan, en dat zijn keuzes die de eigenaar moet kennen:

1. **G3 telt op het plan, niet op de week die je liep.** Anders verschuift de inhoud wekelijks en is het geen voorstel meer. Zie deel 2.
2. **De wissel komt als één voorstel per blok, en zwijgt in Expeditieklaar, de afbouw en veertien dagen voor een sleuteltocht.** Het advies noemt alleen het interval. Een nieuwe oefening is een nieuwe excentrische prikkel van drie tot vier dagen; die hoort niet vlak voor een tocht.
3. **Het weekdoel is onzichtbaar als getal.** Het advies is 10 sets als doel. Ik houd dat getal voor de generator en toon de gebruiker vier woorden. Een teller die naar 10 moet is druk, en het onderzoek zegt dat 4 al vasthoudt.
4. **Geen nieuwe spiergroepen in de telling.** De bijlagen stellen deelspieren voor. Ik neem ze over als kenmerk voor de keuze en laat de 19 groepen staan.
5. **Eén dag kracht bestaat alleen als fase-uitkomst.** De wens noemt 2 tot 5 dagen. Kiezen kan van 2 tot 5; één dag komt alleen voor als voorstel in de specifieke fase of de afbouw.

## 11. Wat onzeker is

- Of dit beter traint dan het vaste schema weet niemand. De toets is praktisch: de testpersonen en de eigenaar zelf, een blok lang.
- Bijna elk getal (8 weken, 10 sets, 3 procent, 7 dagen, de beenklassen in uren) is een [Gok] uit het onderzoek. Daarom is elk getal een instelling.
- De spiergewichten steunen grotendeels op EMG en anatomie, niet op gemeten groei.
- Hoe `syncTemplateAndScheduleDefinitions` met eigen slots omgaat en of de programma-import nog bereikbaar is, is niet nagelopen tot op de regel. Dat hoort bij stap 3 en stap 9.
- Dit ontwerp is niet op een telefoon bekeken; de tekstschetsen zijn schetsen. Lookout toetst ze per stap op 360, 390 en 412 px.

## 12. Vragen voor de eigenaar

Zonder antwoord bouwt de coördinator met het advies, dat telkens vooraan staat.

1. **Mag het weekdoel als getal van het scherm?** Advies: ja, vier woorden (onder het minimum, onderhoud, genoeg, veel), het getal alleen in de instellingen. Het alternatief is "7 van 10 sets" per spier tonen.
2. **Eén voorstel per blok, of losse wissels zodra er een reden is?** Advies: één voorstel per blok, met pijn en ontbrekend materiaal als enige uitzonderingen die meteen komen.
3. **Krijgt een nieuwe gebruiker de indeling voor zijn doel als voorstel, of als standaard?** Advies: als voorstel. Als standaard vraagt een nieuwe golden voor scenario C en een eigen besluit.
4. **Blijft het ingelezen programma bestaan als blok met alles vastgezet?** Advies: ja, tot je zelf loslaat. Het alternatief is de import nu weghalen.
