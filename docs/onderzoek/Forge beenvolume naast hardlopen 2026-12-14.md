# Forge: beenvolume naast hardlopen, en of er een tweede beendag bij moet

Onderzoek en ontwerp op verzoek van de eigenaar, 14 december 2026. Vraag van de eigenaar: hij wil sterker worden en meer spiermassa, tegelijk sneller lopen op de 10 km (een wedstrijd in het voorjaar) en zich voorbereiden op een lange rugzaktocht in de zomer. Zijn Krachtblok heeft drie trainingen: twee voor het bovenlichaam en één beendag, met de nadruk op rug en borst. Daarnaast drie looptrainingen per week, waarvan twee beenzwaar (heuvels en de lange duurloop), en een herstelwandeling. Moet er een tweede beendag bij, moet de beenfocus omhoog binnen drie dagen, of is een andere verdeling beter? Het voorlopige advies van de coördinator was: geen vierde dag, beenfocus omhoog, drie weken kijken, daarna eventueel een korte tweede beendag. De opdracht was dat kritisch te toetsen.

Dit is onderzoek en een ontwerpvoorstel, geen besluit. Er is niets gebouwd en niets in `src/` gewijzigd. Getallen in dit document komen uit de generator met nagemaakte invoer, niet uit gegevens van de eigenaar.

Dit bouwt voort op *Forge lopen bergen en kracht 2026-12-01*, *Lange duurloop en een zware beendag*, *Volgorde van twee trainingen*, *Weekindeling en split per doel 2026-12-01*, *Forge volume frequentie en onderhoud 2026-12-01*, *Sets per training en per week 2026-12-13* en *Krachtplanning onafhankelijk oordeel 2026-12-13*. Wat daar staat herhaal ik niet; ik verwijs ernaar en zeg waar ik het anders zie.

Labels zoals in de eerdere rapporten. [Zeker]: een meta-analyse of meerdere consistente bronnen, of iets wat ik zelf in de code las of doorrekende. [Waarschijnlijk]: een enkele studie of een sterke afleiding. [Gok]: praktijkmening, een zoekresultaat zonder brontekst, of mijn eigen rekensom. Ruim de helft van hoofdstuk 5 en 6 is afleiding en ontwerp, geen bewijs; dat staat er per punt bij.

## 1. Het antwoord voorop

Het ongemakkelijke deel eerst.

- Het advies "beenfocus omhoog" doet in deze week niets. Forge weigert Benen op Meer bij twee of meer zware loopdagen, met de zin "Benen op Meer niet bij twee of meer zware loopdagen in de week." Zet je de instelling Benen sparen bij veel lopen uit, dan gaat het doel van 10 naar 15 sets, maar de week blijft set voor set gelijk: de benen staan op één dag en daar past per spier niet meer dan 10. Je krijgt dan een amber tekort (10 van 15) en je borst verliest zijn plek op Meer. [Zeker], doorgerekend in hoofdstuk 3.
- "Drie weken kijken" na een wijziging die niets verandert meet niets. Er is dan na drie weken geen nieuwe informatie. [Zeker]
- Een vierde dag is ook niet het antwoord, en levert niet eens zeker een beendag op. Bij 60 minuten en rug en borst op Meer maakt Automatisch van een vierde training een dag zonder benen. Bij 75 minuten komt er een lichte beendag van 9 sets bij. De week heeft al zeven trainingen en de enige vrije dag ligt vlak voor de twee zwaarste loopdagen. [Zeker] voor wat de generator doet, [Waarschijnlijk] dat de vrije dag meer waard is dan de extra sets.
- De vraag zelf is half verkeerd gesteld. Het gaat niet om meer beensets maar om een tweede beenmoment en om het soort werk. Voor spiergroei is 10 sets per week per spier genoeg om te groeien, en het aantal keren per week maakt bij gelijk volume weinig uit. Voor kracht en voor sneller lopen helpt een tweede moment wel, en voor lopen telt zwaar en weinig, niet veel. De beendag van nu is in één keer 18 sets op toestellen met twee benen tegelijk; wat ontbreekt is een kort, licht, liefst eenbenig moment op een andere dag. [Waarschijnlijk]
- De drie wensen trekken aan elkaar. Meer spiermassa in de benen en een snellere 10 km gaan maar een stuk samen: sterker maakt sneller, zwaarder niet. Dat is geen fout van de app, maar een keuze die de eigenaar per periode moet maken. Mijn advies: tot de wedstrijd benen sterk maken (zwaar, weinig sets, twee momenten) en het bovenlichaam laten groeien; na de wedstrijd het blok richting de berg. [Waarschijnlijk] voor de richting, [Gok] voor de grootte van het effect.

