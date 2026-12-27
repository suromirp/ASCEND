import { describe, expect, it } from 'vitest';
import { AERIAL_CACHE, AERIAL_HOSTS, AERIAL_SOURCES, aerialMarginKm, aerialSourceFor, inRing, insideCountry } from './aerialImagery';
import { en } from '../text/routeWay/en';
import { nl } from '../text/routeWay/nl';

// Made-up loops around public places (city centres, peaks, border crossings), about 2 km around a point.
const loop = (lat: number, lon: number, d = 0.008) => [
  { lat, lon }, { lat: lat + d, lon }, { lat: lat + d, lon: lon + d }, { lat, lon: lon + d }, { lat, lon },
];
const line = (a: [number, number], b: [number, number], n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => ({ lat: a[0] + ((b[0] - a[0]) * i) / n, lon: a[1] + ((b[1] - a[1]) * i) / n }));
const id = (pts: { lat: number; lon: number }[]) => aerialSourceFor(pts).id;

describe('which aerial photo: in the middle of a country', () => {
  it('Netherlands: PDOK', () => {
    expect(id(loop(52.09, 5.12))).toBe('pdok'); // Utrecht
    expect(id(loop(52.37, 4.89))).toBe('pdok'); // Amsterdam
    expect(id(loop(53.21, 6.56))).toBe('pdok'); // Groningen
    expect(id(loop(51.84, 5.85))).toBe('pdok'); // Nijmegen
    expect(id(loop(50.86, 5.82))).toBe('pdok'); // Valkenburg, Zuid-Limburg
    expect(id(loop(53.06, 4.80))).toBe('pdok'); // Texel
  });

  it('France: IGN', () => {
    // Paris
    expect(id(loop(48.85, 2.34))).toBe('ign');
    expect(id(loop(45.90, 6.12))).toBe('ign'); // Annecy
    expect(id(loop(45.92, 6.86))).toBe('ign'); // Chamonix
    expect(id(loop(44.89, 6.63))).toBe('ign'); // Briançon
    expect(id(loop(43.07, -0.05))).toBe('ign'); // Lourdes
    expect(id(loop(48.11, -1.68))).toBe('ign'); // Rennes
  });

  it('outside those: EOX', () => {
    // Brussels
    expect(id(loop(50.85, 4.35))).toBe('eox');
    // Luxembourg
    expect(id(loop(49.61, 6.13))).toBe('eox');
    // Corsica lies outside the area
    expect(id(loop(42.70, 9.45))).toBe('eox');
    expect(id(loop(51.23, 6.78))).toBe('eox'); // Düsseldorf
  });
});

