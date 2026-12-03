# Forge: week per spier (ontwerp, 3 december 2026)

Ontwerp voor het eerste zichtbare scherm van Forge slim. Dit is een ontwerp, geen code en geen besluit. Het werkt paragraaf 13 (A5) en 14.5 van `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` uit tot iets wat een bouwer kan maken, en verwerkt de keuzes van de eigenaar uit `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`. De rekenkern staat al in `src/engine/muscleBudget.ts`; dit scherm rekent zelf niets uit wat daar al staat.

Alle voorbeelden zijn nagemaakt. Labels: [Zeker] volgt uit een bestaande regel of besluit, [Gok] is eigen invulling.

## 1. Wat het scherm in twee seconden zegt

Twee vragen, in deze volgorde:

1. Hoe staat mijn week per spier? Antwoord: één oordeelwoord en één feitregel.
2. Wat doet mijn volgende training? Antwoord: één regel, en in elke balk het mint stuk.

De balken zijn het bewijs, niet het antwoord. Wie alleen de kop leest, weet genoeg. Wie de balken ziet, ziet de scheefheid zonder een getal te lezen, omdat alle balken dezelfde schaal delen.

De ene nieuwe gedachte ten opzichte van 14.5: **mint betekent op dit scherm één ding, namelijk wat de gekozen training toevoegt.** Standaard is dat je volgende krachttraining. Daarmee beantwoordt de kleur zelf de tweede vraag en hoeft er geen tekst bij.

## 2. Waar het woont

Een blad, geen pagina en geen tab: `MuscleWeekSheet`, titel "Week per spier", kopje Forge. Een blad omdat het vanaf drie plekken open moet kunnen zonder dat je weggaat, ook boven een lopende training.

Ingangen, in volgorde van belang:

- **Week (hoofdingang).** Eén rij in "Meer over deze week", naast Belasting. Het is een weekvraag en hier plan je. Titel "Kracht per spier", waarde is de feitregel van het oordeel, bijvoorbeeld "Onder 4 sets: kuiten." De rij staat er alleen in een week met een krachttraining, gepland of gedaan.
- **Forge (`/forge`).** Bovenaan de pagina één kaart met het oordeelwoord, de feitregel en vier dunne groepsbalken (Rug, Borst en schouders, Armen, Benen) als miniatuur. Tik opent het blad. Geen knop op de kaart; de hele kaart is het tikdoel.
- **Na het afronden van een krachttraining.** Eén tekstknop in het afrondblad: "Je week per spier". Later, niet in de eerste bouw.

Elke ingang krijgt `data-sheet-from`, zodat het blad uit de rij groeit. Geen ingang op Vandaag: daar is de missie het ene ding.

## 3. Het blad, van boven naar beneden

Schets op 360 px. Blok is gedaan, raster is de gekozen training, punten zijn later gepland, de streep is het doel.

```
FORGE
Week per spier                      (i)  X

[ Deze week ][ Volgende ][ 4 weken ]

 Ma   Di   Wo   Do   Vr   Za   Zo
 KR   .    LO  (KR)  .    LO   .

Een gat
Onder 4 sets: kuiten.

Do  Bovenlichaam B
Vooral lats en biceps.

RUG
Lats          ██████▒▒▒▒▒   |    6 / 10
Bovenrug      █████▒▒▒▒     |    5 / 10
Delts achter  ███▒▒       |      3 / 10
BORST EN SCHOUDERS
Borst         ████▒▒░░░   |      4 / 10
Delts zij     ██▒▒        |      2 / 10
ARMEN
Biceps        ███▒▒▒      |      3 / 10
Triceps       ███░░░      |      3 / 10
BENEN               2 beendagen buiten kracht
Quadriceps    ░░░░░░░░    |      0 / 10
Hamstrings    ░░░░░░      |      0 / 10
Bilspieren    ░░░░░       |      0 / 10
o Kuiten                  |      0 / 10

Overig, 8 spieren                      v

[ gedaan ] [ gepland ] | doel
```

### 3.1 Kop

- Titel "Week per spier" in Marcellus, kopje Forge, rechts de i en sluiten. Dit geeft `ForgeSheet` uit `parts.tsx` al.
- Keuze in drie delen (`Segmented`): **Deze week**, **Volgende**, **4 weken**. "Volgende" is nieuw ten opzichte van 14.5 en nodig voor de gestaffelde autonomie: dat is de week waar de app zelf iets mag aanpassen, dus die moet je kunnen zien.

### 3.2 Het weeklint

Zeven cellen van 44 px, samen 308 px, past op 360 met rand 16. Per cel de dag in twee letters (12 px, gedimd) en daaronder één pictogram uit `pictograms.tsx`: kracht, loop, wandeling, tocht, andere sport, of een punt voor niets.

