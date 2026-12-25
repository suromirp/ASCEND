import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import { anchorsAfterImport, backAnchor, typeAnchor } from './heartAnchors';
import { usableLt1, zoneBpm, type HeartRateSettings } from './heartRateZones';
import { applyLabTest, labTestIsNew, labTestNow, labTestProblem, labTestZones, labThreshold, removeFirstThreshold, thresholdCourse } from './labTest';

// Made-up numbers.
const DAY = '2026-12-10';
const TODAY = '2026-12-13';
interface S { heartRate?: HeartRateSettings; heartRateHistory?: AnchorEntry[] }
const lab = { day: DAY, lthr: 171, lt1Hr: 148, method: 'modifiedDmax' as const };
const withLab = (s: S): S => ({ ...s, ...applyLabTest(s, lab, TODAY)! });

describe('the zones with a first threshold', () => {
  it('without one every zone stays as it was', () => {
    expect(([1, 2, 3, 4] as const).map((z) => zoneBpm(z, { lthr: 170 }))).toEqual([[112, 138], [138, 151], [151, 163], [163, 172]]);
  });

  it('it is the top of zone 2 and the start of zone 3; the rest stays', () => {
    expect(([1, 2, 3, 4] as const).map((z) => zoneBpm(z, { lthr: 170, lt1Hr: 148 }))).toEqual([[112, 138], [138, 148], [148, 163], [163, 172]]);
    expect(zoneBpm(2, { lthr: 170, lt1Hr: 157 })).toEqual([138, 157]);
  });

  it('a low one moves the start of zone 2 along, so that zone 2 stays 8 beats wide', () => {
    const hr = { lthr: 170, lt1Hr: 140 };
    expect([zoneBpm(1, hr), zoneBpm(2, hr)]).toEqual([[112, 132], [132, 140]]);
  });

  it('for every threshold the zones follow each other and none is empty', () => {
    for (let lthr = 100; lthr <= 220; lthr++) {
      for (let lt1Hr = 80; lt1Hr <= 210; lt1Hr++) {
        const z = ([1, 2, 3, 4] as const).map((n) => zoneBpm(n, { lthr, lt1Hr })!);
        for (let i = 0; i < 4; i++) {
          expect(z[i][1], `${lthr} ${lt1Hr}`).toBeGreaterThan(z[i][0]);
          if (i > 0) expect(z[i][0], `${lthr} ${lt1Hr}`).toBe(z[i - 1][1]);
        }
      }
    }
  });

  it('one that does not fit, or that has no threshold beside it, does not count', () => {
    expect(usableLt1({ lthr: 170, lt1Hr: 165 })).toBeUndefined();
    expect(usableLt1({ lthr: 170, lt1Hr: 120 })).toBeUndefined();
    expect(zoneBpm(2, { maxHr: 190, lt1Hr: 150 })).toEqual(zoneBpm(2, { maxHr: 190 }));
    expect(zoneBpm(2, { lthr: 170, lt1Hr: 165 })).toEqual(zoneBpm(2, { lthr: 170 }));
  });
});

