# Een telwijze voor sets per training, een echte korte en minimale stand, en eerlijke woorden bij een tekort

Datum: 2026-12-13
Status: aangenomen

## Besluit

Sets per training telt sets zoals je ze doet: een set is een set, ook als hij twee spieren raakt. Een nieuw krachtblok (concept en voorstel in de Krachtblok-wizard, `weekFromRules.ts`) vult een training dus hoogstens met `focusCapacity(1, minuten, instelling)` sets: 16 per uur geeft 16 sets in 60 minuten, 12 in 45, 20 in 75. De minuten die je kiest zijn een plafond; de duur van een gemaakte training is wat de regel plant (8 minuten opwarmen, 3 per samengestelde en 2 per isolatieset, naar boven op 5), nooit meer dan je minuten. Bestaande blokken blijven zoals ze zijn. Daarnaast: de korte stand laat de staart weg tot ongeveer 75 procent van de sets (de kern en de eerste oefening blijven), de minimale stand houdt de kern of anders de eerste oefening, en een tekort heet pas een tekort onder ongeveer 80 procent van het doel of onder de ondergrens van 4 sets (nooit hoger dan het eigen doel van de spier).

## Reden

Het Fable-rapport (Krachtplanning onafhankelijk oordeel, hoofdstuk 1 en 3 punt 7) vond de oorzaak van te volle trainingen niet in de tijdformule maar in twee telwijzen: de instelling telde directe sets per groep, de vulling telde per spier met halve sets voor helpers. Op 16 per uur kwamen 19 tot 23 sets uit, op 8 nog 13 tot 14. Nu is de instelling een echte knop (test `setsPerTraining.test.ts`: geen training boven de instelling, een hogere instelling geeft niet minder sets). Tijd was in de code al een plafond; dat blijft zo, het wordt alleen ook de uitkomst die de training meldt.

De korte stand deed niets (alle 5400 scenario's evenveel sets bij short als bij full, omdat gegenereerde trainingen geen extra oefeningen hebben) en de minimale stand was soms leeg (1681 scenario's). Een tekort van 6,5 van 7, of de romp op zijn eigen doel 2, stond in amber met "te weinig"; het weekverschil zegt dan niets.

Gemeten gevolg: de wizard-voorbeelden van 3.7 halen bij 16 per uur hun weekdoel niet meer helemaal (borst 11 van 15 bij drie trainingen van 60 minuten), en dat staat dan eerlijk als "meer past niet". De voorbeelden zijn gemaakt voor ongeveer 20 sets in een uur; daar blijven ze binnen 2 sets (`weekFromRulesFase2.test.ts`).

Wat ook voor lopende blokken geldt: de korte en minimale stand (`substitutions.ts#exercisesForVariant`) lezen elke training, dus ook die van een blok dat al loopt. Een bestaand log verandert niet: `shortTraining.ts` toetst een oud short- of minimum-log via `legacyExercisesForVariant` aan wat er toen gepland stond, zodat de afgeleide uitslag korte training gelijk blijft (test in `shortTraining.test.ts`).

## Open punt voor I-418 stap 4

Een nieuw blok krijgt trainingen op de instelling, maar zijn weekdoel blijft dat van de oude ruimte van `focusPlan.ts`. Bij het advies (16 per uur) haalt het voorbeeld daardoor zijn doel vaker niet, bijvoorbeeld borst 11 van 15 bij drie trainingen van 60 minuten. Dat is bewust niet stil opgelost; stap 4 (sessie in lagen, en een blok-vlag met voorstel en Akkoord voor lopende blokken) moet het weekdoel en de trainingen op één telwijze brengen.

## Alternatieven

De ruimte in `focusPlan.ts` (directe sets per groep) ook omrekenen naar de nieuwe telwijze. Niet gedaan: `forgeSlim.ts#aimTargets` leest dezelfde functie voor lopende blokken, dus hun weekdoel zou stil veranderen. Gevolg dat blijft: een nieuw blok krijgt trainingen op de instelling, maar zijn weekdoel (en dus wat Forge later "doel" noemt) blijft dat van de oude ruimte. Wil je ook het doel meenemen, dan hoort dat bij een blok-eigen vlag en een voorstel met Akkoord voor lopende blokken, en bij de sessie in lagen (I-418 stap 4).

Het plafond ook zonder niveaus (de oude invoer van fase 1): niet gedaan, E2.1 houdt die week gelijk.

Short als extra oefeningen markeren (priority `optional`): niet gedaan, dat zou in Forge de rol Extra en de tijdsgrens-volgorde veranderen, wat bij de lagen van stap 4 hoort. De staart wegnemen in `exercisesForVariant` werkt ook voor blokken die al bestaan.

Een tekort verbergen in `short`: niet gedaan. `short` blijft elke spier onder zijn doel melden (nooit stil, test); `low` is wat je ziet.

## Bron

Backlog I-417, I-418 (stap 2 en 3) en I-419; `docs/onderzoek/Sets per training en per week 2026-12-13.md` (hoofdstuk 7 en 8) en `docs/onderzoek/Krachtplanning onafhankelijk oordeel 2026-12-13.md`; waar die verschillen, geldt het tweede. De invariantentest `src/engine/setsInvarianten.test.ts` doorloopt de matrix van 5400 scenario's: harde invarianten (geen spier boven `sessionCap`, nooit een stil weektekort, short korter dan full, minimum minstens 1 oefening en 2 sets, sets en duur binnen instelling en minuten) en zachte met ratchet in `setsInvarianten.baseline.json`. Samenvoegen boven `sessionCap` (I-416) staat daar als bekende uitzondering, niet opgelost.

## Vervangt

Niets. Het vult `2026-12-13-minuten-per-training-maximum-90.md` aan: de minuten zijn een plafond en de duur een uitkomst.

## Terugdraaien

`Room.sets` in `weekFromRules.ts` op `Infinity` zetten haalt de grens weg (zonder niveaus is dat al zo); `estimatedMinutesOf` in `krachtblokDraft.ts` terug naar `draft.minutes`; `isRealShortfall` terug naar elk tekort; de staart in `substitutions.ts#shortExercises` weghalen. Opgeslagen blokken en trainingen veranderen niet.
