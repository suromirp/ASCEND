# Ontwerp: Forge volume en eerlijkheid

Ontwerpronde op verzoek van de eigenaar, 14 december 2026. Drie punten die voor hem één vraag zijn: Forge moet eerlijk en logisch zijn over wat hij kan doen en wat het schat.

- I-429: Hoeveel over na een set op Uit. Nergens staat wat dat kost.
- I-430: het Krachtblok rekent vanaf het doel, niet vanaf wat je deed; de sets per training kunnen in één stap bijna verdubbelen.
- I-426: beenvolume naast hardlopen, met een beendag die niet elke week doorgaat.

Dit is een ontwerp, geen besluit. Er is niets gebouwd en niets in `src/` gewijzigd. De drie besluiten die erbij horen staan in `docs/beslissingen/` met status voorgesteld: `2026-12-14-hoeveel-over-eerlijk.md`, `2026-12-14-opbouw-per-training.md` en `2026-12-14-tweede-beenmoment.md`. Alle getallen in dit document zijn nagemaakt of gerekend op het standaardprogramma; er staat geen gegeven van de eigenaar in.

Labels zoals in de onderzoeksrapporten. [Zeker]: zelf in de code gelezen of doorgerekend, of een meta-analyse. [Waarschijnlijk]: een enkele studie of een sterke afleiding. [Gok]: praktijk, of een getal dat ik kies. Het deel over wat de code doet is zeker. Elk nieuw getal in het ontwerp is een gok; dat staat er steeds bij.

Gelezen: `CLAUDE.md`, de kennisindex, de werkbriefjes Forge en planning, *Forge beenvolume naast hardlopen 2026-12-14* (staat op de tak `claude/onderzoek-forge-benen`, nog niet op main), *Sets per training en per week 2026-12-13*, *Krachtplanning onafhankelijk oordeel 2026-12-13*, *RIR en RPE in krachtapps*, *Setrendement en volumeprofiel 2026-12-11*, *Kaart Krachtblok en planner 2026-12-11*, en de besluiten `2026-11-08-forge-afvinken-doel`, `2026-11-09-forge-review-afvinken`, `2026-11-09-hoe-goed-kent-forge-je`, `2026-11-11-forge-kern-zichtbaar`, `2026-12-12-opbouw-krachtblok`, `2026-12-12-forge-zet-zwaarder-zelf`, `2026-12-13-een-telwijze-voor-sets` en `2026-12-13-forge-leest-vermoeidheid-en-uitleg-kent-je`.

## 0. Het antwoord voorop

Het ongemakkelijke deel eerst.

- De instelling weer aanzetten lost I-429 maar voor een deel op. Het lek zit niet in Uit maar in wat een vinkje betekent: afvinken zegt "gedaan zoals het er staat", met het gevraagde aantal en het doel over. Ook met het advies aan vraagt Forge bij een gewone set alleen iets als je zelf eerst het aantal verlaagt. Wie afvinkt zonder het aantal aan te passen, zegt in beide standen dat hij het haalde. Uit haalt daarbovenop de vraag weg bij precies de sets waar het antwoord het meest telt. [Zeker]
- De opbouw van 12 december begrenst de stap per spier, niet per training. Daardoor kan een training tijdens Rustig opbouwen in één week van 7 naar 14 sets gaan, en van 9 naar 16. Het besluit zegt "hooguit 20 procent of 1 set"; dat klopt per spier en klopt niet voor wat je in de sportschool voelt. [Zeker], doorgerekend in 2.1.
- Het niveau (Beginner, Gevorderd, Ervaren) lezen lost de klacht van I-430 niet op. Het raakt alleen Beginner. Wat de klacht oplost is je eigen historie per training lezen. [Zeker] voor de code, [Waarschijnlijk] voor het gevolg.
- Een tweede beenmoment is voor de eigenaar eerst een vangnet en pas daarna extra volume. Een beendag die de helft van de weken uitvalt geeft de benen gemiddeld eens per twee weken een prikkel, en dat is in het enige onderzoek dat het toetste te weinig om kracht vast te houden. De eerste winst is een beenmoment in elke week, niet meer sets op de dag die uitvalt. [Waarschijnlijk]
- De rode draad door de drie punten: Forge belooft of telt op drie plekken iets wat niet gebeurd is. Een vinkje telt als een gehaalde set. Een blok telt als het volume dat je gaat doen. Een nadruk telt als sets die de week niet kan plannen. Het ontwerp doet op alle drie hetzelfde: zeggen wat er gemeten is, rekenen vanaf wat er gedaan is, en weigeren wat niet past.

## 1. I-429: Hoeveel over na een set op Uit

### 1.1 Wat de eigenaar ervaart en wat de code doet

De eigenaar zette Hoeveel over na een set op Uit en wist niet wat dat kostte. Hij merkte later dat Forge te zwaar schat.

Wat de code doet, alles [Zeker]:

- De instelling staat in `src/engine/settingsDefs/forge.ts` (`rirSnel`) met drie keuzes: Als het anders ging (het advies), Vaker vragen en Uit. Bij Uit staat alleen "Afvinken geeft altijd het doel". De uitleg (`settingsDefs/uitleg/forge.ts`, `forge-rir-snel`) noemt geen kosten.
- Afvinken vult wat leeg is met wat Forge vroeg: `forgeWorkout.ts#fillTicked` zet de herhalingen op het gevraagde aantal en de RIR op het doel, met het merkje `rirAssumed`.
- Met Uit komt de vraag nooit: `ForgeWorkout.tsx` roept `forgeReckon.ts#asksReserve` alleen aan als `quickRir` aan staat. Met het advies vraagt `asksReserve` bij een zware set (doel 0 of 1 over, tot falen), de meetset, minder herhalingen dan gevraagd, 2 of meer boven de bovenkant, de eerste set op een zwaarder gewicht en de eerste drie trainingen van een oefening.
- Hoe een afgevinkte set zonder eigen RIR daarna telt (`assumedSets.ts`, `strengthModel.ts#sessionValue`):
  - Haalde je het gevraagde aantal en vinkte je af, dan is de set "bevestigd" en houdt hij je geschatte kracht vast.
  - Haalde je minder maar paste je het aantal niet aan, dan staat in het log dat je het haalde. De set is bevestigd. Forge kan dit niet zien, in geen enkele stand.
  - Paste je het aantal omlaag aan, dan is de set niet bevestigd en telt hij "zoals altijd": met het doel als RIR. Zes herhalingen waar acht gevraagd waren met doel 2 over rekent als zes met 2 over. Was het in werkelijkheid 0 over, dan schat Forge je kracht ongeveer 5 procent te hoog (rekensom op de formule uit het RIR-verslag, [Gok] voor het getal).
