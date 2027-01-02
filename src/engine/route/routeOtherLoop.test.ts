import { routeWayText } from '../../text/routeWay';
import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint, RouteProposal } from '../../models/route';
import { CLEAN_REPEAT_MAX, bearing, loopRepeatedShare, metersBetween, offsetPoint, repeatedShare } from './routeGeometry';
import { MAX_ROUTE_CALLS } from './planner/planInput';
import { loopDirections, loopRing } from './planner/loopCircle';
import { proposeAdventure } from './planner/roundLoop';
import { DIRECTION_HALF_WIDTH, OTHER_LOOP_CHOICES, SKIP_HALF_WIDTH, loopHeading, nextHeading, otherLoopFailLine, otherLoopSourcesLine, proposeOtherLoop, reverseLoop } from './routeOtherLoop';

// Everything here is made up.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const TARGET = { distanceKm: 12, ascentM: 0 };

function feature(kind: TerrainFeature['kind'], deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features });

const loopOf = (extra: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [START], distanceM: 12000, ascentM: 0, repeatedShare: 0, ...extra });

// A point every 25 m along the straight parts.
function straight(waypoints: RoutePoint[], spurs: RoutePoint[] = []): RoutePoint[] {
  const points: RoutePoint[] = [];
  const leg = (a: RoutePoint, b: RoutePoint) => {
    const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
    for (let i = points.length === 0 ? 0 : 1; i <= steps; i++) points.push({ lat: a.lat + (b.lat - a.lat) * (i / steps), lon: a.lon + (b.lon - a.lon) * (i / steps), ele: 20 });
  };
  for (let w = 1; w < waypoints.length; w++) {
    leg(waypoints[w - 1], waypoints[w]);
    // `spurs`: at those points the line walks back and forth over the same stretch.
    if (spurs.some((spur) => metersBetween(waypoints[w], spur) < 5)) {
      const tip = offsetPoint(waypoints[w], 130, 280);
      // Three times there and back: a long double stretch even on a 12 km loop.
      for (let k = 0; k < 3; k++) {
        leg(waypoints[w], tip);
        leg(tip, waypoints[w]);
      }
    }
  }
  return points;
}

function fakeRoute(spurs?: RoutePoint[], everyThere = false): RouteFn & { calls: RoutePoint[][] } {
  const calls: RoutePoint[][] = [];
  const fn = (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    calls.push(waypoints);
    // Every loop goes out and back over one path.
    const out = everyThere ? [...waypoints.slice(0, -1), ...[...waypoints.slice(0, -1)].reverse().slice(1)] : waypoints;
    return { ok: true, line: { source: 'brouter', points: straight(out, spurs) } };
  }) as RouteFn & { calls: RoutePoint[][] };
  fn.calls = calls;
  return fn;
}

// The points of a call without start and end.
const inner = (call: RoutePoint[]) => call.slice(1, -1);
const away = (deg: number, from: number) => Math.abs(((deg - from + 540) % 360) - 180);

const ring = terrain(
  feature('hill', 90, 2400, 40), feature('dirt_path', 60, 2000), feature('hill', 120, 2200, 30),
  feature('hill', 200, 2300, 35), feature('dirt_path', 250, 2100), feature('hill', 300, 2500, 45), feature('dirt_path', 350, 1800), feature('hill', 20, 2000, 25),
);

describe('Andere route: Andersom', () => {
  it('reverses the points, keeps the distance and counts the climbing again', () => {
    // 60 m up in two steps, 50 m down to 10 m and 10 m more to 0.
    const points: RoutePoint[] = [0, 30, 60, 60, 10, 0].map((ele, i) => ({ ...offsetPoint(START, 90, i * 100), ele }));
    const loop = loopOf({ points, distanceM: 500, ascentM: 60 });
    const back = reverseLoop(loop);
    expect(back.points).toEqual([...points].reverse());
    expect(back.distanceM).toBe(500);
    // The last parts were downhill: reversed it climbs 50 m and the first 60 m now descends.
    expect(back.ascentM).toBeLessThan(loop.ascentM + 1);
    expect(back.ascentM).toBe(60);
    expect(reverseLoop(back).points).toEqual(points);
  });

  it('a loop that only goes up descends backwards', () => {
    const points: RoutePoint[] = [0, 30, 60, 90].map((ele, i) => ({ ...offsetPoint(START, 0, i * 200), ele }));
    expect(reverseLoop(loopOf({ points, distanceM: 600, ascentM: 90 })).ascentM).toBe(0);
  });
});