- Gedaan is een vol pictogram, gepland een gestippelde omtrek. Vandaag heeft de dagletters in ijsblauw (status: waar je bent).
- Een beenzware dag buiten kracht (lange loop, intervallen, heuvels, tocht, wedstrijd) is saliegroen, de kleur van de beendag. Een lichte dag is gedimd.
- De gekozen training heeft een mint ring. Standaard de eerstvolgende krachttraining die nog niet gedaan is.
- Tik op een krachtdag: de balken laten zien wat díe training geeft of gaf. Tik op een andere sport: de regel onder het oordeel zegt wat die dag doet (zie 6). Tik op een lege dag doet niets en heeft geen tikgevoel.
- Het lint blijft bovenaan staan als de rijen scrollen. Het is de kiezer van de balken, dus het moet in beeld blijven.

Waarom een lint: het zegt zonder woord waar de kracht zit, waar de andere sport zit en welke training de mint stukken verklaart. Het vervangt drie zinnen.

### 3.3 Het oordeel

Eén woord in Marcellus (20 px) en één feitregel in Inter (14 px). Geen getal in het oordeelwoord.

- **Een gat** of **Gaten**: één of meer doelspieren eindigen de week onder hun minimum (`belowMin` uit `budgetLine`). Amber stip voor het woord. Feitregel: "Onder 4 sets: kuiten." Bij twee: "Onder 4 sets: kuiten en delts zij." Bij drie of meer: "Onder 4 sets: 3 spieren."
- **Scheef**: geen gat, maar de volste doelspier eindigt op 1,3 keer zijn doel of meer en de leegste op 0,7 of minder [Gok voor de grenzen]. Feitregel: "Meeste: lats 14 van 10. Minste: borst 6 van 10." Geen kleur.
- **In balans**: de rest. Feitregel: "Elke spier eindigt op 4 sets of meer." Halen alle doelspieren hun doel: "Elke spier haalt zijn doel."
- **Nog leeg**: zie 9.

De feitregel heeft geen werkwoord per spier. Zo hoeft de tekst niet te weten of "kuiten" meervoud is en "borst" enkelvoud. De namen komen uit `MUSCLE_LABEL`, met kleine letter in de zin (zoals `muscleNames` in `muscleMap.ts` al doet). Het woord "minimum" staat nergens op het blad; "onder 4 sets" zegt het.

Tik op de feitregel scrolt naar de eerstgenoemde spier.

### 3.4 De volgende training

Eén rij van 44 px onder het oordeel, alleen in Deze week en Volgende.

- Links de dag in twee letters, dan de naam van de training in Marcellus. Daaronder één regel (14 px, gedimd).
- De regel noemt hoogstens twee spieren, de grootste bijdragen eerst: "Vooral lats en biceps."
- Dicht de training een gat, dan gaat dat voor: "Dicht het gat bij delts zij."
- Is er deze week geen krachttraining meer: "Geen krachttraining meer deze week." De balken hebben dan geen mint.
- Kies je in het lint een gedane training: "Gaf vooral borst en triceps."

### 3.5 De rijen

Elf doelspieren in vier vaste groepen met een `Eyebrow`: Rug (lats, bovenrug, delts achter), Borst en schouders (borst, delts zij), Armen (biceps, triceps), Benen (quadriceps, hamstrings, bilspieren, kuiten). Vaste volgorde, nooit gesorteerd op tekort: je vindt een spier elke week op dezelfde plek, het oordeel wijst de uitschieter aan.

Een rij is 44 px hoog en één tikdoel:

- Links de naam (14 px, vaste kolom van 96 px). Voor de naam een amber stip als de spier een gat is. Dat is het enige amber in de rijen.
- Midden de balk, 8 px hoog, afgeronde uiteinden, op de gedeelde schaal: van 0 tot het hoogste getal op het scherm (gedaan plus gepland of doel), minstens 14, afgerond naar boven op een even getal.
- Rechts het getal, vaste kolom van 64 px, rechts uitgelijnd, `tabular-nums`: "6 / 10". Halve sets met een komma, afgerond op halven. In Deze week en 4 weken is het getal gedaan (inkt). In Volgende is het gepland (gedimd).

De balk in lagen:

- **Gedaan**: vol, `--color-ink-dim`.
- **De gekozen training**: is hij nog gepland, dan een vulling in `--color-action-soft` met een gestippelde rand in `--color-action`. Is hij al gedaan, dan vol in `--color-ink`, zodat hij uit de rest van gedaan springt.
- **Later gepland**: alleen een gestippelde rand in `--color-control-border`, geen vulling.
- **Doel**: een streep van 2 px breed en 16 px hoog in `--color-ink`, dwars over de balk.
- **Leeg spoor**: `--color-track`.

Dit volgt de vaste legenda: gedaan is vol, gepland is gestippeld. Boven doel krijgt geen kleur; de balk loopt voorbij de streep. De stand van een spier lees je aan de plek van de streep (4, 8 of 10), niet aan een etiket.

Wisselt de gekozen training, dan schuiven de mint stukken in 200 ms ease-out naar hun nieuwe breedte. In Rustig en Uit staan ze meteen goed.