Mijn advies in één zin: drie trainingen houden, de nadruk laten staan, en een tweede, licht beenmoment van vier tot zes sets toevoegen aan de boventraining die het verst van het weekend ligt; dat is wat Forge nu niet zelf kan voorstellen en wat er gebouwd moet worden.

Hoe zeker ben ik over het geheel: zeker over wat de code doet, waarschijnlijk over de richting (tweede licht moment in plaats van meer sets op één dag), en een gok over elk getal dat ik voor dat tweede moment noem.

## 2. Wat het onderzoek zegt over beenwerk naast lopen

De eerdere rapporten dekken dit grotendeels. Hier alleen wat voor deze vraag telt, met per bron wat ik las.

### Kost lopen spiermassa of kracht in de benen?

- Gemiddeld niet voor spiergroei en maximale kracht, wel voor explosieve kracht, vooral als kracht en duur in dezelfde sessie zitten (Schumann e.a. 2022, 43 studies). Niet opnieuw gelezen; overgenomen uit *Forge lopen bergen en kracht*, waar de samenvatting gelezen is. [Zeker] voor het gemiddelde.
- Op vezelniveau is er bij hardlopen wel een aanwijzing voor minder groei, vooral in de langzame vezels, maar op drie loopstudies (Lundberg e.a. 2022). Overgenomen uit hetzelfde rapport. [Gok]
- Bij getrainde mensen en bij mannen is er een klein verlies aan beenkracht, dat grotendeels verdwijnt als kracht en duur uren uit elkaar liggen (Petré e.a. 2021, Huiberts e.a. 2024). Overgenomen. De meta-analyse van Huiberts kon over spiergroei niets zeggen: te weinig studies. Dat laatste zag ik deze keer zelf terug in een zoekresultaat. [Waarschijnlijk]
- Een netwerk-meta-analyse (Chen e.a. 2024) vond dat intervallen plus kracht het minst nadelig waren voor beenkracht en voor de spierdoorsnede zelfs gunstig, en rustig continu duurwerk het meest nadelig. Alleen een zoekresultaat gezien; de auteurs noemen het patroon zelf niet eenduidig. [Gok]
- Wat geen enkele meta-analyse gemeten heeft: hoeveel beensets je naast een loopweek kunt herstellen. Dat stelde *Krachtplanning onafhankelijk oordeel* al vast en ik vond niets wat het weerlegt. Elke grens die de app legt (geen Meer bij twee zware loopdagen, hoogstens 6 bij drie) is praktijk. [Zeker] dat het gat bestaat.

Wat dit betekent: lopen is geen reden om de benen niet te laten groeien, maar de plek waar de ruimte op is zit niet in de spiergroei. Hij zit in het herstel tussen zware beenprikkels. Een week met heuvels, een lange duurloop en een zware beendag heeft er al drie.

### Wat maakt een loper sneller?

- Zwaar werkt, licht niet aantoonbaar. Llanos-Lagos e.a. 2024 (Sports Medicine 54(4), loopeconomie): zware last (80 procent van het maximum of meer) gaf een kleine verbetering, zwaar plus sprongwerk een matige; lichter en isometrisch werk geen duidelijke. Alleen een zoekresultaat met de effectgroottes gezien. [Waarschijnlijk]
- Het aantal sessies per week verklaarde de winst niet. Llanos-Lagos e.a. 2024 (Sports Medicine 54(7), loopprestatie): weken, sessies per week en totaal aantal sessies hadden als moderator geen effect; de zekerheid van het bewijs is zeer laag tot matig. Alleen een zoekresultaat gezien. [Gok] Dit spreekt een harde claim "twee keer is nodig" tegen. De studies zelf gebruikten wel bijna altijd twee tot drie sessies, dus één sessie is nauwelijks getest.
- Sterker zonder zwaarder kan. Beattie e.a. 2017 (Journal of Strength and Conditioning Research): 20 wedstrijdlopers, 40 weken kracht; maximale en reactieve kracht en loopeconomie verbeterden, de lichaamssamenstelling veranderde niet. Zoekresultaat met de kern van de samenvatting gezien. Een overzicht uit hetzelfde jaar (Blagrove e.a., Sports Medicine) zegt hetzelfde over lichaamssamenstelling. [Waarschijnlijk] Let op: dit waren programma's van weinig sets en zware lasten, niet van 10 tot 15 sets tot dicht bij falen.
- Extra gewicht kost snelheid. Cureton en Sparling (1978 en 1980): per procent toegevoegd gewicht ongeveer 18 meter minder in een loop van twaalf minuten; 15 procent erbij gaf 8,6 procent lagere snelheid. Zoekresultaat gezien, zes proefpersonen per conditie, en het was dood gewicht om de romp, geen spier in de benen die zelf meewerkt. [Gok] voor wat een kilo beenspier doet. Als orde van grootte: een procent zwaarder is ruwweg een half procent langzamer, als de kracht niet meegroeit.