describe('Andere route: Een andere kant op', () => {
  it('skips the side where the previous loop went', async () => {
    const first = await proposeAdventure({ start: START, target: TARGET, terrain: ring }, fakeRoute());
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const heading = loopHeading(first.proposal.points, START) as number;
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, route, 'otherSide', first.proposal);
    expect(out.ok).toBe(true);
    expect(route.calls.length).toBeGreaterThan(0);
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    for (const call of route.calls) {
      expect(inner(call).length).toBeGreaterThan(0);
      for (const p of inner(call)) expect(away(bearing(START, p), heading)).toBeGreaterThan(SKIP_HALF_WIDTH - 1);
    }
  });

  it('skips the sector even when there are only paths there: the loop then goes around the empty part', async () => {
    const east = terrain(feature('hill', 90, 2400, 40), feature('dirt_path', 80, 2000));
    const previous = loopOf({ points: [START, offsetPoint(START, 90, 2400), START] });
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: east }, route, 'otherSide', previous);
    expect(out.ok).toBe(true);
    for (const call of route.calls) {
      for (const p of inner(call)) expect(away(bearing(START, p), 90)).toBeGreaterThan(SKIP_HALF_WIDTH - 1);
    }
  });
});

describe('Andere route: a direction', () => {
  it.each([['north', 0], ['east', 90], ['south', 180], ['west', 270]] as const)('%s keeps only points in that direction', async (choice, deg) => {
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, route, choice, loopOf());
    expect(out.ok).toBe(true);
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    for (const call of route.calls) {
      expect(inner(call).length).toBeGreaterThan(0);
      for (const p of inner(call)) expect(away(bearing(START, p), deg)).toBeLessThanOrEqual(DIRECTION_HALF_WIDTH + 1);
    }
    if (out.ok) expect(out.note).toBe(routeWayText.other.heads(routeWayText.other.where[choice]));
  });

  it('fills up in that direction when there are too few paths', async () => {
    const some = terrain(feature('hill', 80, 900, 40), feature('hill', 270, 2200, 30));
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: some }, route, 'east', loopOf());
    expect(out.ok).toBe(true);
    for (const call of route.calls) {
      for (const p of inner(call)) expect(away(bearing(START, p), 90)).toBeLessThanOrEqual(DIRECTION_HALF_WIDTH + 1);
    }
    // More than the one hill: the rest is filler, also in the east.
    expect(inner(route.calls[0]).length).toBeGreaterThan(1);
  });

  it('says the dry fact when there is nothing that way and keeps the loop that is there, without a call', async () => {
    const westOnly = terrain(feature('hill', 270, 2000, 40), feature('dirt_path', 250, 1800), feature('hill', 300, 2300, 30));
    const route = fakeRoute();
    const west = offsetPoint(START, 270, 2500);
    const previous = loopOf({ points: [START, west, START] });
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: westOnly }, route, 'east', previous);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.note).toBe('Naar het oosten liggen binnen 3 km geen paden of hellingen. De route die er is gaat naar het westen.');
    expect(out.proposal.points).toEqual(previous.points);
    expect(route.calls).toHaveLength(0);
  });

  it('a failed route planner gives a line and leaves the loop', async () => {
    const fail: RouteFn = async () => ({ ok: false, reason: 'timeout' });
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, fail, 'north', loopOf());
    expect(out).toEqual({ ok: false, line: 'De routeplanner antwoordde niet op tijd. De route blijft zoals hij was.' });
  });
});

