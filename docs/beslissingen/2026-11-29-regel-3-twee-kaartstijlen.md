# Regel 3: twee kaartstijlen, bewaakt en per scherm gebouwd

Datum: 2026-11-29
Status: voorgesteld

## Besluit

Er zijn twee kaartstijlen: de hartkaart (één per scherm, `Card`, alleen de missiekaart met contourlijnen) en de lijst (één `Card` met rijen van minstens 44 px, haarlijnen ertussen, rechts hoogstens een rondje of een pijltje). Een tip, de stopregels en een regel uitleg staan zonder kaart. Geen kaart in een kaart, geen tegel met één getal. Spoor 10, regel 3.

Op advies van Pathfinder wordt dit geen eigen bouwspoor: het is de optelsom van de ontwerpen per scherm, en alles tegelijk omzetten is het risico. Dit besluit legt de regel vast, geeft de bewaking en zegt welk ontwerp per scherm hem uitvoert.

Wat verandert:
- Week: `WeekLoadCards` volgens `docs/visie/Ontwerp Week minimaal.md`.
- Stand: `FreshnessChart`, `IntensityMixCard`, `PaceCurveCard`, `RunTrendsCard` worden rijen volgens `docs/visie/Ontwerp Stand minimaal.md`.
- Ascend en Logboek: volgens `2026-11-29-ascend-en-logboek-minimaal.md` (elke training een rij in één lijstkaart per week).
- Vandaag: de tip zonder kaart, zie regel 6 (`2026-11-29-regel-6-drie-soorten.md`).
- Nieuw werk gebruikt `Card` en de rij uit `ui.tsx`; geen eigen rand, geen eigen schaduw.

Woorden per scherm, voor en na: geen eigen woordwijziging; de woorden volgen het ontwerp per scherm. Dit besluit verandert alleen de vorm.

Tests:
- Scan `src/components/cardStyles.scan.test.ts`: geen `<Card` binnen een `<Card` in hetzelfde bestand; geen `rounded-* border` met eigen `--color-card-border` buiten `ui.tsx` voor een nieuw bestand (bestaande bestanden in een lijst met uitzonderingen en reden, die alleen krimpt).
- Lookout op 360, 390 en 412: kaart in kaart en tegels met één getal zie je alleen op een scherm.

Wat nooit mag: een kaart per feit; een tegel met één getal; een omzetting van alle schermen in één ronde; een kleur of indeling veranderen als bijwerking van een andere taak.

## Reden

Er waren zes kaartstijlen op vier schermen. Twee vormen maken elk scherm in één blik leesbaar.

## Alternatieven

Een eigen spoor dat alle kaarten in één keer omzet: groot, raakt alle schermen, en dubbel met de ontwerpen per scherm.

## Bron

`docs/visie/Ontwerp trainingsscherm minimaal.md` (regel 3, spoor 10), Pathfinder vooraf op 29 november.

## Vervangt

Niets.

## Terugdraaien

De scan uitzetten; de vorm per scherm draait terug met het besluit van dat scherm.