- Wat verder stilvalt zonder eigen RIR: het leren van vermoeidheid per set (`learnFatigue` slaat `rirAssumed` over, dus 3 procent standaard), klaar voor je doel, en de maat Voorspelling in Hoe goed kent Forge je (`forgeCalibration.ts` telt alleen sets met eigen RIR). Het blok zegt dan "Voorspelling: nog te weinig gegevens" en de regel die "te zwaar voorgeschreven" zou melden (`biasLine`) komt nooit. Het blok dat de fout had moeten tonen is door dezelfde instelling blind.
- De stap zwaarder komt bij aangenomen sets nog wel, langs de strengere weg (alle werksets op de bovenkant, of de topset twee keer). Omhoog blijft dus werken; omlaag is wat ontbreekt.

Samengevat: met Uit kan Forge alleen nog omlaag als je zelf een aantal verlaagt, en zelfs dan rekent het te gunstig.

### 1.2 Wat onderzoek en besluiten zeggen

- Alle onderzochte krachtapps laten de inspanning optioneel; niemand dwingt een RIR af (*RIR en RPE in krachtapps*, hoofdstuk 1). [Zeker]
- Mensen schatten hun RIR op ongeveer één herhaling na, het best dicht bij falen, bij zware lasten en weinig herhalingen (Halperin 2022, Refalo 2023, Russo 2025, zelfde rapport hoofdstuk 2). De vraag is dus het meest waard waar het advies hem nu stelt: bij zware sets en bij afwijkingen. [Waarschijnlijk]
- "Afvinken telt als het doel" is in dat rapport veilig genoemd met de twijfelvraag erbij (regel 2: "behalve bij twijfel"). De stand Uit haalt regel 2 weg. Die combinatie is nooit beoordeeld. [Zeker] dat het gat bestaat.
- Het rapport zegt dat rekenen met het doel gemiddeld voorzichtig is, omdat mensen meestal iets meer over hebben dan ze zeggen. Dat gaat over sets die gingen zoals gevraagd. Over een set met minder herhalingen dan gevraagd zegt geen bron iets. [Zeker] dat het gat bestaat.
- Besluit `2026-11-08-forge-afvinken-doel`: "Een aangenomen set die niet bevestigd is, telt zoals hij altijd telde", met als reden dat een mindere dag de kracht omlaag moet blijven trekken. Dat doet hij ook, maar te weinig: hij telt met een reserve die er waarschijnlijk niet was.
- Besluit `2026-11-09-hoe-goed-kent-forge-je`: het blok is alleen tekst en verandert nooit een plan of log. Dat blijft.

### 1.3 Het ontwerp

Wat verandert:

1. De keuze Uit zegt wat hij kost. In `rirSnel`: label blijft Uit, de zin wordt "Forge vraagt nooit. Elke afgevinkte set telt als gehaald, met het doel over." Is Uit gekozen, dan staat in het keuzeblad en in het blad Zo lees je dit in Forge één regel in amber (amber is let op): "Forge meet dan niet of zijn gewichten kloppen. Een mindere dag ziet Forge alleen als je zelf het aantal verlaagt."
2. De uitleg krijgt twee punten. "Wat een vinkje zegt": "Gedaan zoals het er staat. Haalde je minder, verlaag dan eerst het aantal." En "Wat Uit kost": "Forge leert niet hoe snel je moe wordt, meet zijn voorspelling niet, en rekent een zware set alsof hij ging zoals gevraagd."
3. Hoe goed kent Forge je krijgt een vierde regel, bovenaan: wat er gemeten is. Voorbeelden met nagemaakte getallen:
   - "Gemeten: 9 van de 48 sets met wat je zelf over had."
   - Met Uit: "Gemeten: geen set. Hoeveel over staat uit; elke set telt als het doel." Met de tekstknop "Weer vragen". Die zet de instelling op het advies, met de melding "Forge vraagt weer als een set anders ging." en Terugzetten.
   - Als het speelt: "6 sets met minder herhalingen dan gevraagd telden met het doel over."
   - Staan Hoeveel over en de IJkset allebei uit: "Forge meet nu niets zelf." in amber.
   In het blad Per oefening per oefening: "3 gemeten, 9 aangenomen".
4. Een leesregel voor de te korte set. Een werkset zonder eigen RIR met minder herhalingen dan gevraagd telt niet meer met het hele doel over, maar met de helft, naar beneden afgerond (doel 2 wordt 1, doel 3 wordt 1, doel 1 wordt 0). Dat is het spiegelbeeld van regel 4 van het bestaande besluit, waar extra herhalingen ook half tellen. Het is een regel bij het lezen en geldt dus ook voor oude logs; een log wordt niet herschreven. [Gok] voor de helft; zie 1.4 en stap 1 in 1.5.

Wat blijft:

- Het advies blijft Als het anders ging. De vraag blijft één tik en blijft over te slaan.
- Uit blijft bestaan. Zie de afweging hieronder.
- Het blok blijft tekst. De knop Weer vragen verandert een instelling, geen plan en geen log.
- Geen nieuwe instelling. De leesregel valt onder de bestaande instelling Afvinken telt als het doel (aan is het advies; uit is het gedrag van voor 8 november). De eigenaar vroeg in I-411 om minder instellingen, niet meer.

