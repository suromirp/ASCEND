# Krachtblok-wizard fase 2b: ruimte per streek uit de dagsoorten

Datum: 2026-12-05
Status: aangenomen; de oplossing is een besluit van de coördinator na de review van Warden op fase 2, de invulling (de keuze van Automatisch bij 4 trainingen) is van de bouwer; terug te draaien

## Besluit

`focusPlan` rekent de ruimte niet meer alleen als trainingen keer sets per training, maar ook per streek, uit de dagsoorten van de gekozen opzet. Het bovenlichaam (rug, borst, schouders, armen) past op boven-, heel- en zonder-benen-dagen, benen en bil op onder- en heel-dagen met benen. Kuit en romp passen op elke dag en tellen alleen in de ruimte van de week. Dit vult `2026-12-05-krachtblok-fase-2-invulling.md` aan (de bevinding bij E2.2) en verandert de verwachting van voorbeeld 2 uit 3.7 en van E1.6.

- Is een streek te vol, dan zakken alleen de groepen van die streek, in de volgorde van 3.4: eerst Normaal tot de bodem, dan Meer tot 12, dan valt de laatste Meer in die streek af met de reden "Geen plek meer: armen op Meer past niet in 2 trainingen voor je bovenlichaam." Zo zegt het plan het meteen, en niet de week achteraf met "meer past niet".
- Automatisch kiest bij 4 trainingen met niveaus boven, onder, boven, zonder benen als het bovenlichaam niet op twee bovendagen past en met drie bovendagen wel helemaal, terwijl benen en bil op één dag passen (`focusPlan.ts#focusDayKinds`). Zonder niveaus nooit, dus de week van fase 1 (E2.1) blijft gelijk; de snapshots zijn heel.
- `blockShape` geeft de opzet uit `splitType` door (alleen een bekende opzet); Forge slim en Week per spier rekenen met dezelfde dagsoorten als `weekFromRules`.
- De dagsoorten staan nu in `src/engine/blockLayout.ts`, want `forgeSlim.ts` leest ze en `weekFromRules.ts` importeert `forgeSlim.ts`. `weekFromRules.ts` geeft ze door, dus wie ze daar haalt merkt niets.

Voorbeeld 2 (4 keer 60 minuten, rug, borst en armen op Meer):

- Met Automatisch: boven, onder, boven, zonder benen. Het plan is precies 3.7: rug 15, borst 15, schouders 6, armen 6, benen 10, bil 4, kuit 4. De week haalt dat per spier binnen 2; alleen de hamstrings komen op 9,25 van 10.
- Met boven en onder zelf gekozen: rug 12, borst 12, schouders 4, armen 3, benen 10, bil 4, kuit 4. Armen op Meer valt af met de reden; er zijn 2 van de 3 plekken gebruikt.

E1.6 zonder dagsoorten geeft nog precies de getallen van 3.7, want zonder dagsoorten rekent `focusPlan` zoals in fase 1. Met de dagsoorten die de week kiest zijn voorbeeld 1, 3 en 4 gelijk aan 3.7, en voorbeeld 2 ook, via de opzet boven, onder, boven, zonder benen.

Het aantal plekken (3.3, `focusPlaces`) blijft op de ruimte van de week. Bij 4 keer 60 blijven er 3 plekken: rug, benen en kuit op Meer passen wel. Alleen drie groepen van het bovenlichaam tegelijk passen niet op twee bovendagen, en dat zegt de weigering.

## Verschil voor lopende blokken met niveaus

Op main kan de app nog geen blok met niveaus maken: de pagina van de wizard komt in fase 3. Een blok met niveaus bestaat alleen uit een back-up of een test. Voor zo'n blok:

- Opzet boven en onder (`upper_lower`, ook de oude standaard van `splitType`) met meer bovenlichaam dan op twee dagen past: het doel per spier in Forge slim en Week per spier zakt (bij voorbeeld 2 rug en borst van 15 naar 12, armen van 13,5 naar 9 met de halve sets), en de derde Meer valt af.
- Automatisch bij 4 trainingen met zwaar bovenlichaam: het doel blijft de waarde van 3.7, maar de rekensom gaat nu uit van drie bovendagen. Trainingen die fase 2 voor zo'n blok al maakte (boven, onder, boven, onder) veranderen niet; ze leveren minder bovenlichaam dan het doel, en Forge slim zegt dat zoals altijd. Een nieuw Akkoord maakt trainingen met de nieuwe opzet.
- Ook 5 trainingen van 45 minuten met rug, borst en armen op Meer (3 bovendagen keer 12 is 36: 13, 13, 4 en 5 in plaats van 15, 15, 6 en 6) en 4 trainingen van 45 minuten met alles op Normaal (bovenlichaam 8, 8, 4 en 3) zakken. De streek past daar al zonder Meer niet; de week leverde daar ook maar ongeveer 7 sets.
- Alle andere blokken met niveaus (heel lichaam, 2 en 3 trainingen, of een streek die past): geen verschil.

Blokken zonder niveaus veranderen niet. Logs en planning worden niet aangeraakt; `planGolden` beweegt niet.

## Reden

De Warden vond dat voorbeeld 2 de sets niet haalt (rug en borst 5 tekort, armen 3,5): de capaciteit van 64 zag niet dat het bovenlichaam alleen op de bovendagen past. Een getal op het scherm dat niet gepland is, zou liegen, en 3.4 bedoelt dat het plan zakt of weigert voordat de week het merkt.

## Alternatieven

De waarden van 3.4 verlagen: dat raakt alle voorbeelden en niet de oorzaak. Het bovenlichaam ook op de onderdagen zetten: dat verbuigt de dagsoorten van 5.3. Het aantal plekken per streek rekenen: dat verandert de lijst van 3.3 (E1.7) zonder dat het nodig is, want de weigering zegt het al.

## Bron

`docs/beslissingen/2026-12-05-krachtblok-fase-2-invulling.md` (bevinding E2.2), de review van Warden op fase 2, het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md` (3.3, 3.4, 3.7, E1.6, E2.1).

## Vervangt

Niets. Dit vult `2026-12-05-krachtblok-fase-2-invulling.md` aan; de bevinding bij voorbeeld 2 is daarmee opgelost.

## Terugdraaien

`dayKinds` niet meer meegeven aan `focusPlan` (in `weekFromRules.ts#planOf` en `forgeSlim.ts#aimTargets`) en `layoutKinds` in plaats van `focusDayKinds` aanroepen. Dan rekent alles weer zoals na fase 2. De tests in `focusPlan.test.ts`, `weekFromRulesFase2.test.ts` en `forgeSlim.test.ts` volgen mee.
