import { describe, expect, it } from 'vitest';
import type { RoutePoint, RouteProposal } from '../../models/route';
import { reverseProposal } from './routeAdjust';
import { bigRoadMeters, offsetPoint } from './routeGeometry';
import { ascentNotice, renotedProposal } from './planner/outcomeNotes';

// Made-up start point.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const at = (i: number, ele: number, extra: Partial<RoutePoint> = {}): RoutePoint => ({ ...offsetPoint(START, 90, i * 100), ele, ...extra });

// 90 m up then 10 m down: reversed there is much less climb.
const climbing = (): RouteProposal => {
  const eles = [0, 30, 60, 90, 90, 85, 80];
  const points = eles.map((ele, i) => at(i, ele));
  return { style: 'adventure', source: 'brouter', points, distanceM: 600, ascentM: 90, repeatedShare: 0 };
};

describe('a reversed loop recalculates its amber line', () => {
  const target = { distanceKm: 0.6, ascentM: 200 };

  it('the notice in one direction disappears or changes in the other, with the climbing of the reversed loop', () => {
    const p = climbing();
    const notice = ascentNotice(p, target);
    expect(notice).toBe('Deze route stijgt 90 m; de training vraagt 200 m.');
    const back = reverseProposal({ ...p, notice });
    // Without recounting the old line with the old number stays.
    expect(back.notice).toBe(notice);
    const renoted = renotedProposal(back, target);
    expect(renoted.ascentM).toBeLessThan(90);
    expect(renoted.notice).toBe(ascentNotice(renoted, target));
    expect(renoted.notice).not.toBe(notice);
    expect(renoted.notice).toContain(`Deze route stijgt ${Math.round(renoted.ascentM / 10) * 10} m`);
  });

  it('a notice that no longer applies disappears, and the reversed reversed loop gets the old line back', () => {
    const p = climbing();
    const back = reverseProposal(p);
    // A training asking 100 m: the loop meets it, reversed it does not.
    expect(renotedProposal({ ...p, notice: 'oude regel' }, { distanceKm: 0.6, ascentM: 100 }).notice).toBeUndefined();
    expect(renotedProposal(back, { distanceKm: 0.6, ascentM: 100 }).notice).toBeDefined();
    const again = renotedProposal(reverseProposal(renotedProposal(back, target)), target);
    expect(again.notice).toBe(ascentNotice(p, target));
  });

  it('keeps the number of the training with it', () => {
    expect(renotedProposal(reverseProposal(climbing()), target).targetAscentM).toBe(200);
  });
});

describe('the labels shift along when reversing', () => {
  it('the surface belongs to the stretch that ends at the point, so it shifts one point', () => {
    const surfaces = [undefined, 'paved', 'paved', 'unpaved', 'unpaved'] as const;
    const points = surfaces.map((surface, i) => at(i, 0, surface ? { surface } : {}));
    const back = reverseProposal({ style: 'adventure', source: 'brouter', points, distanceM: 400, ascentM: 0, repeatedShare: 0 });
    // The first paved stretch is now the last one back.
    expect(back.points.map((p) => p.surface)).toEqual([undefined, 'unpaved', 'unpaved', 'paved', 'paved']);
  });

  it('a big road counts the same number of metres before and after reversing', () => {
    const points = [0, 1, 2, 3, 4].map((i) => at(i, 0, i === 1 || i === 2 ? { bigRoad: true as const } : {}));
    const p: RouteProposal = { style: 'adventure', source: 'brouter', points, distanceM: 400, ascentM: 0, repeatedShare: 0, bigRoadM: bigRoadMeters(points) };
    const back = reverseProposal(p);
    expect(bigRoadMeters(back.points)).toBe(bigRoadMeters(points));
    expect(back.bigRoadM).toBe(p.bigRoadM);
    expect(back.points.filter((x) => x.bigRoad)).toHaveLength(2);
  });
});
