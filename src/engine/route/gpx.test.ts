import { describe, expect, it } from 'vitest';
import { gpxCourseName, gpxFileName, routeGpx } from './gpx';

// Made-up points.
const points = [{ lat: 52.1, lon: 5.9, ele: 21.26 }, { lat: 52.1001234, lon: 5.9004321 }, { lat: 52.1, lon: 5.9, ele: 21 }];

describe('routeGpx', () => {
  const gpx = routeGpx(points, 'Lange duurloop · Simpel <test> & "meer"');

  it('is a GPX 1.1 with one track and one point per line', () => {
    expect(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="ASCEND"')).toBe(true);
    expect(gpx.match(/<trk>/g)).toHaveLength(1);
    expect(gpx.match(/<trkpt /g)).toHaveLength(3);
    expect(gpx).toContain('<trkpt lat="52.100000" lon="5.900000"><ele>21.3</ele></trkpt>');
    // Without height: a point without ele, not zero.
    expect(gpx).toContain('<trkpt lat="52.100123" lon="5.900432"/>');
    expect(gpx.trimEnd().endsWith('</gpx>')).toBe(true);
  });

  it('puts no time in the file and names OpenStreetMap', () => {
    expect(gpx).not.toContain('<time>');
    expect(gpx).toContain('https://www.openstreetmap.org/copyright');
  });

  it('makes characters in the name safe', () => {
    expect(gpx).toContain('<name>Lange duurloop · Simpel &lt;test&gt; &amp; &quot;meer&quot;</name>');
  });

  it('closes every element it opens', () => {
    for (const tag of ['gpx', 'metadata', 'trk', 'trkseg', 'copyright', 'license']) {
      expect(gpx.match(new RegExp(`<${tag}[ >]`, 'g'))).toHaveLength(1);
      expect(gpx.match(new RegExp(`</${tag}>`, 'g'))).toHaveLength(1);
    }
    expect(gpx.match(/<name>/g)).toHaveLength(2);
  });
});

describe('gpxFileName', () => {
  it('has the type and the day, and a sequence number when the name is taken', () => {
    expect(gpxFileName('simple', '2026-11-09')).toBe('ascend-route-heen-en-weer-2026-11-09.gpx');
    expect(gpxFileName('adventure', '2026-11-09', 3)).toBe('ascend-route-rondje-2026-11-09-3.gpx');
  });
});

describe('gpxCourseName', () => {
  it('names only the loop type and the distance, never a training or a place', () => {
    expect(gpxCourseName('simple', 6040)).toBe('ASCEND Heen en weer 6 km');
    expect(gpxCourseName('adventure', 8249)).toBe('ASCEND Rondje 8,2 km');
    expect(gpxCourseName('adventure', -5)).toBe('ASCEND Rondje 0 km');
  });
});
