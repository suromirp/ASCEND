# Landsvlakken voor de luchtfoto

De bronkeuze van de luchtfoto (`src/integrations/aerialImagery.ts#aerialSourceFor`) kiest PDOK als alles wat de kaart in beeld brengt in het vlak van Nederland ligt, IGN als het in het vlak van Frankrijk ligt, zo ook PNOA (Spanje), DGT (Portugal), swisstopo (Zwitserland met Liechtenstein) en basemap.at (Oostenrijk), en anders EOX. Buiten hun land geven ze wit, een effen vlak, een fout of een grove strook. De vlakken liggen daarom een paar kilometer binnen de grens. Besluiten: `docs/beslissingen/2026-11-11-luchtfoto.md` en `docs/beslissingen/2026-11-29-luchtfoto-buiten-nl-en-fr.md`.

## Bron

Natural Earth 1:10m, `ne_10m_admin_0_countries` en `ne_10m_lakes` (publiek domein), bijvoorbeeld uit de geojson-map van github.com/nvkelso/natural-earth-vector. De bestanden komen niet in de repo.

## Opnieuw maken

Nodig: Python 3 met `shapely`, `pyproj` en `Pillow` (in een eigen venv buiten de repo).

1. `python3 maak-vlakken.py admin0.geojson lakes.geojson vlakken.json`
   Frankrijk: het vasteland zonder meren, 4,5 km naar binnen, vereenvoudigd binnen 1,5 km (dus minstens 3 km van grens, kust en meeroever). Spanje (vasteland en Balearen), Portugal (vasteland) en Oostenrijk net zo, zonder meren; Zwitserland met Liechtenstein net zo, met meren. Nederland: het land met een zoom van 1,5 km, minus 2,9 km rond België en Duitsland, vereenvoudigd binnen 400 m (dus minstens 2,5 km van de landsgrens). Vlakken kleiner dan 40 km2 vallen weg.
2. `python3 schrijf-vlakken.py vlakken.json ../../../src/integrations/aerialImagery.ts`
3. `python3 meet-vlakken.py vlakken.json 13 [ES PT CH AT]` meet elke kilometer langs elke rand met een echte tegel; fout is wit, effen (PNOA geeft buiten Spanje een effen vlak) of geen tegel. De uitslag van 11 november 2026 (NL, FR): 5699 punten, geen wit (vijf ophaalfouten hadden bij een tweede poging beeld). De uitslag van 29 november 2026: ES 4304 punten, CH 1075, AT 1630, PT 1733 (220 ophaalfouten van de WMS, bij een tweede, langzame poging allemaal beeld); wat bleef was water van meren en lagunes, wolken op lage zoom en tijdelijke ophaalfouten, met de hand bekeken. Draai het niet vaker dan nodig: swisstopo blokkeert wie een raster van vakken afloopt.
4. `npx vitest run src/integrations/aerialImagery`

Een met de hand getekend of aangepast vlak controleer je altijd zo: tegen echte grensdata en met echte tegels, niet alleen met een paar steden.