### 3.6 Een rij open

Tik op een rij klapt hem open, geen apart blad. Eén rij tegelijk open.

- Per dag één regel: "Ma: roeien 4, pulldown 2." Geplande dagen gedimd. Een helper staat erbij met zijn halve waarde: "Do: bankdrukken 2 (helper)."
- Eén regel in getallen: "Gedaan 6, gepland 5, doel 10."
- Vanaf fase 2: de stand van de spier (zie 5).

### 3.7 Onderkant

- De dichte rij "Overig, 8 spieren". Open: de acht meelifters met balk en getal zonder doel ("3,5"), zonder streep, nooit amber.
- De legenda: drie kleine voorbeelden met elk één woord. "Gedaan", "Gepland", "Doel". 12 px, gedimd.
- De wijzigingen (zie 7). Alleen als er iets is.
- De tekstknop "Wat als" (zie 8). Pas vanaf fase 3 zichtbaar.

### 3.8 Achter de i

Eén zin, dan hoogstens drie punten, samen onder 40 woorden:

"Sets per spier per week."

- Een set telt als hij zwaar was: hoogstens 3 herhalingen over.
- Een helper telt half.
- Lopen en andere sport tellen niet als sets.

### 3.9 Tekst op het scherm

Naast de spiernamen staan er bij het openen hoogstens zo'n 25 woorden: titel, drie keuzes, oordeel, feitregel, de volgende training, vier kopjes en de legenda. Geen uitlegzin onder de kop; die zit achter de i. "Sets per week. Een helper telt half." uit 14.5 verhuist daarheen.

## 4. Vier weken

De keuze "4 weken" toont het maandgetal (B3): de som van de laatste vier volle weken tegen vier keer het weekdoel. Een lichte week telt voor de helft van het doel.

- Geen lint, geen volgende training, geen mint. Alleen gedaan.
- Op de plek van het lint vier smalle cellen met de weeknummers en per week het aantal krachttrainingen als punten. Tik op een week doet niets in de eerste bouw.
- Het oordeel werkt hetzelfde, met maandgetallen: "Meeste: lats 52 van 40. Minste: kuiten 6 van 40." Een gat is hier een spier onder 16.
- Met minder dan vier weken logs: de som van wat er is, en onder het oordeel "Over 2 weken, nog geen 4."

## 5. Focus en stand kiezen

Twee lagen, zodat het blad zelf rustig blijft.

### 5.1 Wat je ziet zonder iets te kiezen

- Loopt er een focus, dan staat achter het kopje van die groep in ijsblauw: "Focus, week 3 van 8". De streep van die spieren staat verder naar rechts. Meer niet.
- Staan de benen door andere sport op onderhoud, dan staat dat achter het kopje Benen (zie 6).

### 5.2 Eén rij: zo staat het ingesteld

Onder de legenda één rij van 44 px met een pijl: "Uiterlijk · focus rug · vast". Tik opent het blad **Je krachtweek** (`MuscleSetupSheet`). Dezelfde waarden staan in Instellingen onder Forge; dit blad is de korte weg, geen tweede waarheid.

Het blad Je krachtweek heeft drie keuzes, elk met één regel:

- **Doel**: Uiterlijk, Kracht, Lopen en bergen (`Segmented`). Regel eronder, per keuze: "Elke spier op groei." / "Elke spier op kracht." / "Benen op kracht, de rest op onderhoud." [Gok voor de derde, zie open vragen].
- **Focus**: Geen, Rug, Borst, Schouders, Armen, Benen, Bil, Kuit (`Chip`, één tegelijk). Daaronder de tekstknop "Eén spier kiezen" voor wie alleen biceps wil; die opent de elf doelspieren als chips.
- **Slim of vast** (`Segmented`): "Vast: je schema verandert alleen na Akkoord." / "Slim: Forge vult gaten zelf aan, vanaf volgende week."

Doel en slim of vast zijn je eigen instelling en gelden meteen. Focus is groot en blijft een voorstel: kies je een focus, dan toont het blad eronder dezelfde balken met de strepen op hun nieuwe plek en hoogstens drie regels gevolg, en pas daarna de knoppen.

Teksten bij een focus:

- Kop: "Focus op rug, 8 weken."
- Gevolgen, één regel per stuk: "Lats, bovenrug en delts achter naar 15 sets." "Benen naar 6 om het passend te houden." "Rug vooraan in elke training."
- Bij focus benen één regel over lopen: "Harde loop minstens 2 dagen na de beendag."
- Vaste zin: "Eerst een voorstel, pas na Akkoord verandert er iets."
- Knoppen: "Akkoord" (de ene mint knop), "Liever niet".

### 5.3 De stand per spier

Die kies je waar je naar de spier kijkt: in de open rij (3.6) staat een `Segmented` met **Groei**, **Kracht**, **Onderhoud**, en eronder de tekstknop "Train ik niet".