Wat dit betekent: voor de 10 km is de inhoud van het beenwerk belangrijker dan het aantal sets. Een beendag gericht op groei (veel sets, toestellen, dicht bij falen) is niet wat de loopstudies deden.

### Vasthouden kost weinig

- Eén krachtsessie per week houdt beenkracht ongeveer twaalf weken vast (Rønnestad e.a. 2010 bij wielrenners, zes sporters in de krachtgroep; Rønnestad e.a. 2011 bij voetballers, waar eens per twee weken niet genoeg was). Zoekresultaat gezien. [Waarschijnlijk]
- Dat sluit aan op wat *Krachtplanning onafhankelijk oordeel* uit Spiering e.a. 2021 haalde. [Zeker] dat weinig veel vasthoudt.

Wat dit betekent: in de weken voor de wedstrijd kan het beenwerk terug naar één kort, zwaar moment zonder dat er iets verloren gaat.

### Herstel en volgorde in de week

Alles hieronder staat al in *Lange duurloop en een zware beendag*, *Forge lopen bergen en kracht* (regels L1 tot L9) en *Volgorde van twee trainingen*; ik heb het niet opnieuw gelezen.

- Zware beenkracht, dan een harde loop: minstens 48 uur. [Waarschijnlijk]
- Zware beenkracht en heuvels met afdalen: 48 uur in beide volgordes, 72 zolang het afdalen nieuw is. [Waarschijnlijk]
- Lange duurloop, dan beenkracht de dag erna: fysiologisch meestal genoeg met 24 uur; de planner houdt standaard 48 aan. [Waarschijnlijk]
- Lichte beenkracht (nog drie of meer herhalingen over, weinig sets) is vrij te plaatsen; geen studie spreekt het tegen, geen studie toetst het. [Gok]
- Op één dag: uren ertussen, nooit binnen twintig minuten. [Waarschijnlijk]

Wat dit betekent voor de vrije vrijdag: een zware beendag past daar niet (de dag voor heuvels en twee dagen voor de lange duurloop). Een licht beenmoment mag er volgens regel L8, maar de generator geeft er zelf al een kleine straf voor (een lichte beendag de dag voor een beenzware loop). De vrijdag vrij houden is de veiligste keuze. [Waarschijnlijk]

### Spiergroei: sets, sessie en frequentie

Uit *Sets per training en per week* en *Forge volume frequentie en onderhoud*, niet opnieuw gelezen:

- Ongeveer 10 tot 20 sets per spier per week is waar coaches en meta-analyses op uitkomen; 10 is genoeg om te groeien, daarboven neemt de winst per set af. [Zeker]
- Boven ongeveer 8 tot 11 sets per spier in één sessie is extra winst klein en onzeker. [Waarschijnlijk]
- Bij gelijk weekvolume maakt de frequentie voor groei weinig uit; voor kracht helpt een tweede sessie wel. [Zeker] voor groei, [Waarschijnlijk] voor kracht.

Wat dit betekent: de benen zitten met ongeveer 10 sets per spier in één sessie precies op de rand van wat één sessie nuttig kan bevatten. Meer sets op dezelfde dag is de minst opleverende manier om de benen meer te geven. Wie meer wil, moet een tweede moment hebben.

## 3. Wat Forge nu doet met een beenfocus

Gelezen in `src/engine/focusPlan.ts`, `blockLayout.ts`, `weekFromRules.ts`, `muscleBudget.ts`, `legLoad.ts`, `forgeSlim.ts`, `krachtblokDraft.ts` en `settingsDefs/forge.ts`, en doorgerekend met `weekFromRules(draftWeekInput(...))` in een tijdelijke test die weer verwijderd is. Invoer: doel Hypertrofie, een rustige loop op donderdag, heuvels met afdalen op zaterdag, lange duurloop op zondag. Alles [Zeker], want gerekend.

