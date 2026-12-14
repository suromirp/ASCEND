# Ontwerp Wizard en voorstellen

Ontwerpronde van 14 december 2026, op verzoek van de eigenaar ("denk ze goed uit en zorg dat het logisch is en past bij onderzoek"), via de coördinator. Hoort bij I-431 en I-432. Alleen ontwerp: er is niets in `src/` veranderd. Tak `claude/ontwerp-wizard-voorstellen` vanaf commit `956c7cc1382a09779ec9d84b91ba59040885df08`.

Zekerheidswoorden zoals elders in de repo: zeker (in de code of een besluit gelezen), waarschijnlijk (afgeleid), gok (ingevuld).

## Samenvatting

1. I-431: stap 5 van de Krachtblok-wizard toont het hele blok: alle oefeningen met sets en herhalingen, een totaal per training en de verdeling boven en onder. Dat is zeker mogelijk zonder iets te schrijven en zonder tweede telling. Geen afwijking van een bestaand besluit.
2. I-432: voorstellen worden drie soorten: echte keuze, kleine verschuiving, melding. Het harde "nooit stil" in CLAUDE.md is strenger dan de code al is (weekcontrole, weekprescriptie, Forge zwaarder, hartslag). De voorgestelde tweede uitzondering is smal en bouwt op de bestaande instelling Wijzigingen, die nu alleen niet voor adviezen geldt.
3. Besluiten, alle status voorgesteld: `2026-12-14-krachtblok-overzicht-toont-het-hele-blok.md`, `2026-12-14-voorstellen-in-drie-soorten.md`, `2026-12-14-kleine-wijzigingen-stil-met-melding.md`. Het laatste moet de eigenaar nemen.
4. Wat ik niet had: een scherm op een telefoon, de back-up van de eigenaar, en extern onderzoek over meldingsmoeheid (niet gezocht). De eigenaar zegt dat vrijwel alles Akkoord krijgt; dat heb ik niet kunnen meten.

Afwijkingen die dit ontwerp noemt, geen stille: de grens "deze en volgende week vraagt altijd eerst" in `2026-10-23-wijzigingen-doet-wat-het-zegt.md` (alleen voor shift), "nooit stil" in `2026-12-12-bijvullen.md` (alleen bijvullen), en de zin over stil in CLAUDE.md (één uitzondering erbij, pas na Akkoord). Vraag 4 uit `docs/onderzoek/Visie en richting 2026-12-13.md` (hoogstens één voorstel per dag) is nog niet beantwoord; het ontwerp spreekt het niet tegen en maakt het concreet.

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
- De instelling Wijzigingen (`engine/settingsDefs/planning.ts`, standen Vraag eerst, Deels zelf, Alles zelf; standaard Deels zelf, besluit `2026-10-23-wijzigingen-doet-wat-het-zegt.md`) laat een planningswijziging uit zichzelf al zonder Akkoord toe, met melding en Ongedaan maken, zolang ze alleen de weken vanaf week +2 raakt en niets laat vervallen (`engine/changeImpact.ts#askBeforeApplying`, drie niveaus hint, notice, decision). Dit loopt nu alleen voor het kanaal van de planningsronde (`useHorizonChange.tsx`) en de weekprescriptie. De adviezen op Vandaag en Week (CoachCard, `respondToAdvice`) lezen die instelling niet: elk advies vraagt altijd. Dat is het gat. Ze raken bijna altijd deze of volgende week, dus ze zouden nu toch `decision` zijn.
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

### 2.3 Het ontwerp: drie soorten

Een voorstel is een van drie soorten. De soort volgt uit de inhoud van het voorstel, niet uit de regel die het maakte, zodat een nieuw voorstel nooit een eigen vorm krijgt. De soort wordt niet opgeslagen; ze wordt uitgerekend (`engine/proposalKind.ts#proposalKind`, nieuw, puur).

