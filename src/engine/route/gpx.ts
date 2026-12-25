// A proposed loop as a GPX 1.1 track: only the points, with elevation when the source gave it,
// no time and no place name. Map data from OpenStreetMap (ODbL), which the file states.

import type { RoutePoint, RouteStyle } from '../../models/route';
import { formatNumberNL } from '../../utils/number';
import { inDutch } from '../../text/language';

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function routeGpx(points: RoutePoint[], name: string): string {
  const safe = escapeXml(name);
  const body = points
    .map((p) => {
      const at = `lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"`;
      return p.ele === undefined ? `      <trkpt ${at}/>` : `      <trkpt ${at}><ele>${p.ele.toFixed(1)}</ele></trkpt>`;
    })
    .join('\n');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="ASCEND" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    `    <name>${safe}</name>`,
    '    <copyright author="OpenStreetMap-bijdragers"><license>https://www.openstreetmap.org/copyright</license></copyright>',
    '  </metadata>',
    '  <trk>',
    `    <name>${safe}</name>`,
    '    <trkseg>',
    body,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
    '',
  ].join('\n');
}

// Named after the style on screen, with a sequence number when the name exists.
export function gpxFileName(style: 'simple' | 'adventure', date: string, n = 1): string {
  const kind = style === 'simple' ? 'heen-en-weer' : 'rondje';
  return n <= 1 ? `ascend-route-${kind}-${date}.gpx` : `ascend-route-${kind}-${date}-${n}.gpx`;
}

// The name inside the file, which Garmin Connect shows as course name: only loop kind and
// distance. Never the training name (you choose it and it may name a place), a place, address or
// your name.
export function gpxCourseName(style: RouteStyle, distanceM: number): string {
  const km = Math.max(0, distanceM) / 1000;
  return inDutch(() => `ASCEND ${style === 'simple' ? 'Heen en weer' : 'Rondje'} ${formatNumberNL(Math.round(km * 10) / 10, 1)} km`);
}