describe('which aerial photo: Spain, Portugal, Switzerland and Austria', () => {
  it('Spain: PNOA, also on Mallorca', () => {
    expect(id(loop(40.42, -3.70))).toBe('pnoa'); // Madrid
    expect(id(loop(37.18, -3.60))).toBe('pnoa'); // Granada
    expect(id(loop(37.09, -3.39))).toBe('pnoa'); // Sierra Nevada
    expect(id(loop(41.65, -0.88))).toBe('pnoa'); // Zaragoza
    // Ordesa, Pyrenees
    expect(id(loop(42.65, 0.10))).toBe('pnoa');
    // Mallorca, inland
    expect(id(loop(39.62, 2.93))).toBe('pnoa');
  });

  it('Portugal: DGT', () => {
    expect(id(loop(38.57, -7.91))).toBe('dgt'); // Évora
    expect(id(loop(40.32, -7.61))).toBe('dgt'); // Serra da Estrela
    expect(id(loop(40.21, -8.43))).toBe('dgt'); // Coimbra
    expect(id(loop(41.55, -8.42))).toBe('dgt'); // Braga
  });

  it('Switzerland: swisstopo', () => {
    expect(id(loop(46.95, 7.45))).toBe('swisstopo'); // Bern
    expect(id(loop(46.69, 7.86))).toBe('swisstopo'); // Interlaken
    expect(id(loop(46.62, 8.04))).toBe('swisstopo'); // Grindelwald
    expect(id(loop(46.85, 9.53))).toBe('swisstopo'); // Chur
  });

  it('Oostenrijk: basemap.at', () => {
    // Vienna
    expect(id(loop(48.21, 16.37))).toBe('basemap');
    expect(id(loop(47.27, 11.39))).toBe('basemap'); // Innsbruck
    expect(id(loop(47.07, 15.44))).toBe('basemap'); // Graz
    expect(id(loop(47.13, 12.70))).toBe('basemap'); // Hohe Tauern
  });

  it('across or near their borders, at sea and on the islands without a polygon: EOX', () => {
    // Badajoz to Elvas
    expect(id(line([38.88, -6.97], [38.88, -7.16]))).toBe('eox');
    // Valença to Tui
    expect(id(line([42.04, -8.64], [42.06, -8.63]))).toBe('eox');
    // Irun, near Hendaye
    expect(id(loop(43.34, -1.79))).toBe('eox');
    expect(id(loop(42.51, 1.52))).toBe('eox'); // Andorra
    expect(id(loop(36.14, -5.35))).toBe('eox'); // Gibraltar
    // Teide, Canary Islands
    expect(id(loop(28.27, -16.64))).toBe('eox');
    expect(id(loop(32.75, -16.95))).toBe('eox'); // Madeira
    // the sea off Valencia
    expect(id(loop(39.4, -0.1))).toBe('eox');
    // Geneva
    expect(id(loop(46.20, 6.14))).toBe('eox');
    expect(id(loop(47.56, 7.59))).toBe('eox'); // Basel
    // Matterhorn, whose top is the border
    expect(id(loop(45.976, 7.658, 0.004))).toBe('eox');
    // Bregenz, Lake Constance
    expect(id(loop(47.50, 9.75))).toBe('eox');
    // Brenner Pass
    expect(id(loop(47.00, 11.51))).toBe('eox');
    // Kufstein to Germany
    expect(id(line([47.58, 12.17], [47.66, 12.17]))).toBe('eox');
    // Munich
    expect(id(loop(48.14, 11.57))).toBe('eox');
    // Milan
    expect(id(loop(45.46, 9.19))).toBe('eox');
  });

  it('from one country to another: never two sources, so EOX', () => {
    // Bern and Innsbruck
    expect(id([...loop(46.95, 7.45), ...loop(47.27, 11.39)])).toBe('eox');
    // Madrid and Évora
    expect(id([...loop(40.42, -3.70), ...loop(38.57, -7.91)])).toBe('eox');
  });
});

describe('which aerial photo: across or near a border, never half white', () => {
  it('Netherlands and Belgium: Breda to Hoogstraten, and Baarle: EOX', () => {
    expect(id(line([51.55, 4.78], [51.40, 4.77]))).toBe('eox');
    expect(id(loop(51.44, 4.93))).toBe('eox');
    // Zeeuws-Vlaanderen to just over the border at Sluis.
    expect(id(line([51.31, 3.39], [51.25, 3.40]))).toBe('eox');
  });

  it('South Limburg to Brabant runs through Belgium: not one polygon, so EOX', () => {
    expect(id(line([50.86, 5.82], [51.30, 5.60]))).toBe('eox');
  });

  it('the three-country point: EOX', () => {
    expect(id(loop(50.7548, 6.0207, 0.004))).toBe('eox');
  });

  it('France and Switzerland: Le Tour over the Col de Balme to Trient, and Annemasse to Geneva: EOX', () => {
    expect(id(line([45.99, 6.95], [46.05, 7.00]))).toBe('eox');
    expect(id(line([46.19, 6.24], [46.20, 6.14]))).toBe('eox');
  });

  it('Chamonix to the summit of Mont Blanc (the border lies on the ridge): EOX', () => {
    expect(id(line([45.92, 6.87], [45.833, 6.865]))).toBe('eox');
  });

  it('a one kilometre margin: a loop just inside the border that crosses it with the margin gets EOX', () => {
    // Near Venlo, a few hundred metres from Germany.
    expect(id(loop(51.37, 6.19, 0.004))).toBe('eox');
  });

  it('your place far away in another country counts, because the map brings it into view', () => {
    expect(id([...loop(52.09, 5.12), { lat: 48.85, lon: 2.34 }])).toBe('eox');
  });
});

