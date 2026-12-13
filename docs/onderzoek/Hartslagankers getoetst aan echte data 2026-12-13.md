# Hartslagankers getoetst aan echte data

Kort, voor de eigenaar:

- Je ingevulde drempel klopt met je eigen tests: de rekenregel van de app komt binnen één slag van wat er staat. Er valt nu niets bij te stellen. Het woord "waardeloos" past niet op dit getal.
- Hij rust wel op één geldige test van enkele weken oud. Je andere test zegt hetzelfde, maar telt niet omdat je stilstond. De herkomst van het ingevulde getal staat nergens: geen antwoord op Zones bijwerken, dus met de hand getypt.
- Je ingevulde maximum ligt bijna tien slagen boven alles wat je in een jaar met borstband haalde. Je logs kunnen niet bewijzen dat het lager is, maar ze steunen het ook niet. Met een drempel erbij stuurt het bijna niets.
- Je rusthartslag bestaat per ochtend en is stabiel genoeg voor een mediaan, mits per dag ontdubbeld en met een ondergrens aan dagen: in de laatste vier weken mist ruim een derde van de ochtenden.
- De app liet geen lopen vallen. Alles wat de bron als loop gaf, staat in je logboek. Wat ontbreekt, ontbreekt bij de bron, in hele maanden tegelijk.

Datum: 13 december 2026
Door: Scout Drempel met back-up (onafhankelijk oordeel)
Status: aanvulling op `Hartslagankers en hoe ze automatisch kloppen.md`. In `src/` is niets veranderd. Er staat geen persoonsgegeven en geen echt getal van de eigenaar in dit bestand: alleen patronen, verhoudingen en grootteorden. De back-up stond alleen in de scratchpad en is alleen gelezen.

Dit is geen medisch advies.

## Hoe ik gewerkt heb en hoe zeker iets is

- Back-up van 13 december (schema 7), gelezen met Python en met de probe uit de skill `naspelen`: de back-up ingelezen zoals de app dat doet, daarna de eigen functies van de app aangeroepen (`countedTests`, `thresholdEstimates`, `combinedLthr`, `zoneOffer`, `zoneSteady`, `zoneSeconds`, `minutesByZone`, `easyRunVerdict`). De probe is daarna verwijderd; `git status` was schoon.
- "Gemeten" is uit de back-up geteld of door de code van de app uitgerekend. "Afgeleid" is mijn redenering. "Niet te controleren" staat er waar de back-up het antwoord niet bevat.
- `measuredMaxHr` bestaat nog niet. Ik heb hem nagerekend zoals stap 3 hem beschrijft, op twee manieren: uit `hrTime.bins` en uit de volle reeks.

## 1. Wat er staat, waar het vandaan komt en wat de data zegt

### Drempelhartslag

- Herkomst (gemeten): er is geen enkel antwoord op Zones bijwerken bewaard (`settings.zoneAnswers` ontbreekt), en ook geen keuze voor de factor of voor testen zonder band. Het getal is dus in Lichaam, Hartslag getypt, of stond er al voor de antwoorden bewaard werden. Wanneer en waarop gebaseerd is uit de back-up niet te halen. Dat is precies het gat van I-423.
- Wat de data zegt (gemeten): er zijn twee testlopen, beide tellen voor je tempo's. Voor de drempel telt er één; de andere valt af op "langer dan 30 seconden stilgestaan". De geldige test geeft met de factor Voorzichtig een waarde binnen één slag van de ingevulde. De app toont daarom terecht geen voorstel, alleen de regel dat het verschil te klein is.
- Steun (gemeten): het hoogste gemiddelde over 20 minuten ligt in beide tests binnen één slag van elkaar. De afgewezen test spreekt de geldige dus niet tegen. Met Zoals Friel ligt de uitkomst een handvol slagen hoger.
- Tegenwicht (afgeleid): een stevige loop van ongeveer een uur, maanden eerder, had een gemiddelde hartslag van maar een paar slagen onder de ingevulde drempel, bij een ingevulde zwaarte ruim onder voluit. Wie dat een uur volhoudt zonder alles te geven, heeft waarschijnlijk geen drempel die lager ligt dan wat er staat. Als het getal ernaast zit, dan eerder iets te laag dan te hoog. Dat past bij de keuze Voorzichtig en is geen reden om nu iets te veranderen. De labtest (I-326) beslist dit.
- Zwakte (gemeten): "het midden van je laatste drie tests" is hier één test. De ruis van één test is 3 tot 4 slagen, dus de overeenkomst binnen één slag is deels geluk.

### Maximale hartslag