- De keuze geldt meteen; de streep schuift mee. Het is je eigen instelling, geen voorstel. Wat de app er daarna mee doet in je schema, komt wel als voorstel.
- Wijkt een spier af van wat het doel adviseert, dan staat er "Eigen keuze" met de tekstknop "Terug naar advies".
- "Train ik niet" zet het doel op 0. De rij blijft op zijn plek, gedimd, zonder streep en zonder getal, met rechts "Train je niet". Nooit amber. In de open rij staat dan de tekstknop "Weer trainen".
- Een eigen getal in plaats van een stand (L3) hoort in Instellingen onder Forge, niet hier.

## 6. Andere sport

Uitgangspunt uit het onderzoek (`docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md`, S1 en S2): een andere sport telt nooit als sets, wel als beendag. Het scherm tekent sport dus nooit als vulling in een balk. Dat zou liegen.

Sport is op drie plekken zichtbaar:

- **In het lint**: het pictogram op zijn dag, saliegroen als de dag beenzwaar is.
- **Achter het kopje Benen**, in saliegroen: "2 beendagen buiten kracht". Een matige dag telt half: "2,5 beendagen buiten kracht". Bij 0 staat er niets.
- **Als de regel K1 ingrijpt** (drie of meer): de streep van quadriceps, hamstrings en bilspieren schuift naar 6 en achter het kopje staat: "3 beendagen buiten kracht, benen op onderhoud." Kuiten blijven op hun eigen doel.

Tik op een sportdag in het lint zet op de plek van de volgende training één regel:

- Beenzwaar: "Za, lange loop. Telt als beendag, niet als sets."
- Licht: "Wo, rustige loop. Telt niet mee voor je benen."
- Bovenlichaam (zwemmen, padel): "Zo, zwemmen. Telt niet als sets."

Wat hier niet staat: de afstand tussen beendag en loop. Die botsing is al een voorstel in Week (LEG-SPACING) en komt niet dubbel.

## 7. Autonomie: wat je ziet per afstand in de tijd

De drie keuzes bovenaan zijn ook de drie treden. Je ziet de autonomie dus op de plek waar ze geldt.

### 7.1 Deze week: alleen een voorstel

Onder de rijen één kaart, alleen als er een voorstel is:

- Regel: "Voorstel: kuiten van 0 naar 4." Bij meer: "Voorstel: 3 wijzigingen."
- De ene mint knop: "Voorstel bekijken".

Het voorstelblad (`BudgetProposalSheet`):

- Per wijziging de zin uit 14.4: "Kuitheffing erbij op dinsdag, 2 sets: je kuit krijgt nu niets."
- Alleen de geraakte spieren als balk, met de nieuwe stand als mint stuk.
- Hoogstens drie zinnen, de rest achter "Nog 2 wijzigingen".
- Vaste zin: "Eerst een voorstel, pas na Akkoord verandert er iets."
- Knoppen: "Akkoord", "Liever niet", "Niet nu".

Zonder voorstel staat er niets. Geen regel als "Deze week verandert niets vanzelf"; dat staat achter de i van het blad Je krachtweek.

### 7.2 Volgende week: gemeld en terug te draaien

In de keuze Volgende zijn alle balken gestippeld. Wat de app zelf aanpaste (alleen in slim) is zo te zien:

- De geraakte rij heeft een ijsblauwe stip voor de naam (status van een lopende wijziging).
- Onder de rijen het kopje "Forge paste aan" met per wijziging één rij: de zin uit 14.4 en rechts de tekstknop "Terugdraaien". Hoogstens drie, de rest achter "Nog 2 wijzigingen".
- Na terugdraaien blijft de rij staan, gedimd, met "Teruggedraaid" en de tekstknop "Toch doen". Terugdraaien is een nieuwe regel in `budgetChanges`, nooit een gewiste.
- Twijfelt de app, dan staat er in deze week-keuze een voorstel zoals in 7.1.

De melding buiten het blad (`ChangeNotice`, op Week en Vandaag): "Volgende week: kuitheffing erbij op dinsdag." met "Terugdraaien". Tik op de tekst opent dit blad op Volgende. Bij meer dan één: "Volgende week: 3 wijzigingen in je kracht." met "Bekijken".

### 7.3 Verder weg

Geen eigen weergave. Wijzigingen voor later staan in dezelfde lijst "Forge paste aan", met de week ervoor: "Over 2 weken: lateral raise van 2 naar 3 sets." Zodra die week de volgende week wordt, is hij in de balken te zien.

### 7.4 Altijd een voorstel

Doel, focus, aantal dagen, een hoofdoefening en een rustweek verschijnen nooit in "Forge paste aan". Ze komen als voorstel, ook in slim. In vast is "Forge paste aan" altijd leeg en dus onzichtbaar.

## 8. Wat als