### De regels

- De nadruk staat in `strengthModel.forgePlan[blok].focus.levels`: per groep Onderhouden, Normaal of Meer. `focusPlan` maakt daar directe sets per week van. Bij Hypertrofie: rug, borst en benen 4, 10 en 15; bil 2, 4 en 6; kuit 4 en 6.
- Een zware loopdag is een loop of tocht met zware beenbelasting (`legLoad.ts#legHeavyEnduranceDays`): heuvelintervallen, heuvelsprints met afdalen en de lange duurloop tellen, een rustige loop en een wandeling niet. De week van de vraag heeft er dus twee.
- Bij twee of meer zware loopdagen kan Benen of Bil niet op Meer (`moreBlocked`, reden `lopen`), zolang Benen sparen bij veel lopen aan staat. Dat is het advies en de standaard.
- Bij drie of meer zakken de benen naar hoogstens 6 (`legsForRunLoad`).
- De opzet bij drie trainingen (`dayKindsFor`): bij nul of één zware loopdag drie keer heel lichaam, bij twee of meer boven, onder, boven. De twee zware loopdagen zijn dus precies de reden dat het blok één beendag heeft. Met één zware loopdag minder had hetzelfde blok de benen drie keer per week gehad.
- Een zware beendag staat nooit op of de dag voor een zware loop (`breaksHardRule`), en twee zware beendagen nooit achter elkaar.
- Per spier nooit meer dan 10 harde sets in één training (`BUDGET_ADVICE.sessionCap`).

### De uitkomsten

Drie trainingen van 75 minuten, rug en borst op Meer (wat het blok van de vraag is): boven 20 sets, onder 18 sets, boven 20 sets. De beendag: beenpers 5, hackzit 2, Roemeense deadlift 4, beenstrekker 3, beencurl 4. Per week: bovenbeen 10 van 10, hamstrings 9,3 van 10, bil 10 van 10, kuit 4 van 4 (op een bovendag). De benen zitten op hun doel; Forge ziet geen tekort.

Dezelfde week met rug en benen op Meer, Benen sparen aan: de keuze wordt geweigerd met de zin over twee zware loopdagen, de benen blijven op 10, en de borst zakt van Meer naar Normaal omdat de keuze was rug en benen. De beendag blijft dezelfde 18 sets.

Dezelfde week met rug en benen op Meer, Benen sparen uit: het plan zegt benen 15, er wordt niets geweigerd en er zakt niets. De week die eruit komt is dezelfde: dezelfde beendag van 18 sets, bovenbeen 10 van 15, hamstrings 9,3 van 15, bil 10 van 15, met drie regels "meer past niet in deze week". De borst staat op Normaal. De plek voor Meer is uitgegeven en levert nul sets op.

Drie trainingen, opzet heel lichaam, twee zware loopdagen: één dag wordt licht ("Geen plek voor nog een zware beendag in deze week: die dag wordt licht"), de twee zware beendagen komen op dinsdag en donderdag. Bovenbeen 8 van 10, hamstrings 9,8, bil 10. De benen krijgen drie momenten maar niet meer sets, en de week heeft dan vier zware beenprikkels (twee kracht, twee lopen), met donderdag 48 uur voor de heuvels.

Vier trainingen van 75 minuten, rug en borst op Meer: boven, onder (15 sets), onder licht (9 sets, 26 minuten: beenstrekker 2, beencurl 5, kuit 2), boven. Bovenbeen 11,5, hamstrings 10,8, kuit 5,8. Dit is de korte tweede beendag uit het advies. Bij 60 minuten wordt de vierde training een dag zonder benen, omdat het bovenlichaam anders niet past.

### Wat hieruit volgt

- De app heeft de beendag bewust klein gehouden om het lopen, en zegt dat nergens zo. De eigenaar ziet twee bovendagen en één beendag en leest dat als een keuze voor het bovenlichaam. In werkelijkheid is het de regel voor twee zware loopdagen.
- Binnen boven, onder, boven is er geen knop die de benen meer geeft. Niet Meer, niet een eigen doel per spier, niet de instelling uit. De beendag zit vol.
- Het enige wat nu een tweede beenmoment geeft is een vierde training (bij 75 minuten) of de opzet heel lichaam (met twee zware beendagen, wat naast twee zware loopdagen te veel is).

## 4. Het advies van de coördinator getoetst

