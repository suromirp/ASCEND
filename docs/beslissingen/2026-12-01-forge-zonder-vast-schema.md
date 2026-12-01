# Forge zonder vast schema

Datum: 2026-12-01
Status: voorgesteld

## Besluit

Forge stelt de krachtweek zelf samen in drie lagen: de indeling (dagslots met patroonslots), het blok (welke oefening op welke plaats, vast voor een aantal weken) en de dag (vermoeide benen, pijn, weinig tijd, alleen voor die training). Elke verandering van indeling of blok is een voorstel met Akkoord, elke keuze krijgt één zin reden, en wie niets kiest houdt het vaste schema van nu.

## De regels

1. Zonder opgeslagen blok verandert er niets: dezelfde drie sjablonen, dezelfde inhoud, golden scenario A tot en met E bewegen niet.
2. Een dagslot blijft een sjabloon met een vast id, een dag en een beenbelasting. Een andere indeling betekent andere of extra slots met eigen id's, nooit hetzelfde id met een andere lading. Een krachttraining wordt nooit aan een id herkend.
3. Een dagslot vraagt bewegingen (patroonslots), de generator kiest de oefening: eerst filters (materiaal, uitsluitingen, pijn, techniek, tijd), dan het geplande weekvolume per spier, dan wat er al stond, dan een andere lengte. Bij gelijke stand een vaste volgorde, nooit toeval. Deterministisch en zonder AI.
4. Per spiergroep één ankeroefening die blijft zolang ze vooruitgaat en geen pijn doet. Hulpoefeningen wisselen per blok (advies 8 weken, instelbaar 4 tot 12), als één voorstel per blok, hoogstens één hulp per spiergroep, en nooit in Expeditieklaar, in de afbouw of in de 14 dagen voor een sleuteltocht.
5. Binnen een blok rekent Forge niets opnieuw uit. Het weektekort telt op het plan bij het samenstellen, niet wekelijks op wat gelogd is.
6. De dag raakt alleen de sessie, nooit het blok. Beenvermoeidheid is een rem en geen blokkade. Een rode vlag bij pijn geeft alleen een verwijzing.
7. Sets per spier tellen fractioneel met 1, 0,5 en 0,25 volgens de eigen spierkaart uit de bijlagen van 1 december; houdingen tellen niet, planks en dead bug half. De omzetting gaat in één stap met een zichtbaar bericht. Logs veranderen niet. De 19 spiergroepen blijven.
8. Weekdoel 10 sets per spier, minimum 4, hoogstens 10 per sessie, instelbaar. Het weekdoel is een vuldoel voor de generator; het scherm toont woorden (onder het minimum, onderhoud, genoeg, veel) en geen teller.
9. Stagnatie is drie trainingen zonder winst boven 3 procent, met de ladder kleinere stap, ander bereik, 10 procent terug, en pas dan een andere oefening, elke trede als voorstel.
10. Indelingen: full body, upper/lower, push/pull/legs en mengvormen voor 2 tot 5 dagen, aangeraden uit doel, fase, dagen en tijd, zelf te kiezen, of een eigen indeling uit patroonslots met een naam die uit de inhoud volgt. Elke spier één keer per week is te kiezen maar wordt bij een spier- of krachtdoel nooit aangeraden.
11. Minder kracht in de specifieke fase en in de afbouw is een voorstel bij de faseovergang; de laatste zware beendag ligt minstens 7 dagen voor de start (instelbaar). Het doel blijft het doel.
12. Een ingelezen programma is een blok waarin alles vastgezet is. Forge neemt de oefeningen van de gebruiker over en nooit gegevens of rekenregels van MacroFactor.
13. Elk getal hierboven is een instelling met het advies als standaard en één zin uitleg.

## Reden

De eigenaar wil weg van het vaste standaardprogramma: per oefening weten welke spieren en welke beweging, een Forge die zelf plant wat past, af en toe wisselt als voorstel, en verschillende weekindelingen. Het onderzoek laat zien dat de indeling vrij is (bij gelijk volume werken alle indelingen even goed), dat vaste oefeningen niet slechter zijn dan wisselende, en dat geen app uitlegt waarom hij kiest. De winst zit dus in passen en uitleggen, niet in een betere training. De drie lagen maken dat Forge kan plannen zonder dat er iets stil verandert.

## Alternatieven

- Elke week opnieuw kiezen op het weektekort (G3 letterlijk): past bij andere planners, maar verschuift de inhoud zonder Akkoord en breekt de ankers.
- Het vaste schema houden en alleen meer sjablonen toevoegen: geen keuze op materiaal, pijn of tijd, en geen uitleg.
- Sjablonen afschaffen en een week als vrije lijst opslaan: de planner, de golden scenario's en ongeveer 210 testbestanden hangen aan de slot-id's.
- Een herstelpercentage per spier: een keuze zonder bewijs, en ASCEND heeft al één beenindex.
- Losse wissels zodra er een reden is, in plaats van één voorstel per blok: meer onrust, en een nieuwe prikkel op een willekeurig moment.

## Bron

`docs/visie/Forge zonder vast schema.md` (het concept met schermen en bouwstappen), `docs/onderzoek/Forge diepteonderzoek 2026-12-01.md` (G1 tot G14 en de zeven keuzes), de bijlagen `docs/onderzoek/Forge ... 2026-12-01.md`, `docs/onderzoek/Weekindeling en split per doel 2026-12-01.md`, backlog I-240 en I-238. De wens van de eigenaar staat in de backlog bij I-240. Bijna alle getallen zijn in het onderzoek als gok gelabeld; dat is waarom ze instelbaar zijn.

## Vervangt

Niets. Het bestaande besluit over de tijdelijke brug met MacroFactor Workouts van 25 oktober blijft gelden; regel 12 hierboven past daarbinnen. Wordt dit aangenomen, dan krijgen de werkbriefjes Forge en Planning de nieuwe Nooit-regels bij de stap die ze invoert.

## Terugdraaien

De instelling "Terug naar het vaste schema" sluit het lopende blok af; de sjablonen en het ingelezen programma zijn nooit overschreven en gelden dan weer. Blokken blijven bewaard en logs zijn niet veranderd. De spierkaart is terug te zetten door `muscleVolume.ts` weer de oude gewichten 1 en 0,5 te laten lezen; ook dat raakt geen log. Elke bouwstap is een eigen squash en los terug te draaien.
