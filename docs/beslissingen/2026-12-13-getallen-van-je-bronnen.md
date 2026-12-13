# Getallen van je bronnen: de regels van stap 2

Datum: 2026-12-13
Status: voorgesteld (Sherpa I-424 stap 2; de grenzen zijn een gok en wachten op het oordeel van de eigenaar)

## Besluit

De uitwerking van `2026-12-13-drempel-en-max-stellen-zich-bij.md` voor de getallen die een bron zelf bijhoudt, in `src/engine/sourceAnchors.ts`:

- Je maximum gaat mee naar de bron als die 3 slagen of meer hoger staat. Alleen omhoog, nooit over een labwaarde, nooit buiten de grenzen van `inputLimits`. Een leeg veld blijft leeg: de app vult geen maximum in waar jij er geen hebt, want zonder drempel zouden er dan vanzelf zones verschijnen.
- Dezelfde waarde van dezelfde bron komt hoogstens één keer, ook als je hem terugzette of er zelf een lager getal overheen typte. Dat is af te lezen aan het verloop; er is geen aparte lijst.
- De drempel van een bron wordt alleen getoond.
- Je rusthartslag is het midden van je ochtenden over 28 dagen, per dag één getal in de vaste volgorde van bronnen, en alleen als minstens 14 dagen een getal hebben. Hij verspringt pas bij 2 slagen verschil. Een getal dat je zelf typt of terugzet blijft staan tot je Automatisch kiest of je ochtenden 3 slagen verschoven zijn ten opzichte van het moment van je keuze.
- De melding staat op Vandaag en alleen bij het maximum. De rusthartslag stuurt geen zone en geen planning en krijgt alleen zijn regel in Lichaam, Hartslag.
- Eén instelling voor alles: Automatisch bijstellen (advies), Alleen tonen, Uit. Hij heet "Getallen van je bronnen" en niet "Getallen van je horloge".

## Reden

- 3 slagen bij het maximum: dezelfde drempel als het voorstel bij Zones bijwerken. Alleen omhoog: uit gewone lopen is niet te bewijzen dat een maximum lager is.
- Eén keer per bronwaarde: anders zet de volgende opening terug wat je net ongedaan maakte.
- 14 van 28 dagen, mediaan, 2 slagen: het advies uit het onderzoek met echte data. Bij een ondergrens van twee derde van het venster zou iemand met een week zonder horloge niets krijgen.
- De naam: een titel met het woord horloge duwt Garmin uit de eerste vijf zoekresultaten voor "horloge" (`settingsSearch.test.ts`, werkbriefje lopen-en-tests). "Horloge" staat wel bij de trefwoorden.

## Alternatieven

- Een leeg maximum vullen uit de bron: afgewezen, het maakt zones waar je er geen had.
- Een ondergrens van 19 dagen (hoogstens een derde mag missen): strenger, maar dan vult het veld zich zelden. De opdracht is op dit punt op twee manieren te lezen; dit is de ruime lezing.
- Een melding bij elke wijziging van de rusthartslag: te veel voor een getal dat één trend omrekent.
- De titel "Getallen van je horloge" met een aangepaste zoektoets: afgewezen, de toets bewaakt een afspraak.

## Bron

`docs/onderzoek/Hartslagankers en hoe ze automatisch kloppen.md` hoofdstuk 6 stap 2; het onderzoek "Hartslagankers getoetst aan echte data" van 13 december (tak `claude/onderzoek-drempel-met-backup`) hoofdstuk 3; `docs/backlog.md` I-424.

## Vervangt

Niets. Het vult `2026-12-13-drempel-en-max-stellen-zich-bij.md` aan voor het maximum en de rusthartslag. Voor de drempel uit je tests blijft het voorstel met Akkoord gelden tot stap 4 en 5 gebouwd zijn.

## Terugdraaien

De instelling op Alleen tonen of Uit. Elke wijziging is een regel in het verloop en met één tik terug te zetten. De grenzen staan samen in `SOURCE_ANCHOR_RULES`.
