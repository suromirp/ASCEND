# ASCEND: computes the country areas for the aerial photo (src/integrations/aerialImagery.ts, NL, FR, ES, PT, CH and AT).
# Usage: python3 make-areas.py <ne_10m_admin_0_countries.geojson> <ne_10m_lakes.geojson> <out.json>
# Source: Natural Earth 1:10m (public domain). Computed in EPSG:3035 (metres). See README.md.
import json, sys
from shapely.geometry import shape, MultiPolygon
from shapely.ops import transform, unary_union
from pyproj import Transformer
src, lakes_src, out = sys.argv[1], sys.argv[2], sys.argv[3]
data = json.load(open(src))
by = {f['properties']['ADM0_A3']: shape(f['geometry']) for f in data['features']}
fwd = Transformer.from_crs(4326, 3035, always_xy=True).transform
back = Transformer.from_crs(3035, 4326, always_xy=True).transform
P = lambda g: transform(fwd, g)
def parts(g): return list(g.geoms) if isinstance(g, MultiPolygon) else [g]
# France: the mainland without lakes (IGN is white on Lake Geneva), 4.5 km from every border and coast; simplified within 1.5 km (so at least 3 km inside).
fra = max([p for p in parts(by['FRA']) if p.centroid.x > -6 and p.centroid.y > 41.5 and p.centroid.x < 9], key=lambda p: p.area)
lakes = json.load(open(lakes_src))
water = P(unary_union([shape(f['geometry']) for f in lakes['features'] if shape(f['geometry']).intersects(fra.envelope)]))
FR = P(fra).difference(water).buffer(-4500).simplify(1500)
# Netherlands: the country with a hem of 1.5 km (IJsselmeer, eastern Wadden Sea and a strip of sea: the 25 cm
# layer covers water; the western Wadden Sea stays a hole), minus 2.9 km around Belgium and Germany;
# simplified within 400 m, so at least 2.5 km from the national border.
nld = P(unary_union([p for p in parts(by['NLD']) if p.centroid.y > 50]))
nb = P(unary_union([by['BEL'], by['DEU']])).buffer(2900)
NL = nld.buffer(9000).buffer(-7500).difference(nb).simplify(400)
# Spain (PNOA of IGN-ES): the mainland and the Balearics, without lakes, 4.5 km from every border and coast (outside
# Spain and at sea PNOA returns a flat area); simplified within 1.5 km, so at least 3 km inside. Without the
# Canary Islands, Ceuta and Melilla.
def inland(g, lakes_too=True):
    if not lakes_too: return P(g)
    w = [shape(f['geometry']) for f in lakes['features'] if shape(f['geometry']).intersects(g.envelope)]
    return P(g).difference(P(unary_union(w))) if w else P(g)
esp = unary_union([p for p in parts(by['ESP']) if p.centroid.y > 36.5 and p.centroid.x > -10])
ES = inland(esp).buffer(-4500).simplify(1500)
# Portugal (orthophotos of DGT): the mainland, without lakes; white outside Portugal and at sea. Same inset.
prt = unary_union([p for p in parts(by['PRT']) if p.centroid.x > -10 and p.centroid.y > 36.5])
PT = inland(prt).buffer(-4500).simplify(1500)
# Switzerland with Liechtenstein (SWISSIMAGE of swisstopo): the lakes count (the photo covers them), the border
# runs through Lake Geneva and Lake Constance. Same inset.
CH = P(unary_union([by['CHE'], by['LIE']])).buffer(-4500).simplify(1500)
# Austria (basemap.at): without lakes (white on Lake Constance), no tile outside the country. Same inset.
AT = inland(by['AUT']).buffer(-4500).simplify(1500)
res = {}
for name, g in [('NL', NL), ('FR', FR), ('ES', ES), ('PT', PT), ('CH', CH), ('AT', AT)]:
    rings = []
    for p in parts(g):
        if p.area < 4e7: continue  # smaller than 40 km2: dropped
        ll = transform(back, p)
        rings.append([[[round(x, 3), round(y, 3)] for x, y in list(r.coords)[:-1]] for r in [ll.exterior, *ll.interiors]])
    res[name] = rings
    print(name, [[len(r) for r in poly] for poly in rings], file=sys.stderr)
json.dump(res, open(out, 'w'))
