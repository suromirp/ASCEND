// Which other loops the map shows beside the chosen one, and what their labels say. Made-up lines.
import { describe, expect, it } from 'vitest';
import type { MapRoute } from './routeMap';
import { offsetPoint } from './routeGeometry';
import type { RouteProposal } from '../../models/route';
import { proposalFacts } from './planner/proposalText';
import { clearLabelSpot, differenceLines, labelSpot, routeFigures, routeLabels, shownRoutes, dropsLabel } from './routeAlternatives';

const START = { lat: 50, lon: 6 };
// A square loop of `side` metres that starts in the direction `turn`.
const loop = (side: number, turn: number) => {
  const a = offsetPoint(START, turn, side);
  const b = offsetPoint(a, turn + 90, side);
  return [START, a, b, offsetPoint(b, turn + 180, side), START];
};
const chosen: MapRoute = { style: 'adventure', points: loop(1500, 0), km: 6, ascentM: 120 };
const other: MapRoute = { style: 'simple', points: loop(1700, 180), km: 6.8, ascentM: 80 };

describe('a route over a hill on the map', () => {
  const p = [{ lat: 54, lon: 4 }, { lat: 54.01, lon: 4 }];
  const over: MapRoute = { style: 'simple', points: p, hill: { top: p[1], sides: [] } };
  const round: MapRoute = { style: 'adventure', points: p };
  it('stays alone when it is the choice, and is the other loop beside a round one', () => {
    expect(shownRoutes([round, over], 'simple')).toEqual([over]);
    expect(shownRoutes([round, over], 'adventure')).toHaveLength(2);
  });
});

describe('the label of another loop', () => {
  it('says only what differs, with a real minus sign', () => {
    expect(differenceLines(chosen, other)).toEqual(['+0,8 km', '\u221240 m klimmen']);
    expect(differenceLines(other, chosen)).toEqual(['\u22120,8 km', '+40 m klimmen']);
    expect(differenceLines(chosen, { km: 6, ascentM: 200 })).toEqual(['+80 m klimmen']);
    expect(differenceLines(chosen, { km: 6, ascentM: 120 })).toEqual(['Even lang']);
  });
  it('a run on time differs in minutes, and a second more or less is as long', () => {
    expect(differenceLines({ ...chosen, minutes: 40 }, { ...other, minutes: 43 })).toEqual(['+3 min', '\u221240 m klimmen']);
    expect(differenceLines({ km: 6, minutes: 40 }, { km: 6.1, minutes: 40 })).toEqual(['Even lang']);
  });
  it('says nothing about climb that is not known', () => {
    expect(differenceLines(chosen, { km: 7 })).toEqual(['+1 km']);
  });
  it('stands on the other loop, away from the chosen one', () => {
    const [label, ...rest] = routeLabels([chosen, other], 'adventure');
    expect(rest).toEqual([]);
    expect(label.style).toBe('simple');
    // South of the start, where the chosen loop does not come.
    expect(label.at.lat).toBeLessThan(START.lat - 0.01);
    expect(other.points).toContainEqual(label.at);
  });
  it('is not there for the same line, without a choice or without a line', () => {
    expect(routeLabels([chosen, { ...other, points: chosen.points }], 'adventure')).toEqual([]);
    expect(routeLabels([chosen, other], undefined)).toEqual([]);
    expect(routeLabels([chosen, { ...other, points: [START] }], 'adventure')).toEqual([]);
    expect(routeLabels([chosen], 'adventure')).toEqual([]);
  });
});

describe('the figures of a loop on the map', () => {
  const p = (over: object) => ({ style: 'simple', distanceM: 6_049, ascentM: 123, points: [{ lat: 50, lon: 6, ele: 10 }], ...over }) as RouteProposal;
  it('are rounded as the line below the map shows them', () => {
    expect(routeFigures(p({}))).toEqual({ km: 6, ascentM: 120 });
    // 5.95 and 6.04 read as "6 km" twice, so the label does not say 0,1.
    expect(differenceLines(routeFigures(p({ distanceM: 5_951 })), routeFigures(p({})))).toEqual(['Even lang']);
    for (const m of [6_049, 7_260]) expect(proposalFacts(p({ distanceM: m }))).toContain(`${String(routeFigures(p({ distanceM: m })).km).replace('.', ',')} km`);
  });
  it('have no climb without heights, and none to compare when both read nearly flat', () => {
    expect(routeFigures(p({ points: [{ lat: 50, lon: 6 }] }))).toEqual({ km: 6 });
    expect(differenceLines(routeFigures(p({ ascentM: 5 })), routeFigures(p({ ascentM: 30 })))).toEqual(['Even lang']);
    expect(routeFigures(p({ ascentM: 30, targetAscentM: 100 })).ascentM).toBe(30);
  });
});