describe('Andere route: without out and back is the default (decision 2026-12-01-real-loop.md)', () => {
  it('a branch is cut, the point at the branch stays and the loop doubles at most the advice', async () => {
    const t = terrain(feature('hill', 40, 2400, 40), feature('hill', 130, 2300, 35), feature('hill', 220, 2400, 30), feature('hill', 310, 2300, 30));
    // The circle is the backbone: the middle point of the first direction gets a spur.
    const spur = loopRing(START, TARGET.distanceKm * 1000, loopDirections({ start: START, target: TARGET, terrain: t })[0])[1];
    const route = fakeRoute([spur]);
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: t }, route, 'otherSide', loopOf({ repeatedShare: 0.1, deadEnds: 1 }));
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(loopRepeatedShare(out.proposal.points)).toBeLessThanOrEqual(CLEAN_REPEAT_MAX);
    expect(repeatedShare(out.proposal.points)).toBe(out.proposal.repeatedShare);
  });
});

describe('Andere route: the choices', () => {
  it('has ten choices with their own label in sentence case, without Simpel or Avontuurlijk', () => {
    expect(OTHER_LOOP_CHOICES.map((c) => c.label)).toEqual(['Andersom', 'Een andere kant op', 'Noord', 'Oost', 'Zuid', 'West', 'Langs water', 'Door bos of groen', 'Meer onverhard', 'Via een punt']);
    for (const c of OTHER_LOOP_CHOICES) {
      expect(c.line).not.toMatch(/[–—]/);
      expect(`${c.label} ${c.line}`).not.toMatch(/Simpel|Avontuurlijk/);
    }
  });
});

describe('Andere route: Soort', () => {
  const kinds = terrain(
    feature('water', 80, 1800), feature('water', 100, 2200), feature('wood', 250, 2000), feature('wood', 270, 2300),
    feature('dirt_path', 340, 1900), feature('hill', 160, 2000, 40),
  );
  const near = (call: RoutePoint[], f: TerrainFeature) => call.some((p) => metersBetween(p, f) < 5);
  const scenic = { ...kinds, scenery: true as const };

  it('Langs water uses only water as points, in one search', async () => {
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: scenic }, route, 'water', loopOf());
    expect(out.ok).toBe(true);
    expect(route.calls.length).toBeGreaterThan(0);
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(kinds.features.filter((f) => f.kind === 'water').some((f) => near(route.calls[0], f))).toBe(true);
    expect(kinds.features.filter((f) => f.kind !== 'water').some((f) => near(route.calls[0], f))).toBe(false);
  });

  it('Door bos of groen and Meer onverhard pick their own type', async () => {
    const wood = fakeRoute();
    await proposeOtherLoop({ start: START, target: TARGET, terrain: scenic }, wood, 'wood', loopOf());
    expect(kinds.features.filter((f) => f.kind === 'wood').some((f) => near(wood.calls[0], f))).toBe(true);
    expect(kinds.features.filter((f) => f.kind !== 'wood').some((f) => near(wood.calls[0], f))).toBe(false);
    const dirt = fakeRoute();
    await proposeOtherLoop({ start: START, target: TARGET, terrain: scenic }, dirt, 'unpaved', loopOf());
    expect(near(dirt.calls[0], feature('dirt_path', 340, 1900))).toBe(true);
    expect(kinds.features.filter((f) => f.kind === 'water' || f.kind === 'wood').some((f) => near(dirt.calls[0], f))).toBe(false);
  });

  it('if it finds nothing of that type within the first search range, one dry sentence and no call', async () => {
    const route = fakeRoute();
    const nothing = { ...terrain(feature('water', 80, 5000), feature('hill', 160, 2000, 40)), scenery: true as const };
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: nothing }, route, 'water', loopOf());
    expect(out).toEqual({ ok: false, line: 'Binnen 3 km ligt geen water. De route blijft zoals hij was.' });
    expect(route.calls).toHaveLength(0);
  });

  it('says honestly that water and forest are not fetched yet for an older saved place', async () => {
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: kinds }, route, 'water', loopOf());
    expect(out.ok).toBe(false);
    expect(route.calls).toHaveLength(0);
  });
});

