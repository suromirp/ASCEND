# Luchtfoto in Spanje, Portugal, Zwitserland en Oostenrijk

Datum: 2026-11-29
Status: aangenomen

## Besluit

De luchtfoto krijgt vier bronnen erbij, elk met een eigen vlak zoals Nederland en Frankrijk: Spanje (PNOA van IGN-ES), Portugal (OrtoSat 2023 van DGT), Zwitserland met Liechtenstein (SWISSIMAGE van swisstopo) en Oostenrijk (basemap.at). Buiten die vlakken, op een grens en op zee blijft EOX de terugval. Duitsland en Italië niet: geen open landelijke laag.

## Reden

- De eigenaar (I-76): "waarom hebben we geen betere satellietfoto hier, je kan echt niet inzoomen". EOX is ongeveer 10 m per pixel en houdt op bij zoom 13; de vier nieuwe bronnen gaan tot zoom 19.
- Licentie: PNOA CC BY 4.0 met de verplichte tekst `CC BY 4.0 scne.es` onder de kaart; DGT zet OrtoSat 30 cm 2023 op zijn pagina Dados abertos, waar CC BY 4.0 geldt met de vermelding van DGT als eigenaar, en de WMS meldt "no conditions apply"; swisstopo vrij, ook commercieel, met bronvermelding; basemap.at CC BY 4.0 met `Datenquelle: basemap.at`. Geen sleutel, nergens. Bronnen: `docs/onderzoek/Luchtfoto buiten Nederland en Frankrijk.md`.
- CORS gemeten op 29 november met curl en een Origin-kop: alle vier geven `Access-Control-Allow-Origin: *`.
- Portugal heeft geen tegels in EPSG:3857, wel een WMS die EPSG:3857 kent. MapLibre vult het vak van de tegel in (`{bbox-epsg-3857}`). Gekozen voor OrtoSat 2023 (30 cm, het hele vasteland, JPEG) boven Ortos 2018 uit het onderzoek (ouder, alleen PNG met een palet). Een tegel kost de dienst ongeveer een seconde; binnen de vier seconden van `AERIAL_LIMIT_MS`.
- Buiten het land gemeten met echte tegels: PNOA geeft een effen vlak (geen wit), DGT wit, basemap.at fout 404 en wit op het Bodenmeer, swisstopo een grove strook over de grens. Daarom per land een vlak, 4,5 km naar binnen, vereenvoudigd binnen 1,5 km: minstens 3 km van elke grens en kust. Spanje en Portugal zonder meren en stuwmeren, Oostenrijk zonder meren, Zwitserland met meren (SWISSIMAGE dekt ze). Zonder de Canarische eilanden, Madeira, de Azoren, Ceuta en Melilla.
- Nagemeten langs elke rand, elke kilometer een tegel op zoom 13 (`scripts/meten/luchtfoto/meet-vlakken.py`, nu ook met "effen" als fout). Wat bleef was echt beeld: wolken op lage zoom in Asturië, water van meren en lagunes, en tijdelijke ophaalfouten die bij een tweede poging beeld gaven (Portugal: 220 van 1733 punten, de WMS brak af bij snel vragen; langzaam opnieuw allemaal beeld).
- Niets nieuws in te stellen: de bron volgt de plek, zoals bij NL en FR; de keuze Luchtfoto of Kaart blijft de bestaande instelling Ondergrond. De zin `PHOTO_SOURCES_LINE` noemt de nieuwe diensten, dus de eerste vraag en de uitleg ook.

## Alternatieven

- Ortos 2018 van DGT (WMS, PNG): ouder en zwaarder; OrtoSat 2023 werkt in JPEG.
- Beieren (open DOP via bayernwolke): bruikbaar volgens de voorwaarden, maar een deelstaat met een lange verplichte vermelding; later, als de eigenaar in de Duitse Alpen loopt.
- Een rechthoek per land: maakt een route over de grens half wit of effen.

## Bron

Inbox I-76 van `docs/backlog.md`; `docs/onderzoek/Luchtfoto buiten Nederland en Frankrijk.md`; metingen van de bouwer op 29 november 2026.

## Vervangt

Niets. Vult `2026-11-11-luchtfoto.md` aan.

## Terugdraaien

Haal een bron uit `AREAS` in `src/integrations/aerialImagery.ts` (en uit `AERIAL_SOURCES`, `AERIAL_HOSTS` en `PHOTO_SOURCES_LINE`): dat land krijgt dan weer EOX. Er wordt niets bewaard, dus geen migratie.
