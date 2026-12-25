import { gzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { FIT_START, fitFile, fitMessage, fitRun } from '../../test/fitTestKit';
import { createActivityFileAdapter, readActivityFile } from './fileAdapter';
import { decodeFit } from './fitDecode';

const problem = (bytes: Uint8Array) => readActivityFile(bytes).then(() => 'read', (err: { kind: string }) => err.kind);

describe('a run out of a file', () => {
  it('gets the shape every source fills', async () => {
    const { activity } = await readActivityFile(fitRun());
    expect(activity).toMatchObject({
      externalId: 'file:2026-06-06T09:00:00', source: 'import', start: '2026-06-06T09:00:00', kind: 'run', treadmill: false,
      durationSec: 1800, elapsedSec: 1860, distanceM: 4500, elevationGainM: 12, elevationLossM: 11, avgHeartRate: 140, maxHeartRate: 151, avgCadence: 168,
    });
    expect(activity.streamsAvailable).toEqual(expect.arrayContaining(['time', 'distance', 'heartRate', 'speed', 'altitude', 'cadence', 'position']));
  });

  it('gives its series in the units of the app, with the start rounded', async () => {
    const { streams, laps } = await readActivityFile(fitRun());
    expect(streams!.timeSec).toHaveLength(1801);
    expect(streams!.distanceM!.at(-1)).toBe(4500);
    expect(streams!.altitudeM![0]).toBe(100);
    expect(streams!.cadence![0]).toBe(168);
    expect(streams!.start).toEqual({ lat: 10, lon: 20 });
    expect(streams!.position!.lat[0]).toBeCloseTo(10, 5);
    // Every lap says "active": without a rest that is no interval.
    expect(laps).toEqual([expect.objectContaining({ startSec: 0, endSec: 900 }), expect.objectContaining({ startSec: 900, endSec: 1800 })]);
    expect(laps.some((l) => l.kind)).toBe(false);
  });

  it('hands them out through the adapter, only for its own training', async () => {
    const file = await readActivityFile(fitRun());
    const adapter = createActivityFileAdapter(file);
    expect(await adapter.fetchActivityStreams!(file.activity)).toBe(file.streams);
    expect(await adapter.fetchActivityStreams!({ ...file.activity, externalId: 'intervals.icu:1' })).toBeUndefined();
    expect(await adapter.fetchExternalActivities!({ from: '2026-06-06', to: '2026-06-06' })).toHaveLength(1);
    expect(await adapter.fetchExternalActivities!({ from: '2026-06-07', to: '2026-06-08' })).toHaveLength(0);
  });

  it('takes the zone of the phone when the file says none', async () => {
    const { activity } = await readActivityFile(fitRun({ zone: 0 }));
    const d = new Date((FIT_START + 631_065_600) * 1000);
    expect(new Date(activity.start).getTime()).toBe(d.getTime());
  });

  it('reads effort and feel from the watch', async () => {
    const { activity } = await readActivityFile(fitRun({ sessionExtra: [[193, 'u8', 60], [192, 'u8', 75]] }));
    expect(activity).toMatchObject({ rpe: 6, feel: 'better' });
  });

  it.each([
    [1, 1, { kind: 'run', treadmill: true }],
    [4, 1, { kind: 'run', treadmill: true }],
    [11, 0, { kind: 'hike', treadmill: false, avgCadence: 84 }],
    [11, 1, { kind: 'hike', treadmill: true }],
    [17, 0, { kind: 'hike' }],
    [2, 6, { kind: 'ride', treadmill: true }],
    [10, 20, { kind: 'strength' }],
    [5, 17, { kind: 'other', countedSport: 'swimming' }],
    [64, 85, { kind: 'other', countedSport: 'padel' }],
    [4, 16, { kind: 'other', otherType: 'StairStepper' }],
    [0, 0, { kind: 'other', otherType: 'Workout' }],
  ])('sport %i with %i', async (sport, subSport, expected) => {
    expect((await readActivityFile(fitRun({ sport, subSport, sec: 60 }))).activity).toMatchObject(expected);
  });
});

describe('what a file can look like', () => {
  it('zip and gzip', async () => {
    expect((await readActivityFile(zipSync({ 'a/run.FIT': fitRun({ sec: 60 }), 'readme.txt': new Uint8Array(3) }))).activity.kind).toBe('run');
    expect((await readActivityFile(gzipSync(fitRun({ sec: 60 })))).activity.kind).toBe('run');
    expect(await problem(zipSync({ 'a.fit': fitRun({ sec: 60 }), 'b.fit': fitRun({ sec: 90 }) }))).toBe('many-files');
    expect(await problem(zipSync({ 'readme.txt': new Uint8Array(3) }))).toBe('other');
  });

  it('something else, cut off, or a wrong byte', async () => {
    const whole = fitRun({ sec: 60 });
    expect(await problem(new Uint8Array(0))).toBe('other');
    expect(await problem(new TextEncoder().encode('<gpx version="1.1"></gpx>'))).toBe('other');
    expect(await problem(whole.slice(0, whole.length - 40))).toBe('damaged');
    const wrong = whole.slice();
    wrong[200] ^= 0xff;
    expect(await problem(wrong)).toBe('damaged');
  });

  it('no summary, no training or two sports', async () => {
    const record = fitMessage(20, [[253, 'u32', FIT_START], [3, 'u8', 120]]);
    expect(await problem(fitFile([record]))).toBe('damaged');
    expect(await problem(fitFile([fitMessage(0, [[0, 'u8', 6]])]))).toBe('no-activity');
    const session = fitMessage(18, [[2, 'u32', FIT_START], [5, 'u8', 1], [8, 'u32', 60_000]]);
    expect(await problem(fitFile([session, session]))).toBe('many-sports');
    // The clock was never set, so there is no day to log on.
    expect(await problem(fitFile([fitMessage(18, [[2, 'u32', 5000], [5, 'u8', 1], [8, 'u32', 60_000]])]))).toBe('damaged');
  });

  it('big-endian, fields of the maker, no value and a time of five bits', () => {
    const bytes = fitFile([
      fitMessage(20, [[253, 'u32', FIT_START], [3, 'u8', 255], [5, 'u32', 1234]], { big: true, ownFieldBytes: 3 }),
      [...fitMessage(20, [[3, 'u8', 130]]).slice(0, -2), 0x80 | ((FIT_START + 3) & 0x1f), 130],
    ]);
    const [first, second] = decodeFit(bytes, new Set([20]));
    expect([...first.fields]).toEqual([[253, FIT_START], [5, 1234]]);
    expect([...second.fields]).toEqual([[3, 130], [253, FIT_START + 3]]);
  });

  it('heart rate and place in two messages of the same second', async () => {
    const at = (sec: number, field: [number, 'u8' | 'u32', number]) => fitMessage(20, [[253, 'u32', FIT_START + sec], field]);
    const { streams, activity } = await readActivityFile(fitFile([
      at(0, [3, 'u8', 120]), at(0, [5, 'u32', 0]), at(4, [3, 'u8', 130]), at(4, [5, 'u32', 1000]), at(2, [3, 'u8', 90]),
      fitMessage(18, [[2, 'u32', FIT_START], [5, 'u8', 1], [8, 'u32', 4000]]),
    ]));
    expect(streams).toMatchObject({ timeSec: [0, 4], heartRate: [120, 130], distanceM: [0, 10] });
    // Without totals in the summary they come from the series.
    expect(activity).toMatchObject({ avgHeartRate: 125, maxHeartRate: 130, distanceM: 10 });
  });
});

describe('a strange file', () => {
  it('one wrong time ahead does not push out the rest', async () => {
    const at = (sec: number) => fitMessage(20, [[253, 'u32', FIT_START + sec], [3, 'u8', 140], [5, 'u32', sec * 250]]);
    const session = fitMessage(18, [[253, 'u32', FIT_START + 600], [2, 'u32', FIT_START], [5, 'u8', 1], [7, 'u32', 600_000], [8, 'u32', 600_000], [9, 'u32', 150_000]]);
    for (const wrong of [90_000, 580]) {
      const records = Array.from({ length: 601 }, (_, i) => at(i === 100 ? wrong : i));
      expect((await readActivityFile(fitFile([...records, session]))).streams?.timeSec).toHaveLength(600);
    }
  });

  it('a few wrong times in a row, ahead or behind, cost only themselves', async () => {
    const at = (sec: number) => fitMessage(20, [[253, 'u32', FIT_START + sec], [3, 'u8', 140], [5, 'u32', sec * 250]]);
    const session = fitMessage(18, [[253, 'u32', FIT_START + 600], [2, 'u32', FIT_START], [5, 'u8', 1], [7, 'u32', 600_000], [8, 'u32', 600_000], [9, 'u32', 150_000]]);
    for (const wrong of [[580, 581], [580, 580, 585], [585, 580], [3, 4]]) {
      const records = Array.from({ length: 601 }, (_, i) => at(wrong[i - 100] ?? i));
      const time = (await readActivityFile(fitFile([...records, session]))).streams?.timeSec ?? [];
      const missing = Array.from({ length: 601 }, (_, i) => i).filter((i) => !time.includes(i));
      expect(missing).toEqual(wrong.map((_, i) => 100 + i));
    }
  });

  it('a file built to keep the phone busy is over quickly', () => {
    // A definition with 255 fields without content, and then twenty million messages of one byte that nobody asked for.
    const empty = Array.from({ length: 255 }, (_, i) => [i === 0 ? 253 : 1, 0, 0]).flat();
    const head = [0x40, 0, 0, 99, 0, 255, ...empty];
    const bytes = new Uint8Array(14 + head.length + 20_000_000 + 2);
    bytes.set([14, 0x20, 0, 0, ...[0, 8, 16, 24].map((s) => ((head.length + 20_000_000) >>> s) & 0xff), 0x2e, 0x46, 0x49, 0x54]);
    bytes.set(head, 14);
    const began = performance.now();
    expect(decodeFit(bytes, new Set([20]))).toEqual([]);
    // Well over ten seconds while every message walked through its fields, half a second now.
    expect(performance.now() - began).toBeLessThan(5000);
  });

  it('two files glued together are refused, and so is a point without content', async () => {
    const one = fitRun({ sec: 60 });
    expect(await problem(new Uint8Array([...one, ...one]))).toBe('many-files');
    expect(await problem(fitFile([[0x40, 0, 0, 20, 0, 0, 0, 0, 0]]))).toBe('damaged');
  });
});