Soort 1, echte keuze. Akkoord en Liever niet blijven, zoals nu. Een voorstel is een echte keuze zodra een van deze waar is:
- het raakt een doel, de datum van een doel of een richting;
- het raakt een rij met een slot van jou (level 1), een test of wedstrijd (level 2), of een rij die jij zelf verplaatste (status moved);
- het haalt een training weg, voegt er een toe of verandert wat je in een blok doet;
- het raakt vandaag, of een rij die al een log heeft;
- het kost een gewoonte van jou (je rustdag, je sportschool, een vrije periode, een tocht);
- het gaat over veiligheid (pijn, ziek, rustiger instap);
- er is meer dan één verstandige uitkomst (`alternatives` of `options` zijn niet leeg).

Soort 2, kleine verschuiving. De app doet het zelf, zegt het met één regel achteraf en laat één tik terug. Een voorstel is een kleine verschuiving alleen als alles hieronder waar is, anders is het soort 1:
- elke geraakte rij is van het systeem: geen slot, status planned, geen log;
- niets van vandaag; de vroegste dag is morgen;
- alles blijft binnen dezelfde ISO-week en dezelfde sport;
- er gaat geen training af en er komt geen training bij; een bestaande training gaat naar een andere dag, of krijgt een klein aantal sets erbij (grens: gok, 3 sets per training en 6 per week, te kalibreren in de testronde);
- er is één uitkomst, dus geen alternatieven;
- het is niet eerder met Liever niet afgewezen voor deze training (`learning.ts#declinedRules` en het advies-id);
- de regel staat op de lijst van soort 2 (zie hieronder): een nieuwe regel komt er alleen bij met een eigen besluit;
- hoogstens drie per dag (gok); de rest wacht als keuze.

De regels op de eerste lijst, mijn advies, elk met zekerheid:
- Sets bijvullen (topUpProposal, `sets_topped_up`). Zeker: één veld op één rij, zelfde week, ongedaan maken bestaat (`undoGuard`).
- Verschuiven na een zware dag of dezelfde spieren achter elkaar (HARD-THEN-SPACE, SAME-MUSCLE-SPACING). Waarschijnlijk: verplaatst één training naar een andere dag van dezelfde week; of het altijd één uitkomst heeft moet de bouwer nalopen.
- Niet op de eerste lijst, met reden: ruil door weer (WEATHER-SWAP). Het weer voor over drie dagen klopt vaak niet; een stille ruil die morgen weer anders uitpakt maakt de week onrustig. Pas opnemen na bewijs dat de voorspelling stabiel is (gok).

Soort 3, alleen melding. Er verandert niets in je planning; er is niets om te beslissen. Eén regel en Begrepen, geen Akkoord. Bestaat al als vorm (ProposalSheet, "er verandert niets"), en voor getallen die zich bijstelden (`HeartAnchorNotice.tsx`). Hiertoe horen ook `morningConsequence` (alleen tekst, besluit ochtendkaart), de melding van de bergspieren (MountainMuscleNotice) en de melding bij vervangen trainingen (`2026-12-13-vervangen-trainingen-melding-precies.md`).

Waar de bestaande voorstellen vallen (zekerheid per regel):

