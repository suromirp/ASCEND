# I-384 uitslag: Forge stelt ook zwaarder voor

Datum: 2026-12-12. Tak `claude/i384-zwaarder`, gestart op `claude/i393-opruimen`. Besluit: `docs/beslissingen/2026-12-12-forge-stelt-zwaarder-voor.md`.

## Wat er gebouwd is

- `src/engine/strengthModel.ts#estimateSetAtLeast`: een set boven de grens van Sets die meetellen telt als precies de grens (ondergrens, `capped` en `cap`). `estimateSet` zelf is ongewijzigd, dus het voorschrift voor volgende trainingen verandert niet.
- `src/engine/forgeHeavier.ts` (nieuw): `suggestHeavier` voor alle open, onaangeraakte werksets na een set die beter ging, met de regel van het voorschrift (`heaviestReaching` op de onderkant), vermoeidheid per set zoals Lichter, en de voorzichtige RIR na een topset (`forgeReckon.ts#rirForStrength`). `heavierText` met de reden ("minstens 20 herhalingen tot falen" boven de grens), `applyHeavier`, `heavierStillOpen`.
- `src/engine/forgeReckon.ts`: de stille stap zwaarder vervalt in `reckonAfterTick` (eerstvolgende set) en in `reckonBackOffs` (terugsets na een betere topset). Na een betere set gaan alleen de herhalingen mee, tot de bovenkant.
- Scherm: `ForgeWorkout.tsx` rekent na elke afgevinkte set en na een gekozen RIR bij Hoeveel over? opnieuw (`proposeHeavier`); `ExerciseBlock.tsx` toont de regel met Zwaarder en Liever niet (TextButton, tokens, zelfde vorm als Lichter, `data-testid="forge-zwaarder"`).
- Verloop: `forgeLog.ts` zegt "je koos Zwaarder" als de kilo's omhoog gingen; geen nieuw veld, dus geen migratie.
- Instelling `strengthModel.adjustHeavier` ("Zwaarder voorstellen in de training", standaard aan): verklaring en uitleg in `settingsDefs/forge.ts` en `uitleg/forge.ts`, waarde in `settingsSummary.ts`, advies in `settingsDiff.ts`, rij in de bundel Rekenmodel van `ForgeGroup.tsx` onder Forge rekent mee. Niet als losse rij: de groep Forge zit op het plafond van 12 rijen (`settingsLayout.test.ts`). Niet in het blad tijdens de training (vaste acht rijen).
- Optioneel veld in de instellingen met een standaard: geen migratiestap nodig, oude back-ups lezen het als aan.

## Het geval van de eigenaar (nagemaakte getallen, test `forgeHeavier.test.ts`)

Borstpers op een toestel met stappen van 2,5 kg, 6 tot 10 met 2 over, vijf sets van 45 x 8. Set 1: 45 x 18 met 3 over (21 tot falen, boven de grens van 20). Voorstel sets 2 tot 5: 55, 55, 52,5 en 50 kg met Aflopend (3 procent per set), 57,5 kg in elke set met Gelijke sets. De tekst: "Die set ging veel beter dan gevraagd: minstens 20 herhalingen tot falen. Volgende sets 55, 52,5 en 50 kg?"

## Tests die veranderden

- `forgeTopSet.test.ts`: drie scenario's van 3 november (terugsets na een betere topset op 95, 92,5 en 90) doen nu de tik op Zwaarder na; er is een controle bij dat zonder tik de gewichten blijven staan. Uitkomst na de tik is gelijk aan die van vroeger.
- `settingsDiff.test.ts`, `settingsFoto.test.ts`: `adjustHeavier: false` in de stand "alles anders"; de foto `instellingen-foto.json` is bijgewerkt (één instelling erbij, de nummers erna schuiven op).

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen (één oude waarschuwing in `LegFatigueCard.tsx`, niet van deze tak).
- `npx vitest run`: groen na het bijwerken van werkbriefje en kennisindex (14792 tests; de commit-hook draait ze opnieuw op de laatste stand, na de merge van `origin/main` met I-393 en I-390).
- `npm run build`: groen.
- `npm run kaart:vergelijk`: één verschil, verklaard: het blad Rekenmodel heeft de nieuwe rij "Zwaarder voorstellen in de training" (knop, titel, uitleg). Kaart bijgewerkt met `npm run kaart`. Invarianten: geen schendingen.
- `npm run kennisindex:vergelijk`: geen verschil.

## Lookout

Eigen script in de scratchpad (kit `lib.mjs`, stand kracht, 4x vertraagde processor, touch), Bovenlichaam A, bankdrukken: set 1 op 60 kg x 18, Hoeveel over? 3, afvinken.

- 360, 390 en 412 px: het voorstel verschijnt ("Die set ging veel beter dan gevraagd: minstens 20 herhalingen tot falen. Volgende sets 75, 72,5 en 70 kg?"), geen overloop, geen tikdoel onder 44 px, geen tekst onder 12 px, geen fouten in de console.
- Na Zwaarder: sets 2 tot 4 op 75 x 6, 72,5 x 6 en 70 x 7 (binnen 6 tot 8), het voorstel is weg.
- Afdrukken (alleen scratchpad): `/tmp/claude-0/s/514632882290/scratchpad/lookout-zwaarder/shots/voorstel-360.png`, `voorstel-390.png`, `voorstel-412.png`, `na-zwaarder-360.png`, `na-zwaarder-390.png`, `na-zwaarder-412.png` in dezelfde map.
- Opgemerkt, niet van deze tak: de getypte 18 herhalingen schuiven met Wijzigingen doorvoeren door naar sets 2 tot 4 (60 x 18) tot je Zwaarder kiest.

## Niet gecontroleerd

- Golden scenario's A en C: alleen via de volledige testrun, niet apart bekeken.
- De kaart "Hoe goed kent Forge je" (`forgeCalibration.ts`) is niet aangepast; een tik op Zwaarder telt daar als Bijgestuurd zoals Lichter.
- Geen naspelen met een echte back-up.
- `origin/main` (I-393 en I-390) is in deze tak gemerged; één conflict in `forgeReckon.ts#reckonBackOffs`, opgelost met de regel van deze tak.
- Geen Warden: die hoort bij het bouwmoment (engine en scherm veranderden).