Geen vierde dag. Mee eens, maar om een scherpere reden dan "het is al vol". De week heeft zeven trainingen. De vrije dag ligt voor de twee zwaarste loopdagen en is de enige plek waar herstel zeker is. En de vierde dag doet niet betrouwbaar wat je ervan verwacht: bij 60 minuten wordt het een derde bovendag. [Waarschijnlijk]

Beenfocus omhoog. Oneens. Het wordt geweigerd, en met de weigering uitgezet verandert de week niet en raakt de borst zijn Meer kwijt. Los van de app is het ook inhoudelijk de zwakste keuze: meer sets op een dag die per spier al op 10 zit levert het minst op. Het risico van dit advies is dat de eigenaar drie weken denkt dat er iets is aangepast terwijl hij precies hetzelfde traint, met een amber melding erbij. [Zeker] voor de app, [Waarschijnlijk] voor de inhoud.

Drie weken kijken. Alleen zinvol na een wijziging die iets verandert, en met vooraf vastgelegd waar je naar kijkt. Mijn voorstel staat in hoofdstuk 5.

Daarna eventueel een korte tweede beendag. De richting klopt, de vorm niet. Geen eigen dag, maar een licht blok in een boventraining. En niet daarna, maar als eerste stap: het is de kleinste wijziging die echt iets verandert.

## 5. Wat ik zou doen, voor de eigenaar

Dit kan vandaag, zonder dat er iets gebouwd wordt. [Waarschijnlijk] voor de richting, [Gok] voor de getallen.

1. Drie trainingen houden, rug en borst op Meer laten, benen op Normaal laten, Benen sparen bij veel lopen aan laten.
2. In de boventraining die het verst van het weekend ligt (in de proefweek de eerste van de week, de dag na de lange duurloop) met Oefening erbij twee beenoefeningen toevoegen van elk twee tot drie sets: één eenbenige (split squat of een step-down met trage afdaling) en één voor de kuit met gebogen knie. Licht: steeds nog drie herhalingen over. Samen vier tot zes sets. Een licht moment de dag na een rustige lange loop past binnen wat het eerdere onderzoek veilig noemt.
3. De zware beendag laten staan waar de planner hem zet: minstens 48 uur na de lange duurloop en minstens 48 uur voor de heuvels. De vrijdag vrij houden.
4. Drie weken kijken naar drie dingen die de app al bijhoudt: hoe de benen voelen op de ochtend van de heuvels (beenindex en spierpijn), of de heuvelsessie en de lange duurloop even goed gaan als nu, en of het gewicht op de beenpers en de Roemeense deadlift blijft stijgen. Gaat één van de drie achteruit, dan terug naar vier sets of eraf. Gaat het goed, dan naar zes tot acht sets, en pas dan is Benen op Meer een zinnige vraag.
5. Vanaf ongeveer vier weken voor de wedstrijd het lichte moment als eerste laten vallen en de beendag korter en zwaarder maken (minder sets, lagere herhalingen). Na de wedstrijd een nieuw blok met het doel Sterk voor de berg.

Het nadeel van stap 2: het is handwerk. Oefening erbij geldt voor die ene training; het blok weet er niets van en je moet het elke week opnieuw doen. Week per spier telt de sets wel mee. Dat handwerk is precies wat er aan de app ontbreekt.

Wat ik niet zou doen: de opzet heel lichaam kiezen (twee zware beendagen naast twee zware loopdagen), een vierde dag op vrijdag, of de instelling uitzetten om Benen op Meer te forceren.

## 6. Wat er ontbreekt en wat er gebouwd zou kunnen worden

Voorstellen, geen besluiten. Alles raakt alleen nieuwe of met Akkoord gewijzigde krachtblokken; een lopend blok verandert nooit stil, en de golden scenario's A en C bewegen niet.

### 6.1 Een gevonden inconsistentie: Meer dat niets oplevert kost toch een plek

`focusPlan` rekent de ruimte voor benen en bil als dagen keer sets per training (`regionCapacity`). Bij één beendag van 75 minuten is dat 20, dus benen 15 plus bil 4 past volgens het plan. `weekFromRules` houdt daarna per spier het plafond van 10 per training aan en komt op 10 van 15. Het plan belooft dus sets die de week niet kan plannen, weigert niets, en geeft de plek uit. Dit is dezelfde soort fout als voorbeeld 2 in het werkbriefje (het plan belooft sets die de week niet plant), nu via het plafond per spier.