Soort 1, blijft Akkoord:
- Doel, doeldatum, richting, doel afsluiten (goal_*, direction_changed, `useHorizonChange`). Zeker. "Het doel blijft het doel."
- Het Krachtblok opslaan (de wizard). Zeker.
- Vrije periode, vakantie, tocht, ziek, weer beter, rustiger instap (leave_*, illness_*, REENTRY). Zeker: raakt veel weken en je gewoonte.
- Rustdag verzetten (restDayProposal). Zeker.
- Pijn (painProposal, injury_*). Zeker: veiligheid.
- Gemiste training samenvoegen (mergeProposal, sessions_merged). Zeker: een training verdwijnt uit je week, besluit `2026-12-12-samenvoegen-basis.md` zegt "nooit stil".
- Test verschuiven door een avond met veel drinken (influenceProposal), de testloop (TEST, TEST-RETRY), een zware dag op een slechte ochtend (MORNING-CHECK, morningProposal). Zeker voor de test (level 2); waarschijnlijk voor de rest.
- Langer voor de rit (longerForDrive). Waarschijnlijk: kost je tijd.
- Calisthenics een stap omhoog of omlaag, een ladder erbij (skillStepProposal, ladderAddProposal). Waarschijnlijk: jij kiest je oefening. Kandidaat voor soort 2 als de eigenaar dat wil; niet in de eerste lijst.
- Minder tijd vandaag (shorterToday): vandaag, dus soort 1 per definitie.
- Een probleem in de week dat jij vastzette (weekFixProposal). Zeker: staat in de kop van het bestand.
- Gemiste training inhalen (MISSED-CATCH-UP) en de rustdag terughalen (REST-PULL, restDayBack): waarschijnlijk soort 1, want het raakt de dag of een gemiste training; niet nagelezen.

Soort 2, met melding en tik terug (eerste lijst):
- Sets bijvullen. Zeker.
- Verschuiven bij zware dag of dezelfde spieren. Waarschijnlijk, nog na te lopen.

Soort 2 al gebouwd (geen nieuw werk, alleen in de indeling genoemd):
- Weekcontrole die het systeem zelf rechtzet. Zeker.
- Forge zet zwaarder zelf. Zeker (aangenomen).
- Maximale hartslag omhoog, rusthartslag. Zeker (gebouwd). Drempel volgt.

Soort 3, alleen melding:
- Alle "er verandert niets" voorstellen, `morningConsequence`, bergspieren, vervangen trainingen, hartslagmelding. Zeker voor wat ik las.

Wat ik niet kon indelen zonder de bouwer te lezen: LIGHT-TWICE, STRENGTH-REGULARITY, ijktocht, descentClock, schedule_anomaly_detected ("Meerdere rustdagen op rij gevonden"), beginnerLadderOffer, noGoalWaves, Route-voorstellen, level-voorstellen, Spieren voor de berg-voorstel. De bouwstap 1 hieronder dwingt af dat elk daarvan een soort krijgt; tot dan staat alles op soort 1, dus er verandert niets.

Bundelen, voor wat soort 1 blijft (dit is de vraag 4 uit Visie en richting, nog niet beantwoord):
- Op Vandaag staat hoogstens één soort 1 kaart. De rest wacht, met één regel "2 voorstellen wachten op je", onder Week. Veiligheid (pijn, ziek) staat er altijd, buiten dit plafond.
- Voorstellen met dezelfde oorzaak worden één voorstel met opties (`Advice.options`, `AdviceOption`): een gemiste training geeft nu mogelijk samenvoegen, bijvullen en inhalen als drie kaarten; het wordt één kaart "Je gemiste training" met de keuze erin en één Akkoord. Of dit al gebeurt moet de bouwer nalopen (`adviceWeek.ts`, `mergeProposal.ts`, `topUpProposal.ts`).
- Elke geraakte training telt maar in één van de kaarten (dat doet `oneAnswerPerDay.ts` al).

De melding bij soort 2 (kort, het feit eerst, je/jij, zonder gedachtestreepjes):
- Eén verschuiving: `Je donderdag staat nu op vrijdag. De spieren van gisteren krijgen een dag rust.` met `Ongedaan maken` en `Begrepen`.
- Meer dan één in één ronde: `Ik heb 2 dingen bijgesteld.` met de regels eronder en `Ongedaan maken` per regel.
- Bijvullen: `Je Upper B krijgt 2 sets triceps erbij, van je gemiste training.`
Het gebruikt de bestaande `ChangeNotice` (komt boven de onderbalk, vouwt na 6 seconden in een chip van 44 bij 44 px en gaat na 10 minuten weg; nu kan `recentChange` er één bewaren, dus meerdere verschuivingen in één ronde zijn één melding met meerdere regels, zie bouwstap 4).

