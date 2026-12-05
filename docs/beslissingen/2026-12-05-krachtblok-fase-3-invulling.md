# Krachtblok-wizard fase 3: de pagina, waar de bouw afwijkt of invult

Datum: 2026-12-05
Status: aangenomen; invulling door de bouwer na de punten van Warden; terug te draaien

## Besluit

De pagina `/forge/krachtblok/:stap` (doel, trainingen, tijd, nadruk, overzicht, klaar) is gebouwd zoals het ontwerp zegt, met deze keuzes waar het ontwerp openliet of de motor iets anders vroeg.

- **Een vijfde opzet, alleen opgeslagen.** `BlockLayout` krijgt `upper_heavy` (boven, onder, boven, zonder benen). De pagina biedt hem niet als keuze aan. Akkoord slaat de opgeloste opzet op in `splitType` bij trainingen die de app maakt (`resolveLayout`), zodat Automatisch nooit opnieuw rekent voor een blok dat al trainingen heeft. Bij "Je huidige trainingen houden" blijft het oude `splitType` staan.
- **Automatisch in stap 2** leest `focusDayKinds` (via `resolvedKinds`), niet de vaste dagsoorten per aantal.
- **Stap 4 zegt eerlijk dat iets niet past.** Een groep op Meer die geen plek meer heeft toont de reden uit `focusPlan` en wordt niet als vrij aangeboden. De pagina toont geen vrije plek die niet past.
- **Bestaand blok dat niet door de app is gemaakt** start op "Je huidige trainingen houden". Akkoord is uit tot er iets verandert (zelfde regel als het blad).
- **Vijf Rekenmodel-instellingen terug** (`PHASE3_SETTINGS_SHOWN` is true); de uitleg klopt met wat de pagina doet. De foto van de instellingen is bewust bijgewerkt.
- **Het 5-keer-advies** (amber) komt alleen als er minstens één beenzware loopdag in de week staat, afgeleid uit wat deze week gepland is. De vraag over loopdagen blijft open; het advies geldt (nee als standaard, wel als instelling).
- **Stap 3** zegt alleen "Tot <datum>. Daarna kies je een nieuw blok." De lichte week hoort bij fase 5 en wordt niet beloofd.
- **Stap 5** toont sets per groep (dezelfde regels als stap 4), niet per doelspier. "Niveau" en de niveauvraag komen in fase 4. Materiaal (`allowed`) is niet aangesloten.
- **Concept** staat in sessionStorage, gebonden aan het id van het blok, en wordt alleen bewaard als het afwijkt van de startstand. Er wordt niets in de database geschreven tot Akkoord (`acceptKrachtblok`, alles of niets, 15 seconden).
- **Meervoud** in de week: "Je hamstrings komen op", via `forgeReasons.ts#verb`.

## Waarom

Zo blijft de opgeslagen opzet gelijk aan wat de gebruiker zag, belooft de pagina niets wat nog niet bestaat en is er geen stille wijziging van de planning.