describe('the place of a label on the screen', () => {
  const box = { w: 300, h: 200 };
  const label = { w: 100, h: 44 };
  it('is outside the loop, on the side of its point', () => {
    expect(labelSpot({ at: { x: 150, y: 120 }, middle: { x: 150, y: 80 }, box, label })).toEqual({ x: 100, y: 120 });
    expect(labelSpot({ at: { x: 160, y: 80 }, middle: { x: 100, y: 80 }, box, label })).toEqual({ x: 160, y: 58 });
    expect(labelSpot({ at: { x: 150, y: 80 }, middle: { x: 150, y: 80 }, box, label })).toEqual({ x: 100, y: 36 });
  });
  it('stays inside the map', () => {
    expect(labelSpot({ at: { x: 295, y: 195 }, middle: { x: 100, y: 100 }, box, label })).toEqual({ x: 196, y: 152 });
  });
  const hits = (a: { x: number; y: number }, z: { x: number; y: number; w: number; h: number }) => a.x < z.x + z.w && a.x + label.w > z.x && a.y < z.y + z.h && a.y + label.h > z.y;
  it('turns away from the buttons, the attribution and another label', () => {
    const zones = {
      attribution: { x: 180, y: 156, w: 120, h: 44 },
      column: { x: 248, y: 8, w: 44, h: 148 },
      photo: { x: 80, y: 8, w: 160, h: 44 },
      label: { x: 20, y: 60, w: 100, h: 44 },
    };
    const points = [{ x: 220, y: 150 }, { x: 260, y: 80 }, { x: 150, y: 60 }, { x: 60, y: 90 }];
    Object.values(zones).forEach((zone, i) => {
      const at = points[i];
      const middle = { x: 150, y: 100 };
      expect(hits(labelSpot({ at, middle, box, label }), zone)).toBe(true);
      const free = labelSpot({ at, middle, box, label, taken: [zone] });
      expect(hits(free, zone)).toBe(false);
      expect(free.x).toBeGreaterThanOrEqual(4);
      expect(free.x + label.w).toBeLessThanOrEqual(box.w - 4);
    });
  });
});

describe('the loops on the map', () => {
  it('are the chosen one and at most two others', () => {
    const many = [other, other, other, chosen].map((r) => ({ ...r }));
    expect(shownRoutes(many, 'adventure')).toHaveLength(3);
    expect(shownRoutes(many, 'adventure')).toContain(many[3]);
    expect(shownRoutes(many, undefined)).toHaveLength(4);
  });
});

describe('a label over a button of the map', () => {
  const button = { x: 200, y: 0, w: 100, h: 44 };
  it('is left out when it only says "Even lang"', () => {
    expect(dropsLabel({ lines: ['Even lang'] }, { x: 210, y: 10, w: 60, h: 24 }, [button])).toBe(true);
    expect(dropsLabel({ lines: ['Even lang'] }, { x: 10, y: 100, w: 60, h: 24 }, [button])).toBe(false);
    expect(dropsLabel({ lines: ['2 km langer'] }, { x: 210, y: 10, w: 60, h: 24 }, [button])).toBe(false);
  });
});

describe('a label never covers the start or end ring', () => {
  const box = { w: 300, h: 200 };
  const label = { w: 100, h: 44 };
  const start = { x: 150, y: 130 };
  const overRing = (s: { x: number; y: number }) => s.x < start.x + 14 && s.x + label.w > start.x - 14 && s.y < start.y + 14 && s.y + label.h > start.y - 14;
  it('keeps its own point when that is clear', () => {
    expect(clearLabelSpot({ at: { x: 160, y: 40 }, along: [], middle: { x: 160, y: 90 }, box, label, ends: [start] })).toEqual(labelSpot({ at: { x: 160, y: 40 }, middle: { x: 160, y: 90 }, box, label }));
  });
  it('moves along the other loop away from the start when its point lies on the ring', () => {
    const spot = clearLabelSpot({ at: start, along: [start, { x: 40, y: 40 }], middle: { x: 150, y: 100 }, box, label, ends: [start] })!;
    expect(overRing(spot)).toBe(false);
  });
  it('is left out when there is no free spot', () => {
    const small = { w: 100, h: 44 };
    expect(clearLabelSpot({ at: { x: 54, y: 26 }, along: [{ x: 54, y: 26 }], middle: { x: 54, y: 26 }, box: { w: 108, h: 52 }, label: small, ends: [{ x: 54, y: 26 }] })).toBeUndefined();
  });
});