Ingang: de tekstknop "Wat als" onderaan het blad. Opent `WhatIfSheet` (stap 4 van het bouwplan in het ontwerp van 2 december). Pas zichtbaar als `weekFromRules.ts` bestaat; tot dan staat de knop er niet.

- Bovenaan drie rijen keuzes: **Dagen** 2, 3, 4, 5 (`Segmented`), **Tijd** 30, 45, 60, 75 (`Segmented`), **Focus** (dezelfde chips als 5.2). Je huidige stand is voorgekozen.
- Bladeren: veeg links of rechts over het lint en de balken om één dag meer of minder te zien. De keuze Dagen schuift mee. Tikken op de keuze doet hetzelfde; vegen is de korte weg, nooit de enige.
- Daaronder hetzelfde lint (nu uit de regels: boven, onder, heel lichaam per dag) en dezelfde balken. Alles gestippeld, want niets is gedaan. Op elke balk een dun wit merkje op de plek waar je nu eindigt, zodat je het verschil ziet zonder twee schermen te onthouden.
- Het oordeel boven de balken geldt voor de variant: "In balans" met "4 dagen van 45 minuten: elke spier haalt zijn doel." of "Een gat" met "2 dagen van 30 minuten: onder 4 sets: kuiten."
- Eén regel bewijs, gedimd: "Bij gelijk volume werken alle indelingen even goed."
- Knoppen: "Zo wil ik het" (mint; maakt een voorstel, nog geen wijziging) en "Annuleren". Staat alles op je huidige stand, dan is "Zo wil ik het" uit.
- Bladeren slaat niets op.

## 9. Lege standen en randen

- **Nieuwe gebruiker, wel een plan, geen logs.** Oordeel "Nog leeg" met de feitregel uit het plan: "Je plan geeft elke spier 4 sets of meer." of "Je plan slaat over: kuiten." Alle balken gestippeld, getallen "0 / 10". Geen amber stip voor "Nog leeg"; wel bij de spier die het plan overslaat.
- **Geen plan en geen logs** (Forge uit of geen kracht in de week). De rij op Week staat er niet. Op de Forge-pagina toont de kaart: "Nog geen krachtweek." Het blad zelf, als het toch opent: het oordeel "Nog leeg", de regel "Plan een krachttraining, dan zie je hier wat elke spier krijgt." en de tekstknop "Naar Week". Geen lege balken.
- **Maandag, nog niets gedaan.** Alles gestippeld, mint op de eerste training. Het oordeel rekent op gedaan plus gepland, dus het is niet vanzelf "Gaten".
- **Week voorbij, zondagavond.** Geen mint. De regel van de volgende training: "Geen krachttraining meer deze week."
- **Een training loopt nu.** Hij telt als gepland tot hij is afgerond. Geen tussenstand per set.
- **Een gemiste of overgeslagen training.** Telt niet als gepland. In het lint een gedimde gestippelde omtrek zonder ring. Geen verwijt in de tekst.
- **Een extra training die niet gepland was.** Telt als gedaan en staat in het lint op zijn dag.
- **Twee krachttrainingen op één dag.** Eén cel, twee kleine pictogrammen; tik kiest de eerste die nog niet gedaan is.
- **Sets die niet zwaar waren.** Tellen niet. De open rij zegt het in één regel als het speelt: "3 sets telden niet: meer dan 3 over."
- **Onbekende oefening.** Onder de legenda één regel: "4 sets van een onbekende oefening tellen niet mee."
- **Meelifter met een doel** (tibialis 2 bij een berg- of loopdoel). Verhuist van Overig naar Benen, onder Kuiten, met streep en getal. De teller wordt "Overig, 7 spieren".
- **Spier op 0 door de gebruiker.** Zie 5.3. Telt niet in het oordeel.
- **Elke spier op 0.** Oordeel "Nog leeg", regel "Je traint nu geen enkele spier op doel." en de tekstknop naar Je krachtweek.
- **Ver boven doel.** De schaal groeit mee; de balk loopt nooit buiten zijn kolom.
- **Minder dan vier weken historie.** Zie 4.
- **Lange naam op 360 px.** "Delts achter" en "Quadriceps" passen in 96 px op 14 px. Een naam breekt nooit; hij krimpt ook niet onder 14 px.

## 10. Maten, kleur en toegankelijkheid

- Breedte 360 tot 412 px, rand 16, één kolom. Het blad is hoogstens 88 procent van de hoogte en scrolt binnenin.
- Niets onder 12 px: kopjes, dagletters en legenda 12, namen en regels 14, het oordeelwoord 20.
- Tikdoelen 44 bij 44 px: elke lintcel, elke rij, de rij van de volgende training, de i, sluiten, elke tekstknop.
- Kleur alleen uit tokens. Mint: de gekozen training in de balken, de ring in het lint, en hoogstens één gevulde knop (alleen bij een voorstel). IJsblauw: vandaag in het lint, de focusweek, een lopende wijziging. Amber: alleen een gat. Saliegroen: beendagen buiten kracht. Geen nieuw token nodig.
- Geen kleur zonder tweede kenmerk: gepland is ook gestippeld, een gat heeft ook de stip en staat in het oordeel, de gekozen dag heeft ook een ring.
- Elke rij heeft een volledige `aria-label`: "Lats: 6 gedaan, 5 gepland, doel 10. Toon per dag." De balk zelf is `aria-hidden`.
- Het lint is een groep met de label "Dagen van deze week"; een cel zegt "Donderdag, Bovenlichaam B, gepland, gekozen".
- Beweging: alleen de breedte van de balkstukken, 200 ms ease-out, bij wisselen van training of keuze. Geen lus. Eindstand in Rustig en Uit.

