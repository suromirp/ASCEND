# Ontwerp Wizard en voorstellen

Ontwerpronde van 14 december 2026, op verzoek van de eigenaar ("denk ze goed uit en zorg dat het logisch is en past bij onderzoek"), via de coördinator. Hoort bij I-431 en I-432. Alleen ontwerp: er is niets in `src/` veranderd. Tak `claude/ontwerp-wizard-voorstellen` vanaf commit `956c7cc1382a09779ec9d84b91ba59040885df08`.

Zekerheidswoorden zoals elders in de repo: zeker (in de code of een besluit gelezen), waarschijnlijk (afgeleid), gok (ingevuld).

## Samenvatting

1. I-431: stap 5 van de Krachtblok-wizard toont het hele blok: alle oefeningen met sets en herhalingen, een totaal per training en de verdeling boven en onder. Dat is zeker mogelijk zonder iets te schrijven en zonder tweede telling. Geen afwijking van een bestaand besluit.
2. I-432: de eigenaar antwoordde op 14 december "Ja voor kleine verschuivingen, nee voor trainingen en doel". Dat is de grens. Voorstellen worden drie soorten (echte keuze, kleine verschuiving, melding). Kleine verschuiving is alleen een getal binnen een bestaande training of bij je lichaam (gewicht, hartslagzones, eventueel het hoogtemeterdoel van één training), nooit oefeningen, sets, dagen, soort of doel. Mijn eerste lijst (Sets bijvullen, verschuiven na een zware dag) valt daardoor af. Eerlijk gevolg: er komt weinig nieuws stil bij; Forge zwaarder, hartslagmaximum en drempel waren al besloten. De echte vermindering van I-432 komt uit het plafond van één keuze op Vandaag, het bundelen van voorstellen met dezelfde oorzaak en soort 3, die allemaal geen toestemming voor stil vragen.
3. Besluiten: `2026-12-14-krachtblok-overzicht-toont-het-hele-blok.md` en `2026-12-14-voorstellen-in-drie-soorten.md` (voorgesteld), en `2026-12-14-kleine-wijzigingen-stil-met-melding.md` (aangenomen door de eigenaar in principe, 14 december; de lijst en de grens moet hij nog zien; geldt pas als gebouwd). CLAUDE.md is niet gewijzigd; de voorgestelde tekst staat in 2.3.
4. Wat ik niet had: een scherm op een telefoon, de back-up van de eigenaar, en extern onderzoek over meldingsmoeheid (niet gezocht). De eigenaar zegt dat vrijwel alles Akkoord krijgt; dat heb ik niet kunnen meten.

Afwijkingen die dit ontwerp noemt, geen stille: `2026-12-13-hoogte-voorstel.md` zegt "stil verlagen: nooit" (alleen als de eigenaar vraag 2 met ja beantwoordt wordt dat punt ingehaald), en de zin over stil in CLAUDE.md (een tweede uitzondering, pas na Akkoord). Vraag 4 uit `docs/onderzoek/Visie en richting 2026-12-13.md` (hoogstens één voorstel per dag) is nog niet beantwoord; het ontwerp spreekt het niet tegen en maakt het concreet.

## Punt 1. I-431: de Krachtblok-wizard toont het hele blok voor Akkoord

### 1.1 Wat de eigenaar ervaart en wat de code nu doet

De eigenaar wil zien wat er in een blok zit voor hij Akkoord geeft. Dat kan nu niet in één blik. Op 9 en 10 december maakte hij vier gegenereerde blokken achter elkaar, bijna gelijk, om te zien wat erin stond. Dat is een omweg die het systeem niet had moeten vragen: elk Akkoord schrijft sjablonen, een blok en een planning, en laat sporen na in de geschiedenis.

Wat stap 5 (`src/components/krachtblok/OverviewStep.tsx#OverviewStep`) nu laat zien:
- De feitregel en het doel (bovenaan).
- Onder "Je week" één rij per training: naam, minuten en de eerste drie oefeningen als één regel (`(t.exercises ?? []).slice(0, 3)`). Bij een training van vijf tot zeven oefeningen mist dus de helft.
- Een tik op de rij opent `TrainingSheet.tsx#TrainingSheet`: alle oefeningen met sets en herhalingen, alleen lezen, één training per keer. Je moet dus drie keer openen en dichtdoen om een week van drie trainingen te zien, en dan staat nergens naast elkaar wat boven en onder is.
- "Sets per week" per spiergroep (`draftPreview`, `groupLabel`): het totaal per groep, niet hoe het over de dagen is verdeeld.
- "Wat verandert in je planning" (`blockEffect`), en bij een lopend blok de keuze Dit blok aanpassen of Nieuw blok starten.

Wat er ontbreekt, in de woorden van de eigenaar: de trainingen (oefeningen, sets) volledig, en de verdeling boven en onder. De verdeling bestaat wel in de code (`blockLayout.ts#regionDays` telt upper en lower dagen, `DAY_KINDS[kind].upper` en `.legs`), maar het scherm toont haar alleen als titel van de opzet in stap 2 ("Upper, lower, upper"), niet bij de uitkomst.

Waarom dit nu voelt als te weinig, uit de code afgeleid (geen scherm gezien): Akkoord is de enige weg om "wat zit erin" volledig te zien, dus wie nieuwsgierig is, drukt op Akkoord. De bescherming van 10 december (`strengthProgram.ts#SAME_BLOCK_WINDOW_MS`, besluit `2026-12-10-tweede-krachtblok-vlak-na-het-eerste.md`) vangt het gevolg op (een tweede blok binnen tien minuten werkt het eerste bij), maar niet de oorzaak. De sjablonen `tpl_kb_<blok>_<versie>_<n>` blijven bovendien staan (versie 2, 3, 4 met "(2)" in de naam; zie `docs/onderzoek/Kaart Krachtblok en planner 2026-12-11.md`, regel "Waarom staat het Krachtblok meerdere keren als templates"). Vier keer Akkoord geeft dus vier families sjablonen die op elkaar lijken.

