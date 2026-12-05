# Krachtblok-wizard fase 2: waar de invulling van het ontwerp afwijkt

Datum: 2026-12-05
Status: voorgesteld, door de bouwer; de coördinator neemt het aan of stuurt bij

## Besluit

Fase 2 van de Krachtblok-wizard (trainingen uit de regel: `src/engine/weekFromRules.ts`, `aimPrescription.ts`, `krachtblokDraft.ts`, `src/storage/krachtblokAccept.ts`) volgt het ontwerp op de punten hieronder niet letterlijk. Elke afwijking staat in code en test en is terug te draaien.

- Algemene fitheid krijgt hoogstens 3 sets per oefening en kiest bij 3 trainingen altijd heel lichaam (5.2 en 5.3). Daardoor is de week van fitheid anders dan na fase 1; fitheid staat daarom niet in de vaste week van fase 1 (E2.1, `weekFromRulesFase1.test.ts`).
- De voorkeur voor oefeningen op één been bij Sterk voor de berg is niet gebouwd. E2.1 eist dat de oude invoer dezelfde week geeft als na fase 1, en die voorkeur zou de week van Sterk voor de berg zonder niveaus veranderen.
- Bij Maximale kracht staat "4 of 5 sets" voor de kern alleen als hoogstens 5. Er is geen minimum van 4: de regel vult set voor set tot het doel per spier, en een minimum zou het doel voorbijschieten.
- De scheen staat niet in 5.2. Hij houdt 12 tot 15, behalve bij Algemene fitheid (alles 8 tot 12). Bij Maximale kracht krijgen kuit en romp 8 tot 12.
- `minutesPerSession` geldt alleen van 20 tot 180 minuten; een andere waarde wordt genegeerd en het gemiddelde van de trainingen telt.
- Een lopend blok aanpassen houdt id en begin. Het einde schuift alleen als je een andere lengte kiest (vanaf het oude begin).
- De gemaakte trainingen staan in de volgorde van de week (maandag eerst). Bij 4 keer is dat twee keer bovenlichaam en dan twee keer onderlichaam; de planner kiest de dagen zelf.
- Een gemaakte training krijgt geen `short` of `minimum` in `durationVariants`, alleen `full` met je minuten.
- "Je huidige trainingen houden" kan alleen als het aantal trainingen van je blok precies je keuze is ("Je hebt er 3 en kiest 4 keer.").

Bevinding bij E2.2, gemeld in plaats van de regel te verbuigen (3.8): per spier vergeleken (wat de week werkelijk plant, met halve sets, tegen het doel van zijn groep) blijft voorbeeld 4 overal binnen 2 sets. Voorbeeld 1 en 3 hebben geen tekort, maar de bil komt 2,5 en 5 sets boven zijn doel, omdat beenpers en Bulgaarse split squat de bil als hoofdspier raken; dat is werk dat de benen toch doen. Voorbeeld 2 (4 keer 60 minuten, rug, borst en armen op Meer) haalt het niet: rug en borst komen 5 sets tekort, de armen 3,5. Bij boven en onder past het bovenlichaam alleen op de twee bovendagen, terwijl de onderdagen ruim tijd overhouden. De capaciteit in `focusPlan` (dagen keer sets per training) ziet dat niet. De week zegt het eerlijk met "meer past niet" (R15) en het getal op het scherm is wat er werkelijk gepland is. Of de waarden van 3.4 of de capaciteit moeten veranderen, beslist de coördinator; de test legt de afwijkingen precies vast.

## Reden

E2.1 en de vaste week van fase 1 gaan voor: wie niets nieuws kiest, krijgt dezelfde week. Een getal op het scherm dat niet gepland is, zou liegen.

## Alternatieven

De regel bij voorbeeld 2 dwingen (bovenlichaam ook op de onderdagen): dat verbuigt de dagsoorten van 5.3 en raakt de week van fase 1. De capaciteit in `focusPlan` per dagsoort rekenen: dat verandert fase 1 en hoort bij een besluit over 3.4, niet bij deze bouw.

## Bron

`docs/beslissingen/2026-12-05-krachtblok-wizard.md`, `docs/beslissingen/2026-12-05-krachtblok-fase-1-invulling.md` en het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (3.7, 3.8, 5.2, 5.3, 6.3, 6.6 en fase 2).

## Vervangt

Niets.

## Terugdraaien

Per punt in de code: `AIM_MAX_SETS` en `REPS` in `aimPrescription.ts`, `dayKindsFor` in `weekFromRules.ts`, `blockMinutes` in `forgeSlim.ts`, `draftStrategy` en `keepAvailable` in `krachtblokDraft.ts`. De tests `weekFromRulesFase2.test.ts` en `krachtblokDraft.test.ts` volgen mee.
