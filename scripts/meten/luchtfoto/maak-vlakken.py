# ASCEND: rekent de landsvlakken voor de luchtfoto uit (src/integrations/aerialImagery.ts, NL en FR).
# Gebruik: python3 maak-vlakken.py <ne_10m_admin_0_countries.geojson> <ne_10m_lakes.geojson> <uit.json>
# Bron: Natural Earth 1:10m (publiek domein). Uitgerekend in EPSG:3035 (meters). Zie README.md.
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
# Frankrijk: het vasteland zonder meren (IGN is wit op het Meer van Genève), 4,5 km van elke grens en kust; vereenvoudigd binnen 1,5 km (dus minstens 3 km erin).
fra = max([p for p in parts(by['FRA']) if p.centroid.x > -6 and p.centroid.y > 41.5 and p.centroid.x < 9], key=lambda p: p.area)
lakes = json.load(open(lakes_src))
water = P(unary_union([shape(f['geometry']) for f in lakes['features'] if shape(f['geometry']).intersects(fra.envelope)]))
FR = P(fra).difference(water).buffer(-4500).simplify(1500)
# Nederland: het land met een zoom van 1,5 km (IJsselmeer, oostelijke Waddenzee en een strook zee: de laag
# van 25 cm dekt water; de westelijke Waddenzee blijft een gat), minus 2,9 km rond België en Duitsland;
# vereenvoudigd binnen 400 m, dus minstens 2,5 km van de landsgrens.
nld = P(unary_union([p for p in parts(by['NLD']) if p.centroid.y > 50]))
nb = P(unary_union([by['BEL'], by['DEU']])).buffer(2900)
NL = nld.buffer(9000).buffer(-7500).difference(nb).simplify(400)
# Spanje (PNOA van IGN-ES): het vasteland en de Balearen, zonder meren, 4,5 km van elke grens en kust (buiten
# Spanje en op zee geeft PNOA een effen vlak); vereenvoudigd binnen 1,5 km, dus minstens 3 km erin. Zonder de
# Canarische eilanden, Ceuta en Melilla.
def inland(g, lakes_too=True):
    if not lakes_too: return P(g)
    w = [shape(f['geometry']) for f in lakes['features'] if shape(f['geometry']).intersects(g.envelope)]
    return P(g).difference(P(unary_union(w))) if w else P(g)
esp = unary_union([p for p in parts(by['ESP']) if p.centroid.y > 36.5 and p.centroid.x > -10])
ES = inland(esp).buffer(-4500).simplify(1500)
# Portugal (orthofoto's van DGT): het vasteland, zonder meren; buiten Portugal en op zee wit. Zelfde inzet.
prt = unary_union([p for p in parts(by['PRT']) if p.centroid.x > -10 and p.centroid.y > 36.5])
PT = inland(prt).buffer(-4500).simplify(1500)
# Zwitserland met Liechtenstein (SWISSIMAGE van swisstopo): de meren tellen mee (de foto dekt ze), de grens
# loopt door het Meer van Genève en het Bodenmeer. Zelfde inzet.
CH = P(unary_union([by['CHE'], by['LIE']])).buffer(-4500).simplify(1500)
# Oostenrijk (basemap.at): zonder meren (wit op het Bodenmeer), buiten het land geen tegel. Zelfde inzet.
AT = inland(by['AUT']).buffer(-4500).simplify(1500)
res = {}
for name, g in [('NL', NL), ('FR', FR), ('ES', ES), ('PT', PT), ('CH', CH), ('AT', AT)]:
    rings = []
    for p in parts(g):
        if p.area < 4e7: continue  # kleiner dan 40 km2: weg
        ll = transform(back, p)
        rings.append([[[round(x, 3), round(y, 3)] for x, y in list(r.coords)[:-1]] for r in [ll.exterior, *ll.interiors]])
    res[name] = rings
    print(name, [[len(r) for r in poly] for poly in rings], file=sys.stderr)
json.dump(res, open(out, 'w'))