- Herkomst (gemeten): de enige schrijver is het invoerveld, dus getypt. Geen bron, geen datum.
- Wat de data zegt (gemeten): de hoogste hartslag die in de laatste twaalf maanden met borstband minstens tien seconden gehaald is, ligt bijna tien slagen onder het ingevulde maximum. Geen enkele activiteit in de back-up komt in de buurt van het ingevulde getal.
- Afgeleid: het ingevulde getal komt uit iets dat niet in de back-up zit: een oudere piek, een formule of een ander apparaat. De verhouding drempel tot maximum is met het ingevulde getal aan de lage kant van gewoon en met het gemeten getal aan de hoge kant; beide zijn mogelijk. Het bewijst niets.
- Afgeleid: de hoogste waarde in de logs valt in dezelfde dagen als de melding van Garmin over een bijgesteld maximum. Garmin stelt alleen naar boven bij als je boven de waarde in je profiel komt. Het maximum bij Garmin stond dus waarschijnlijk lager dan de top van je logs en staat er nu op, terwijl ASCEND een getal houdt dat bijna tien slagen hoger is. Twee apparaten, twee maxima. Niet te controleren: wat Garmin nu toont.

### Rusthartslag

- Herkomst (gemeten en zeker uit de code): het veld is gevuld, terwijl de app er geen schrijver voor heeft. Het komt dus uit een oudere versie of een oudere back-up.
- Wat de data zegt (gemeten): het ingevulde getal is gelijk aan de mediaan van je ochtenden van ruim twee maanden terug en ligt een paar slagen onder de mediaan van de laatste vier weken. Het was dus ooit goed en loopt nu licht achter.

## 2. Maximum uit eigen logs (stap 3)

- Dekking (gemeten): van de ruim twintig lopen draagt ongeveer negen op de tien `hrTime`, bij ongeveer driekwart is de borstband gezien, en ongeveer zeven op de tien hebben allebei en zijn niet ingekort. Dat is genoeg om stap 3 iets te laten zeggen.
- Uitkomst (gemeten): `measuredMaxHr` geeft een waarde bijna tien slagen onder het ingevulde maximum. Volgens stap 3 betekent lager: geen voorstel, alleen een regel. Dat is hier de juiste uitkomst. Stap 3 levert bij de eigenaar dus geen wijziging op, wel een eerlijke zin.
- Tweede loop binnen 3 slagen (gemeten): ja. De top wordt gesteund door twee andere lopen binnen 3 slagen; alle drie zijn korte heuvelsessies. De testlopen komen een handvol slagen lager uit. De eis van een tweede loop kost hier niets.
- Sensoruitschieters (gemeten): geen aan de bovenkant. In elke loop ligt de ruwe piek hoogstens 3 slagen boven de waarde die tien seconden is volgehouden. Grote sprongen tussen twee meetpunten komen voor, maar alleen in de eerste seconden van een loop, ver onder de top: de band die op gang komt. De regel van tien seconden filtert bij hem niets weg en kost één tot drie slagen ten opzichte van de ruwe piek.
- Bins of reeks (gemeten): `hrTime.bins` telt seconden per slag, niet aaneengesloten. "Tien seconden gehaald" uit de bins is dus "tien seconden in totaal op of boven". Het verschil met echt aaneengesloten uit de volle reeks is bij hem hoogstens één slag. De bins zijn goed genoeg; de zin in de app moet alleen niet "aaneen" beloven.
- Valkuil 1, de borstband (gemeten): de strenge toets voor testlopen (de balans dekt 90 procent van het stuk, `strapDuring`) keurt juist de heuvelsessies af, want in de wandelpauzes is er geen balans. De vlag op het log (`chestStrapSeen`, 10 procent) keurt ze goed. Stap 3 moet de vlag van het log gebruiken; met de testpoort valt precies de loop met het maximum weg.
- Valkuil 2, de cadans (gemeten): bij rustige en lange lopen ligt zijn hartslag van nature in hetzelfde bereik als zijn cadans; in sommige lopen liggen ze meer dan de helft van de tijd binnen 3 slagen van elkaar. Een filter "hartslag dicht bij cadans is verdacht" zou een flink deel van zijn gewone lopen onterecht weggooien. In de lopen die het maximum bepalen ligt de hartslag ver boven de cadans, daar speelt het niet. Advies: geen cadansfilter in stap 3; de band en de tweede loop zijn genoeg.
- Valkuil 3, het veld (gemeten): ongeveer een kwart van zijn lopen, de lange duurlopen, staat als soort tocht met `outdoorData` en zonder `cardioData`. Wie lopen zoekt met `!!l.cardioData` (zoals `strapExpected` en `lastRunStreamFacts` doen) mist die. `measuredMaxHr` hoort op sport of op `hrTime` te selecteren, niet op `cardioData`.
- Valkuil 4 (gemeten): één van de drie hoogste lopen is ingekort en heeft geen `hrTime`. De regel "niet ingekort" haalt hem terecht weg; de andere twee dragen de uitkomst.
- Gevolg voor het besluit van 13 december (afgeleid): automatisch bijstellen uit eigen logs mag alleen omhoog. Zou het ook omlaag mogen, dan zakte zijn maximum bij de eerste ronde bijna tien slagen op grond van een jaar waarin hij misschien nooit voluit ging. Een bronwaarde van het horloge (stap 2) is een ander geval: die mag lager zijn, maar dan met de melding en de tik terug.