Mag Uit blijven bestaan? Afweging:

- Ervoor: geen enkele app dwingt de vraag af, en de regel in `CLAUDE.md` is dat elke keuze instelbaar is. Wie Forge alleen als logboek gebruikt, wil geen vraag.
- Ertegen: de vraag is al over te slaan, dus Uit bespaart weinig en verbergt veel. En de eigenaar koos het zonder de kosten te kennen.
- Wat de doorslag geeft: Uit weghalen dicht het echte lek niet. Wie afvinkt zonder het aantal aan te passen, krijgt ook met het advies geen vraag. Weghalen zou voelen als een oplossing en is het niet. De kosten zichtbaar maken, de te korte set eerlijker lezen en tonen wat er gemeten is, werkt in elke stand.

Mijn advies: Uit blijft, met de kosten erbij. Of hij later toch weg mag, hoort bij de opruiming van I-411 en is een keuze van de eigenaar (hoofdstuk 5).

### 1.4 Risico's en wat nooit mag

- Historie is append-only. De leesregel verandert geen log. Het blok telt uit velden die er al staan (`rirAssumed`, `repsAsked`); een oud log zonder `repsAsked` leest tegen de onderkant van het bereik, zoals nu, en wordt nooit geraden.
- De leesregel verlaagt de geschatte kracht bij oefeningen met te korte aangenomen sets. Het voorschrift van de volgende training kan dus lichter worden. Dat is geen wijziging van de planning (zelfde lijn als het besluit van 8 november), maar het mag niet onopgemerkt gaan: één keer een melding op de Forge-pagina, "Forge rekent sets waarin je minder haalde dan gevraagd voortaan voorzichtiger. Je gewichten kunnen iets zakken." met Begrepen.
- De helft kan te streng zijn voor wie volgens het boekje stopt op 2 over met minder herhalingen. Daarom eerst meten (stap 1) en de drempel als benoemde constante naast de andere in `assumedSets.ts`.
- Regel 3 van het bestaande besluit (de set ervoor verliest bevestigd als de volgende 2 of meer tekortkomt) blijft; samen met de nieuwe regel mag één slechte set niet dubbel tellen. Test dat de kracht van een training nooit onder de laagste meting van die training zakt.
- De stille toets "raak" (`prescriptionCheck.ts`) is gesleuteld op de modelinstellingen (`checkModelKey`); de nieuwe regel hoort in die sleutel, anders vergelijkt hij oud met nieuw.
- Nooit: een instelling van de eigenaar stil omzetten. Weer vragen is zijn tik.

### 1.5 Bouwstappen

1. Meten, niets bouwen (Scout, skill `naspelen`, alleen in de scratchpad). Tel in de back-up: werksets met eigen RIR, bevestigd, en te kort zonder eigen RIR; en reken "raak" na met de te korte set op het doel, op de helft en op 0. Alleen de conclusie komt in de repo, geen getallen.
2. De teksten: `settingsDefs/forge.ts` (`rirSnel`), `settingsDefs/uitleg/forge.ts`, de amber regel in `ForgeGroup.tsx` en `ForgeReadSheet.tsx`. Tests: `settingsSummary.test.ts`, `settingsLayout.test.ts`, `forgeLeesInstellingen.test.ts`. Poort: de controles en één screenshot.
3. Het blok: `engine/forgeCalibration.ts` (telling `measured`, de regels, de stand van Hoeveel over en IJkset als invoer zodat de functie puur blijft) en `components/forge/ForgeKnowsYou.tsx`. Tests in `forgeCalibration.test.ts`, een rendertest voor de knop met tijdsgrens en zichtbare uitkomst. Poort: Lookout.
4. De leesregel, na stap 1: `engine/assumedSets.ts` (constante en functie), `engine/strengthModel.ts` (`sessionValue` en de weg van een niet bevestigde set), `prescriptionCheck.ts` (`checkModelKey`), de eenmalige melding. Tests: `assumedSets.test.ts`, `forgeTopSet.test.ts`, een test dat een log niet verandert, en de dubbeltelling uit 1.4. Poort: Warden en Lookout.

Stap 2 kan vandaag. Stap 3 en 1 kunnen naast elkaar. Stap 4 wacht op 1.

### 1.6 Wat de eigenaar beslist

Staat in hoofdstuk 5, keuzes 1 en 2.

## 2. I-430: het Krachtblok vanaf je eigen historie

### 2.1 Wat de eigenaar ervaart en wat de code doet

De eigenaar ziet een blok dat vanaf het doel rekent en trainingen waarin het aantal sets in één stap bijna verdubbelt.

Wat de code doet, alles [Zeker]:

- De wizard bouwt de week uit het doel per spier, de nadruk, de minuten en Sets per training (`weekFromRules.ts`, `focusPlan.ts`). Bij Akkoord worden de trainingen op het volle volume opgeslagen. Wat je deed speelt daar geen rol.
- Sinds 12 december is er de opbouw (`strengthRamp.ts`, besluit `2026-12-12-opbouw-krachtblok`): week 1 begint per spier op de mediaan van je laatste vier weken met logs (`muscleBudget.ts#currentLevel`), en elke week komt er per spier hooguit het ingestelde percentage of 1 set bij, gerekend op wat je deed (`rampGrow`). Dit ontwerp bouwt daarop voort; de bewering "rekent niet vanaf wat je deed" klopt dus niet meer voor een nieuw blok met Rustig opbouwen.
- De opbouw geldt alleen voor een nieuw blok waar bij Akkoord Rustig opbouwen is gekozen. Een blok van voor 12 december, een blok met Meteen vol, of de instelling uit: meteen het volle volume, en er is geen weg om een lopend blok alsnog te laten aansluiten.
- De stap is begrensd per spier, niet per training. Drie dingen maken de stap per training groot:
  - Eén set erbij op een basis van één tot drie sets is 33 tot 100 procent.
  - Per oefening wordt naar boven afgerond met minstens 1 set (`lightWeek.ts#lightSets`, via `rampSlot`). Oefeningen van drie sets springen allemaal tegelijk van 1 naar 2 zodra het deel boven een derde komt.
  - Een oefening volgt de verste van zijn hoofdspieren (`rampSlotFactor` neemt het hoogste deel).