describe('Andere route: Via een punt', () => {
  const VIA = offsetPoint(START, 45, 2500);

  it('goes past the point and comes back to the start, within MAX_ROUTE_CALLS', async () => {
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET }, route, 'via', loopOf(), VIA);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(route.calls[0][1].lat).toBeCloseTo(VIA.lat, 6);
    expect(out.proposal.points.some((p) => metersBetween(p, VIA) < 250)).toBe(true);
    const pts = out.proposal.points;
    expect(metersBetween(pts[0], START)).toBeLessThan(10);
    expect(metersBetween(pts[pts.length - 1], START)).toBeLessThan(10);
    expect(out.note).toBe('Deze route gaat langs het punt dat je koos.');
  });

  it('refuses a point in a stretch you avoid, without a call', async () => {
    const route = fakeRoute();
    const out = await proposeOtherLoop({ start: START, target: TARGET, avoid: [{ lat: VIA.lat, lon: VIA.lon, radiusM: 300 }] }, route, 'via', loopOf(), VIA);
    expect(out.ok).toBe(false);
    expect(route.calls).toHaveLength(0);
  });

  it('says there is no path at the point when the planner does not know it, and does not drop the point', async () => {
    const route = (async (): Promise<RouteAnswer> => ({ ok: false, reason: 'unmapped', waypoint: 1 })) as RouteFn;
    const out = await proposeOtherLoop({ start: START, target: TARGET }, route, 'via', loopOf(), VIA);
    expect(out).toEqual({ ok: false, line: 'Bij dat punt ligt geen pad dat de routeplanner kent. De route blijft zoals hij was.' });
  });
});

describe('Rondje with own points: not clean but to length', () => {
  it('stops after one call: asking the same points again gives the same', async () => {
    // A loop walking A to B twice in one direction: no branch, but repeated.
    const a = offsetPoint(START, 0, 1500);
    const b = offsetPoint(a, 0, 2500);
    const c = offsetPoint(a, 300, 2000);
    const via = offsetPoint(b, 120, 1500);
    const fixed = straight([START, a, b, c, a, b, via, START]);
    const calls: RoutePoint[][] = [];
    const route: RouteFn = async (waypoints) => {
      calls.push(waypoints);
      return { ok: true, line: { source: 'brouter', points: fixed } };
    };
    const length = metersBetween(START, a) + 2 * metersBetween(a, b) + metersBetween(b, c) + metersBetween(c, a) + metersBetween(b, via) + metersBetween(via, START);
    const target = { distanceKm: Math.round(length / 100) / 10, ascentM: 0 };
    expect(loopRepeatedShare(fixed)).toBeGreaterThan(CLEAN_REPEAT_MAX);
    const out = await proposeAdventure({ start: START, target, terrain: terrain() }, route, { via });
    expect(out.ok).toBe(true);
    expect(calls).toHaveLength(1);
  });
});

describe('what a new loop sends', () => {
  it('only says rounded when the start is rounded', () => {
    expect(otherLoopSourcesLine('approx')).toContain('Alleen je plek, afgerond op ongeveer een kilometer');
    for (const kind of ['here', 'home', 'tap', 'place'] as const) {
      expect(otherLoopSourcesLine(kind)).toContain('gaat precies naar de routeplanner');
      expect(otherLoopSourcesLine(kind)).not.toContain('afgerond');
    }
  });

  it('names the start you chose, every service, and the point the loop must pass', () => {
    expect(otherLoopSourcesLine('here')).toContain('op ongeveer 100 m naar OpenStreetMap');
    expect(otherLoopSourcesLine('home')).toContain('Thuis');
    for (const kind of ['here', 'home', 'tap', 'place', 'approx'] as const) expect(otherLoopSourcesLine(kind)).toContain('Open-Meteo');
    for (const kind of ['here', 'approx', undefined] as const) expect(otherLoopSourcesLine(kind)).toContain('gaat ook naar de routeplanner');
  });
});