describe('where the review found white (measured with real tiles)', () => {
  it('France near Belgium, Saarland and the Jura: EOX', () => {
    expect(id(line([49.95, 4.2], [49.978, 4.2]))).toBe('eox'); // Momignies
    expect(id([{ lat: 49.182, lon: 6.75 }])).toBe('eox'); // Saarland
    expect(id([{ lat: 46.934, lon: 6.468 }])).toBe('eox'); // Jura
    expect(id([{ lat: 46.942, lon: 6.48 }])).toBe('eox');
  });

  it('sea off the French coast: Nice gives EOX', () => {
    expect(id(loop(43.7, 7.26))).toBe('eox');
  });

  it('the Netherlands no longer sticks into Germany or Belgium', () => {
    expect(id([{ lat: 52.5, lon: 6.8 }])).toBe('eox'); // Itterbeck
    expect(id([{ lat: 52.04, lon: 6.83 }])).toBe('eox'); // Vreden
    expect(id([{ lat: 51.45, lon: 4.79 }])).toBe('eox'); // Meersel-Dreef
    expect(id([{ lat: 51.465, lon: 4.47 }])).toBe('eox'); // Essen
  });

  it('the margin grows with the route: a long narrow line looks further sideways', () => {
    expect(aerialMarginKm(loop(52.09, 5.12))).toBe(1);
    // 20 km north to south: 5 km to the side.
    expect(aerialMarginKm(line([52.0, 5.12], [52.18, 5.12]))).toBeCloseTo(5, 0);
    // Through Utrecht that lies well inside the country.
    expect(id(line([52.0, 5.12], [52.18, 5.12]))).toBe('pdok');
  });
});

describe('a polygon is not convex: the sides of the box count too', () => {
  // The four corners of the box with the margin: alone they would not see the border.
  const corners = (pts: { lat: number; lon: number }[]) => {
    const km = aerialMarginKm(pts);
    const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
    const s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lons), e = Math.max(...lons);
    const dLat = km / 111.32, dLon = km / (111.32 * Math.cos((((s + n) / 2) * Math.PI) / 180));
    return [...pts, { lat: s - dLat, lon: w - dLon }, { lat: s - dLat, lon: e + dLon }, { lat: n + dLat, lon: w - dLon }, { lat: n + dLat, lon: e + dLon }];
  };

  it('near Geneva: all corners in France, but one side through Switzerland, so EOX', () => {
    const route = line([45.95, 5.9], [46.2, 6.3], 20);
    expect(insideCountry('ign', corners(route))).toBe(true);
    expect(id(route)).toBe('eox');
  });

  it('near Meersel-Dreef and Essen: all corners in the Netherlands, but one side through Belgium, so EOX', () => {
    const route = line([51.5, 4.4], [51.75, 4.8], 20);
    expect(insideCountry('pdok', corners(route))).toBe(true);
    expect(id(route)).toBe('eox');
  });
});

describe('no route', () => {
  it('only a start point (your place or Thuis): the source of that place', () => {
    expect(id([{ lat: 52.09, lon: 5.12 }])).toBe('pdok');
    expect(id([{ lat: 45.90, lon: 6.12 }])).toBe('ign');
    expect(id([{ lat: 40.42, lon: -3.70 }])).toBe('pnoa');
    expect(id([{ lat: 38.57, lon: -7.91 }])).toBe('dgt');
    expect(id([{ lat: 46.95, lon: 7.45 }])).toBe('swisstopo');
    expect(id([{ lat: 48.21, lon: 16.37 }])).toBe('basemap');
  });

  it('nothing or nonsense: the world layer', () => {
    expect(id([])).toBe('eox');
    expect(id([{ lat: Number.NaN, lon: 5 }])).toBe('eox');
  });
});