## 11. Waar dit afwijkt van 14.5

- Nieuw: het weeklint als kiezer, de regel van de volgende training en de keuze Volgende.
- De gekozen training is mint in de balk. 14.5 hield alle balken neutraal en mint alleen voor de knop. Reden: zonder die kleur beantwoordt het scherm de tweede vraag niet. Voortgang in mint mag naast één gevulde knop volgens `ontwerp-en-tokens.md`.
- Het oordeel is een woord plus een feitregel zonder werkwoord per spier, in plaats van één zin als "Rug krijgt het meest, kuit niets."
- De uitlegzin onder de kop gaat achter de i.
- Al het andere van 14.5 blijft: elf doelspieren in vier vaste groepen, één schaal, amber alleen onder het minimum, open klappen in de rij, meelifters achter één rij.

## 12. Bouwplan voor een sonnet-bouwer

Drie fasen. Fase 1 is alleen lezen en kan nu; hij verandert geen opslag en geen planning. Fase 2 wacht op de opslag van stap 3 bouwer C. Fase 3 wacht op stap 4 en 5.

### Fase 1: het blad, alleen lezen

Nieuwe bestanden:

- `src/engine/muscleWeek.ts`: puur, geen React, geen opslag, geen klok.
- `src/engine/muscleWeek.test.ts`
- `src/components/forge/useMuscleWeek.ts`: leest `useAppData` en bouwt de invoer.
- `src/components/forge/MuscleWeekSheet.tsx`: het blad, via `ForgeSheet` uit `parts.tsx` (die geeft `useSheetClose`, `ref={sheetRef}` en `<SheetGrip />`).
- `src/components/forge/MuscleWeekStrip.tsx`: het lint.
- `src/components/forge/MuscleBar.tsx`: één balk.
- `src/components/forge/MuscleWeekEntry.tsx`: de rij voor Week en de kaart voor Forge.
- `src/components/forge/muscleWeek.render.test.ts`

Bestaande bestanden die een regel krijgen: `src/pages/Week.tsx` (de rij in "Meer over deze week"), `src/pages/Forge.tsx` (de kaart bovenaan). Verder niets. `muscleBudget.ts` verandert niet.

De engine, in `muscleWeek.ts`:

```ts
export const MUSCLE_WEEK_GROUPS: readonly { key: 'rug' | 'borst' | 'armen' | 'benen'; title: string; muscles: readonly MuscleGroup[] }[];

export interface WeekDayIn {
  date: string;
  // Krachttrainingen op deze dag. `done`: er wijst een SessionLog naar.
  strength: { id: string; name: string; done: boolean; value: Budget; parts: { name: string; value: Budget }[] }[];
  // Andere sport: 1 beenzwaar, 0,5 matig, 0 licht of bovenlichaam.
  other: { kind: 'loop' | 'wandeling' | 'tocht' | 'sport'; label: string; done: boolean; legLoad: 0 | 0.5 | 1 }[];
}

export interface MuscleWeekRow {
  muscle: MuscleGroup;
  label: string;
  done: number;
  planned: number;
  target: number;
  belowMin: boolean;
  off: boolean; // doel 0 op een doelspier
  segments: { kind: 'done' | 'planned'; value: number; selected: boolean }[];
  days: { date: string; done: boolean; parts: { name: string; sets: number; helper: boolean }[] }[];
  numberText: string; // "6 / 10", "3,5" of ""
  ariaLabel: string;
}

export interface MuscleWeekView {
  verdict: { word: 'Een gat' | 'Gaten' | 'Scheef' | 'In balans' | 'Nog leeg'; line: string; warn: boolean; firstMuscle?: MuscleGroup };
  next?: { id: string; dayLabel: string; name: string; line: string };
  strip: { date: string; dayLabel: string; today: boolean; strengthIds: string[]; state: 'done' | 'planned' | 'none'; other?: { kind: string; legHeavy: boolean; done: boolean } }[];
  groups: { key: string; title: string; note?: string; rows: MuscleWeekRow[] }[];
  others: MuscleWeekRow[];
  scale: number;
  legDays: number;
  unknownSets: number;
}

export function weekPerMuscle(args: { today: string; weekStart: string; days: readonly WeekDayIn[]; targets: Budget; selectedId?: string; unknownSets?: number }): MuscleWeekView;
export function monthPerMuscle(args: { today: string; weeks: readonly WeekVolume[]; targets: Budget; lightWeeks?: readonly string[] }): MuscleWeekView;
export function formatSets(n: number): string; // halven, komma
```

