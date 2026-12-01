# Forge zonder vast schema

Datum: 2026-12-01
Status: voorgesteld (herzien na de review van Warden, `docs/onderhoud/i240-warden-concept.md`, en de keuzes van de eigenaar)

## Besluit

Forge stelt de krachtweek zelf samen in drie lagen: de indeling (dagslots met patroonslots), het blok (welke oefening op welke plaats, vast voor zijn looptijd) en de dag (vermoeide benen, pijn, weinig tijd, alleen voor die training). De indeling en de looptijd zijn het bestaande krachtblok `StrengthProgramStrategy`; Forge voegt alleen de bezetting toe. Elke verandering van indeling of blok is een voorstel met Akkoord, en wie niets kiest houdt het vaste schema van nu.

## De regels

1. Zonder opgeslagen bezetting verandert er niets aan de inhoud van een training: dezelfde drie sjablonen, dezelfde oefeningen. Golden A tot en met E bewegen niet; een inhoudsgolden met de oefeningen per krachtsjabloon bewaakt dat. Alleen de telling van sets per spier wordt preciezer (regel 7), en dat zegt de app één keer.
2. De indeling is de actieve `StrengthProgramStrategy`: `splitType` is de sleutel, `sessionsPerWeek` het aantal dagen, `sessionTemplateIds` de dagslots, `plannedBlockWeeks` de looptijd. Er komt geen tweede indeling of tweede blok ernaast. Een nieuw blok is een nieuwe strategie-rij; de bezetting staat in `strengthModel.forgePlan` per strategie-id.
3. Eén functie geeft de plekken van een krachttraining op een datum (bezetting, dan ingelezen programma, dan sjabloon). Forge, de Briefing, Korter vandaag en elke andere lezer gaan erdoor; lezers met een eigen datum geven die mee.
4. Een dagslot buiten het vaste schema is een afgeleid sjabloon, nooit opgeslagen en niet in de ingebouwde lijst. Zijn id wordt gemaakt uit zijn inhoud (beenbelasting en patronen), zodat een id nooit een andere lading krijgt. De drie bestaande id's blijven de indeling van het vaste schema. Een krachttraining wordt herkend aan rollen en `baseStressProfile`, nooit aan een id.
5. Een dagslot vraagt bewegingen, de generator kiest de oefening: eerst filters (materiaal, uitsluitingen, pijn, techniek, tijd), dan het geplande weekvolume per spier, dan wat er al stond, dan een andere lengte. Bij gelijke stand een vaste volgorde, nooit toeval. Deterministisch en zonder AI. Vastgezette oefeningen, ladderstappen en toevoegingen gaan mee naar het eerste blok.
6. Elk blok heeft een looptijd (advies 8 weken, instelbaar 4 tot 12). Aan het eind komt één voorstel voor het volgende blok; verlengen kan. Wisselen midden in een blok alleen bij pijn en ontbrekend materiaal, of als je er zelf om vraagt. Nooit een nieuwe oefening in Expeditieklaar, in de afbouw of in de 14 dagen voor een sleuteltocht.
7. Sets per spier tellen met 1, 0,5 en 0,25. De bron is de spierlijst van de oefening (`primary`, `secondary`, `light`); figuur en telling lezen dezelfde lijsten. Houdingen tellen niet, planks en dead bug half. Logs veranderen niet. De 19 spiergroepen blijven.
8. Weekdoel 10 sets per spier, minimum 4, plafond 10 per spier per sessie, alles instelbaar. Het scherm toont per spier een vulbalk met getal ("7/10") en een merkje op het minimum.
9. Minder tekst: waar een cijfer, balk of pictogram kan, staat geen zin. De reden van een keuze staat achter een tik. Zorgteksten staan altijd op het scherm.
10. De dag raakt alleen de sessie, nooit het blok. Beenvermoeidheid is een rem en geen blokkade. Een rode vlag bij pijn geeft alleen een verwijzing.
11. Stagnatie is drie trainingen zonder winst boven 3 procent, met de ladder kleinere stap, ander bereik, 10 procent terug, elke trede als voorstel; een andere oefening wacht op het eind van het blok.
12. De indeling voor een nieuwe gebruiker komt als voorstel, niet als standaard.
13. Een ingelezen programma loopt uit: het wordt gelezen zolang het er is, niets wordt omgezet naar een blok, en niets nieuws van Forge hangt af van `macrofactorProgram.ts` (besluit 2026-10-25, regel 14). Is het uitgelopen, dan stelt Forge een blok voor zoals bij regel 6. Forge neemt nooit gegevens of rekenregels van MacroFactor over.
14. Minder kracht in de specifieke fase en in de afbouw is een voorstel bij de faseovergang; de laatste zware beendag ligt minstens 7 dagen voor de start. Het doel blijft het doel.
15. Elk getal hierboven is een instelling met het advies als standaard en één zin uitleg.

