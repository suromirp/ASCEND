# Krachtblok-wizard fase 5: de lichte week aan het blokeinde, waar de bouw afwijkt of invult

Datum: 2026-12-07
Status: voorgesteld; invulling door de bouwer; terug te draaien

## Besluit

Fase 5 (stap 4 van I-309) bouwt het voorstel aan het blokeinde en de lichte week als markering op een week, zonder signalen. Waar het ontwerp (hoofdstuk 7 en de eisen E5.*) openliet of de code iets anders vroeg, geldt dit.

- **Bestand.** Het voorstel staat in `src/engine/blockEnd.ts` en niet in het `budgetTuning.ts` uit het bouwplan: dat bestand bestond nooit, en het voorstel gaat over het blok, niet over het budget. Het schrijven staat in `src/storage/blockEndWrite.ts`.
- **Het nieuwe blok.** Dezelfde trainingen, hetzelfde aantal per week, dezelfde `splitType` en `minutesPerSession`. De lengte van het oude blok blijft als die 4, 6 of 8 weken is, anders wordt het 8.
- **Begin van de lichte week.** Maandag tot en met woensdag geldt deze week, vanaf donderdag de volgende maandag: een week van drie dagen is geen week.
- **Minstens 1 set per oefening.** Elke oefening krijgt de helft van haar werksets, naar boven afgerond en nooit minder dan 1 (`lightSets`). Dat wijkt af van ontwerp 7.4, waar extra oefeningen met 1 set als eerste wegvallen. Een oefening weglaten verandert de training zelf (volgorde, ruilen, het verloop); met 1 set blijft het dezelfde training met minder werk.
- **Liever niet aan het blokeinde.** Het blok loopt 28 dagen door vanaf de einddag, of vanaf gisteren als het al langer voorbij is. Daarnaast zet Liever niet `lightAsked` op vandaag, zodat het losse voorstel voor een lichte week vier weken wegblijft, en wijst het een hoger niveau dat in hetzelfde blad stond af (`levelAsked`), zodat dat niet meteen als losse rij terugkomt. Eerst gaat het blok de opslag in (vers gelezen, alleen einde, lengte en tijdstip), daarna de dagen; lukt het tweede niet, dan zegt het blad dat het half is gelukt. Onder de knoppen staat "Liever niet: je blok loopt 4 weken door."
- **Het losse voorstel** komt alleen als het blok nog loopt en niet als het blok eindigt voordat de lichte week om is. Het losse blad toont geen niveauvoorstel.
- **`forgePlan` draagt historie** (`lightWeeks` met `undoneAt`). Niets schrijft het als heel veld uit het geheugen terug: Akkoord aan het blokeinde is een functie op de vers gelezen instellingen in `acceptKrachtblok`, die `forgePlan` per blok samenvoegt; een hoger niveau gaat door `levelOnly` met tijdstip; een losse voorkeur (Slim of vast, de schakelaars in Instellingen) gaat via `storage/strengthPatchWrite.ts`.
- **De ijkset.** Een lichte week telt voor de ijkset als rustige week: Automatisch voegt er geen set tot bijna falen aan toe.
- **Lopen en de bergtocht (7.5) niet gebouwd.** Alleen de regel dat het lopen gelijk blijft staat in het blad. Het lopen lichter maken en het voorstel voor een bergtocht zijn niet gebouwd: `restWeek.ts` kan een rustweek alleen overslaan, nooit toevoegen of lichter maken. Dat bouwen vraagt een stap in de planner die de golden scenario's raakt; dat hoort in een eigen ronde met de eigenaar.

## Reden

Zo blijft de planner onaangeroerd (dezelfde trainingen op dezelfde dagen), blijft de historie append-only en verandert er niets zonder Akkoord.

## Alternatieven

Extra oefeningen met 1 set laten wegvallen zoals 7.4 zegt: dat verandert de training zelf en raakt het ruilen en het verloop. Liever niet zonder `lightAsked`: dan komt het losse voorstel de dag erna terug. Het lopen in dezelfde ronde lichter maken: dat raakt de golden scenario's.

## Bron

Het ontwerp `docs/ontwerp/Krachtblok wizard ontwerp en bouwplan 2026-12-05.md`, hoofdstuk 7 en fase 5; de reviews van Warden, Lookout en Pathfinder van fase 5; het besluit `2026-12-07-krachtblok-fase-4b-invulling.md`.

## Vervangt

Niets.

## Terugdraaien

Het voorstel van Forge halen (`ForgeBlockRows` terug naar alleen de rij Krachtblok) en de instelling Lichte week uitzetten; zonder rijen in `lightWeeks` is elke training gelijk aan voorheen (E5.9). Rijen die er al staan blijven als historie en kunnen per rij worden teruggedraaid (`undoneAt`).