## 3. Rusthartslag uit de ochtenden

- Bestaat hij (gemeten): ja. De ochtenden gaan ruim elf weken terug en bijna elke ochtend met een record draagt `restingHeartRate`.
- Twee bronnen per dag (gemeten): op ongeveer twee derde van de dagen staan er twee records, één uit intervals.icu en één uit Health Connect. Op negen van de tien gedeelde dagen geven ze exact hetzelfde getal. Een mediaan moet eerst per dag ontdubbelen, anders tellen dagen met twee bronnen dubbel.
- Gaten (gemeten): over de hele periode mist ongeveer één op de zes dagen; in de laatste vier weken ruim een derde, waaronder bijna een hele week aaneen. "De laatste 30 ochtenden" en "de laatste 30 dagen" zijn hier dus niet hetzelfde.
- Stabiliteit (gemeten): van dag op dag is het verschil meestal één slag. De mediaan over vier weken bewoog in ruim twee maanden binnen een band van ongeveer vijf slagen, langzaam omhoog. Uitschieters van twintig slagen of meer boven gewoon komen hoogstens eens per maand voor; het gemiddelde schuift daarvan, de mediaan niet.
- Oordeel: ja, een mediaan van de laatste weken is bruikbaar voor `settings.heartRate.restingHr`. Voorwaarden: per dag ontdubbeld (bij twee bronnen één waarde volgens de bestaande voorrang van bronnen), een venster in dagen (advies 28), een ondergrens aan dagen met een waarde (advies 14; bij minder blijft het oude getal staan), de mediaan en niet het gemiddelde, en pas schrijven bij een verschil van 2 slagen of meer zodat het getal niet elke dag verspringt. De grenzen zijn een gok.
- Wat het oplevert (afgeleid): voor de eigenaar weinig in de uitkomst. Het veld is al gevuld, dus Tempo bij zone 2 rekent al via de hartslagreserve, en een paar slagen verschil in rust verandert die omrekening nauwelijks. De winst zit in herkomst en in elke gebruiker bij wie het veld leeg is.

## 4. Hoeveel lopen er echt in zitten (I-332)

- Gemeten: de back-up bevat ruim twintig lopen. Ongeveer een derde daarvan is op één moment toegevoegd door Oudere lopen ophalen; de rest komt uit het programma zelf.
- Gemeten: de opgehaalde oude lopen vallen in een paar korte clusters, met daartussen hele maanden zonder één loop. Samen met de lopen die er toen al stonden komt dat uit op het aantal dat de eigenaar meldde. De app heeft dus alles toegevoegd wat de bron als loop gaf.
- Gemeten: loopband valt niet weg. Een kwart van de opgehaalde oude lopen is een loopbandloop. De adapter telt Run, TrailRun en VirtualRun als loop (`src/data/sports.ts`).
- Afgeleid: een filter in de app (wandeltempo, ontdubbeling) zou gelijkmatig lopen wegnemen, niet hele maanden. Het patroon wijst op de bron: in die maanden staan er bij intervals.icu geen echte activiteiten met starttijd, of ze zijn daar nooit ingeladen. Dat steunt het vermoeden van de Sherpa (lege stubs uit Strava).
- Niet te controleren uit de back-up: wat de bron precies gaf en wat de adapter weggooide (`noStart`, `unusable`, `notRun`). Dat staat alleen in de zin van het voorbeeld op het toestel, en in intervals.icu zelf: hoeveel activiteiten er per maand staan en uit welke bron.
- Gevolg voor I-334 (afgeleid): met dit aantal lopen is er weinig te leren uit gewone lopen. Over twaalf maanden is er één loop die als stevig stuk van 20 minuten een ondergrens voor de drempel geeft; die ligt een paar slagen onder de testwaarde en voegt dus niets toe.