describe('a lab test', () => {
  it('sets both thresholds with day and method, and keeps what was there', () => {
    const s = withLab({ heartRate: { lthr: 176, maxHr: 195, restingHr: 50 } });
    expect(s.heartRate).toEqual({ lthr: 171, lt1Hr: 148, maxHr: 195, restingHr: 50 });
    expect(labThreshold(s)).toMatchObject({ value: 171, source: 'labtest', method: 'modifiedDmax', measuredOn: DAY, changedOn: TODAY });
    expect(labTestNow(s)).toEqual(lab);
    const back = backAnchor(s, 'lthr', TODAY)!;
    expect(back.heartRate.lthr).toBe(176);
    expect(labThreshold({ ...s, ...back })).toBeUndefined();
  });

  it('the same number as before becomes a lab value too', () => {
    const s = withLab({ heartRate: { lthr: 171 } });
    expect(labThreshold(s)?.value).toBe(171);
    const typed = { ...typeAnchor({}, 'lthr', 171, DAY)! };
    expect(labThreshold(withLab(typed))?.value).toBe(171);
  });

  it('typing another number yourself is your choice and ends the lab value; back brings it with its method', () => {
    const s = withLab({});
    const typed = { ...s, ...typeAnchor(s, 'lthr', 175, TODAY)! };
    expect(labThreshold(typed)).toBeUndefined();
    const back = { ...typed, ...backAnchor(typed, 'lthr', TODAY)! };
    expect(labThreshold(back)).toMatchObject({ value: 171, method: 'modifiedDmax' });
    expect(back.heartRateHistory!.at(-1)).toMatchObject({ back: true, method: 'modifiedDmax' });
  });

  it('only a first threshold goes with the threshold you have, and needs one', () => {
    const only = { day: DAY, lt1Hr: 150 };
    expect(labTestProblem({}, only, TODAY)).toMatch(/^Vul ook je tweede drempel in/);
    const s = { heartRate: { lthr: 172 } };
    const next = { ...s, ...applyLabTest(s, only, TODAY)! };
    expect(next.heartRate).toEqual({ lthr: 172, lt1Hr: 150 });
    expect(labThreshold(next)).toBeUndefined();
  });

  it('refuses nothing filled in, swapped numbers, numbers outside the limits and a day to come', () => {
    expect(labTestProblem({}, { day: DAY }, TODAY)).toBe('Vul minstens één drempel in.');
    expect(labTestProblem({}, { day: DAY, lthr: 148, lt1Hr: 171 }, TODAY)).toMatch(/omgewisseld/);
    expect(labTestProblem({}, { day: DAY, lthr: 1710 }, TODAY)).toMatch(/tussen 100 en 220/);
    expect(labTestProblem({ heartRate: { maxHr: 170 } }, { day: DAY, lthr: 175 }, TODAY)).toMatch(/maximum van 170/);
    expect(labTestProblem({}, { ...lab, day: '' }, TODAY)).toBe('Kies de dag van je test.');
    expect(labTestProblem({}, { ...lab, day: '2026-12-14' }, TODAY)).toMatch(/toekomst/);
    expect(applyLabTest({}, { ...lab, day: '' }, TODAY)).toBeUndefined();
  });

  it('shows the zones of now and after before anything is stored', () => {
    const s = { heartRate: { lthr: 176 } };
    expect(labTestZones(s, lab)[1]).toEqual({ zone: 2, from: [143, 157], to: [139, 148] });
    expect(labTestZones({}, lab)[1].from).toBeUndefined();
    expect(s.heartRate).toEqual({ lthr: 176 });
  });

  it('removing the first threshold gives the old top of zone 2 and keeps the lines', () => {
    const s = withLab({});
    const next = { ...s, ...removeFirstThreshold(s, TODAY)! };
    expect(zoneBpm(2, next.heartRate)).toEqual(zoneBpm(2, { lthr: 171 }));
    expect(next.heartRateHistory).toEqual(s.heartRateHistory);
    expect(labTestNow(next).lt1Hr).toBeUndefined();
    expect(removeFirstThreshold({}, TODAY)).toBeUndefined();
  });

  it('the course names every threshold with its origin, newest first', () => {
    const typed = typeAnchor({ heartRate: { lthr: 180 } }, 'lthr', 176, '2026-11-03')!;
    const lines = thresholdCourse(withLab({ ...typed, heartRateHistory: [...typed.heartRateHistory, { field: 'maxHr', value: 195, source: 'zelf', changedOn: '2026-11-04' }] }));
    expect(lines.map((l) => `${l.value} ${l.origin} ${l.day}`)).toEqual([
      '148 Labtest, eerste drempel gemeten op 10 december',
      '171 Labtest, modified Dmax gemeten op 10 december',
      '176 Zelf ingevuld 3 november',
      '180 Zelf ingevuld dag onbekend',
    ]);
  });

  it('the same number typed before and then from the lab: clearing the field and going back keeps the lab value', () => {
    const s = withLab(typeAnchor({}, 'lthr', 171, '2026-11-03')!);
    const empty = { ...s, ...typeAnchor(s, 'lthr', undefined, TODAY)! };
    expect(labThreshold({ ...empty, ...backAnchor(empty, 'lthr', TODAY)! })).toMatchObject({ value: 171, method: 'modifiedDmax' });
  });

  it('a back-up with a lab value brings it back as one, also when the device has that number from elsewhere', () => {
    const file = withLab({});
    const other = { ...file, ...typeAnchor(file, 'lthr', 165, TODAY)! };
    const typed = { ...other, ...typeAnchor(other, 'lthr', 171, TODAY)! };
    const tested = { ...other, heartRate: { ...other.heartRate, lthr: 171 }, zoneAnswers: [{ logId: 't', answer: 'accepted' as const, date: '2026-12-14', lthrFrom: 165, lthrTo: 171 }] };
    for (const device of [typed, tested]) {
      expect(labThreshold(device)).toBeUndefined();
      const restored = { ...device, heartRate: file.heartRate };
      const heartRateHistory = anchorsAfterImport(device, file, restored, '2026-12-15');
      expect(labThreshold({ ...restored, heartRateHistory })).toMatchObject({ value: 171, method: 'modifiedDmax', measuredOn: DAY });
    }
  });

  it('a back-up keeps its lab value when trimming turns a step back of the device into a plain line', () => {
    const file: S = { heartRate: { lthr: 168 }, heartRateHistory: [{ field: 'lthr', value: 168, source: 'labtest', method: 'fixed4', measuredOn: DAY, changedOn: '2026-12-15' }] };
    let device: S = typeAnchor({}, 'lthr', 165, '2026-12-13')!;
    device = { ...device, ...typeAnchor(device, 'lthr', 171, '2026-12-15')! };
    device = { ...device, ...backAnchor(device, 'lthr', '2026-12-16')! };
    const restored = { ...device, heartRate: file.heartRate };
    const heartRateHistory = anchorsAfterImport(device, file, restored, '2026-12-20');
    expect(labThreshold({ ...restored, heartRateHistory })).toMatchObject({ value: 168, method: 'fixed4', measuredOn: DAY });
  });

  it('a back-up brings the day of its own lab test back', () => {
    const at = (day: string): S => applyLabTest({}, { ...lab, day }, TODAY)!;
    const [file, device] = [at('2026-12-12'), at('2026-12-11')];
    const heartRateHistory = anchorsAfterImport(device, file, device, '2026-12-15');
    expect(labThreshold({ ...device, heartRateHistory })?.measuredOn).toBe('2026-12-12');
  });

  it('clearing a lab value and going back shows that measurement once in the course', () => {
    const s = withLab({});
    const empty = { ...s, ...typeAnchor(s, 'lthr', undefined, TODAY)! };
    const again = { ...empty, ...backAnchor(empty, 'lthr', TODAY)! };
    expect(again.heartRateHistory).toHaveLength(3);
    expect(thresholdCourse(again).map((l) => l.value)).toEqual([171, 148]);
  });

  it('Akkoord on what is already there adds nothing; another method or day does', () => {
    const s = withLab({});
    expect(labTestIsNew(s, lab)).toBe(false);
    expect(applyLabTest(s, lab, TODAY)).toBeUndefined();
    expect(labTestIsNew(s, { ...lab, method: 'fixed4' })).toBe(true);
    expect(applyLabTest(s, { ...lab, lt1Hr: 150 }, TODAY)!.heartRateHistory).toHaveLength(3);
  });

  it('a removed first threshold says so in the course', () => {
    const s = withLab({});
    expect(thresholdCourse({ ...s, ...removeFirstThreshold(s, TODAY)! })[0].origin).toBe('Labtest, eerste drempel, weggehaald');
  });
});