Instelbaar met advies als standaard (CLAUDE.md, Instelbaar, en de lijn van I-411: geen schakelaar erbij):
- Geen nieuwe instelling. De bestaande `Wijzigingen` (Vraag eerst, Deels zelf, Alles zelf) krijgt ook zeggenschap over de adviezen. `classifyChangeImpact` krijgt een vierde niveau `shift` (kleine verschuiving) tussen notice en decision. Vraag eerst: shift vraagt. Deels zelf (het advies, standaard): shift gaat zelf, met melding. Alles zelf: ook. Soort 1 (decision) vraagt bij Vraag eerst en Deels zelf, zoals nu.
- De zin onder Deels zelf ("Deze en volgende week, of iets schrappen, vraagt altijd eerst") wordt: "Een kleine verschuiving in je eigen planning gaat zelf. Een doel, een test, iets van vandaag, iets wat je zelf vastzette of iets schrappen vraagt altijd eerst." Het besluit `2026-10-23-wijzigingen-doet-wat-het-zegt.md` wordt daarvoor deels ingehaald (alleen de grens deze en volgende week, alleen voor shift); het nieuwe besluit zegt het.
- De eigen schakelaar per voorstel blijft gelden en wint: staat Bijvullen op voorstel, dan vraagt het. Geen schakelaar erbij of eraf in deze stap; I-411 ruimt ze op.
- Verklaring in `src/engine/settingsDefs/planning.ts` (tekst van de standen) en `settingsDefs/uitleg/`, waarde en samenvatting in `engine/settingsSummary.ts`. De opgeslagen waarde is al `changeApplyMode`; de vorm verandert niet, dus geen migratiestap. Het gedrag verandert wel voor wie nu op Deels zelf staat (de standaard): dat is de bedoeling en staat in het besluit.
- Zolang het besluit niet is aangenomen vraagt `shift` altijd, ongeacht de stand.

Binnen de designregels:
- Tokens: de melding gebruikt de bestaande `ChangeNotice`, geen nieuwe kleur, geen hex. Geen mint op de melding: het is al gebeurd, er valt niets te beslissen behalve terug (hetzelfde als `HeartAnchorNotice`). Eén mint accent per scherm blijft.
- Knoppen in zinsletters: `Ongedaan maken`, `Begrepen`, `Akkoord`, `Liever niet`, `Niet nu`. Vaste woorden worden niet vervangen.
- Tikdoelen minstens 44 bij 44 px, tekst minstens 12 px (de melding doet dat al).
- Het blad "Wacht op jou" in Week gaat door `useSheetClose`, heeft `ref={sheetRef}` en `<SheetGrip />` (hergebruik `ForgeSheet`/`ProposalSheet`, geen nieuw type blad).
- Beweging 150 tot 400 ms, ease-out, geen lus, op de eindstand in Rustig en Uit.
- Elke knop die wacht (Ongedaan maken) heeft een tijdsgrens en een zichtbare uitkomst (`undoPlanChangeNow` heeft die al).

### 2.4 Risico's en wat nooit mag