Regels voor de bouwer:

- Per spier `budgetLine(done, targets, muscle, planned)`; `belowMin` komt daaruit en nergens anders vandaan.
- Doelspier is: `targets[m] > 0`, of `TARGET_MUSCLES` bevat hem (dan `off` bij doel 0). De rest is Overig. Een meelifter met een doel gaat naar de groep Benen als hij in `MUSCLE_GROUPS` voor `core` staat, anders naar Rug.
- `selectedId` leeg: de eerste krachttraining met `done` onwaar op of na `today`. Geen: geen `next` en geen `selected`.
- Stukken van dezelfde soort die naast elkaar liggen en niet gekozen zijn, worden één stuk.
- Het oordeel volgt 3.3 letterlijk; de grenzen 1,3 en 0,7 staan als benoemde constanten bovenaan met [Gok] erbij.
- Alle teksten van 3.3, 3.4, 6 en 9 staan in dit bestand als functies die een zin teruggeven, zodat de tests ze letterlijk kunnen vergelijken. Geen gedachtestreepjes.
- In fase 1 is `targets` gewoon `referenceTargets()`: elke doelspier op 10. De noot bij Benen en de strepen op 6 komen uit `legsForRunLoad(targets, legDays)`; `legDays` is de som van `legLoad` in de week, afgerond naar beneden voor de regel en als getal met een komma in de tekst.

De hook `useMuscleWeek(view: 'week' | 'next' | 'month', selectedId?)`:

- Gedaan per dag uit de krachtlogs van de week, met dezelfde telling als `muscleVolumeForWeek` (alleen zware sets, `effectiveStrengthData`, evenwicht telt niet). De som over de dagen moet per spier gelijk zijn aan `muscleVolumeForWeek`; daar staat een test op. Het is netjes om in `muscleVolume.ts` de telling van één log als eigen functie uit te lichten, als de bestaande tests daarbij groen blijven.
- Gepland per training via `forgeSlotsFor(template, strengthModel, date)` en `sessionValue`, nooit rechtstreeks uit `template.exercises` (A4). Alleen sessies op of na vandaag zonder log en niet overgeslagen.
- Andere sport uit geplande en gelogde sessies die geen kracht zijn; `legLoad` uit `stressProfileOf` en `legRestHours` in `sportStress.ts`: rust 48 of 72 uur is 1, benen matig is 0,5, anders 0.

De componenten:

```ts
MuscleWeekSheet({ onClose, initialView = 'week', initialSelectedId }: { onClose: () => void; initialView?: 'week' | 'next' | 'month'; initialSelectedId?: string })
MuscleWeekStrip({ strip, selectedId, onSelect, onOther }: { strip: MuscleWeekView['strip']; selectedId?: string; onSelect: (id: string) => void; onOther: (date: string) => void })
MuscleBar({ segments, target, scale, muted }: { segments: MuscleWeekRow['segments']; target: number; scale: number; muted?: boolean })
MuscleWeekEntry({ place }: { place: 'week' | 'forge' })
```

- De keuze van weergave en de open rij bewaar je met `usePageState`, zodat ze een bezoek aan een andere pagina overleven.
- `MuscleBar` rekent breedtes in procenten van `scale` en zet `transition: width 200ms ease-out` alleen op de stukken; kijk in `src/index.css` hoe `data-motion` Rustig en Uit afdwingt en volg dat.
- Geen `PrimaryButton` in fase 1: er is nog geen voorstel. De knop "Wat als" en de rij naar Je krachtweek staan er nog niet; geen dode knoppen.

Tests in `muscleWeek.test.ts`:

- Gepland telt alleen sessies die nog komen; een gemiste of overgeslagen training telt niet.
- De som van gedaan per dag is per spier gelijk aan `muscleVolumeForWeek` op een nagemaakte week.
- Een nagemaakte scheve week van drie dagen (duwen, trekken, benen): oordeel "Een gat" met "Onder 4 sets: kuiten."; na een geplande kuitheffing "Scheef" of "In balans".
- Maandag zonder logs met een vol plan is nooit "Gaten" alleen omdat er niets gedaan is.
- Geen plan en geen logs geeft "Nog leeg" en geen rijen.
- Een meelifter is nooit `belowMin` en staat in `others`; tibialis met doel 2 staat bij Benen.
- Een doelspier met doel 0 is `off`, telt niet in het oordeel en is nooit `belowMin`.
- Drie beenzware dagen: de strepen van quadriceps, hamstrings en bilspieren op 6, kuiten niet, en de noot bij Benen klopt letterlijk; 2,5 geeft "2,5 beendagen buiten kracht" en geen onderhoud.
- De schaal is minstens 14, even, en nooit kleiner dan het hoogste getal.
- De gekozen training is standaard de eerstvolgende; met `selectedId` van een gedane training is dat stuk `done` en `selected`.
- `formatSets`: 6,25 wordt "6,5", 6 wordt "6", 0 wordt "0".
- `monthPerMuscle`: vier weken opgeteld, doel maal vier, een lichte week telt half in het doel, minder dan vier weken geeft de regel "Over 2 weken, nog geen 4."
- Geen zin bevat U+2013 of U+2014, en geen zin bevat "minimum" of "genoeg".