- Doorgerekend met een tijdelijke test (daarna verwijderd) op de drie krachttrainingen van het standaardprogramma, volle volume 23, 22 en 23 sets, stap 20 procent, en elke week alles gedaan: vanaf niets gaat een training 7, 14, 20, 23 sets (plus 100 en plus 43 procent). Vanaf 30 procent: 9, 16, 23 (plus 77 en plus 46 procent). Vanaf de helft: 14, 20, 23 (plus 43 procent). Na twee tot drie weken staat het volle blok er.
- Wie elke week de helft van de oefeningen doet, krijgt in dezelfde rekening toch 19 tot 20 sets per training voorgeschreven, en dat blijft zo. Het doel zakt nooit (`rampWeek` neemt het hoogste van vorige week en een stap op wat je deed). Dit is punt 8 uit *Krachtplanning onafhankelijk oordeel*. De manier waarop ik "de helft doen" nabootste (de eerste helft van de oefeningen) is een aanname.
- "Deze week volle volume" springt in één tik naar het volle blok. Dat is een eigen keuze, maar de knop noemt geen getal.
- Het niveau wordt niet gelezen: `focusPlan.ts` kent `groupLevels` (Beginner begrenst rug, borst en benen op Normaal 8 en Meer 12), maar buiten de tests geeft geen aanroeper ze mee. Het werkbriefje Forge zegt hetzelfde.

### 2.2 Wat onderzoek en besluiten zeggen

- Beginnen bij je eigen volume en van daaruit verhogen gaf vaker meetbare groei dan een vast groepsvolume (Scarpelli e.a. 2022, in *Setrendement en volumeprofiel*). [Waarschijnlijk] voor de richting; de factor is niet bevestigd.
- Naar een veilig tempo van opbouwen in sets is geen onderzoek (*Setrendement en volumeprofiel*, hoofdstuk 4). De 20 procent en de 1 set zijn praktijk. [Zeker] dat het gat bestaat.
- De helft van de geplande sets geeft ongeveer 61 tot 65 procent van de groei (Pelland, gecorrigeerd in *Krachtplanning onafhankelijk oordeel*, punt 1). Een kleiner plan dat je uitvoert verliest dus weinig tegen een groot plan dat je half doet, en het meet geen tekort af dat er nauwelijks is. [Waarschijnlijk]
- *Sets per training en per week*, Plan en uitvoering: blijft het gedane werk drie sessies onder ongeveer 70 procent van het plan, stel dan met Akkoord een kleiner plan voor, niet inhalen. [Gok] voor de drempel.
- *Krachtplanning onafhankelijk oordeel*, stap 8: de opbouw moet ook kunnen vastzetten, als voorstel met Akkoord. In de backlog staat dat als I-418 stap 8.
- Besluit `2026-12-12-opbouw-krachtblok`: de stap op het gedane volume, het doel zakt nooit, de opbouw is deel van het Akkoord, twee lezers en één rekenregel. Dat blijft de basis.
- Besluit `2026-12-13-een-telwijze-voor-sets`: Sets per training telt sets zoals je ze doet. De nieuwe grens hieronder telt in dezelfde munt.
- De regel in `CLAUDE.md`: het doel blijft het doel; wat de planning inhoudelijk verandert is een voorstel met Akkoord.

### 2.3 Het ontwerp

Wat verandert:

1. Een tweede grens, per training. Tijdens de opbouw krijgt een training hooguit 2 sets of het ingestelde percentage meer dan wat je de laatste keer in die training deed, wat het grootst is. De strengste van de twee grenzen (per spier, per training) wint. Past het niet, dan gaan sets weg in de volgorde die Wat eerst weggaat al kiest, nooit onder 1 per oefening.
   - Week 1 van een nieuw blok heeft geen "laatste keer". Daar geldt de mediaan van het aantal werksets per krachttraining over je laatste vier weken met logs, plus dezelfde stap. Zonder historie blijft week 1 wat hij nu is: 1 set per oefening.
   - Met dezelfde nagemaakte invoer wordt 7, 14, 20, 23 dan 7, 9, 11, 13, 15, 18, 21, 23. Vanaf de helft: 14, 16, 19, 22, 23. Langzamer, en nooit een verdubbeling.
   - [Gok] voor de 2 sets; het sluit aan bij de stap van 2 sets die `stepTargets` al kent.
2. Geen nieuwe instelling. Hoeveel erbij per week (10, 15 of 20 procent, advies 20) geldt voor beide grenzen. De zin wordt: "Hoeveel een spier en een training per week hooguit groeien. Altijd minstens 1 set per spier en 2 per training."
3. De regel boven de training noemt getallen: "Opbouw, week 3. 13 sets, het volle blok is 23." De knop wordt "Deze week volle volume: 23 sets".
4. Het overzicht van de wizard toont week 1 naast het volle blok per training: "Week 1: 12, 11 en 12 sets. Het volle blok: 20, 18 en 20 sets." De zin "na ongeveer n weken" rekent met dezelfde twee grenzen.
5. Een lopend blok laten aansluiten, als voorstel met Akkoord. Twee voorstellen, nooit tegelijk en hoogstens één per vier weken per blok:
   - Opbouw starten in een blok zonder opbouw. Als je in drie weken met krachtlogs achter elkaar onder ongeveer 70 procent van de geplande sets bleef. Tekst: "Je deed de laatste drie weken ongeveer 12 sets per training. Je blok vraagt 20. Opbouwen vanaf 12? Elke week komt er iets bij. Je doel blijft je doel." Akkoord, Liever niet.
   - Vastzetten in een blok met opbouw. Als het gedane werk drie weken met krachtlogs onder ongeveer 70 procent van het opbouwdoel bleef. Tekst: "Je doet al drie weken ongeveer 12 sets per training. Vastzetten op 12? Het blok groeit dan niet verder tot je Opbouw hervatten tikt." Akkoord, Liever niet.
   - Liever niet wordt per blok onthouden. Eén tik terug: Opbouw hervatten, of Opbouw stoppen.
   - Geen eigen schakelaar: de voorstellen vallen onder Rustig opbouwen bij een nieuw blok (uit is geen opbouw en geen voorstel).
