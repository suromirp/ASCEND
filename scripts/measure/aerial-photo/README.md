# Country areas for the aerial photo

The source choice of the aerial photo (`src/integrations/aerialImagery.ts#aerialSourceFor`) picks PDOK when everything the map shows lies inside the area of the Netherlands, IGN when it lies inside the area of France, likewise PNOA (Spain), DGT (Portugal), swisstopo (Switzerland with Liechtenstein) and basemap.at (Austria), and otherwise EOX. Outside their own country they return white, a flat area, an error or a coarse strip. That is why the areas lie a few kilometres inside the border. Decisions: `ascend-admin/docs/decisions/2026-11-11-aerial-photo.md` and `ascend-admin/docs/decisions/2026-11-29-aerial-photo-outside-nl-and-fr.md`.

## Source

Natural Earth 1:10m, `ne_10m_admin_0_countries` and `ne_10m_lakes` (public domain), for example from the geojson folder of github.com/nvkelso/natural-earth-vector. The files do not go into the repo.

## Making them again

Needed: Python 3 with `shapely`, `pyproj` and `Pillow` (in a venv of its own outside the repo).

1. `python3 make-areas.py admin0.geojson lakes.geojson areas.json`
   France: the mainland without lakes, 4.5 km inwards, simplified within 1.5 km (so at least 3 km from border, coast and lake shore). Spain (mainland and Balearics), Portugal (mainland) and Austria likewise, without lakes; Switzerland with Liechtenstein likewise, with lakes. Netherlands: the country with a hem of 1.5 km, minus 2.9 km around Belgium and Germany, simplified within 400 m (so at least 2.5 km from the national border). Areas smaller than 40 km2 are dropped.
2. `python3 write-areas.py areas.json ../../../src/integrations/aerialImagery.ts`
3. `python3 measure-areas.py areas.json 13 [ES PT CH AT]` checks every kilometre along every edge with a real tile; wrong is white, flat (PNOA returns a flat area outside Spain) or no tile. The result of 11 November 2026 (NL, FR): 5699 points, no white (five fetch errors had imagery on a second try). The result of 29 November 2026: ES 4304 points, CH 1075, AT 1630, PT 1733 (220 fetch errors of the WMS, all with imagery on a second, slow try); what remained was water of lakes and lagoons, clouds at low zoom and temporary fetch errors, looked at by hand. Do not run it more often than needed: swisstopo blocks whoever walks a grid of tiles.
4. `npx vitest run src/integrations/aerialImagery`

Always check an area drawn or adjusted by hand this way: against real border data and with real tiles, not only with a few cities.