Tests in `muscleWeek.render.test.ts` (zelfde vorm als `sessionChoice.render.test.ts`, met `renderToStaticMarkup`):

- Het blad toont de titel, de drie keuzes, het oordeel en vier groepskopjes in de vaste volgorde.
- Elke rij en elke lintcel heeft `min-h-[44px]` of de vaste hoogte van 44 px; geen `text-[10px]` of `text-[11px]` in de bron (`?raw`).
- Geen hex of rgba in de vier nieuwe componenten (`?raw`).
- Geen `PrimaryButton` in fase 1.
- De ingang heeft `data-sheet-from`.
- `sheetDrag.scan.test.ts` blijft groen.

Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk` (nieuw: een kaart voor het blad, een regel op Week en op Forge; elk verschil verklaard). Poort: UI-wijziging, dus Lookout op 360, 390 en 412 px, en Pathfinder omdat het een nieuw scherm is. Golden A tot en met E bewegen niet.

### Fase 2: kiezen (na de opslag van stap 3 bouwer C)

- Nieuw `src/components/forge/MuscleSetupSheet.tsx` (5.2) en de stand in de open rij (5.3).
- `useMuscleWeek` leest doel, focus, stand per spier en slim of vast uit `strengthModel` en bouwt `targets` met `referenceTargets`, `focusTargets` en `legsForRunLoad`.
- De instellingen zelf (verklaring in `settingsDefs/forge.ts`, waarde in `settingsSummary.ts`) horen bij bouwer C; dit blad schrijft dezelfde waarden.
- Tests: focus kiezen schrijft niets voor Akkoord; een stand wisselen schrijft meteen en verschuift de streep; "Train ik niet" geeft `off`; "Terug naar advies" haalt de eigen keuze weg; het blad heeft precies één `PrimaryButton`, en alleen als er een focus gekozen is.

### Fase 3: voorstel, zelf aangepast en wat als (na stap 4 en 5)

- Nieuw `src/components/forge/BudgetProposalSheet.tsx` (7.1), de lijst "Forge paste aan" met Terugdraaien (7.2), de melding via `ChangeNotice`, en de knop naar `WhatIfSheet` (8).
- Zinnen uit `forgeReasons.ts`; terugdraaien schrijft een nieuwe regel in `budgetChanges`.
- Tests: in vast is de lijst altijd leeg; een wijziging in de lopende week komt nooit in de lijst; doel, focus, dagen, hoofdoefening en rustweek komen nooit in de lijst; na Terugdraaien staat de oude waarde terug en zijn er twee regels in `budgetChanges`; het scherm heeft hoogstens één gevulde mint knop.

## 13. Open vragen voor de eigenaar

Zonder antwoord geldt het advies.

1. **Hoofdingang.** Advies: een rij op Week, plus een kaart op de Forge-pagina. Alternatief: alleen Forge. Week is waar je plant en waar de vraag speelt.
2. **Mint voor de gekozen training in de balken.** Advies: ja. Het wijkt af van 14.5 (neutrale balken), maar het is wat het scherm in twee seconden laat antwoorden.
3. **Focus op één spier** (alleen biceps) naast focus op een groep (armen). Advies: groepen voorop, één spier achter "Eén spier kiezen". Zo blijft de eerste keuze kort.
4. **Wat het doel Lopen en bergen met de standen doet.** Advies: benen op kracht, kuiten op groei, bovenlichaam op onderhoud, alles per spier te overschrijven. Dit is een gok; een Scout kan het toetsen voor fase 2.
5. **Het getal rechts.** Advies: gedaan tegen doel ("6 / 10"), met gepland alleen in de balk. Alternatief: waar de week op eindigt. Gedaan is eerlijker; de balk toont de rest.
6. **De woorden van het oordeel**: In balans, Scheef, Een gat, Gaten, Nog leeg. Advies: zo houden; droog en zonder verwijt.

## 14. Bronnen

Geen nieuw onderzoek. Gebruikt: `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` (4 tot 8, 13, 14), `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`, `docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md` (S1, S2), `docs/visie/Forge zonder vast schema.md` (stap 2), `docs/architectuur/ontwerp-en-tokens.md`, `docs/werkbriefjes/bediening-en-beweging.md`, `docs/beslissingen/2026-11-09-stem-van-ascend.md` en `src/engine/muscleBudget.ts`.