describe('the sources', () => {
  it('each with its own maxzoom, an attribution and a link; no key anywhere', () => {
    expect(AERIAL_SOURCES.pdok.maxzoom).toBe(19);
    expect(AERIAL_SOURCES.ign.maxzoom).toBe(19);
    expect(AERIAL_SOURCES.eox.maxzoom).toBe(13);
    for (const c of ['pnoa', 'dgt', 'swisstopo', 'basemap'] as const) expect(AERIAL_SOURCES[c].maxzoom).toBe(19);
    for (const s of Object.values(AERIAL_SOURCES)) {
      expect(s.attribution.length).toBeGreaterThan(10);
      // The short form fits on one line beside the loop.
      expect(s.short.length).toBeLessThanOrEqual(32);
      expect(s.href).toMatch(/^https:\/\//);
      expect(s.tiles).toMatch(/^https:\/\//);
      expect(s.tiles.toLowerCase()).not.toMatch(/key|token/);
      expect(AERIAL_HOSTS).toContain(new URL(s.tiles.replace(/\{[xyz]\}/g, '0')).hostname);
    }
  });

  it('PDOK the 25 cm layer (also covers water), IGN the orthophoto in PM, EOX 2016 with the row before the column', () => {
    expect(AERIAL_SOURCES.pdok.tiles).toContain('/Actueel_ortho25/EPSG:3857/{z}/{x}/{y}.jpeg');
    expect(AERIAL_SOURCES.ign.tiles).toContain('LAYER=ORTHOIMAGERY.ORTHOPHOTOS');
    expect(AERIAL_SOURCES.ign.tiles).toContain('TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}');
    expect(AERIAL_SOURCES.eox.tiles).toContain('/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg');
    expect(AERIAL_SOURCES.eox.attribution).toContain('Copernicus Sentinel data 2016 & 2017');
  });

  it('PNOA in GoogleMapsCompatible, DGT as WMS in EPSG:3857 with the box of the tile, basemap.at with the row before the column', () => {
    expect(AERIAL_SOURCES.pnoa.tiles).toContain('LAYER=OI.OrthoimageCoverage');
    expect(AERIAL_SOURCES.pnoa.tiles).toContain('TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}');
    expect(AERIAL_SOURCES.dgt.tiles).toContain('CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256');
    expect(AERIAL_SOURCES.swisstopo.tiles).toContain('/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg');
    expect(AERIAL_SOURCES.basemap.tiles).toContain('/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg');
  });

  it('every host of a source is in the runtime cache, and every source in the sentence about the sources', () => {
    expect(AERIAL_HOSTS).toHaveLength(Object.keys(AERIAL_SOURCES).length);
    for (const line of [nl.photoSources, en.photoSources]) {
      for (const name of ['PDOK', 'IGN', 'IGN-\u2060ES', 'DGT', 'swisstopo', 'basemap.at', 'EOX']) expect(line).toContain(name);
      // IGN-ES must not break at its hyphen.
      expect(line).not.toContain('IGN-ES');
    }
    // The integration keeps data; the sentence is a text with its English.
    expect(en.photoSources).not.toContain('Luchtfoto');
  });

  it('the cache is bounded', () => {
    expect(AERIAL_CACHE.maxEntries).toBeLessThanOrEqual(500);
    expect(AERIAL_CACHE.maxAgeDays).toBeLessThanOrEqual(30);
  });

  it('a point in a ring', () => {
    const square: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    expect(inRing(0.5, 0.5, square)).toBe(true);
    expect(inRing(1.5, 0.5, square)).toBe(false);
  });
});