Het grootste risico is de fout van 23 oktober opnieuw: een stille wijziging die meer raakt dan bedoeld. Daarom:
- Nooit stil: een doel, een doeldatum, een richting, een test, een wedstrijd, een rij met slot van jou, een rij die jij verplaatste, vandaag, een rij met log, historie (append-only, `SessionLog` en `MilestoneProgress` blijven zoals ze zijn), een training die erbij komt of afgaat, alles met veiligheid, alles wat een instelling verandert, een opslagvorm.
- Stil gaat alleen via dezelfde weg als Akkoord: `commitPlanChange` met snapshot, alles of niets, het wijzigingslog en `RecentPlanChange` zodat Ongedaan maken werkt (`undoGuard`). Geen tweede schrijfpad. De poort (`engine/smallShift.ts#mayApplyQuietly`, nieuw, puur) beslist op de rijen zelf, niet op de naam van de regel.
- Verplaatst het systeem iets stil, dan houdt de rij status `planned` en `movedFromDate`, zonder slot: het blijft de planning van het systeem (besluit 23 oktober, lijst "paden van het systeem"). Pas een tik op Ongedaan maken doet er niets mee; een eigen verplaatsing erna maakt hem van jou.
- Een verschuiving die de volgende ronde weer terugzet ("flapperen"): dezelfde training mag één keer per week stil bewegen. De tweede keer wordt een voorstel (soort 1). Gok op de grens; testen.
- Meer dan drie per dag: de rest wacht als keuze. Een verschuiving die de eigenaar nooit ziet is een verschuiving die niet bestaat; de melding moet echt in beeld komen (op Vandaag onder de missie, nooit boven; `todayCards.ts` heeft er een vaste plek voor).
- Een vergissing in de indeling is een bug in de soort, niet in het voorstel. De test loopt elk voorstel uit de bouwers na tegen de poort (zie stap 1) en weigert een voorstel zonder soort. Bijvullen en samenvoegen zijn op 12 december besloten als "nooit stil"; alleen bijvullen wordt stil, en alleen na het nieuwe besluit.
- Nooit naar de eigenaar teruggeven wat hij net aannam: na Ongedaan maken komt hetzelfde voorstel niet terug als soort 2 voor die training (het telt als Liever niet, `adviceResponses`).
- Golden scenario's A en C bewegen niet (besluit `2026-10-31-richting-en-weekbudget.md`). De soort 2 poort verandert niets aan wat de planner kiest, alleen of de eigenaar erbij moet tikken.
- Het risico dat het hele plan stilletjes afwijkt van wat de eigenaar dacht: de melding noemt elke keer wat er gebeurde, en een scherm "Wat ik zelf bijstelde" in Week (laatste twee weken, elke regel met Ongedaan maken zolang het kan) geeft het overzicht. Dat scherm hergebruikt het wijzigingslog (`Logboek`), geen nieuw opslagveld.

### 2.5 Bouwstappen

Elke stap is klein en kan zonder de volgende. Stap 4 en 5 wachten op het besluit van de eigenaar.