Voorstel voor een invariant (voor `setsInvarianten.test.ts` of `kaart:vergelijk`): een groep op Meer krijgt in de week minstens één set meer dan dezelfde groep op Normaal, of wordt geweigerd met een reden. En als regel in `focusPlan`: de ruimte van een streek is ook begrensd op het aantal dagen van die streek keer het plafond per spier. De weigering zegt dan: "Benen op Meer past niet op één beendag. Meer vraagt een tweede beenmoment." Klein, engine, met Warden. [Zeker] dat de inconsistentie bestaat; de tekst is een voorstel.

### 6.2 De reden van de ene beendag zichtbaar maken

Op de Krachtblok-pagina, bij Je trainingen, één regel als de opzet boven, onder, boven uit de loopweek volgt: "Eén beendag, omdat je week twee zware loopdagen heeft." Het droge feit eerst, geen waarschuwing. Klein, alleen tekst uit een bestaande uitkomst (`r` en de opzet). [Waarschijnlijk] dat dit de vraag van de eigenaar had voorkomen.

### 6.3 Een opzet met een tweede, licht beenmoment bij drie trainingen

Het ontbrekende stuk. Nu kent drie trainingen alleen heel lichaam en boven, onder, boven. Voorstel: een derde opzet, boven met lichte benen, onder, boven.

- De dagsoort bestaat al: `heel_licht` (bovenlichaam plus lichte benen, belasting matig, vrij te plaatsen). Er hoeft geen nieuwe dagsoort bij, alleen een opzet in `blockLayout.ts` en een rij in `layoutsFor(3)`.
- Het doel per spier blijft gelijk (benen Normaal 10). De sets verdelen zich: de zware dag ongeveer 6 tot 7 per spier, het lichte moment 3 tot 4. Meer wordt het niet, wel twee keer per week. De regel dat een doel boven 12 twee dagen krijgt bestaat al (`TWICE_ABOVE`); dit trekt die gedachte door naar benen naast lopen.
- Plaatsing volgt uit bestaande regels: het lichte moment niet de dag voor een zware loop (de straf bestaat al), de zware beendag nooit op of voor een zware loop.
- Automatisch kiest deze opzet bij drie trainingen, twee of meer zware loopdagen en een blok met niveaus, bij de doelen Hypertrofie, Maximale kracht en Sterk voor de berg. Zonder niveaus nooit, zodat de vastgelegde weken van fase 1 niet bewegen. Akkoord slaat de opgeloste opzet op, zoals nu; een lopend blok rekent niet opnieuw.
- Open keuze: wat het lichte moment bevat. Nu zijn de lichte patronen een geïsoleerde beenoefening en een heupoefening (beenstrekker, beencurl, hip thrust). Voor iemand met een loop- of bergdoel is eenbenig werk (split squat, step-down) en de kuit met gebogen knie logischer; dat zegt ook *Krachtplanning onafhankelijk oordeel*, punt 5. Het patroon `lunge_step` staat nu alleen bij de zware benen. Mijn voorstel: bij een actief loop- of bergdoel krijgt het lichte moment één eenbenige oefening met weinig sets en ruime marge; zonder zo'n doel blijft het zoals het is. [Gok]: geen studie vergelijkt deze twee invullingen.

Middelgroot, engine en wizard, alle poorten (Warden en Lookout; geen nieuw scherm, dus geen Pathfinder tenzij de coördinator anders oordeelt). Dit is ook wat pas echt ruimte maakt voor Benen op Meer bij wie de instelling uitzet: twee beenmomenten kunnen 15 sets dragen, één niet.

### 6.4 Een voorstel met Akkoord in een lopend blok

Voor wie al een blok heeft, zoals de eigenaar. Het mechanisme bestaat: `engine/addedExercises.ts` (Spieren voor de berg en het stapvoorstel voegen met Akkoord een oefening toe aan een training, één opslag, alles of niets).

- Wanneer: het blok heeft één beendag, de week heeft twee of meer zware loopdagen, er loopt een loop- of bergdoel, en de beendag zit voor minstens één beenspier op het plafond. Hoogstens één keer per blok gevraagd; Liever niet onthoudt het.
- Wat het voorstelt: "Tweede beenmoment. Je benen staan op één dag en die is vol. Twee lichte beenoefeningen erbij in [naam van de boventraining], samen 4 sets." Met Akkoord en Liever niet. De boventraining is die waar de dag erna geen zware loop staat.
- Wat het nooit doet: de beendag verkleinen, een dag toevoegen, of zonder Akkoord iets wijzigen. De lopende training verandert niet.
- Terug: één tik haalt de toegevoegde oefeningen weer weg, zoals bij Spieren voor de berg.