## 5. Drempel uit de geldige tests, en de gevoeligheid

- Uitkomst volgens het besluit van 17 november (gemeten met de code van de app): één geldige test, uit de reeks, band gezien, binnen één slag van de ingevulde drempel. Geen voorstel. Zonder reeks, over kilometer 2 tot en met 5, komt hetzelfde getal uit.
- De afgewezen test: afgewezen op stilstaan, niet op de band of de duur. Had hij geteld, dan was het midden hetzelfde gebleven.
- Het maximum blokkeert hier niets: het ingevulde maximum ligt ruim boven de drempel.

Gevoeligheid, gemeten op al zijn lopen met `hrTime` en op zijn rustige en lange lopen:

- Zones: per slag drempel schuift de bovenkant van zone 2 ongeveer een slag mee, zoals het eerste onderzoek voorrekende.
- Minuten per zone: bij de ingevulde drempel zit ongeveer twee derde van zijn looptijd in zone 1 en 2. Vijf slagen lager maakt daar ruim de helft van, vijf slagen hoger driekwart. Per slag verschuift dus bijna 2 procentpunt van de tijd tussen rustig en harder. De verdeling rustig, middel, hard schuift even sterk mee. Dit is het gevoeligste cijfer.
- Oordeel te hard: van de ruim vijftien rustige en lange lopen schuift bij 1 of 2 slagen lager één loop een stap op (van Rond je grens naar te hard), bij 3 slagen lager twee, bij 5 slagen lager vier. Bij 5 slagen hoger worden de twee twijfelgevallen rustig. Ruwweg één loop per 1 tot 2 slagen, en het zijn steeds dezelfde paar lopen die op de grens liggen. De marge van 3 slagen vangt dus niet alles, maar houdt het bij een enkele loop.
- Afstand tussen ingevuld en getest: binnen één slag, dus in geen van deze cijfers zichtbaar.
- Zonder drempel, op het ingevulde maximum, zakt de bovenkant van zone 2 ruim vijftien slagen. Dat blijft de grootste sprong die mogelijk is, en het ingevulde maximum is daar het zwakste anker voor.

## Oordeel

- Het onderzoek van vanochtend klopt op zijn data, op één punt na dat scherper moet: stap 3 mag het maximum nooit omlaag zetten, ook niet onder het besluit om automatisch bij te stellen, en moet de vlag van het log gebruiken in plaats van de testpoort voor de band.
- De volgorde blijft goed: eerst herkomst (I-423). Alle drie de getallen van de eigenaar hebben geen herkomst, en dat is het enige echte gebrek dat de back-up laat zien. De waarden zelf zijn in orde (drempel), onbewezen (maximum) of licht verouderd (rust).
- Het maximum eerst automatisch bijstellen lost bij hem niets op: de drempel staat er, en de logs kunnen het ingevulde maximum niet bevestigen of weerleggen.
- De zwakste plek is niet een fout getal maar een dunne basis: één geldige test. Een tweede geldige test, zonder stilstaan, is meer waard dan elke automatische regel.

## Wat niet te controleren was

- Waar het ingevulde maximum en de ingevulde drempel vandaan komen en van wanneer ze zijn.
- Wat Garmin nu als maximum toont en of dat bij intervals.icu aankomt (`max_hr` van de sportinstellingen staat niet in de back-up).
- Wat intervals.icu teruggaf bij Oudere lopen ophalen, en of de lege maanden daar echt leeg zijn.
- Of de ingevulde zwaarte van de oude lopen van de eigenaar zelf komt of van de bron.
- Of de hartslag bij lopen zonder geziene band van de pols kwam.
- Alle voorgestelde grenzen (28 dagen, 14 dagen, 2 slagen) zijn een gok.

## Bronnen

- Back-up van de eigenaar van 13 december 2026, alleen gelezen in de scratchpad, niet in de repo.
- Code op `origin/main` van 13 december 2026: `src/engine/thresholdEstimate.ts`, `src/engine/zoneUpdate.ts`, `src/engine/hrTime.ts`, `src/engine/intensityMinutes.ts`, `src/engine/easyRunVerdict.ts`, `src/engine/oldRunsImport.ts`, `src/integrations/intervalsIcu.ts`, `src/data/sports.ts`.
- `docs/onderzoek/Hartslagankers en hoe ze automatisch kloppen.md`, `docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md`, `docs/beslissingen/2026-11-17-drempel-uit-je-tests.md`.
- `docs/backlog.md`: I-423, I-424, I-326, I-332, I-334.