describe('a direction without a good loop', () => {
  it('says so and leaves the loop when the way there is the way back', async () => {
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, fakeRoute(undefined, true), 'south', loopOf());
    expect(out).toEqual({ ok: false, line: 'Naar het zuiden ligt geen goede route. De route blijft zoals hij was.', final: true });
    const other = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, fakeRoute(undefined, true), 'otherSide', loopOf({ points: [START, offsetPoint(START, 90, 2400), START] }));
    // One side tried says nothing about the others, so it can be tapped again until they are all done.
    expect(other).toMatchObject({ ok: false, line: 'Er is geen andere route gevonden. De route blijft zoals hij was.', sides: [90, 270].map((d) => expect.closeTo(d, 0)) });
    expect(other).not.toHaveProperty('final');
    const last = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, fakeRoute(undefined, true), 'otherSide', loopOf({ points: [START, offsetPoint(START, 90, 2400), START] }), undefined, [0, 45, 135, 180, 225, 270]);
    expect(last).toMatchObject({ ok: false, line: 'Aan een andere kant ligt geen goede route. De route blijft zoals hij was.', final: true });
  });
});

describe('Andere route, again and again', () => {
  it('goes to a side you did not see yet, and starts over when there is none left', () => {
    const seen: number[] = [];
    let now = 10;
    const went: number[] = [];
    for (let i = 0; i < 5; i++) {
      const next = nextHeading(now, seen);
      seen.push(now);
      now = Math.round(next.deg);
      went.push(now);
    }
    expect(went[0]).toBe(190);
    expect(went.slice(1, 3).sort((a, b) => a - b)).toEqual([100, 280]);
    const first = [10, ...went.slice(0, 3)];
    for (const a of first) for (const b of first) if (a !== b) expect(away(a, b)).toBeGreaterThanOrEqual(90);
  });
  it('passes the loops you had to the search', async () => {
    const west = loopOf({ points: [START, offsetPoint(START, 270, 2000), START] });
    const route = fakeRoute();
    const back = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, route, 'otherSide', west, undefined, [90]);
    expect(back.ok).toBe(true);
    const heading = loopHeading(back.ok ? back.proposal.points : [], START)!;
    expect(away(heading, 90)).toBeGreaterThan(45);
    expect(away(heading, 270)).toBeGreaterThan(45);
  });
  it('a side without paths is asked once, and the open sides all come by', async () => {
    const open = fakeRoute();
    for (const from of [0, 45, 90, 200]) for (const wall of [30, 120, 180, 260, 320]) {
      const blocked: RouteFn = async (points, options) => points.some((p) => metersBetween(START, p) > 300 && away((bearing(START, p) + 360) % 360, wall) < 20) ? { ok: false, reason: 'unmapped' } : open(points, options);
      let previous = loopOf({ points: [START, offsetPoint(START, from, 2000), START] });
      let sides: number[] = [];
      const went: string[] = [];
      for (let tap = 0; tap < 7; tap++) {
        const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, blocked, 'otherSide', previous, undefined, sides);
        sides = out.sides ?? sides;
        if (out.ok) previous = out.proposal;
        went.push(out.ok ? 'loop' : 'none');
      }
      // A wide wall can close neighbouring sides; the button may never hang on them.
      expect(went.join(' '), `${from}, wall ${wall}`).not.toContain('none none none none');
      expect(went.filter((w) => w === 'loop').length, `${from}, wall ${wall}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('when every side is closed it says so and stops', async () => {
    const shut: RouteFn = async () => ({ ok: false, reason: 'unmapped' });
    let sides: number[] = [];
    let taps = 0;
    for (let final = false; !final && taps < 12; taps++) {
      const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, shut, 'otherSide', loopOf({ points: [START, offsetPoint(START, 90, 2000), START] }), undefined, sides);
      sides = out.sides ?? sides;
      final = !out.ok && out.final === true;
    }
    expect(taps).toBeLessThan(8);
  });
  it('a direction you chose also leaves a side behind', async () => {
    const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: ring }, fakeRoute(), 'south', loopOf({ points: [START, offsetPoint(START, 0, 2000), START] }));
    expect(out.ok && out.sides).toEqual([0]);
  });
  it('without an answer the area is not blamed', async () => {
    const silent: RouteFn = async () => ({ ok: false, reason: 'error' });
    for (const choice of ['otherSide', 'north'] as const) {
      const out = await proposeOtherLoop({ start: START, target: TARGET, terrain: undefined }, silent, choice, loopOf());
      expect(out).toEqual({ ok: false, line: otherLoopFailLine('error') });
    }
    expect(otherLoopFailLine('error')).toContain('routeplanner');
  });
});
