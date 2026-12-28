// A planned walk that did not match the question: an approach branch counted as a dead end, a
// too high loop got no amber line and a half-length proposal sat beside a fitting one. All made
// up.
import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteFn, RoutePoint, RouteProposal, RouteTarget } from '../../models/route';
import { approachLength, deadEnds, lineLength, loopDeadEnds, metersBetween, offsetPoint } from './routeGeometry';
import { ASCENT_OVER_FACTOR, FLAT_ASCENT_NOTE_M, ascentOverLine, deadEndLine, proposalNotes, proposalTitle } from './planner/proposalText';
import { FAR_OFF } from './planner/planInput';
import { LOOP_BAND } from './planner/loopBand';
import { failureLine } from './planner/outcomeNotes';
import { proposeAdventure } from './planner/roundLoop';
import { proposeRoutes } from './planner/proposeRoutes';
import { loopLines, loopTitle } from './routeSheet';
import { walkPlanTarget } from './walkPlan';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };
function walk(...corners: RoutePoint[]): RoutePoint[] {
  const out: RoutePoint[] = [corners[0]];
  for (let c = 1; c < corners.length; c++) {
    const a = corners[c - 1];
    const b = corners[c];
    const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      out.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });
    }
  }
  return out;
}
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);

// A start on closed grounds with one exit: 400 m to the first junction, then a loop.
const J = at(0, 400);
const L1 = at(45, 800, J);
const L2 = at(90, 800, L1);
const L3 = at(180, 700, L2);
const loopPart = [L1, L2, L3];

describe('dead-end stretches of a loop: the approach does not count', () => {
  it('the path out of the terrain and back is the approach, no dead-end stretch', () => {
    const line = walk(START, J, ...loopPart, J, START);
    expect(deadEnds(line)).toHaveLength(0);
    expect(Math.abs(approachLength(line) - 400)).toBeLessThanOrEqual(15);
    expect(loopDeadEnds(line)).toHaveLength(0);
  });

  it('a branch at the first junction or on the way there does not count, not on the way back either', () => {
    const mid = at(0, 200);
    expect(deadEnds(walk(START, J, at(270, 300, J), J, ...loopPart, J, START))).toHaveLength(1);
    expect(loopDeadEnds(walk(START, J, at(270, 300, J), J, ...loopPart, J, START))).toHaveLength(0);
    expect(loopDeadEnds(walk(START, mid, at(270, 300, mid), mid, J, ...loopPart, J, START))).toHaveLength(0);
    expect(loopDeadEnds(walk(START, J, ...loopPart, J, at(270, 300, J), J, START))).toHaveLength(0);
  });

  it('a real branch in the loop does count, beside a branch in the approach too', () => {
    const inLoop = walk(START, J, L1, at(270, 300, L1), L1, L2, L3, J, START);
    expect(loopDeadEnds(inLoop)).toHaveLength(1);
    const both = walk(START, J, at(270, 300, J), J, L1, at(270, 300, L1), L1, L2, L3, J, START);
    expect(deadEnds(both)).toHaveLength(2);
    expect(loopDeadEnds(both)).toHaveLength(1);
  });

  it('a loop without a shared approach keeps all its branches', () => {
    const loop = walk(START, at(0, 500), at(270, 250, at(0, 500)), at(0, 500), at(0, 1000), at(45, 1414), at(90, 1000), START);
    expect(approachLength(loop)).toBeLessThanOrEqual(25);
    expect(loopDeadEnds(loop)).toHaveLength(1);
  });

  it('the name: no "stuk heen en terug" for a branch in the approach', async () => {
    const line = walk(START, J, at(270, 300, J), J, ...loopPart, J, START);
    const route: RouteFn = async () => ({ ok: true, line: { source: 'brouter', points: line } });
    const out = await proposeAdventure({ start: START, target: { distanceKm: 5, ascentM: 0 } }, route);
    expect(out.ok && proposalTitle(out.proposal)).toBe('Route zonder stukken heen en terug');
    expect(out.ok && out.proposal.deadEnds).toBeUndefined();
  });
});