Middelgroot, engine en Forge, Warden en Lookout. Dit hoort na 6.3, zodat de inhoud van het lichte moment op één plek bepaald wordt.

### 6.5 De instelling

Eén nieuwe instelling in de groep Forge, bij het rekenmodel, naast Benen sparen bij veel lopen:

- Titel: Tweede beenmoment naast lopen.
- Eén zin: "Bij twee of meer zware loopdagen krijgen je benen een tweede, licht moment in een boventraining."
- Keuzes: Licht in een boventraining (het advies), Uit (één beendag, zoals nu). Een derde keuze, een eigen korte beendag, zou ik niet aanbieden: dat is een vierde training en die kies je al met het aantal trainingen.
- Het voorstel uit 6.4 is een signaal en krijgt zoals elk signaal zijn eigen aan en uit.

De bestaande instelling Benen sparen bij veel lopen blijft zoals hij is. Ik zou de grens van twee zware loopdagen niet verleggen: er is geen bewijs voor een andere grens, en met een tweede licht moment is de reden om hem uit te zetten grotendeels weg. [Gok]

### 6.6 De periode voor en na de wedstrijd

Niet gecontroleerd hoe het wedstrijdblok nu met krachttrainingen omgaat (het werkbriefje noemt dat planner en wedstrijdblok een training bij inkorten naar de korte of minimale stand zetten). Als wens voor het ontwerp: in de laatste weken voor een wedstrijd valt het lichte beenmoment als eerste weg, en aan het blokeinde na de wedstrijd stelt de wizard bij een actief bergdoel Sterk voor de berg voor. Beide als voorstel met Akkoord. Eerst uitzoeken wat er al is; dit is een Scout-vraag, geen bouwpunt.

### 6.7 Volgorde

1. De inconsistentie uit 6.1 als invariant en als eerlijke weigering. Klein, en het voorkomt dat iemand een plek uitgeeft aan niets.
2. De regel uit 6.2. Klein.
3. De opzet uit 6.3 met de instelling uit 6.5.
4. Het voorstel uit 6.4.
5. De uitzoekvraag uit 6.6.

Stap 1 en 2 zou ik hoe dan ook doen. Stap 3 en 4 hangen af van wat de eigenaar na drie weken met het handmatige moment merkt.

## Wat het onderzoek zegt

Lopen naast kracht kost gemiddeld geen spiergroei en geen maximale kracht, wel wat beenkracht bij getrainde mensen als de sessies dicht op elkaar zitten. Hoeveel beensets je naast een loopweek kunt herstellen is nooit gemeten. Voor spiergroei is ongeveer 10 sets per spier per week genoeg om te groeien en is meer dan ongeveer 10 per sessie weinig waard; frequentie telt voor groei nauwelijks, voor kracht wel. Lopers worden sneller van zwaar en weinig, niet van veel, en dat kan zonder zwaarder te worden. Eén sessie per week houdt beenkracht ongeveer twaalf weken vast.

## Wat het betekent voor de app

Forge geeft bij drie trainingen en twee zware loopdagen één beendag, weigert Benen op Meer, en heeft geen manier om de benen een tweede moment te geven zonder een vierde training. Met de weigering uit belooft het plan 15 sets die de week niet kan plannen. Wat past: een eerlijke weigering, een regel die de ene beendag verklaart, een opzet met een licht tweede beenmoment in een boventraining, en een voorstel met Akkoord dat hetzelfde doet in een lopend blok.

## Wat onzeker is

- Of een tweede licht moment van vier tot zes sets naast twee zware loopdagen het lopen ongemoeid laat. Geen studie toetst precies dit; het is afgeleid uit de regels voor lichte beenkracht. De drie weken kijken zijn de toets.
- Of twee momenten bij gelijk volume voor deze eigenaar meer opleveren dan één. Voor kracht waarschijnlijk, voor groei nauwelijks, voor loopprestatie vond de meta-analyse geen effect van frequentie.
- Wat een kilo beenspier met een 10 km-tijd doet. De enige cijfers gaan over dood gewicht.
- De inhoud van het lichte moment (eenbenig of geïsoleerd).
- Ik weet niet op welke weekdagen de trainingen van de eigenaar echt staan en hoeveel hij van het plan uitvoert. Ik heb zijn back-up niet gelezen; alles is gerekend met nagemaakte invoer. De gegenereerde beendag in mijn proef is wel dezelfde als die in de vraag.
- De schatting van de wortelregel (15 sets in plaats van 10 geeft ruwweg een vijfde meer groeiprikkel) is een rekensom op een model, geen meting.