6. Het niveau lezen bij een nieuw blok. De wizard geeft het niveau van de start van het blok mee aan `focusPlan` (de functie bestaat al in `strengthLevel.ts`). Alleen een blok dat na deze bouw is aangenomen leest het; dat staat als vlag bij het blok. Het gevolg is klein: alleen Beginner krijgt lagere doelen voor rug, borst en benen. Het blad Je niveau mag dat dan ook zeggen.

Wat blijft:

- Het doel blijft het doel. De trainingen worden op het volle volume opgeslagen; de opbouw is een markering die Forge en Week per spier lezen.
- Het doel zakt nooit vanzelf. Vastzetten kan alleen met Akkoord.
- Rustig opbouwen of Meteen vol blijft een keuze bij het Akkoord op het blok.
- Een lichte week en Rustig terug gaan voor.

### 2.4 Risico's en wat nooit mag

- Een lopende opbouw mag niet stil anders gaan rekenen. De grens per training geldt daarom alleen voor een opbouw die na deze bouw is aangenomen of via een voorstel is gestart (een versieveld op de opbouw, optioneel en alleen erbij). Een oudere opbouw rekent zoals hij deed.
- Eén rekenregel, twee lezers. Forge en Week per spier moeten dezelfde sets zien. De grens per training hoort dus in de ene functie die de oefeningen van een training tijdens de opbouw geeft, en beide lezers roepen die aan. Dit is de grootste valkuil: een grens die alleen in het trainingsscherm zit, laat Week per spier iets anders tonen.
- `lightSets` wordt gedeeld met de lichte week en Rustig terug. Niet aanpassen; de nieuwe grens komt erna.
- Opgeslagen vorm: de vlag op de opbouw, de rijen voor starten, vastzetten en hervatten (alleen erbij, met `undoneAt` zoals de lichte week) en de vlag voor het niveau zijn nieuwe optionele velden in `forgePlan[blok]`. Het besluit van 12 december las zulke velden via `cleanForgePlan` zonder migratiestap. Warden beslist of dat hier weer volstaat; in elk geval een test dat een oude back-up ongewijzigd inleest en dat samenvoegen van blokken de rijen uit de opslag neemt, nooit uit het concept.
- De golden scenario's A en C bewegen niet: dit raakt alleen gegenereerde krachtblokken met een opbouw. De bouwer draait ze en `setsInvarianten.test.ts`.
- Niet gedaan en niet gelogd zijn voor de app hetzelfde. Volgens de backlog (I-418, stap 1) is gemeten dat bij de eigenaar de staart van de training wegvalt; de voorstellen gaan daarvan uit. Blijkt het loggen het probleem, dan helpt een kleiner plan niet.
- Een week zonder krachtlog telt niet mee voor de drie weken; vakantie en ziek geven dus geen voorstel.
- Nooit: een blok stil kleiner maken, een doel verlagen, of een voorstel herhalen na Liever niet.

### 2.5 Bouwstappen

1. De grens per training: `engine/strengthRamp.ts` (de functie voor de oefeningen van een training, de versie op de opbouw, `rampPreview`), `engine/muscleBudget.ts` (de mediaan van sets per training naast `currentLevel`), `engine/strengthSettings.ts` (het veld, `cleanForgePlan`), de twee lezers `ForgeWorkout.tsx` met `ForgeIntro.tsx` en `components/forge/useMuscleWeek.ts`, de wizard `components/krachtblok/useWizard.ts` en `OverviewStep.tsx`, de zin in `settingsDefs/forge.ts`. Tests: `strengthRamp.test.ts`, een nieuwe invariant in `setsInvarianten.test.ts` ("tijdens de opbouw groeit een training per week nooit meer dan 2 sets of het percentage"), een test dat een oude opbouw gelijk blijft. Poort: Warden en Lookout.
2. De twee voorstellen: een pure functie in `engine/` (naast `blockEnd.ts`, die het voorstel voor de lichte week al doet), schrijven via de bestaande weg voor `forgePlan` (vers gelezen, alleen erbij; `krachtblokAccept.ts` voor samenvoegen), tonen op de Krachtblok-pagina en boven de training. Tests: drempel, weken zonder log, Liever niet, één tik terug, tijdsgrens op de knop. Poort: Warden en Lookout; Pathfinder vooraf voor de plek, omdat er al voorstellen op die plekken staan.
3. Het niveau lezen: `krachtblokDraft.ts`, `krachtblokWizard.ts`, `forgeSlim.ts#weekAimTargets`, de vlag bij het blok, de zin in het blad Je niveau. Tests: `focusPlanLevel.test.ts` bestaat; erbij een test dat een blok zonder vlag gelijk blijft. Poort: Warden en Lookout.

Stap 1 eerst. Stap 2 lost het lopende blok van de eigenaar op en is daarom belangrijker dan stap 3.

### 2.6 Wat de eigenaar beslist

Staat in hoofdstuk 5, keuzes 3 en 4.

## 3. I-426: beenvolume naast hardlopen

### 3.1 Wat de eigenaar ervaart en wat de code doet

De eigenaar heeft drie krachttrainingen: twee voor het bovenlichaam en één beendag, naast drie looptrainingen waarvan twee beenzwaar. Hij wil sterker en zwaarder worden, een snellere 10 km en klaar zijn voor een lange rugzaktocht. Zijn ene beendag gaat lang niet elke week door.