1. Soort per voorstel, zonder gedragsverandering (geen besluit nodig). `src/engine/proposalKind.ts` (nieuw, puur): `proposalKind(advice)` geeft `'keuze' | 'verschuiving' | 'melding'`. Standaard `keuze`. Bestanden: nieuw `proposalKind.ts` en `proposalKind.test.ts`; een scantest die elke `ruleId` en elke `trigger` uit `src/engine` noemt en weigert als er een bijkomt zonder soort (de tweeling-regel uit Visie en richting: een nieuw voorstel kost een oud, hier: een nieuw voorstel kiest zijn soort). Poort: tekst of kleine fix, dus controles; omdat het in `engine/` staat toch Warden, geen Lookout (er verandert niets zichtbaars). Conflict: geen.
2. Soort 3 netjes. Alle "er verandert niets" en melding-voorstellen krijgen één vorm (Begrepen, geen Akkoord). Bestanden: `ProposalSheet.tsx`, `todayCards.ts`; kaart en tekst. Poort: UI, dus Lookout.
3. Eén keuze per dag op Vandaag, rest in Week (wacht op het antwoord van de eigenaar op vraag 2 hieronder; zonder antwoord niet bouwen). Bestanden: `engine/oneAnswerPerDay.ts` (plafond naast botsing), `state/adviceAndWeek.ts`, `components/CoachCard.tsx`, `engine/todayCards.ts`, `pages/Week.tsx` (de regel "2 voorstellen wachten op je"). Veiligheid buiten het plafond. Tests: `oneAnswerPerDay` met drie soort 1 en een pijnvoorstel. Poort: engine plus UI, dus Warden en Lookout. Conflict: `todayCards.ts`, `CoachCard.tsx`, `adviceAndWeek.ts` raakt ook het ontwerp Instellingen versimpelen (I-411, het dagbudget uit Visie en richting) en elke Vandaag-wijziging; één bouwer tegelijk.
4. De poort en de stille weg voor soort 2 (wacht op het besluit `2026-12-14-kleine-wijzigingen-stil-met-melding.md`). Bestanden: nieuw `engine/smallShift.ts` (poort, puur) en `.test.ts`; `state/adviceAndWeek.ts` en `components/useAdviceAccept.ts` (het zelfde pad als Akkoord, dus `commitPlanChange`); `models/planChange.ts` (`RecentPlanChange` krijgt een lijst regels in plaats van één; optioneel en additief, dus geen migratiestap voor de vorm van het voorstel); `components/ChangeNotice.tsx`; `engine/changeImpact.ts` (niveau shift; `respondToAdvice` leest `askBeforeApplying`), de teksten van de stand Deels zelf in `settingsDefs/planning.ts` en de uitleg. Geen migratiestap: de opgeslagen vorm blijft. De snapshot instellingen-foto: `src/engine/__snapshots__/instellingen-foto.json` verandert; dit is een vast conflictbestand, zie `2026-12-12-bundelen-squash-en-eerder-wisselen.md`. Tests: `changeImpact.test.ts` (shift per stand: Vraag eerst vraagt, de andere twee niet), de poort op elke rij die er niet door mag (slot, test, vandaag, log, andere week, training erbij), Ongedaan maken na een stille verschuiving, de tweede keer in dezelfde week wordt een voorstel, Vraag eerst geeft precies het oude gedrag, en een eigen schakelaar op voorstel wint. Poort: engine, opslag en planner plus UI, dus Warden en Lookout, en `npm run kaart:vergelijk` (elk verschil verklaard).
5. De eerste lijst aanzetten: bijvullen en verschuiven na een zware dag. Eerst in een testronde met de skill `testpersoon` (nagemaakt profiel, weken doorspoelen) om de grenzen (3 sets, drie per dag, één keer per week) te kalibreren. Elke regel erbij is een eigen besluit.
6. CLAUDE.md bijwerken met de tweede uitzondering (pas na Akkoord van de eigenaar): één zin bij de regel over planning, naast de uitzondering van drempel en max. `npm run kennisindex` en `npm run kennisindex:vergelijk`.
7. Later, optioneel (gok): het spiegelbeeld van `declinedRules`. Een regel die vaak Akkoord krijgt kan kandidaat worden voor soort 2. Geen automatisme: de eigenaar beslist. Voor het meten leest de bouwer de eigen `adviceResponses` uit de back-up van de eigenaar alleen lezen (Python met `-I`, scratchpad, chmod 600), nooit in repo, tests of commits.

Welke bestanden botsen met andere ontwerpen:
- Met het Forge-volumeontwerp (`docs/onderzoek/Sets per training en per week 2026-12-13.md`): `topUpProposal.ts`, `forgeWorkout.ts`, `krachtblokWizard.ts` als daar sets per training verandert. Stap 4 voor bijvullen eerst na dat ontwerp, of samen.
- Met planning (werkbriefje planning): `adviceLoad.ts` en `adviceWeek.ts` (de regels van de eerste lijst), `engine/weekReconciliation.ts` niet. Het slot-model (`lockLevel`) verandert niet.
- Met Instellingen versimpelen (I-411): `settingsDefs/planning.ts`, `settingsSummary.ts`, de snapshot instellingen-foto. Deze stap voegt geen instelling toe; I-411 kan de eigen schakelaars per voorstel (weerruil, bijvullen, samenvoegen en de rest) opruimen zodra Wijzigingen ook voor adviezen geldt.
- Met het ontwerp Krachtblok (punt 1): `todayCards.ts`, `ProposalSheet.tsx` niet; wel `OverviewStep.tsx` en `krachtblokWizard.ts` alleen voor punt 1.

