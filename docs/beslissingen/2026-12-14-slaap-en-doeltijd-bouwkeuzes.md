# Slaap als patroon en het gat tot je doeltijd: wat er gebouwd is

Datum: 2026-12-14
Status: voorgesteld (gebouwd op de tak `claude/slaap-doeltijd`, nog niet op main; de eigenaar antwoordde nog niet op vraag 15 tot en met 19 van `.claude/coordinator/samenhang-ontwerpen-14dec.md`)

## Besluit

De bouw volgt `docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md` en de drie besluiten van 14 december (`2026-12-14-slaap-als-patroon.md`, `2026-12-14-doeltijd-vaste-momenten.md`, `2026-12-14-slaapdoel-als-eigen-soort.md`). Gebouwd is alleen wat zonder antwoord van de eigenaar kan. Waar het ontwerp iets openliet, is dit gekozen.

Slaap (I-433, stap 1, alleen tonen):

1. Het patroon is `engine/sleepPattern.ts#sleepPattern`: de laatste 14 ochtenden, één waarde per dag (zoals `restFromMornings`), zonder nachten die je Niet goed gemeten noemde en zonder wat je bij je koppeling uitzette. Minder dan 10 gemeten nachten: te weinig. Kort is een gemiddelde onder je grens (7 u, of 6 u 30) of 4 nachten of meer onder 6 uur in de laatste 7. De zin telt de nachten onder 6 uur over de hele twee weken.
2. Staat en plek: de rij Slaap op Je stand heeft een vaste plek tussen de lijst en Gewicht, buiten de te verplaatsen volgorde (`cardOrder` blijft zoals hij was, geen migratie). Amber stip alleen bij kort. Het scherm `/stand/slaap` heeft één zin en veertien stipjes. In de weekterugblik staat één regel Slaap, tot en met het einde van die week, alleen bij genoeg of kort.
3. Alleen tonen: er wordt niets bewaard en niets voorgesteld. Het voorstel SLEEP-PATTERN (vraag 15) en het slaapdoel (vraag 16) zijn niet gebouwd, en dus ook de instelling Voorstellen bij kort slapen niet: een schakelaar zonder werking zou liegen.
4. Twee instellingen, Slaap als patroon (aan als advies) en Genoeg slaap voor jou (7 u als advies, 6 u 30 kiesbaar, niets strengers). Ze staan in het blad Signalen uit je gegevens, niet als eigen rij: Lichaam zat al op het plafond van 12 rijen.
5. Opslag: drie optionele velden zonder migratiestap, zoals `restDayRhythm` (afwezig is het advies). Een onbekende of beschadigde waarde valt weg bij importeren (`backupClean.ts`, `src/storage/slaapDoeltijdSettings.test.ts`).

Doeltijd (I-435, moment 1, 2 en 4):

6. Moment 1 staat onder het veld van de doeltijd in het doelblad, met wat er in het formulier staat (km, doeltijd, datum). Alleen met een tellende test, zonder twijfeltest, en alleen als de doeltijd buiten de band ligt.
7. Moment 2 is één zin extra in het blad Dit betekent je test (`TestMeaning.gap`). Hij komt alleen als de verwachte tijd meer dan 3,5% sneller werd (`GAP_NEWS_SHIFT`, gelijk aan de bestaande `TEST_NOISE`) terwijl de doeltijd buiten de band blijft, of als de doeltijd van buiten naar binnen de band komt. Een eerste test, een gelijke test, een langzamere test en een doel dat al binnen de band lag zeggen niets. `PREDICTION_SPREAD` (2,5%) is niet aangeraakt.
8. Moment 4 is één regel in de gids van een tempoloop, intervallen of heuvels: "Wedstrijdtempo op je verwachte tijd: 55:40 op 10 km, ongeveer 5:34 per km", vanaf acht weken voor de wedstrijdweek (`RACE_BLOCK_WEEKS`) tot en met de wedstrijddag. Alleen tekst: planning, workouts en het tempo van de training veranderen niet, en het blad Racedag blijft zoals het was. Het ontwerp zegt van moment 4 weinig; dit is de kleinste lezing ervan.
9. De instelling Het gat tot je doeltijd noemen (Op vaste momenten als advies, Alleen als ik de doeltijd zet of wijzig, Nooit) staat in het blad Op de Ascend-tab, omdat Doel en tochten op het plafond van 12 rijen zat. Moment 1 volgt Op vaste momenten en Alleen als ik de doeltijd zet; moment 2 en 4 alleen Op vaste momenten.
10. Moment 2 en 4 zwijgen na een korte nacht (`sleepPattern.ts#shortSleepNow`: een kort patroon, of een van de laatste twee nachten onder 6 uur, zonder Niet goed gemeten), ook als Slaap als patroon uit staat. Moment 1 niet: dat opent de eigenaar zelf.
11. Alle zinnen gebruiken `raceOutlook`, `outlookSaid` en `formatRaceTime`: dezelfde rekening als de kaart op Ascend. Geen tweede rekening.

Niet gebouwd, want de eigenaar antwoordde niet: de droge zin halverwege op Vandaag (moment 3, vraag 17), het voorstel om de zwaarste loop rustig te maken (vraag 15), het slaapdoel (vraag 16), slaapregelmaat en een eigen B- of C-doel (vraag 19). De rem "hoogstens één zin per 28 dagen over het gat voor moment 2 en 3 samen" is daardoor nog niet vastgelegd: zonder moment 3 volgen twee tests elkaar zelden binnen 28 dagen. Wie moment 3 bouwt, bouwt de rem mee.

## Reden

Dit is de kleinste bouw die klopt met "Het doel blijft het doel", "een planning verandert nooit stil" en de goldens A en C (`src/storage/planGolden.test.ts` is niet aangeraakt): alleen lezen en tekst.

## Alternatieven

- Een eigen rij Slaap in de groep Lichaam: niet gekozen, het plafond van 12 rijen.
- Het patroon met je eigen gemiddelde van 28 dagen vergelijken: niet gekozen, dat is precies de blinde vlek.
- De instelling Voorstellen bij kort slapen alvast bouwen: niet gekozen, een schakelaar zonder werking.

## Bron

`docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md`, `docs/beslissingen/2026-12-14-slaap-als-patroon.md`, `docs/beslissingen/2026-12-14-doeltijd-vaste-momenten.md`, `.claude/coordinator/samenhang-ontwerpen-14dec.md` (punten 11 en 12, vraag 15 tot en met 19).

## Vervangt

Niets.

## Terugdraaien

Slaap als patroon op Uit haalt de rij, het scherm en de weekzin weg; Het gat tot je doeltijd noemen op Nooit haalt moment 1, 2 en 4 weg. De velden blijven in een back-up staan en een oudere app negeert ze.