Wat de code doet staat volledig in *Forge beenvolume naast hardlopen 2026-12-14*, hoofdstuk 3, daar doorgerekend. Kort, [Zeker]:

- Bij twee of meer zware loopdagen kiest de opzet bij drie trainingen boven, onder, boven (`blockLayout.ts#dayKindsFor`). De ene beendag komt dus uit de loopweek, niet uit een keuze voor het bovenlichaam. De app zegt dat nergens.
- Benen op Meer wordt dan geweigerd (`focusPlan.ts`, reden lopen). Met Benen sparen bij veel lopen uit belooft het plan 15 sets, plant de week er 10 (het plafond van 10 per spier per training) en kost het de borst zijn plek op Meer.
- De beendag is 18 sets in één training. Een tweede beenmoment bestaat alleen als vierde training of als opzet heel lichaam met twee zware beendagen.

Wat dit ontwerp eraan toevoegt: bij een beendag die uitvalt is er die week geen enkele beenprikkel uit kracht. De week kent geen vangnet.

### 3.2 Wat onderzoek en besluiten zeggen

Uit het Fable-onderzoek, niet opnieuw gelezen:

- Lopen kost gemiddeld geen spiergroei en geen maximale kracht; de ruimte die op is zit in het herstel tussen zware beenprikkels. [Zeker] voor het gemiddelde.
- Voor groei is ongeveer 10 sets per spier per week genoeg en is meer dan ongeveer 10 per training weinig waard; frequentie telt voor groei nauwelijks, voor kracht wel. [Zeker] en [Waarschijnlijk]
- Lopers worden sneller van zwaar en weinig, niet van veel. [Waarschijnlijk]
- Eén krachtsessie per week houdt beenkracht ongeveer twaalf weken vast; eens per twee weken was niet genoeg (Rønnestad 2010 en 2011, alleen een zoekresultaat gezien, wielrenners en voetballers). [Waarschijnlijk]
- Hoeveel beensets je naast een loopweek kunt herstellen is nooit gemeten. Elke grens in de app is praktijk. [Zeker] dat het gat bestaat.
- Lichte beenkracht (ruime marge, weinig sets) is vrij te plaatsen; geen studie spreekt het tegen, geen studie toetst het. [Gok]

Wat het uitvallen eraan verandert, mijn afleiding:

- Een beendag die de helft van de weken uitvalt is gemiddeld eens per twee weken. Dat is precies de frequentie die in Rønnestad 2011 tekortschoot. De eerste vraag is dus niet hoe de benen meer krijgen, maar hoe ze elke week iets krijgen. [Waarschijnlijk]
- Een training van 18 sets op vermoeide loopbenen is de training die het makkelijkst sneuvelt. Verdeel je hetzelfde weekdoel over een kortere zware dag en een licht moment, dan is de zware dag kleiner en heeft de week een vangnet. Dat een kleinere dag vaker doorgaat is aannemelijk maar niet gemeten. [Gok]

Besluiten die gelden: Benen sparen bij veel lopen (advies aan), de harde regel dat een zware beendag nooit op of de dag voor een zware loop staat, het plafond van 10 per spier per training, kansen met gegevens (elk signaal instelbaar, plant nooit zelf), en zonder doel (golden A en C bewegen niet).

### 3.3 Het ontwerp

Ik neem de vijf voorstellen uit het onderzoek over (6.1 tot 6.5) en wijk op twee punten af; die staan in hoofdstuk 6.

1. Eerlijke weigering. Een groep op Meer krijgt in de week minstens één set meer dan op Normaal, of wordt geweigerd met een reden. De ruimte van een streek is ook begrensd op het aantal dagen keer het plafond per spier. Tekst: "Benen op Meer past niet op één beendag. Meer vraagt een tweede beenmoment." Dit wordt een invariant.
2. De reden van de ene beendag. Op de Krachtblok-pagina bij Je trainingen: "Eén beendag, omdat je week twee zware loopdagen heeft."
3. Een opzet met een tweede, licht beenmoment bij drie trainingen: boven met lichte benen, onder, boven. De dagsoort bestaat al (`heel_licht`). Het weekdoel per spier blijft gelijk; de zware dag wordt ongeveer 6 tot 7 sets per spier, het lichte moment 3 tot 4. Automatisch kiest deze opzet bij drie trainingen, twee of meer zware loopdagen en een blok met niveaus. Bij een loop- of bergdoel bevat het lichte moment één eenbenige oefening en de kuit met gebogen knie, met ruime marge. [Gok] voor de inhoud en de verdeling.
4. Eén instelling in Forge, Rekenmodel, naast Benen sparen bij veel lopen. Titel: Tweede beenmoment naast lopen. Zin: "Bij twee of meer zware loopdagen krijgen je benen een tweede, licht moment in een boventraining." Keuzes: Licht in een boventraining (het advies) en Uit.
5. Een voorstel met Akkoord in een lopend blok, via het bestaande mechanisme van Spieren voor de berg (`engine/addedExercises.ts`). Het komt als het blok één beendag heeft, de week twee of meer zware loopdagen heeft, er een loop- of bergdoel loopt, en één van twee dingen waar is: de beendag zit voor een beenspier op het plafond, of de beendag viel in twee van de laatste vier weken met krachtlogs uit. Teksten:
   - "Tweede beenmoment. Je benen staan op één dag en die is vol. Twee lichte beenoefeningen erbij in Bovenlichaam A, samen 4 sets."
   - Bij uitval: "Tweede beenmoment. Je beendag ging twee van de laatste vier weken niet door. Twee lichte beenoefeningen erbij in Bovenlichaam A, samen 4 sets. Dan krijgen je benen elke week iets."
   - Akkoord, Liever niet. Eén tik haalt de oefeningen weer weg. Hoogstens één keer per blok gevraagd.
   - De tweede aanleiding is een signaal uit gegevens en valt onder de instelling van punt 4: staat die uit, dan komt het voorstel niet.

