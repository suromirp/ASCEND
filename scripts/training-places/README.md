# Training places for the whole of the Netherlands

Makes `src/data/openPlaces/places.json` (climbs, stairs, athletics tracks, nature areas) and `homes.json` (towns) from
open data. Run it once or twice a year, not in the build. About ten minutes and 3 GB of disk, in `--work`.

```
apt-get install osmium-tool
pip install -r scripts/training-places/requirements.txt
python scripts/training-places/build.py --work /tmp/training-places
```

- `osm.py` downloads and reads the map: OpenStreetMap, the extract of the Netherlands by OpenStreetMap France.
- `heights.py` reads the ground level: AHN through PDOK, 50 m for the country and 10 m where there is relief.
- `climbs.py` finds climbs on walkable paths: from a top, only going down, at most 1,200 m, at least 3.5 percent.
- `build.py` puts them together, checks every climb against AHN at 0.5 m and writes the files.
- `relief.py --work ...` makes `relief.json`, apart from the rest: how much the ground differs around a point, for
  "In de buurt". About twenty seconds once `heights.py` has its files.

- `hills.py --work ...` makes `hills.json`, apart from the rest: the top of every climb and up to three ways up from the
  ground around it, for a route over the hill you start at. About three minutes once `osm.py` and `heights.py` have
  their files.

Limits: a climb from 10 m, at most one per kilometre. Stairs from 8 m between foot and top. A track of at least
0.8 hectares. An area with a name, at least 50 hectares (a park 30) and 8 km of paths. Not on military ground, and not
where the map says private.

Use AHN and not the elevation tiles of Mapterhorn: those count trees as ground in the wooded east and north.

Licence: OpenStreetMap is under the ODbL, so the places and the towns are too, and the app shows "© OpenStreetMap" with a link.
AHN is CC0. After a run: `npx vitest run src/engine/route/openPlaces.test.ts src/engine/route/hills.test.ts src/engine/route/groundRelief.test.ts`.