### 1.2 Wat onderzoek en bestaande besluiten zeggen

- Het eigen ontwerp (`docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, 2.6) zegt zelf: "dit is je blok, klopt het?", met een tik voor de hele training (sterkte: besluit van de eigenaar, ontwerp). Dat de tik voor de oefeningen achter een blad zit is een bewuste keuze voor een korte pagina op 360 px, geen verbod op meer tonen.
- De regel "Er is tot Akkoord niets geschreven" (E3.5) en "Akkoord is uit zolang er niets verandert" (E3.6) blijven de ruggengraat. Het overzicht mag meer tonen, het mag niets schrijven. Sterkte: harde regel in de code en tests (`krachtblok.render.test.ts`, `krachtblokWizard.test.ts`).
- `docs/onderzoek/Sets per training en per week 2026-12-13.md` en het besluit `2026-12-13-een-telwijze-voor-sets.md`: er is één telwijze voor sets. Het volledige overzicht moet dus dezelfde getallen tonen als "Sets per week", niet een tweede telling (sterkte: besluit).
- `docs/onderzoek/Setrendement en volumeprofiel 2026-12-11.md` en `2026-12-12-volumeprofiel-en-inkorten-op-rendement.md`: de sets staan per oefening in een volgorde die bij het rendement past (vooraan de grote oefeningen). Het overzicht moet die volgorde tonen zoals ze is, niet herordenen (sterkte: besluit).
- `docs/beslissingen/2026-12-10-gymtermen-in-krachtblok.md`: de woorden in het blok zijn gymtaal (upper, lower, full body). Het overzicht gebruikt dezelfde woorden (sterkte: besluit).
- Het ontwerp-onderzoek over beslisstress in de eigen documenten zegt dat de app minder moet vragen (`docs/onderzoek/Visie en richting 2026-12-13.md`, "de app vraagt op 94 manieren"). Dit punt vraagt niets extra's: het laat zien in plaats van vragen. Het botst er niet mee. Buiten de repo heb ik geen onderzoek gelezen; dat is een bewuste beperking van deze ronde (geen internet gebruikt).

Er is geen bestaand besluit dat verbiedt dat het overzicht alle oefeningen toont. Er is dus ook geen afwijking nodig.

### 1.3 Het ontwerp

Principe: stap 5 wordt het enige scherm waarop je het hele blok kunt lezen. Wie dat gelezen heeft, hoeft Akkoord niet te gebruiken om te kijken.

Wat verandert:
1. **De week in één lijst.** Onder "Je week" staat per training een kop (naam, minuten, soort: boven, onder of heel lichaam) en daaronder alle oefeningen met sets en herhalingen, in de volgorde van het voorschrift. Geen blad meer nodig om te lezen. De rij blijft tikbaar voor wie het blad (en later het voorschrift) wil, maar het blad toont niets wat de lijst niet al toonde.
2. **Per training één totaalregel.** "13 sets, 58 min" (het totaal van de sets uit dezelfde bron als `draftPreview`, niet een nieuwe telling).
3. **De verdeling boven en onder.** Eén regel onder de week: "Boven 2 trainingen, onder 1. Per week 24 sets boven, 12 sets onder." Dagen uit `regionDays` (`engine/blockLayout.ts`); sets uit dezelfde som als de groepsregels, ingedeeld op de spiergroep (boven of onder) die `groupLabel` al kent. Een training zonder benen of een lichte beendag staat er met die woorden.
4. **Per training één regel wat het is.** Het woord uit `DAY_KINDS[kind].label` (bijvoorbeeld "boven, zwaar") zodat je boven en onder ziet zonder te rekenen.
5. **Een lang overzicht blijft kort.** Alleen de eerste training staat open; de andere zijn ingeklapt met `Num` als sets en minuten, één tik opent ze. Op een blok van drie trainingen met vijf tot zeven oefeningen is dat veertien tot twintig regels. Nooit achter een tik: de totaalregels en de verdeling. De bovenste training staat open omdat de eigenaar anders opnieuw moet tikken om iets te zien.
   Alternatief dat ik niet kies: alles open. Op 360 px is dat drie schermen scrollen voor je bij "Wat verandert in je planning" bent, en dat is de regel die voor Akkoord het meest telt.
6. **Een blok dat gelijk is aan het vorige zegt dat.** Staat het concept op dezelfde trainingen als het blok van nu (`sameDraft`/`conceptDiffers`), dan zegt stap 5 al "Dit is je blok van nu. Er verandert niets." (bestaat, `NOTHING_LINE`) en is Akkoord uit. Nieuw: bij Nieuw blok starten met een identiek voorstel zegt de regel erbij "Dit zijn dezelfde trainingen als je blok van nu." en Akkoord blijft aan, want een nieuw blok begint vandaag en sluit het oude af.
7. **Een kop "Zo ziet je blok eruit" blijft.** Er komt geen nieuwe stap bij: het blijft stap 5 van 5. Geen nieuwe knop, geen modus Voorbeeld.

Instelbaar: nee, bewust. Het is geen keuze die de app maakt maar informatie die er is. Een instelling "Toon alle oefeningen" vraagt de eigenaar om een keuze die geen waarde heeft. (Geen afwijking van "Instelbaar" in CLAUDE.md: het betreft geen keuze van de app, zie `2026-12-08-keuzes-instelbaar-in-plaats-van-vragen.md` en de lijn uit I-411.)

Apptekst (je/jij, het feit eerst, geen gedachtestreepjes):
- Kop boven de lijst: `Je week`
- Totaalregel per training: `13 sets, 58 min`
- Verdeling: `Boven 2 trainingen, onder 1.` en `Per week 24 sets boven, 12 sets onder.`
- Uitleg onder de verdeling (één zin): `Heel lichaam telt voor boven en onder.` Alleen getoond bij een full body opzet.
- Bij een gelijk blok met Nieuw blok starten: `Dit zijn dezelfde trainingen als je blok van nu.`

Binnen de designregels:
- Tokens uit `src/index.css`: tekst `--color-ink`, dempt `--color-ink-dim`, lijnen `--color-card-border`, de bestaande `SheetRow` en `Num`; geen nieuwe kleur, geen hex.
- Eén mint accent: Akkoord blijft het enige mint element op het scherm. De opengeklapte training krijgt geen mint.
- Niets kleiner dan 12 px (`text-sm` is al 14 px); elke inklapkop is minstens 44 bij 44 px (de rij `SheetRow` is dat al).
- Het blad `TrainingSheet` blijft via `ForgeSheet` (dat `useSheetClose`, `sheetRef` en `<SheetGrip />` al doet); er komt geen nieuw blad.
- Beweging: het inklappen is 150 tot 200 ms ease-out, zonder lus, en staat meteen op de eindstand in Rustig en Uit (`prefers-reduced-motion` in `index.css`).

### 1.4 Risico's en wat nooit mag

- **Een tweede telling.** Het grootste risico: een nieuwe somfunctie die van "Sets per week" afwijkt. Eén bron: `draftPreview` en `weekFromRules`. Een test vergelijkt de som van de oefeningen per groep met de regel erboven. Halve sets (armen en schouders krijgen van grote oefeningen een half punt) moeten gelijk uitkomen, anders staat er "24" en daaronder "23,5".
- **Schrijven voor Akkoord.** Het overzicht leest alleen (E3.5). Geen sjabloon, geen blok, geen sessionStorage-sleutel erbij. De concepten (`ascend.krachtblokconcept`) blijven zoals ze zijn.
- **Te lang.** Op 360 px mag het overzicht niet de plek van Akkoord of "Wat verandert in je planning" naar beneden schuiven zodat die buiten beeld zijn; Akkoord en Liever niet staan al vast onderin (`StepFrame` footer).
- **Namen van oefeningen.** `krachtblokNames.ts` zet namen terug (`label` is woord voor woord wat de terugzetter leest, zie `blockLayout.ts` regel 15). Het overzicht mag het label tonen maar nooit herschrijven.
- Nooit: een nieuwe stap, een extra knop naast Akkoord, een tweede overzicht op een andere plek, of een weergave die per toestel iets anders telt.

### 1.5 Bouwstappen

1. `src/engine/krachtblokWizard.ts` (of nieuw `krachtblokOverview.ts`, puur): `overviewDays(draft, week)` geeft per training de kop, de oefeningen met sets en herhalingen, het totaal en de soort, en `regionSummary(week)` de verdeling boven en onder. Test: de som per groep is gelijk aan `draftPreview().lines`; een full body opzet; drie, vier en vijf dagen; een blok zonder voorstel ("houden"). Bestanden: `krachtblokWizard.ts`, `krachtblokWizard.test.ts`.
2. `src/components/krachtblok/OverviewStep.tsx`: de lijst, de totaalregels, de verdeling, het inklappen. `TrainingSheet.tsx` blijft. Tests: `krachtblok.render.test.ts` (alle oefeningen staan in de tekst, niet drie) en `krachtblok.scan.test.ts` (geen hex, geen gedachtestreepje, 44 px).
3. De tekstkaart (`npm run kaart`, `docs/app-kaart/`) en `npm run kaart:vergelijk`: elk verschil verklaren. De nieuwe regels komen in de kaart; geen inconsistentie verwacht, wel de invariant "elk feit één keer".
4. Poort: UI-wijziging, dus Lookout (360, 390 en 412 px, vertraagde processor, echte touch) plus één screenshot voor de coördinator. Geen Warden nodig (geen engine-, opslag- of plannerwijziging; de som is alleen lezen). Als de somfunctie toch in `draftPreview` wordt aangepast, wordt het Warden plus Lookout.
5. Controles voor main: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`.

Conflicten met andere ontwerpen: `OverviewStep.tsx` en `krachtblokWizard.ts` raakt ook het Forge-volumeontwerp (sets per training, `docs/onderzoek/Sets per training en per week 2026-12-13.md`) en het ontwerp van de Krachtblok-opbouw (`2026-12-12-opbouw-krachtblok.md`: de regel Opbouw in hetzelfde scherm). Wie die bouwt past dezelfde bestanden aan: bouw die eerst, of laat een bouwer ze samen doen. `krachtblokDraft.ts` wordt niet aangepast. De ontwerpen voor instellingen versimpelen (I-411) raken stap 4 en `ForgeGroup.tsx`, niet dit scherm.

### 1.6 Wat de eigenaar nog moet beslissen

- **Open alles of alleen de eerste training?** Advies: alleen de eerste open, de rest met sets en minuten in de kop. Zonder antwoord: dit advies.
- **Mag een identiek nieuw blok nog worden opgeslagen?** Advies: ja, zonder vraag, met de regel "Dit zijn dezelfde trainingen als je blok van nu." (een nieuw blok is een bewuste keuze). Zonder antwoord: ja.

## Punt 2. I-432: te veel voorstellen, drie soorten in plaats van één

### 2.1 Wat de eigenaar ervaart en wat de code nu doet

De eigenaar zegt dat vrijwel elk voorstel Akkoord krijgt. Dat is een eigen waarneming (één gebruiker, geen meting; sterkte als bewijs zwak, als wens sterk). Als het klopt, is een voorstel voor die gevallen geen keuze meer maar een stempel: hij leest, hij tikt, er gebeurt wat toch al de bedoeling was.

Wat de code nu doet:
- Er is één vorm voor alles: `PlanChangeProposal` (`src/models/planChange.ts`) met `trigger`, `issue`, `changes`, `alternatives`, `consequences`, `explanation`, en altijd Akkoord en Liever niet (`ProposalSheet.tsx`). De enige uitzondering in de vorm is "er verandert niets": dan staat er alleen Begrepen.
- Er zijn tientallen bouwers. Gelezen en bevestigd: weekFixProposal (WEEK-CHECK), mergeProposal (sessions_merged), topUpProposal (sets_topped_up), restDayProposal, painProposal, morningProposal, influenceProposal, skillStepProposal, ladderAddProposal, leaveProposal, weatherSwap (WEATHER-SWAP), shorterToday, longerForDrive. In de adviezen (`adviceLoad.ts`, `adviceWeek.ts`, `adviceMorning.ts`) staan onder meer de regels HARD-THEN-SPACE, SAME-MUSCLE-SPACING, LIGHT-TWICE, MISSED-CATCH-UP, REST-PULL, LEG-EASE, TEST, TEST-RETRY, REENTRY. De volledige lijst heb ik niet regel voor regel gelezen; wat ik niet las is hieronder als zodanig gemarkeerd.
- Wat wacht, wacht per botsing, niet per aantal: `engine/oneAnswerPerDay.ts` laat per dag of per geplande training één advies staan en zet de rest in `waiting`. Drie regels (REENTRY, NO-GOAL-WAVES, BEGINNER-LADDER) komen als blad bij het openen (`adviceFirst.ts#FIRST_SHEET_RULES`, besluit `2026-11-26-belangrijk-advies-als-blad.md`). Twee voorstellen voor verschillende dagen staan dus gewoon naast elkaar. Er is geen plafond per dag of per week.
- De app leert van Liever niet maar niet van Akkoord: `engine/learning.ts#declinedRules` zet een regel 42 dagen stil na twee keer Liever niet achter elkaar (behalve vier regels die altijd tellen). Het spiegelbeeld bestaat niet: een regel die altijd Akkoord krijgt blijft elke keer vragen.

Wat al zonder Akkoord gebeurt, met melding en een tik terug (dit is belangrijk voor de afweging, want het verschil met de harde regel in CLAUDE.md is kleiner dan het lijkt):
- De weekcontrole zet wat het systeem zelf plande recht, met melding Planning bijgewerkt en Ongedaan maken (`weekFixProposal.ts` kop: "mag zelf alleen herstellen wat het systeem plande"). Pas bij iets wat jij of een voorstel vastzette komt er een voorstel.
- De weekprescriptie past zichzelf toe voor de verre weken (`storage/weeklyPrescriptionStep.ts`; besluit `2026-10-23-planning-nooit-stil.md`, lijst "paden van het systeem": geen slot, status planned).
- Forge zet in een lopende training open sets zelf zwaarder, met pijl en één tik terug (`2026-12-12-forge-zet-zwaarder-zelf.md`, aangenomen).
- Drempel en maximale hartslag stellen zich zelf bij, met melding en één tik terug (`2026-12-13-drempel-en-max-stellen-zich-bij.md`, aangenomen; de max is gebouwd in `HeartAnchorNotice.tsx`, de drempel volgt).
- Een planning die het systeem zelf plaatst (Krachtblok neerleggen, de sync) krijgt geen slot.
- De instelling Wijzigingen (`engine/settingsDefs/planning.ts`, standen Vraag eerst, Deels zelf, Alles zelf; standaard Deels zelf, besluit `2026-10-23-wijzigingen-doet-wat-het-zegt.md`) laat een planningswijziging uit zichzelf al zonder Akkoord toe, met melding en Ongedaan maken, zolang ze alleen de weken vanaf week +2 raakt en niets laat vervallen (`engine/changeImpact.ts#askBeforeApplying`, drie niveaus hint, notice, decision). Dit loopt nu alleen voor het kanaal van de planningsronde (`useHorizonChange.tsx`) en de weekprescriptie. De adviezen op Vandaag en Week (CoachCard, `respondToAdvice`) lezen die instelling niet: elk advies vraagt altijd. Door de grens van de eigenaar (geen trainingen of dagen stil) blijft dat zo; de instelling hoeft niet voor adviezen te gaan gelden.
- Verder stil met melding: vervolgweken op een niet-beschikbare dag schuiven (`storage/availabilityStep.ts`), een voorbije training zelf op overgeslagen met de instelling Niet doorgegaan op auto, maximale hartslag en rusthartslag (`horlogeGetallen` op auto).
- Per voorstel bestaat al een eigen schakelaar of keuze: weerruil, langerVoorRit, rustdag-terug, week-vol, afdaalklok, ijktocht, samenvoegen, bijvullen, test verschuiven, ochtend-voorstel, lichterbenen, korterVandaag, feestdagen, doeltijd-voorstel, forge-stapvoorstel en meer. Dat is precies de 94 uit Visie en richting.

Het principe dat de code al volgt, ook al staat het nergens zo: het systeem mag zijn eigen planning rechtzetten en bijstellen, het mag jouw keuzes (slot, doel, test, wedstrijd, wat je zelf verplaatste) nooit stil raken. De regel in CLAUDE.md zegt het strenger dan de code het doet. Dat is een inconsistentie die dit ontwerp wil rechtzetten in plaats van te vergroten.

### 2.2 Wat onderzoek en bestaande besluiten zeggen

- `docs/onderzoek/Visie en richting 2026-12-13.md` (Cartographer Visie, studie, geen besluit): de app vraagt of toont op 94 manieren iets uit zichzelf; advies stilte als standaard; vraag 4: "Mag de app standaard zwijgen? Hoogstens één voorstel en één vraag per dag op Vandaag, de rest wacht in Week. Veiligheid en pijn staan er altijd." De eigenaar heeft deze vraag niet beantwoord (geen besluit gevonden). Dit ontwerp bouwt erop voort en maakt van die vraag een concrete eis. Sterkte: ontwerpstudie uit de eigen documenten, geen extern bewijs.
- `docs/onderzoek/Drempel volgen door de tijd.md`: Stryd, Coros en TrainingPeaks (met automatisch overnemen) verzetten de drempel stil, Garmin vraagt per keer om Akkoord. Sterkte: waarneming van hulppagina's van apps, zwak tot matig; geen uitkomststudie. Het is het enige externe bewijs in de repo over stil bijstellen en het gaat over een getal, niet over een planning.
- `docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md`, `2026-12-12-forge-zet-zwaarder-zelf.md`: de twee voorgangers van de uitzondering, allebei op verzoek van de eigenaar, allebei met melding, één tik terug en instelbaar. Sterkte: besluit van de eigenaar.
- `docs/beslissingen/2026-10-23-planning-nooit-stil.md`: waarom de regel er is. Een tussenstand van het jaar tijdens het typen veegde 284 open trainingen weg, ook vastgezette, zonder melding. Alles of niets bij Akkoord, snapshot en ongedaan maken. Sterkte: een echte fout met echte gevolgen. De les is niet "nooit stil" maar "nooit stil over wat jij vastzette, nooit zonder snapshot, nooit zonder zichtbaar spoor".
- `docs/beslissingen/2026-11-02-vandaag-en-ongedaan.md`: ongedaan maken zet alleen terug als elke geraakte rij nog precies is wat de wijziging schreef en niets gelogd is (`engine/undoGuard.ts`). Dit is de vangrail die een stille wijziging nodig heeft; hij bestaat en is getest.
- `docs/beslissingen/2026-12-08-keuzes-instelbaar-in-plaats-van-vragen.md` en `2026-11-26-belangrijk-advies-als-blad.md`: de eigenaar wil niet steeds iets gevraagd worden waar een advies al een goede standaard geeft; één antwoord per dag bij botsingen.
- `CLAUDE.md`, Engineering: "Alles wat de planning van de gebruiker inhoudelijk verandert is een voorstel met Akkoord, nooit stil" en "Het doel blijft het doel". De uitzondering in dezelfde alinea: drempel en maximale hartslag. Dit ontwerp stelt een tweede uitzondering voor (hieronder) en raakt het doel nooit.
- `docs/onderzoek/Instellingen versimpelen 2026-12-13.md` en de inventaris: 137 instellingen, 94 die een kaart, vraag, regel of voorstel tonen. Elke nieuwe schakelaar maakt dat erger. Daarom: één instelling voor de hele soort, geen schakelaar per voorstel.

Bouwerinventaris van 35 voorstellen (26 via advies en planningsronde, 9 in Forge en Ascend): vrijwel allemaal hebben Akkoord, een eigen schakelaar en Ongedaan maken. Ongedaan maken ontbreekt of is niet gevonden bij: doeltijd en rugzakgewicht (adviceBlock), Spieren voor de berg, blokeinde, niveauvoorstel, MacroFactor-programma en het hoogtemetervoorstel in Route. Dat is een voorwaarde voor soort 2: alleen wat terug kan, mag stil.

Wat ik niet heb: extern onderzoek over meldingsmoeheid of standaardinstellingen. Dat heb ik in deze ronde niet gezocht; de keuze rust op de eigen besluiten, de eigen code en de waarneming van de eigenaar. Dat is een bewuste beperking, geen vondst dat het er niet is.

### 2.3 Het ontwerp: drie soorten, met de grens van de eigenaar

Antwoord van de eigenaar op I-432 (14 december, via de coördinator): "Ja voor kleine verschuivingen, nee voor trainingen en doel." Dat legt de grens. Alles wat trainingen inhoudelijk verandert (oefeningen, sets, dagen, soort) of het doel blijft een voorstel met Akkoord. Een kleine verschuiving mag stil, met een regel achteraf en één tik terug, zoals drempel en max.

Gevolg dat ik liever eerst zeg: mijn eerste ontwerp zette Sets bijvullen en verschuiven na een zware dag op de lijst van stille voorstellen. Dat zijn sets en dagen, dus ze vallen nu af en blijven Akkoord. Wat overblijft voor stil is smal: getallen binnen een bestaande training of bij jouw lichaam, niet wat je doet of wanneer. De grootste winst voor I-432 zit daarom niet in stil doen maar in minder en samengevoegd vragen (soort 3 en het plafond hieronder).

De soort wordt uitgerekend uit de inhoud (`engine/proposalKind.ts`, nieuw, puur, niet opgeslagen), niet uit de regel die het voorstel maakte.

Soort 1, echte keuze. Akkoord en Liever niet blijven. Het is soort 1 zodra een van deze waar is:
- het raakt een doel, de datum van een doel of een richting;
- het raakt welke training, welke oefening, hoeveel sets, welke dag of welke soort training (de grens van de eigenaar);
- het raakt een rij met slot van jou (level 1), een test of wedstrijd (level 2), een rij die jij verplaatste, vandaag, of een rij met log;
- het haalt iets weg of voegt iets toe;
- het kost een gewoonte (rustdag, sportschool, vrije periode, tocht);
- het gaat over veiligheid (pijn, ziek, rustiger instap);
- er is meer dan één verstandige uitkomst (`alternatives` of `options` zijn niet leeg);
- de minuten van een training veranderen (de eigenaar noemde minuten niet; tot hij het zegt is dat soort 1, zie vraag 3).

Soort 2, kleine verschuiving. Stil, één regel achteraf, één tik terug. Een voorstel is een kleine verschuiving alleen als alles hieronder waar is:
- alleen een getal verandert, en alleen een van deze: een gewicht of herhalingen binnen een lopende training (Forge zwaarder), een hartslaggetal of zone (drempel, maximum, rusthartslag), of het hoogtemeter- of afstandsdoel van één training op dit toestel (Route);
- het getal hoort bij iets wat jij niet zelf vastzette of invulde (een labwaarde of een eigen invoer gaat altijd voor);
- het kan terug (Ongedaan maken of Terugzetten bestaat en is getest, `undoGuard` of het eigen pad);
- de verandering is begrensd in de regel zelf: een stap binnen het bereik van het voorschrift (Forge), een maximum alleen omhoog en bij 3 slagen of meer verschil (`2026-12-13-getallen-van-je-bronnen.md`), een hoogtemeterdoel nooit lager dan wat de beste lus haalt en nooit onder 20 m;
- het is niet eerder met Liever niet of Ongedaan maken afgewezen voor dit ding;
- de regel staat op de lijst hieronder; een regel erbij is een eigen besluit.

De lijst van soort 2, met zekerheid:
- Forge zet zwaarder zelf. Zeker, bestaat al (`2026-12-12-forge-zet-zwaarder-zelf.md`).
- Maximale hartslag omhoog en rusthartslag. Zeker, gebouwd (`HeartAnchorNotice.tsx`).
- Drempelhartslag. Zeker besloten (`2026-12-13-drempel-en-max-stellen-zich-bij.md`), nog niet gebouwd; tot dan het voorstel `ZoneUpdateCard` met Akkoord.
- Minder hoogtemeters voor één training (Route). Niet besloten: `2026-12-13-hoogte-voorstel.md` zegt "Stil verlagen: nooit" (eigenaar, 13 december, I-399). Het antwoord van 14 december is later en algemener, maar ik neem het niet stilzwijgend over. Vraag 2.
- Daarnaast bestaan al zonder Akkoord, buiten dit besluit: de weekcontrole die het systeem zelf plande rechtzet, de weekprescriptie en vervolgweken vanaf week +2 (instelling Wijzigingen), een voorbije training zelf op overgeslagen (Niet doorgegaan op auto). Die blijven zoals ze zijn; ze verplaatsen dagen van het systeem zelf onder een eigen, eerder besluit. Ik stel niet voor ze te verruimen, maar de eigenaar moet weten dat "nee voor dagen" daar al een uitzondering heeft.

Wat niet op de lijst staat en dus Akkoord blijft: Sets bijvullen, samenvoegen, verschuiven na een zware dag of dezelfde spieren, weerruil, inhalen, langer voor de rit, korter vandaag (minuten en dagen), Calisthenics-stap en ladder erbij (oefeningen), alles met een doel of test.

Soort 3, alleen melding. Er verandert niets in je planning. Eén regel en Begrepen, geen Akkoord. Bestaat al (ProposalSheet "er verandert niets", `HeartAnchorNotice`). Hiertoe horen `morningConsequence`, de melding van de bergspieren en de melding bij vervangen trainingen. Zeker voor wat ik las; de bouwstappen dwingen de rest af.

Waar de bestaande voorstellen vallen (uit de bouwerinventaris in de bijlage):
- Soort 1, blijft Akkoord, zeker: doel, doeldatum, richting, afsluiten; Krachtblok opslaan; vrije periode, vakantie, tocht, ziek, rustiger instap; rustdag verzetten; pijn; samenvoegen; Sets bijvullen; test verschuiven, testloop, ochtendvoorstellen; langer voor de rit; korter vandaag; inhalen; verschuiven na een zware dag en dezelfde spieren; weerruil; Week is vol; rustdag terug; afdaalklok; ijktocht; rustweek of herhaalweek; extra training; doeltijd en rugzakgewicht; scheduleAnomalies; weekfix bij iets wat jij vastzette; Calisthenics-stap en ladder erbij; Spieren voor de berg; blokeinde; niveauvoorstel; MacroFactor-programma.
- Soort 2, zeker: Forge zwaarder, hartslagmaximum en rusthartslag. Nog te besluiten: drempel (besloten, niet gebouwd), hoogtemeters.
- Soort 3, zeker voor wat ik las: alle "er verandert niets" voorstellen, `morningConsequence`, bergspieren en vervangen-melding, hartslagmelding.
- Niet kunnen indelen zonder de bouwer te lezen: LIGHT-TWICE en STRENGTH-REGULARITY (alleen tekst volgens de inventaris, dus waarschijnlijk soort 3), Route-voorstellen en niveauvoorstellen. Bouwstap 1 dwingt een soort per voorstel af; tot dan is alles soort 1.

Bundelen en plafond voor soort 1 (dit is vraag 4 uit Visie en richting, nog niet beantwoord; de eigenaar kreeg ze niet in zijn antwoord van 14 december):
- Op Vandaag staat hoogstens één soort 1 kaart. De rest wacht met één regel ("2 voorstellen wachten op je") in Week. Veiligheid (pijn, ziek) staat er altijd en telt niet mee.
- Voorstellen met dezelfde oorzaak worden één kaart met opties (`Advice.options`). MISSED-CATCH-UP heeft volgens de inventaris al verplaatsen, laten vervallen en samenvoegen als keuzes; of Sets bijvullen daar ook in kan moet de bouwer nalopen (`adviceWeek.ts`, `mergeProposal.ts`, `topUpProposal.ts`). Dit is waar de meeste vermindering van I-432 vandaan komt, nu stil beperkt is.
- Elke geraakte training telt maar in één kaart (`oneAnswerPerDay.ts` doet dat al).

Melding bij soort 2 (zoals drempel en max: het oude en nieuwe getal, één zin waarom, één tik terug; geen mint, het is al gebeurd):
- `Je maximale hartslag staat nu op 187, was 184. Je horloge haalde 187 op 3 december.` met `Terugzetten` en `Begrepen` (bestaat).
- `Hoogtemeters van je lange duurloop: 120 in plaats van 300. De lus hier haalt er 120.` met `Terugzetten` en `Begrepen`.
- Meerdere in één ronde: `Ik heb 2 dingen bijgesteld.` met de regels en `Terugzetten` per regel.
Woorden: Terugzetten voor getallen (zoals `HeartAnchorNotice`), Ongedaan maken voor planningswijzigingen (zoals `ChangeNotice`); beide bestaan.

Instelbaar met advies als standaard: geen nieuwe schakelaar. Drempel en max volgen de bestaande instelling `horlogeGetallen` (Automatisch bijstellen, Alleen tonen, Uit). Forge zwaarder volgt `heavierMode` (Zelf zetten, Eerst vragen, Uit). Een hoogtemeterdoel zou dezelfde stand `Eerst vragen of Zelf` volgen van de bestaande instelling Minder hoogtemeters voorstellen, uitgebreid met een stand Zelf, standaard Zelf als de eigenaar vraag 2 met ja beantwoordt. Een nieuwe stap in `changeImpact.ts` is dus niet nodig; het niveau `shift` uit mijn eerste ontwerp vervalt. De instelling Wijzigingen blijft zoals ze is (voor de planningsronde en de weekprescriptie).

Voorgestelde tekst voor CLAUDE.md (niet zelf gewijzigd; vervangt of vult de zin "Planning in `engine/`" aan, naast de bestaande uitzondering voor drempel en max): "Tweede uitzondering op verzoek van de eigenaar (besluit `2026-12-14-kleine-wijzigingen-stil-met-melding.md`): een kleine verschuiving, alleen een getal binnen een bestaande training of bij je lichaam (gewicht of herhalingen in een training, hartslagzones, het hoogtemeterdoel van één training), mag zonder Akkoord, met melding en één tik terug, nooit over een labwaarde of eigen invoer. Trainingen (oefeningen, sets, dagen, soort) en het doel blijven een voorstel met Akkoord."

Binnen de designregels:
- Tokens uit `src/index.css`; geen hex. Geen mint op een melding, één mint per scherm.
- Knoppen in zinsletters met de vaste woorden: `Akkoord`, `Liever niet`, `Niet nu`, `Begrepen`, `Terugzetten`, `Ongedaan maken`.
- Tikdoelen minstens 44 bij 44 px, niets kleiner dan 12 px.
- Het blad Wacht op jou in Week hergebruikt `ProposalSheet` en `ForgeSheet`: `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`.
- Beweging 150 tot 400 ms ease-out, geen lus, eindstand in Rustig en Uit. Elke knop die wacht heeft een tijdsgrens en een zichtbare uitkomst.

### 2.4 Risico's en wat nooit mag

- Nooit stil, ook niet onder soort 2: een doel, een training, een oefening, sets, een dag, een soort, een test, een wedstrijd, wat jij vastzette of verplaatste, vandaag als structuur, historie (append-only), veiligheid, een opslagvorm.
- Een stil getal is alleen veilig met een zichtbaar spoor en een terugweg. Het risico van 23 oktober (284 trainingen weg zonder melding) bestaat hier niet, omdat soort 2 geen rijen verplaatst of verwijdert; het risico is een sensoruitschieter die zones verschuift. Daarom de grenzen in de regel (3 slagen, alleen omhoog, nooit over een labwaarde) en de melding met oude en nieuwe waarde.
- Oude lopen houden de zones van toen (historie is append-only), zoals het drempelbesluit zegt.
- Na Terugzetten komt hetzelfde getal voor dat ding niet terug als stil (telt als Liever niet).
- Golden scenario's A en C bewegen niet.
- De eigenaar zei "nee voor trainingen": elke bouwer die later een regel aan de lijst wil toevoegen die sets, dagen of oefeningen raakt, overtreedt dit. De scantest van `proposalKind` zet dat vast (soort 2 kan alleen getalvelden schrijven).
- Het plafond voor soort 1 mag veiligheid nooit verbergen; pijn en ziek staan er altijd volledig.

### 2.5 Bouwstappen

Alles in deze volgorde; elke stap staat op zichzelf.

1. Soort per voorstel, zonder gedragsverandering. Nieuw `src/engine/proposalKind.ts` en `.test.ts`; een scantest die elke `ruleId` en elke `trigger` uit `src/engine` noemt en weigert bij een nieuwe zonder soort (een nieuw voorstel kiest zijn soort); soort 2 beperkt tot getalvelden. Poort: engine, dus Warden; geen Lookout. Conflict: geen.
2. Soort 3 netjes: alle "er verandert niets" en meldingvoorstellen één vorm (Begrepen). Bestanden: `ProposalSheet.tsx`, `engine/todayCards.ts`. Poort: UI, dus Lookout.
3. Plafond voor soort 1 op Vandaag en Wacht op jou in Week (wacht op vraag 1). Bestanden: `engine/oneAnswerPerDay.ts`, `state/adviceAndWeek.ts`, `components/CoachCard.tsx`, `engine/todayCards.ts`, `pages/Week.tsx`. Tests: drie soort 1 en een pijnvoorstel. Poort: engine plus UI, Warden en Lookout. Conflict: `todayCards.ts`, `CoachCard.tsx` en `adviceAndWeek.ts` raken ook het dagbudget uit Visie en richting en I-411; één bouwer tegelijk.
4. Opties bundelen bij dezelfde oorzaak (gemiste training: samenvoegen, bijvullen, inhalen, verplaatsen in één kaart). Bestanden: `adviceWeek.ts`, `mergeProposal.ts`, `topUpProposal.ts`. Conflict: het Forge-volumeontwerp (`docs/onderzoek/Sets per training en per week 2026-12-13.md`) raakt `topUpProposal.ts` en `forgeWorkout.ts`. Poort: Warden en Lookout.
5. Drempel zelf bijstellen bouwen zoals besloten op 13 december (apart besluit, hier alleen genoemd).
6. Hoogtemeters zelf, alleen na ja op vraag 2: `engine/ascentAsk.ts`, `storage/ascentAsk.ts`, `components/useAscentAsks.ts`, de instelling in `settingsDefs`, en `src/engine/__snapshots__/instellingen-foto.json` (vast conflictbestand, zie `2026-12-12-bundelen-squash-en-eerder-wisselen.md`). Eerst de stand Zelf als instelling met Eerst vragen als terugweg. Het besluit `2026-12-13-hoogte-voorstel.md` wordt dan voor dat punt ingehaald. Poort: UI, Lookout; opslag onveranderd.
7. CLAUDE.md bijwerken met de voorgestelde tekst, alleen na Akkoord van de eigenaar op de grens en de lijst. Daarna `npm run kennisindex` en `npm run kennisindex:vergelijk`.

Controles voor elke bouwstap: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`.

Botsingen met andere ontwerpen: Forge-volume (`topUpProposal.ts`, `forgeWorkout.ts`), planning (`adviceLoad.ts`, `adviceWeek.ts`), I-411 (`settingsDefs`, `settingsSummary.ts`, snapshot instellingen-foto; de eigen schakelaars per voorstel kunnen daar worden opgeruimd), Krachtblok punt 1 (`OverviewStep.tsx`, `krachtblokWizard.ts`).

### 2.6 Wat de eigenaar nog moet beslissen

1. **Mag Vandaag hoogstens één keuze tegelijk tonen, de rest in Week?** (Vraag 4 uit Visie en richting.) Advies: ja, veiligheid uitgezonderd. Dit is nu de grootste vermindering van I-432. Zonder antwoord: stap 3 wordt niet gebouwd en alles blijft zoals nu.
2. **Mag een hoogtemeterdoel van één training zichzelf verlagen naar wat de lus haalt, met melding en Terugzetten?** Het besluit van 13 december zegt "stil verlagen: nooit". Advies: ja, het is een getal van één training en het kan terug; je zei op 14 december ja voor kleine verschuivingen. Zonder antwoord: het blijft een voorstel met Akkoord.
3. **Horen minuten van een training bij kleine verschuivingen?** Je noemde ze niet. Advies: nee, een training die langer of korter wordt kost je tijd; dat blijft Akkoord. Zonder antwoord: nee.
4. **Is de lijst van soort 2 zo goed?** Forge zwaarder, hartslagmaximum, rusthartslag, drempel (alles al besloten), en hoogtemeters als vraag 2 ja is. Zonder antwoord: de eerste drie plus drempel; niets nieuws stil.

## Bijlage. Inventaris van de voorstellen (bouwer Explore, 14 december)

35 voorstellen met Akkoord, 26 via advies en planningsronde, 9 in Forge en Ascend, en 6 die vanzelf gaan. Kernpunten die het ontwerp dragen: voorstellen via advies gaan door `respondToAdvice` en `commitPlanChange` en hebben Ongedaan maken (`RecentPlanChange`, `ChangeNotice`); Akkoord zet rijen op slot; de planningsronde loopt via `useHorizonChange` en volgt de instelling Wijzigingen; de weekprescriptie en de weekcontrole gaan al zelf. Geen Ongedaan maken gevonden bij doeltijd en rugzakgewicht, Spieren voor de berg, blokeinde, niveauvoorstel, MacroFactor-programma en Route-hoogtemeters; de frequentie per voorstel is niet vastgesteld. Niet doorgenomen: Forge Lichter (`forgeAdjust.ts`) en Week ruilen (`moveActions.ts`).

## Wat ik niet kon controleren

- Het scherm: niets op een telefoon gezien; alle schermbeschrijvingen komen uit code en documenten.
- Het gebruik: of vrijwel alles Akkoord krijgt, en welke voorstellen hoe vaak komen.
- Extern onderzoek over meldingsmoeheid en standaardinstellingen: niet gezocht.
- Of de indeling van de regels in `adviceLoad.ts`, `adviceWeek.ts` en de overige bouwers klopt per rij: alleen op titel en kop gelezen, daarom dwingt bouwstap 1 een soort per voorstel af.
- Tests, lint en build zijn niet gedraaid: er is geen code veranderd.