describe('Avontuurlijk: first a loop without a branch, even when the distance deviates up to 15 percent', () => {
  const feature = (deg: number, m: number): TerrainFeature => ({ kind: 'dirt_path', ...at(deg, m), distanceM: m });
  const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [0, 60, 120, 180, 240, 300].map((d) => feature(d, 900)) };
  const bearingOut = (p: RoutePoint) => {
    const dLon = (p.lon - START.lon) * Math.cos((START.lat * Math.PI) / 180);
    return ((Math.atan2(dLon, p.lat - START.lat) * 180) / Math.PI + 360) % 360;
  };
  // The loop past the planner's points, with or without a branch at the second corner.
  const build = (km: number, spurM: number, wide: number) => {
    const vias = proposeVias(km);
    const corners = vias.map((p) => at(bearingOut(p), metersBetween(START, p) * wide));
    const clean = walk(START, ...corners, START);
    const inward = at(bearingOut(corners[1]) + 180, spurM, corners[1]);
    const withSpur = walk(START, corners[0], corners[1], inward, corners[1], ...corners.slice(2), START);
    return { vias, clean, withSpur };
  };
  const proposeVias = (km: number): RoutePoint[] => {
    // The same points as the planner (adventureVias at the first reach).
    const asked: RoutePoint[] = [];
    const probe: RouteFn = async (wps) => {
      if (asked.length === 0) asked.push(...wps.slice(1, -1));
      return { ok: false, reason: 'error' };
    };
    void proposeAdventure({ start: START, target: { distanceKm: km, ascentM: 0 }, terrain }, probe);
    return asked;
  };

  it('the loop with a branch fits, the clean one deviates 10 to 15 percent: the clean one wins (formerly the branch)', async () => {
    // Find a distance where the clean loop is 10 to 15 percent short and the one with branch
    // fits.
    let found: { km: number; clean: RoutePoint[]; withSpur: RoutePoint[]; vias: RoutePoint[] } | undefined;
    for (let km = 3; km <= 9; km += 0.25) {
      for (const spur of [100, 150, 200, 250, 300]) for (const wide of [1.0, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3]) {
        const b = build(km, spur, wide);
        if (b.vias.length < 3) continue;
        const cl = lineLength(b.clean) / (km * 1000);
        const sp = lineLength(b.withSpur) / (km * 1000);
        if (cl >= 0.85 && cl < 1 - LOOP_BAND && sp >= 0.9 && sp <= 1.12 && loopDeadEnds(b.withSpur).length === 1) found = { km, ...b };
      }
    }
    expect(found).toBeDefined();
    const f = found as NonNullable<typeof found>;
    const calls: RoutePoint[][] = [];
    const spurVia = f.vias[1];
    const route: RouteFn = async (wps) => {
      calls.push(wps);
      // Without the point at the branch comes the clean loop.
      const hasSpurVia = wps.some((p) => p.lat === spurVia.lat && p.lon === spurVia.lon);
      return { ok: true, line: { source: 'brouter', points: hasSpurVia ? f.withSpur : f.clean } };
    };
    const out = await proposeAdventure({ start: START, target: { distanceKm: f.km, ascentM: 0 }, terrain }, route);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    expect(out.ok && out.proposal.deadEnds).toBeUndefined();
    expect(out.ok && proposalTitle(out.proposal)).toBe('Route zonder stukken heen en terug');
  });

  it('a branch that stays (made up here) gets the amber line; the Rondje itself cuts it away', async () => {
    const line = walk(START, J, L1, at(270, 300, L1), L1, L2, L3, J, START);
    const km = lineLength(line) / 1000;
    const route: RouteFn = async () => ({ ok: true, line: { source: 'brouter', points: line } });
    const out = await proposeAdventure({ start: START, target: { distanceKm: km, ascentM: 0 }, terrain }, route);
    if (!out.ok) throw new Error('geen route');
    // Always pruned: no branch, and the distance is that of the cut line.
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(out.proposal.distanceM).toBeLessThan(lineLength(line) - 500);
    const target: RouteTarget = { distanceKm: km, ascentM: 0 };
    const spurred: RouteProposal = { ...out.proposal, points: line, distanceM: lineLength(line), deadEnds: 1 };
    const notes = proposalNotes(spurred, target);
    expect(notes).toContain('Deze route heeft een stuk heen en terug.');
    expect(loopLines(spurred, target, notes).warn).toContain('Deze route heeft een stuk heen en terug.');
  });

  it('the sentence names the count; Simpel already has its out and back in the name', () => {
    const p: RouteProposal = { style: 'adventure', source: 'brouter', points: [], distanceM: 5000, ascentM: 0, repeatedShare: 0 };
    expect(deadEndLine(p)).toBeUndefined();
    expect(deadEndLine({ ...p, deadEnds: 1 })).toBe('Deze route heeft een stuk heen en terug.');
    expect(deadEndLine({ ...p, deadEnds: 2 })).toBe('Deze route heeft twee stukken heen en terug.');
    expect(deadEndLine({ ...p, style: 'simple', deadEnds: 1 })).toBeUndefined();
  });
});