### 2.6 Wat de eigenaar nog moet beslissen

1. **Mag de app kleine verschuivingen in je eigen planning zelf doen, met een regel achteraf en één tik terug?** Advies: ja, met de poort van soort 2 en eerst alleen bijvullen en verschuiven na een zware dag. Het gevolg: jij tikt minder, en je planning kan zonder jouw tik een dag verschuiven (nooit vandaag, nooit je doel, nooit wat jij vastzette). Zonder antwoord: niets verandert. Stap 1, 2 en 3 kunnen wel gebouwd, stap 4 niet. Besluit: `2026-12-14-kleine-wijzigingen-stil-met-melding.md`, status voorgesteld.
2. **Mag Vandaag hoogstens één keuze tegelijk tonen, de rest in Week?** (Vraag 4 uit Visie en richting, nog open.) Advies: ja, veiligheid uitgezonderd. Zonder antwoord: blijft zoals nu, alleen botsende voorstellen wachten op elkaar.
3. **Welke regels horen op de eerste lijst van soort 2?** Advies: Sets bijvullen en verschuiven na een zware dag of dezelfde spieren; niet het weer en niet Calisthenics. Zonder antwoord: dezelfde twee, zodra vraag 1 ja is.
4. **Mag de bestaande instelling Wijzigingen ook voor de adviezen gelden, met Deels zelf als standaard?** Advies: ja; dan hoef je niets in te stellen. Wie het niet wil zet Wijzigingen op Vraag eerst. Zonder antwoord: de instelling geldt niet voor adviezen, zoals nu.
5. **Mag het besluit van 12 december dat bijvullen "nooit stil" is, voor dit geval worden ingehaald?** Het staat in `2026-12-12-bijvullen.md`. Advies: ja, want 14 december is later en gaat over alle kleine dingen. Zonder antwoord: bijvullen blijft Akkoord, ook bij ja op vraag 1.

## Bijlage. Inventaris van de voorstellen (bouwer Explore, 14 december)

35 voorstellen met Akkoord, 26 via advies en planningsronde, 9 in Forge en Ascend, en 6 die vanzelf gaan. Kernpunten die het ontwerp dragen: voorstellen via advies gaan door `respondToAdvice` en `commitPlanChange` en hebben Ongedaan maken (`RecentPlanChange`, `ChangeNotice`); Akkoord zet rijen op slot; de planningsronde loopt via `useHorizonChange` en volgt de instelling Wijzigingen; de weekprescriptie en de weekcontrole gaan al zelf. Geen Ongedaan maken gevonden bij doeltijd en rugzakgewicht, Spieren voor de berg, blokeinde, niveauvoorstel, MacroFactor-programma en Route-hoogtemeters; de frequentie per voorstel is niet vastgesteld. Niet doorgenomen: Forge Lichter (`forgeAdjust.ts`) en Week ruilen (`moveActions.ts`).

## Wat ik niet kon controleren

- Het scherm: niets op een telefoon gezien; alle schermbeschrijvingen komen uit code en documenten.
- Het gebruik: of vrijwel alles Akkoord krijgt, en welke voorstellen hoe vaak komen.
- Extern onderzoek over meldingsmoeheid en standaardinstellingen: niet gezocht.
- Of de indeling van de regels in `adviceLoad.ts`, `adviceWeek.ts` en de overige bouwers klopt per rij: alleen op titel en kop gelezen, daarom dwingt bouwstap 1 een soort per voorstel af.
- Tests, lint en build zijn niet gedraaid: er is geen code veranderd.
