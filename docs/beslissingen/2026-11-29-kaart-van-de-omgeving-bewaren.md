# Kaart van de omgeving: terugval, langer bewaren, vooraf ophalen

Datum: 2026-11-29
Status: aangenomen (advies uit het onderzoek, via de coördinator, I-219)

## Besluit

De kaart van de omgeving (Overpass) komt vaker op tijd en een lus mist hem minder vaak. Vijf stappen uit `docs/onderzoek/Kaart van de omgeving betrouwbaar.md`:

- Terugval: komt de kaart van een punt niet binnen (ook een eigen startpunt op vier decimalen), of niet binnen de grens van de zoektocht, dan de bewaarde kaart van een plek vlakbij waarvan de cirkel het punt ruim dekt (afstand tot het midden plus 1 km kleiner dan de straal). De afstanden worden opnieuw gerekend vanaf het punt. Zo'n kaart, en een eigen kaart over zijn tijd, heet in het antwoord `stale` en de planner noemt hem een oude kaart. Hij wordt nooit zo bewaard.
- Bewaren: 90 dagen vers en hoogstens 30 plekken. Instelling Kaart van de omgeving langer bewaren (advies aan); uit is 30 dagen en zes plekken. `MAP_OLD_DAYS` volgt naar 90. De avontuurlijke plekken houden hun eigen 30 dagen en zes plekken.
- Vooraf ophalen: een paar seconden na het openen en na het bewaren van een plek haalt de app de kaart van je bewaarde plekken op (afgeronde plek, hoogstens drie per keer, een voor een). Alleen na je ja op de kaartvraag, met netwerk en zonder databesparing, zonder verse kaart, en na een fout pas de dag erna. Instelling Kaart vooraf ophalen bij je plekken (advies aan).
- Een lichtere vraag: `[maxsize:33554432]` (32 MiB), elke regel begint met een vaste waarde (`=`), alleen de ondergrond van een pad blijft een lijst, en van de velden alleen `sports_ground`.
- Na een 429 vraagt de app die server minstens 30 seconden niets (in het geheugen). Opnieuw proberen in die tijd vraagt alleen de reserve; vooraf ophalen vraagt dan niets.

Code: `src/storage/nearbyTerrain.ts` (`coveringTerrain`, `terrainLimits`, `prefetchPlaceTerrain`), `src/storage/terrainPrefetch.ts`, `src/components/usePlaceTerrainPrefetch.ts`, `src/integrations/overpass.ts` (`OVERPASS_MAXSIZE`, `OVERPASS_COOLDOWN_MS`).

## Reden

I-219. De regel "geen actuele kaart" kwam vooral bij een nieuw startpunt naast een bewaarde plek, en bij een server die 429 of 504 gaf terwijl de zoektocht wachtte. Een bewaarde kaart in de buurt is beter dan geen heuvels; zeggen dat hij oud is houdt het eerlijk.

## Alternatieven

- Vaste tegels van 0,05 graad als sleutel: beter op termijn, groter om te bouwen.
- Een tweede bron (vectortegels van OpenFreeMap): later, eigen besluit.
- Speelvelden (`pitch`) blijven vragen: in de stad het grootste deel van het antwoord, de lussen hebben er weinig aan.

## Bron

`docs/onderzoek/Kaart van de omgeving betrouwbaar.md`, backlog I-219.

## Vervangt

Niets. Vult `2026-11-28-kaart-van-de-omgeving.md` aan.

## Terugdraaien

Beide instellingen uit geeft de oude bewaartermijn en geen vooraf ophalen. De terugval en de lichtere vraag zitten in `nearbyTerrain.ts` en `overpass.ts`; de cache staat niet in de back-up, dus geen migratie.
