import { describe, expect, it, vi } from 'vitest';
import { decodePolyline6, encodePolyline6, mapManeuvers, mapPathPoints, valhallaPaths, valhallaTurns } from './valhalla';

// Made up, in the sea; the shape is the one Valhalla gives for a line that is laid on the paths.
const loop = [{ lat: 54, lon: 4 }, { lat: 54, lon: 4.001 }, { lat: 54.001, lon: 4.001 }, { lat: 54.001, lon: 4 }];
const shape = encodePolyline6(loop);
const step = (type: number, begin_shape_index: number, bearing_before = 90, bearing_after = 0) => ({ type, begin_shape_index, bearing_before, bearing_after });
const answer = (...legs: unknown[][]) => ({ trip: { legs: legs.map((maneuvers) => ({ shape, maneuvers })) } });
const reply = (body: string, status = 200) => vi.fn(async () => new Response(body, { status }));

describe('encodePolyline6', () => {
  it('gives the same points back, also west and south of zero', () => {
    const points = [...loop, { lat: -0.000001, lon: -3.5 }];
    expect(decodePolyline6(encodePolyline6(points))).toEqual(points);
  });
});

describe('mapManeuvers', () => {
  const kinds = (raw: unknown) => mapManeuvers(raw)?.map(({ lat, lon, kind, side, angle }) => [loop.findIndex((p) => p.lat === lat && p.lon === lon), kind, side, angle]);
  it('reads place, kind, side, angle and the way you come from, and stays silent for start, straight on and the end', () => {
    expect(kinds(answer([step(1, 0), step(15, 1), step(8, 1), step(10, 2, 0, 90), step(4, 3)]))).toEqual([[1, 'turn', 'left', -90], [2, 'turn', 'right', 90]]);
    expect(mapManeuvers(answer([step(15, 1)]))?.[0]).toMatchObject({ heading: 90, lengthM: 0 });
  });
  it('takes a slight turn for a fork, because Valhalla names it only at a choice', () => {
    expect(kinds(answer([step(16, 1, 90, 70), step(9, 2, 350, 10)]))).toEqual([[1, 'keep', 'left', -20], [2, 'keep', 'right', 20]]);
  });
  it('takes the side of a way onto steps from its angle', () => {
    expect(kinds(answer([step(40, 1, 90, 180)]))).toEqual([[1, 'turn', 'right', 90]]);
  });
  it('measures a roundabout from the way in to the way out', () => {
    expect(mapManeuvers(answer([{ ...step(26, 1, 0, 60), length: 0.03 }, step(27, 2, 300, 270)]))).toEqual([{ ...loop[1], kind: 'roundabout', angle: -90, heading: 0, lengthM: 30, part: 0, partM: 0 }]);
  });
  it('goes on in the parts after the place where Valhalla lost the way', () => {
    const { trip } = answer([step(15, 1)]);
    expect(kinds({ trip, alternates: [answer([step(10, 2, 0, 90)])] })).toHaveLength(2);
  });
  it('refuses an answer without turns or with a place outside the line', () => {
    for (const raw of [answer([step(15, 4)]), answer([null]), { trip: { legs: [{ shape }] } }, {}, null]) expect(mapManeuvers(raw)).toBeUndefined();
  });
});

describe('mapPathPoints', () => {
  const edge = (begin_shape_index: number, end_shape_index: number, others: number[], end_heading = 90) => ({ begin_shape_index, end_shape_index, end_heading, end_node: { intersecting_edges: others.map((begin_heading) => ({ begin_heading })) } });
  it('knows a choice only at the end of a piece, not for the way right behind you, and takes begin and end for unknown', () => {
    const found = mapPathPoints({ shape, edges: [edge(0, 1, [180]), edge(1, 3, [270])] });
    expect(found?.map((p) => [p.choice, p.joined])).toEqual([[true, false], [true, true], [false, false], [false, true], [true, true]]);
  });
  it('does not know the ways where Valhalla lost the line', () => {
    const found = mapPathPoints({ shape, edges: [edge(0, 1, []), edge(2, 3, [])] });
    expect(found?.map((p) => p.choice)).toEqual([true, true, true, true]);
  });
  it('refuses an answer in another shape', () => {
    for (const raw of [null, { shape }, { shape, edges: [null] }, { shape, edges: [edge(0, 9, [])] }]) expect(mapPathPoints(raw)).toBeUndefined();
  });
});

describe('asking along a loop', () => {
  it('sends the loop itself, for the turns and for the paths', async () => {
    const turns = reply(JSON.stringify(answer([step(15, 1)])));
    expect(await valhallaTurns(loop, { fetchImpl: turns as unknown as typeof fetch })).toMatchObject({ ok: true, found: [{ side: 'left' }] });
    const paths = reply(JSON.stringify({ shape, edges: [] }));
    expect(await valhallaPaths(loop, { fetchImpl: paths as unknown as typeof fetch })).toEqual({ ok: true, found: [] });
    for (const [asked, name] of [[turns, '/trace_route'], [paths, '/trace_attributes']] as const) {
      const [url, init] = asked.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toContain(name);
      expect(decodePolyline6((JSON.parse(init.body as string) as { encoded_polyline: string }).encoded_polyline)).toEqual(loop);
    }
  });
  it('tells a crowded service from one that has no turns', async () => {
    const ask = (body: string, status?: number) => valhallaTurns(loop, { fetchImpl: reply(body, status) as unknown as typeof fetch });
    expect(await ask('no', 503)).toEqual({ ok: false, reason: 'busy' });
    for (const status of [403, 429]) expect(await ask('no', status)).toEqual({ ok: false, reason: 'busy', shut: true });
    expect(await ask('{"error_code":443}', 400)).toEqual({ ok: false, reason: 'none' });
    expect(await ask('no')).toEqual({ ok: false, reason: 'none' });
    expect(await valhallaTurns([loop[0]])).toEqual({ ok: false, reason: 'none' });
  });
});
