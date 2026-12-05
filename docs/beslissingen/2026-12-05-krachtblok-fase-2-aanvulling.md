# Krachtblok-wizard fase 2: aanvulling na de review

Datum: 2026-12-05
Status: voorgesteld, door de bouwer na de review van Warden; de coördinator neemt het aan of stuurt bij

## Besluit

Dit vult `2026-12-05-krachtblok-fase-2-invulling.md` aan op de punten hieronder; dat besluit blijft verder staan.

- Bij Maximale kracht krijgt de kern van elke dag eerst minstens 3 sets (`weekFromRules.ts#CORE_MIN_SETS_KRACHT`). Een spier mag daardoor 1 of 2 sets boven zijn doel komen, nooit meer dan 2 over de week. Past de derde set niet in de tijd, dan levert het bijwerk achteraan een set in (nooit onder 2) of valt de laatste kleine oefening weg. Laat de grens per training het niet toe, dan blijft de kern zoals hij was. Het hoogste aantal van 5 per oefening blijft.
- Dat geldt alleen met niveaus, dus in de wizard. De week van fase 1 (E2.1) verandert niet.
- Een gemaakte training krijgt toch een korte versie: `short` is 75 procent van je minuten, afgerond op 5 (dezelfde regel als `adviceShared.ts#shortOf`), en `minimum` is 20. Dat stelt het punt "geen `short` of `minimum`" uit fase 2 bij.
- Je huidige trainingen houden schrijft geen `minutesPerSession`: het blok houdt de minuten die het had, of blijft zonder.

## Reden

Bij Maximale kracht is de kern het werk waar het om draait; met 2 sets is hij geen kern. Het oude punt (geen minimum, de regel vult set voor set tot het doel) liet bij 45 minuten een kern van 2 sets staan. Zonder `short` sloegen de planner en het wedstrijdblok een gemaakte beendag stil over bij inkorten, omdat ze alleen een training met een korte versie inkorten. Bij houden veranderen de trainingen niet, dus hun tijd ook niet.

## Alternatieven

Een minimum van 4 sets voor de kern, zoals het ontwerp ("4 of 5 sets"): dat schiet bij 2 en 3 keer per week ver over het doel. De kern al bij het vullen voorrang geven: de kern is pas bekend na het vullen (de eerste grote oefening in de volgorde van de sessie), dus dat wordt een tweede telling.

## Bron

De review van Warden op fase 2 en `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (5.2, 5.3, 6.3).

## Vervangt

Niets. Dit vult `2026-12-05-krachtblok-fase-2-invulling.md` aan en stelt daarin het punt over `durationVariants` bij. Het punt "geen minimum van 4" blijft: het minimum is 3.

## Terugdraaien

`coreFirst` in `weekFromRules.ts` niet meer aanroepen; `shortMinutesOf` en `GENERATED_MINIMUM_MINUTES` uit `draftTemplates` in `krachtblokDraft.ts` halen. De tests in `weekFromRulesFase2.test.ts` en `krachtblokDraft.test.ts` volgen mee.