Wat blijft:

- Drie trainingen blijven drie trainingen; er komt geen dag bij.
- Benen sparen bij veel lopen en de grens van twee zware loopdagen blijven. Er is geen bewijs voor een andere grens.
- De zware beendag blijft waar de planner hem zet. Het lichte moment komt in de boventraining waar de dag erna geen zware loop staat.

### 3.4 Risico's en wat nooit mag

- De planning verandert nooit stil. Akkoord slaat de opgeloste opzet op; een lopend blok rekent niet opnieuw. Het voorstel in een lopend blok voegt alleen toe en verkleint de beendag nooit.
- Golden A en C bewegen niet: de opzet geldt alleen voor gegenereerde blokken met niveaus.
- De ruimte van een training is sinds 13 december begrensd op Sets per training. Vier tot zes beensets in een boventraining gaan ten koste van het bovenlichaam. Bij rug en borst op Meer kan dat een tekort geven. Dat moet de wizard tonen ("meer past niet"), niet verbergen. Dit is de echte prijs van het tweede moment.
- Het lichte moment mag de dag voor een zware loop niet staan en moet licht blijven. Forge zet zwaarder zelf mag het niet ophogen: in het lichte moment geen stap zwaarder binnen de training.
- Een gemiste zware beendag mag niet via Bijvullen of Samenvoegen als zware beensets in een boventraining vlak voor een zware loop belanden. Niet nagelezen of de bestaande regels dat al tegenhouden; de bouwer toetst het.
- Elke grens hier is praktijk. De toets is wat de app al bijhoudt: de beenindex op de ochtend van de heuvels, of de zware loopdagen even goed gaan, en of de gewichten op de beendag blijven stijgen.
- Geen medisch advies. Bij pijn: een arts of fysiotherapeut.

### 3.5 Bouwstappen

1. De eerlijke weigering en de invariant: `engine/focusPlan.ts` (`regionCapacity`, de weigertekst), `setsInvarianten.test.ts`. Klein. Poort: Warden.
2. De regel bij Je trainingen: uit `strengthBlockView`, alleen tekst. Poort: de controles en één screenshot.
3. De opzet en de instelling: `engine/blockLayout.ts` (`layoutsFor(3)`), `weekFromRules.ts`, `krachtblokDraft.ts`, `krachtblokWizard.ts`, de stappen in `components/krachtblok/`, `settingsDefs/forge.ts` met uitleg, `strengthSettings.ts`, `settingsSummary.ts`, `settingsDiff.ts`, `ForgeGroup.tsx`. Tests: de week uit de regels voor de proefweek, de plaatsing, de invarianten, golden A en C. Poort: Warden en Lookout.
4. Het voorstel in een lopend blok: `engine/addedExercises.ts` en de plek waar Spieren voor de berg zijn voorstel toont. Tests: de twee aanleidingen, Liever niet, één tik terug, alles of niets bij het opslaan. Poort: Warden en Lookout.
5. Uitzoeken, niet bouwen (Scout): hoe het wedstrijdblok krachttrainingen inkort, en of Bijvullen en Samenvoegen een gemiste beendag veilig behandelen.

### 3.6 Wat de eigenaar beslist

Staat in hoofdstuk 5, keuzes 5 en 6.

## 4. Volgorde over de drie punten

De volgorde, met de reden:

1. I-429 stap 2, de teksten. Klein en het haalt de boosheid bij de bron weg: de kosten staan er.
2. I-426 stap 1 en 2, de eerlijke weigering en de regel. Klein, en mag naast 1 lopen: andere bestanden.
3. I-429 stap 3, het blok. Tegelijk I-429 stap 1, het meten.
4. I-429 stap 4, de leesregel.
5. I-430 stap 1, de grens per training.
6. I-426 stap 3, de opzet en de instelling.
7. I-430 stap 2 en I-426 stap 4, de voorstellen in een lopend blok. Achter elkaar door één bouwer: ze tonen op dezelfde plekken, en er mag in één week nooit meer dan één voorstel op een blok staan. Volgorde bij samenloop: eerst aansluiten op wat je doet, een week later pas het tweede beenmoment.
8. I-430 stap 3, het niveau. I-426 stap 5, het uitzoeken, kan elk moment.

Bestanden die twee bouwers in conflict brengen:

- `src/engine/settingsDefs/forge.ts`, `settingsDefs/uitleg/forge.ts`, `engine/strengthSettings.ts`, `engine/settingsSummary.ts`, `engine/settingsDiff.ts` en `components/settings/groups/ForgeGroup.tsx`: alle drie de punten. Nooit twee bouwers tegelijk aan een stap met een instelling of uitlegtekst (1, 5, 6).
- `engine/weekFromRules.ts`, `focusPlan.ts`, `forgeSlim.ts`, `krachtblokDraft.ts`, `krachtblokWizard.ts`, `components/krachtblok/` en `setsInvarianten.test.ts` met zijn basisbestand: I-430 en I-426. Stap 5 en 6 nooit naast elkaar; stap 2 raakt `focusPlan.ts` en de invariantentest en moet af zijn voor 5 begint.
- `components/forge/ForgeWorkout.tsx` en `ForgeIntro.tsx`: de melding van I-429 stap 4, de opbouwregel van I-430 en de voorstellen. Na elkaar.
- `engine/strengthModel.ts`, `assumedSets.ts` en `forgeCalibration.ts`: alleen I-429. Vrij naast I-426 stap 1 en 2.
- `docs/app-kaart/` en `docs/kennisindex/`: elke bouwer draait `kaart:vergelijk`; twee takken tegelijk geven hier altijd een samenvoegconflict.

Samenhang met wat al in de backlog staat: I-418 stap 8 (de opbouw kan omlaag) is I-430 stap 2 en hoeft niet nog eens. I-418 stap 5 (bergdoel met twee beenmomenten) is I-426 stap 3. I-418 stap 4 (de sessie in lagen) verandert later welke sets eerst komen; de grens per training telt dan gewoon de kern eerst. I-411 (minder instellingen): dit ontwerp voegt er één toe en geeft twee bestaande een eerlijkere zin.