// A there-and-back stretch is said once, in the amber line.
describe('a stretch out and back is said once', () => {
  const base: RouteProposal = { style: 'adventure', source: 'brouter', points: [], distanceM: 5000, ascentM: 0, repeatedShare: 0.3 };
  const target: RouteTarget = { distanceKm: 5, ascentM: 0 };
  const twice = 'Een deel loop je twee keer.';

  it('without a stretch (0): title, no amber line, and walking twice is no sentence any more (a number, routeSheet#loopMark)', () => {
    expect(proposalTitle(base)).toBe('Route zonder stukken heen en terug');
    expect(deadEndLine(base)).toBeUndefined();
    expect(proposalNotes(base, target)).not.toContain(twice);
  });

  it.each([[1, 'een stuk'], [2, 'twee stukken']])('Avontuurlijk with %i: amber line yes, title and walking twice no', (n, words) => {
    const p = { ...base, deadEnds: n };
    const notes = proposalNotes(p, target);
    const line = `Deze route heeft ${words} heen en terug.`;
    expect(loopLines(p, target, notes).warn).toContain(line);
    expect(notes).not.toContain(twice);
    expect(loopTitle(p, target, notes)).toBe('Route');
    expect(loopTitle({ ...p, hills: 1 }, target, notes)).toBe('Route langs een helling');
    expect(loopTitle({ ...p, hills: 2 }, target, notes)).toBe('Route langs 2 hellingen');
  });

  it('without an amber line in view the title keeps naming the stretch', () => {
    const p = { ...base, deadEnds: 2 };
    expect(proposalTitle(p)).toBe('Route met twee stukken heen en terug');
    expect(proposalTitle({ ...p, deadEnds: 1 })).toBe('Route met een stuk heen en terug');
  });

  it('Simpel keeps its title, without an amber line', () => {
    const p: RouteProposal = { ...base, style: 'simple', deadEnds: 2, repeatedShare: 1 };
    expect(loopTitle(p, target, proposalNotes(p, target))).toBe('Heen en terug over 2 takken'.replace('2', 'twee'));
    expect(deadEndLine(p)).toBeUndefined();
  });

});

describe('height outside the request: the same amber line as for distance', () => {
  const walkTarget = walkPlanTarget({ km: 5, climb: 'hilly' });
  const p = (ascentM: number, distanceM = 5000): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM, ascentM, repeatedShare: 0 });

  it('the threshold is fixed: more than double, with Vlak more than 100 m', () => {
    expect(ASCENT_OVER_FACTOR).toBe(2);
    expect(FLAT_ASCENT_NOTE_M).toBe(100);
    expect(walkTarget.ascentM).toBe(50);
  });

  it('160 against 50: the sentence, in amber, in the collapsed row too', () => {
    const line = ascentOverLine(p(160), walkTarget);
    expect(line).toBe('160 hoogtemeters, meer dan de 50 van je wandeling.');
    const notes = proposalNotes(p(160), walkTarget);
    expect(loopLines(p(160), walkTarget, notes).warn).toContain(line);
  });

  it('exactly double and below: nothing; a training says your training', () => {
    expect(ascentOverLine(p(100), walkTarget)).toBeUndefined();
    expect(ascentOverLine(p(60), walkTarget)).toBeUndefined();
    expect(ascentOverLine(p(101), walkTarget)).toBeDefined();
    expect(ascentOverLine(p(500), { distanceKm: 5, ascentM: 200 })).toBe('500 hoogtemeters, meer dan de 200 van je training.');
  });

  it('Vlak: more than 100 m is outside the request; Geen voorkeur and a training without elevation gain are not', () => {
    const flat = walkPlanTarget({ km: 5, climb: 'flat' });
    expect(ascentOverLine(p(100), flat)).toBeUndefined();
    expect(ascentOverLine(p(120), flat)).toBe('120 hoogtemeters, terwijl je een vlakke wandeling vroeg.');
    expect(ascentOverLine(p(300), walkPlanTarget({ km: 5, climb: 'none' }))).toBeUndefined();
    expect(ascentOverLine(p(300), { distanceKm: 5, ascentM: 0 })).toBeUndefined();
  });

  it('too little elevation gain stays with the existing notice (below three quarters)', () => {
    expect(ascentOverLine(p(10), walkTarget)).toBeUndefined();
  });
});

describe('a proposal far below the distance comes only when there is nothing better', () => {
  const target = { distanceKm: 5, ascentM: 0 };
  // Out half the distance; a loop is a square of that circumference.
  const outOf = (km: number): RoutePoint[] => walk(START, at(0, (km * 1000) / 2));
  const squareOf = (km: number): RoutePoint[] => {
    const a = at(0, km * 250);
    const b = at(90, km * 250, a);
    return walk(START, a, b, at(90, km * 250), START);
  };
  const answer = (adventureKm: number, simpleKm: number): RouteFn => async (wps) => ({ ok: true, line: { source: 'brouter', points: wps.length > 2 ? squareOf(adventureKm) : outOf(simpleKm) } });

  it('the limit is 70 percent', () => {
    expect(FAR_OFF).toBe(0.7);
  });

  it('Avontuurlijk fits, Simpel is 2,6 km: Simpel drops out, with an honest line', async () => {
    const plans = await proposeRoutes({ start: START, target }, answer(5, 2.6));
    expect(plans.adventure.ok).toBe(true);
    expect(plans.simple.ok).toBe(false);
    if (plans.simple.ok) return;
    expect(plans.simple.farOff).toBe(true);
    expect(failureLine('simple', plans.simple, true, { plannedWalk: true })).toBe('Geen tweede voorstel dat bij je wandeling past.');
  });

  it('if nothing else fits, the short proposal stays (with its amber line)', async () => {
    const plans = await proposeRoutes({ start: START, target }, answer(2.6, 2.6));
    expect(plans.simple.ok).toBe(true);
    expect(plans.adventure.ok).toBe(true);
  });

  it('a proposal between 70 and 90 percent stays beside one that fits', async () => {
    const plans = await proposeRoutes({ start: START, target }, answer(5, 4));
    expect(plans.simple.ok).toBe(true);
  });
});