## Reden

De eigenaar wil weg van het vaste standaardprogramma: per oefening weten welke spieren en welke beweging, een Forge die zelf plant wat past, af en toe wisselt als voorstel, en verschillende weekindelingen. Het onderzoek laat zien dat de indeling vrij is (bij gelijk volume werken alle indelingen even goed), dat vaste oefeningen niet slechter zijn dan wisselende, en dat geen app uitlegt waarom hij kiest. De winst zit in passen en uitleggen, niet in een betere training. Door op het bestaande krachtblok te bouwen en dagslots af te leiden, blijft er één bron voor de krachtdagen en raakt het niemand die niets kiest. De keuzes over tekst, één voorstel per blok, de looptijd en het voorstel voor een nieuwe gebruiker zijn van de eigenaar.

## Alternatieven

- Een eigen indeling en blok naast `StrengthProgramStrategy` (eerste versie van het concept): twee bronnen voor de krachtdagen en twee dingen die blok heten.
- Nieuwe dagslots in de ingebouwde sjablonen: ze komen bij iedereen in de lijst en een eigen dagslot wordt bij elke start teruggezet.
- Een id per blok voor een eigen dagslot: ladderstappen, toevoegingen en historie breken bij elke blokwissel.
- Elke week opnieuw kiezen op het weektekort: verschuift de inhoud zonder Akkoord.
- Losse wissels zodra er een reden is: meer onrust, en een nieuwe prikkel op een willekeurig moment.
- Het weekvolume als vier woorden: meer tekst dan nodig, de eigenaar koos een balk met getal.
- Het ingelezen programma omzetten naar een blok: het pad is dood en een programma met cycli past niet in een blok.

## Bron

`docs/visie/Forge zonder vast schema.md` (het concept met schermen en bouwstappen), `docs/onderhoud/i240-warden-concept.md` (de review), `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` (G1 tot G14), de bijlagen `docs/onderzoek/Forge ... 2026-12-01.md`, `docs/onderzoek/Weekindeling en split per doel 2026-12-01.md`, backlog I-240 en I-238. Bijna alle getallen zijn in het onderzoek als gok gelabeld; de bloklengte is niet onderzocht (mesocycli van 4 tot 12 weken zijn gangbaar); daarom is alles instelbaar.

## Vervangt

Niets. Het besluit over de tijdelijke brug met MacroFactor Workouts van 25 oktober blijft gelden; regel 13 past daarbinnen. Wordt dit aangenomen, dan krijgen de werkbriefjes Forge en Planning de nieuwe Nooit-regels bij de stap die ze invoert.

## Terugdraaien

De instelling "Terug naar het vaste schema" sluit de lopende strategie af en zet een strategie met de drie vaste id's terug; de sjablonen en het ingelezen programma zijn nooit overschreven en gelden dan weer. Blokken blijven bewaard en logs zijn niet veranderd; een oud log met een afgeleid dagslot vindt zijn sjabloon terug uit het id. De telling is terug te zetten door de spieren in `light` weer in `secondary` te zetten en de verplaatste spieren terug te zetten; ook dat raakt geen log. Elke bouwstap is een eigen squash en los terug te draaien.