## 5. Wat de eigenaar beslist

Zes keuzes. Het advies staat voorop; erachter wat er gebeurt zonder antwoord.

1. Mag Hoeveel over op Uit blijven bestaan?
   - Advies: ja, met de kosten erbij en met de regel in Hoe goed kent Forge je. Weghalen dicht het lek niet.
   - Anders: Uit weghalen; wie hem aan had krijgt het advies terug met een melding.
   - Zonder antwoord: Uit blijft, met de nieuwe teksten. De vraag komt terug bij I-411.
2. Hoe telt een set waarin je minder haalde dan gevraagd en niets koos?
   - Advies: met de helft van het doel over, na de meting op je eigen logs.
   - Anders: met 0 over (strenger), of zoals nu.
   - Zonder antwoord: de meting gebeurt, de coördinator beslist daarna met het advies en legt het vast.
3. Mag de opbouw ook de training begrenzen, op 2 sets of het percentage?
   - Advies: ja. Het duurt dan langer tot het volle blok er staat, vanaf niets in week acht in plaats van week vier.
   - Anders: alleen 1 set per training erbij (nog rustiger), of laten zoals het is.
   - Zonder antwoord: gebouwd met het advies, alleen voor nieuwe opbouwen.
4. Mag Forge in een lopend blok voorstellen om aan te sluiten op wat je doet?
   - Advies: ja, met Akkoord, hoogstens eens per vier weken, na drie weken onder ongeveer 70 procent.
   - Anders: alleen bij een nieuw blok.
   - Zonder antwoord: niet gebouwd. Dit raakt je lopende blok en wacht op je ja.
5. Waar zijn je benen de komende maanden voor?
   - Advies: tot de wedstrijd sterk en licht (zwaar, weinig sets, twee momenten) en het bovenlichaam laten groeien; na de wedstrijd een blok voor de berg. Meer beenmassa en een snellere 10 km gaan maar een stuk samen.
   - Anders: nu beenmassa voorop, met de kans dat het de 10 km niets oplevert.
   - Zonder antwoord: het ontwerp gaat uit van het advies; er wordt niets aan je doelen veranderd.
6. Krijgen je benen een tweede, licht moment in een boventraining?
   - Advies: ja, als standaard bij een nieuw blok en als voorstel in je lopende blok. Het kost het bovenlichaam vier tot zes sets in die training.
   - Anders: alleen de eerlijke weigering en de regel, geen tweede moment.
   - Zonder antwoord: de weigering en de regel worden gebouwd, het tweede moment wacht.

## 6. Waar dit afwijkt van bestaand onderzoek en besluiten

- Besluit `2026-11-08-forge-afvinken-doel` zegt dat een niet bevestigde aangenomen set telt zoals altijd. De leesregel in 1.3 verandert dat voor de te korte set. Dat is een voorgestelde, gedeeltelijke vervanging, vastgelegd in `2026-12-14-hoeveel-over-eerlijk.md`.
- *RIR en RPE in krachtapps* noemt rekenen met het doel gemiddeld voorzichtig. Ik spreek dat niet tegen voor sets die gingen zoals gevraagd; voor de te korte set zegt het rapport niets, en daar kies ik voorzichtiger.
- Besluit `2026-12-12-opbouw-krachtblok` zegt "hooguit het percentage of 1 set per week". Dat blijft per spier waar; de proefrekening laat zien dat het per training niet opgaat. De grens per training vult het aan. "Het doel zakt nooit onder dat van de week ervoor" blijft, met Vastzetten via Akkoord als enige uitzondering. Vastgelegd in `2026-12-14-opbouw-per-training.md`.
- *Sets per training en per week* stelt een nieuw voorstel "Plan en uitvoering" voor; *Krachtplanning onafhankelijk oordeel* wijst erop dat de opbouw er al is. Ik volg het tweede: geen nieuw mechanisme, de bestaande opbouw krijgt een start en een vastzetstand.
- *Forge beenvolume naast hardlopen* laat stap 3 en 4 (de opzet en het voorstel) afhangen van drie weken met een handmatig tweede moment. Ik wijk af: die proef vraagt een beendag die doorgaat en handwerk dat elke week opnieuw moet. Het voorstel met Akkoord is zelf de proef, met één tik terug. En ik voeg een tweede aanleiding toe (de beendag valt uit) die het onderzoek niet kende, omdat het de uitvoering van de eigenaar niet kon lezen.
- Hetzelfde onderzoek geeft het voorstel in een lopend blok een eigen schakelaar. Ik laat het onder de ene nieuwe instelling vallen, vanwege I-411.

## Niet gecontroleerd

- De punten I-426, I-429 en I-430 staan niet in `docs/backlog.md` op main of op de onderzoekstak (de hoogste code is daar I-425). Ik heb de omschrijving uit de opdracht gebruikt.
- De back-up van de eigenaar is niet gelezen. Of zijn blok een opbouw heeft, hoe vaak zijn beendag doorgaat en hoeveel van zijn sets een eigen RIR hebben, weet ik alleen uit de opdracht.
- Geen scherm gerenderd: of de nieuwe teksten op 360 px passen is niet getoetst.
- Het patroon voor een eenmalige melding op de Forge-pagina heb ik niet opgezocht.
- Of Bijvullen en Samenvoegen een gemiste zware beendag veilig behandelen.
- De proefrekening van 2.1 gebruikte het standaardprogramma, niet een gegenereerd blok, en een eigen aanname voor "de helft doen".
- De bronnen uit de onderzoeksrapporten zijn niet opnieuw gelezen.
- Het Fable-onderzoek staat op de tak `claude/onderzoek-forge-benen` en nog niet op main; de verwijzing ernaar werkt pas na die squash.
