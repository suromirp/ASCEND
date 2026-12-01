# Lookout: I-261 (echte lus) en I-240 stap 1 (spierkaart)

Afdrukken: `lookout-shots-i240-i261/`. Telefoonbreedte 390 px, ook 360 en 412 voor A; vertraagde processor, echte touch.

## A: claude/i261-echte-lus (Rondje en de kaart)
- OK voor wat te zien was. Opening: Vandaag, Lange duurloop, Briefing, Waar je nu bent, dan het blad met Rondje (`a-rondje-390.png`, `a-rondje-360.png`, `a-rondje-412.png`).
- Route-API en kaarttegels waren niet bereikbaar voor de test: BRouter is nagemaakt (de tussenpunten van de planner verbonden met rechte stukken), terrein en tegels geblokkeerd. Demolocatie, geen echte plek. De kaart toont dus "De kaart laadt niet. Je ziet alleen de lus."
- Lus: een gesloten lus zonder heen-en-weer-stuk. Dat is wel de nagemaakte route, geen oordeel over echte routes.
- Eén getal en pictogram: de regel is "Eén lus · 7 km · 90 hoogtemeters" met één ijsblauw pictogram Zonder kaart (44 px). Geen tekstblokken. Amber alleen voor "Deze lus stijgt 90 m; de training vraagt 300 m."
- Heen en weer: zichtbaar in Anders kiezen onder "Rondje of heen en weer", met kilometers en hoogtemeters (`a-anders-kiezen-390.png`).
- Niet gezien in de app: het gemarkeerde dubbele stuk (max 1) en de regel "Hier ligt geen rondje" met de knop Heen en weer. De planner nam mijn nagemaakte uitstapjes niet over. Wel groen: routeSheet.render, routeSheet, routeInfo en routeOtherLoop (78 tests), met die twee gevallen erin.
- Overloop, tikdoelen onder 44 px en tekst onder 12 px: geen, op 360, 390 en 412.

## B: claude/i240-stap1 (spierfiguur en spierkaart)
- OK, met één aantekening. Spierkaart via Forge, Uitleg van een oefening (`b-spier-bankdrukken-390.png`, `b-spier-zijwaarts-heffen-390.png`); alle zeven oefeningen van Bovenlichaam A geopend, zonder overloop en zonder kleine tikdoelen.
- Kleuring: hoofdspier (1) vol, helper (0,5) op 40 procent, niets (0) niet getekend. Bankdrukken: borst vol, delts voor en triceps zacht; zijwaarts heffen: alleen delts zij. Past bij de legenda "Hoofdspier" en "Helpt mee".
- Alle 161 oefeningen: geen lege figuren en geen spier zonder vlak (0 van 161). Tests muscleMap, muscleVolume en exerciseArtData groen (48).
- Aantekening: licht (0,25) tekent alleen als er verder niets is (4 van 161 oefeningen) en dan op dezelfde 40 procent als 0,5. Bij 108 oefeningen blijft licht dus onzichtbaar. Dat staat zo in de code (muscleMap.ts), maar 0,5 en 0,25 zijn op de kaart niet te onderscheiden. Een keuze voor de coördinator, geen fout.
- Licht en donker: de app is dark-only, dus alleen donker bekeken. Die vier licht-oefeningen niet zelf in beeld gehad.
