# De kaart van de omgeving: reden, reserveserver en twee stappen

Datum: 2026-11-28
Status: aangenomen (bouwmoment 28 november, I-172; de eigenaar beantwoordt geen vragen, de bouwer koos het advies)

## Besluit

De Overpass-adapter (`src/integrations/overpass.ts`) slikt de reden van een mislukte kaart niet meer. Elke poging geeft per server de soort (geen antwoord binnen de grens, geweigerd met status, niet te bereiken, geen netwerk op de telefoon, onleesbaar antwoord) en de duur terug; de opslag (`src/storage/nearbyTerrain.ts`) bewaart de laatste reden per plek op dit toestel, en het blad van de route zegt hem in één droge zin onder "Er is geen actuele kaart van de omgeving". Zo is de telefoon van de eigenaar de meting.

Bij elke fout van de hoofdserver (overpass-api.de) probeert de app één keer de reserveserver `https://overpass.private.coffee/api/interpreter`, met dezelfde vraag en dezelfde afgeronde plek. Zonder netwerk op de telefoon wordt de reserve niet gevraagd.

De vraag zegt zelf `[timeout:10]`; onze grens per server is 13 seconden, dus boven die van de vraag, zodat de server zijn eigen fout kan geven. Een antwoord met status 200 en een `remark` over een runtime error telt als fout (geen antwoord binnen de grens), niet als "er ligt niets".

De vraag gaat in twee stappen. De eerste stap vraagt alleen wat de lussen nodig hebben: heuvels en toppen, wegen met een helling, trappen, onverharde paden, de atletiekbaan en velden. Water en bos of groen zijn een eigen tweede vraag, alleen als Andere lus, Soort erom vraagt (`fetchScenery`); lukt die niet, dan blijft de kaart met heuvels staan en zegt Soort dat water en bos nog niet opgehaald zijn.

Wachtte de zoektocht niet langer op de kaart (hoogstens 10 seconden van de 30), dan zegt de zin dat de kaart er niet binnen die tijd was en nog wordt opgehaald; de ophaling loopt door en komt in de cache, en Opnieuw proberen sluit erbij aan. Opnieuw proberen wacht hoogstens twee keer 13 seconden plus de hoogte-aanroep plus een seconde, en geeft elke keer een nieuwe zin met het nummer van de poging en de reden (I-163 blijft gelden).

Ligt de kaart er wel maar is er geen helling die de hoogtemeters van de training haalt, dan zegt de regel dat (bijvoorbeeld "Geen heuvels binnen 3 km") en niet dat de kaart ontbreekt. Dat ging al goed; een test in `src/storage/routeMapRetry.test.ts` legt het vast.

## Reden

De eigenaar zag op zijn telefoon de amberregel zonder kaart, en Opnieuw proberen hielp niet. De echte aanroep is nooit op een toestel gezien en de adapter gaf bij 429, 504, tijdgrens, CORS en netwerk allemaal `undefined`, dus niemand wist waarom.

Meting vanuit de cloudomgeving op 28 november (één poging per server, geen omwegen gezocht): overpass-api.de verbrak de verbinding tijdens de TLS-handdruk (zoals de coördinator al zag); overpass.private.coffee gaf binnen 20 en 30 seconden geen enkel byte terug; maps.mail.ru antwoordde op `/api/status` met 200 na 8 seconden en op een kleine vraag met 504 na 25 seconden, met `Access-Control-Allow-Origin: *`. Dat zegt iets over het netwerk van de cloud, niet over een telefoon: de echte meting is de zin in het blad op het toestel van de eigenaar.

Keuze van de reserve: `docs/onderzoek/Avontuurlijke plekken uit OpenStreetMap.md` raadt overpass.private.coffee aan (voorheen kumi.systems, geen grens op het tempo). De server draait dezelfde Overpass-software als de hoofdserver, die bij een gewone installatie `Access-Control-Allow-Origin: *` meestuurt; dat CORS werkt is daarom waarschijnlijk, maar vanuit de cloud niet gemeten. Faalt hij op de telefoon, dan zegt de zin "de reserveserver was niet te bereiken" en weten we het. maps.mail.ru staat CORS aantoonbaar toe, maar stuurt de afgeronde plek naar een groot commercieel bedrijf; dat past slechter bij "geen remote opslag, alleen een afgeronde plek de deur uit". Licentie: de gegevens zijn op beide servers die van OpenStreetMap, ODbL; de naamsvermelding in het blad ("Kaartgegevens van OpenStreetMap" met de licentielink) blijft gelijk.

## Alternatieven

Een eigen proxy of server: kan niet, er is geen backend. Wachten tot een volgende ronde met een meting op een toestel: de eigenaar heeft nu een kapot blad, en de reden bewaren is juist hoe we gaan meten. De tijdgrens van de hele zoektocht verhogen: dan wacht elke zoektocht langer, ook als de kaart er gewoon is; de ophaling loopt nu op de achtergrond door. Beide servers tegelijk vragen: dubbele last op openbare servers die om zuinigheid vragen.

## Bron

I-172 in `docs/backlog.md`; `docs/onderzoek/Avontuurlijke plekken uit OpenStreetMap.md` (servers, 429 en 504, één poging bij een tweede server); besluit `2026-11-24-route-per-training.md` en I-160, I-163 (Opnieuw proberen).

## Vervangt

Niets. Vult `2026-11-24-route-per-training.md` aan (de regel bij een ontbrekende kaart).

## Terugdraaien

`OVERPASS_SERVERS` terug naar alleen de hoofdserver; `overpassQuery` weer met water en bos erin en `scenery: true` in `fetchNearbyTerrainResult`. De bewaarde redenen staan onder de eigen sleutel `nearbyTerrainFailure` in de meta-opslag en kunnen weg zonder dat iets anders verandert; ze gaan nooit mee in een back-up.