## Bronnen

Nieuw voor dit rapport, alle alleen via een zoekresultaat met de kern van de samenvatting gezien, geen volledige tekst gelezen:

- Llanos-Lagos e.a. 2024. Effect of strength training programs in middle- and long-distance runners' economy at different running speeds: a systematic review with meta-analysis. Sports Medicine 54(4). https://link.springer.com/10.1007/s40279-023-01978-y. Meta-analyse; sterk voor "zwaar werkt", de effecten zijn klein tot matig.
- Llanos-Lagos e.a. 2024. The effect of strength training methods on middle-distance and long-distance runners' athletic performance: a systematic review with meta-analysis. Sports Medicine 54(7). https://repository.essex.ac.uk/37960/1/s40279-024-02018-z.pdf. Meta-analyse; de zekerheid is volgens de auteurs zeer laag tot matig.
- Beattie e.a. 2017. The effect of strength training on performance indicators in distance runners. Journal of Strength and Conditioning Research. https://pure.ul.ie/en/publications/the-effect-of-strength-training-on-performance-indicators-in-dist/. Eén studie, 20 lopers; matig.
- Blagrove, Howatson, Hayes 2018 (online 2017). Effects of strength training on the physiological determinants of middle- and long-distance running performance: a systematic review. Sports Medicine. https://link.springer.com/article/10.1007/s40279-017-0835-7. Overzicht; matig tot sterk voor "lichaamssamenstelling verandert meestal niet".
- Rønnestad, Hansen, Raastad 2010. In-season strength maintenance training increases well-trained cyclists' performance. European Journal of Applied Physiology. https://pubmed.ncbi.nlm.nih.gov/20799042/. Eén kleine studie, wielrenners; zwak tot matig voor lopers.
- Rønnestad, Nymark, Raastad 2011. Effects of in-season strength maintenance training frequency in professional soccer players. Journal of Strength and Conditioning Research. https://pubmed.ncbi.nlm.nih.gov/21873897/. Eén studie, voetballers; matig.
- Cureton en Sparling, 1978 en 1980, over toegevoegd gewicht en loopprestatie, via het overzicht van de National Academies. https://nap.nationalacademies.org/read/2031/chapter/8. Kleine proeven met dood gewicht; zwak voor de vraag wat spiermassa doet.
- Huiberts, Wüst, van der Zwaard 2024. Sports Medicine 54(2):485-503. https://doi.org/10.1007/s40279-023-01943-9. Stond al in de repo; nu ook zelf in een zoekresultaat gezien dat over spiergroei geen uitspraak mogelijk was.

Overgenomen uit eerdere rapporten in de repo en niet opnieuw gelezen: Schumann e.a. 2022, Lundberg e.a. 2022, Petré e.a. 2021, Chen e.a. 2024, Wilson e.a. 2012, Doma en Deakin 2013, Doma e.a. 2017, Burt e.a. 2023, Bontemps e.a. 2020, Robineau e.a. 2016, Spiering e.a. 2021, Pelland e.a. en Remmert e.a. 2025. De volledige verwijzingen staan in *Forge lopen bergen en kracht 2026-12-01*, *Lange duurloop en een zware beendag*, *Sets per training en per week 2026-12-13* en *Krachtplanning onafhankelijk oordeel 2026-12-13*.

Code gelezen: `src/engine/focusPlan.ts`, `blockLayout.ts`, `weekFromRules.ts`, `muscleBudget.ts`, `legLoad.ts`, `sportStress.ts`, `forgeSlim.ts`, `krachtblokDraft.ts`, `addedExercises.ts` (kop), `settingsDefs/forge.ts`, `settingsDefs/parts.ts`, `data/defaultProgram.ts` (de belasting van de looptrainingen), en `docs/werkbriefjes/forge.md`.

## Niet gecontroleerd

- De back-up en de echte week van de eigenaar (dagen, uitvoering, de stand van zijn instellingen).
- Hoe het wedstrijdblok en de planner krachttrainingen inkorten in de weken voor een wedstrijd.
- Of Spieren voor de berg bij de eigenaar aan staat en al oefeningen heeft toegevoegd.
- De volledige teksten van de nieuwe bronnen.
- Geen controles op code gedraaid behalve de proefrekening: er is geen code gewijzigd.
