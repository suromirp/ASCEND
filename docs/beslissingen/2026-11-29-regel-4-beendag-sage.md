# Regel 4: amber alleen voor waarschuwing, de beendag wordt sage

Datum: 2026-11-29
Status: voorgesteld

## Besluit

Amber (`--color-warning`) betekent overal "hier moet je iets mee": een stip vooraan een rij of kopje, of de volledige regel van iets wat mislukte. De beendag krijgt de rustige tint `--color-sage`. Geen nieuw token. Spoor 10, regel 4 van `docs/visie/Ontwerp trainingsscherm minimaal.md`.

Wat verandert:
- Stand, blad Beendagen (`src/components/stand/LegCalendar.tsx`): de vakjes en de legenda van amber naar `--color-sage`. Gestippeld blijft gepland, fel blijft zwaar.
- Kopjes die nu amber zijn worden gedempt met een amber stip ervoor: `src/components/WeatherWarningCard.tsx` (Let op), `src/components/DayOrderCard.tsx` (Beter niet op één dag), `src/components/ExerciseLogger.tsx` (Stop of schakel terug als, kracht in ASCEND en de rustdag), `src/components/ChangeNotice.tsx` (Niet gelukt).
- `src/components/CoachCard.tsx`: het kopje per soort (Gemist, Zwaar in amber; Kracht, Planning in mint) wordt gedempt; alleen Zwaar en Blessure krijgen de stip.
- `docs/architectuur/ontwerp-en-tokens.md`: de zin "Amber is let op en beendagen" wordt "Amber is let op; de beendag is sage". Dat is de enige afwijking van het tokendocument en staat hier bewust.
- Twijfel, de bouwer kiest met deze toets (is het een mislukking of iets wat je moet doen?): "wat vermoeid" in `LegFatigueCard#LEVEL_COLOR`, de amber lijstregels in `stand/CalibrationCard.tsx`, "Niet afgerond" in `SessionPill`. Advies: "wat vermoeid" wordt sage, de andere twee een stip.

Woorden per scherm, voor en na. De woorden blijven gelijk; alleen de kleur verandert.
- Stand, Beendagen. Voor: "Wat je benen per dag krijgen. Fel is zwaar, gestippeld is gepland. Twee felle vakjes na elkaar zijn zwaar." in amber vakjes. Na: dezelfde zin, groene vakjes.
- Vandaag, weer. Voor: amber kop "LET OP". Na: amber stip, gedempte kop "LET OP".
- Vandaag, volgorde. Voor: amber kop "BETER NIET OP ÉÉN DAG". Na: stip, gedempte kop.
- Coachregel. Voor: "GEMIST" amber, "KRACHT" mint. Na: alle soorten gedempt.

Tests:
- Nieuwe scan `src/components/amberOnlyWarning.scan.test.ts`: geen `--color-warning` als `tone` van een `Eyebrow`, en geen `--color-warning` in `LegCalendar.tsx` en `WeekRidge.tsx`.
- `npm run kaart:vergelijk`: geen tekstverschil verwacht; Lookout kijkt op 360, 390 en 412 of sage leest als beendag en of de legenda duidelijk blijft.

Wat nooit mag: een amber kop, een amber rand om een kaart, een amber woord midden in een zin; een nieuw token voor de beendag; de beenpunten of de drempels veranderen (alleen weergave).

## Reden

Amber stond voor twee dingen: waarschuwing en de beendag. Dan leest een beendag als gevaar en een echte waarschuwing minder hard. In Week is de beendag al gedempt (`WeekRidge`); alleen Stand en enkele kopjes wijken nog af.

## Alternatieven

Amber voor de beendag houden: blijft dubbelzinnig. Een nieuw token: verboden zolang een bestaande tint de taak doet.

## Bron

`docs/visie/Ontwerp trainingsscherm minimaal.md` (hoofdstuk 6, regel 4; hoofdstuk 7, spoor 10), besluit `2026-11-12-trainingsscherm-en-ontwerpregels.md` vraag 5, Pathfinder vooraf op 29 november.

## Vervangt

Het deel "en beendagen" van de amberregel in `docs/architectuur/ontwerp-en-tokens.md`, na aanname.

## Terugdraaien

De kleur terugzetten in de genoemde bestanden en de zin in het tokendocument; geen gegevens geraakt.
