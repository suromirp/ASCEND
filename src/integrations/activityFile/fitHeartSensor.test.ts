import { describe, expect, it } from 'vitest';
import { buildActivityDetail } from '../../engine/history/activityDetail';
import { strapThroughout } from '../../engine/body/thresholdEstimate';
import { FIT_START, fitFile, fitMessage, type RawField } from '../../test/fitTestKit';
import { readActivityFile, readHeartSensor } from './fileAdapter';

interface Device { type?: number; maker?: number; product?: number; source?: number; at?: number }
const WATCH: Device = { maker: 1, product: 3992, source: 5 };
const WRIST: Device = { type: 10, maker: 1, source: 5 };
const device = ({ type, maker, product, source, at = 0 }: Device) => fitMessage(23, ([
  [253, 'u32', FIT_START + at], [1, 'u8', type], [2, 'u16', maker], [4, 'u16', product], [25, 'u8', source],
] as [number, RawField[1], number | undefined][]).filter((f): f is [number, RawField[1], number] => f[2] !== undefined));

/** Half an hour at 140, with the balance of a strap or a pod when asked. */
function recording(devices: Device[], balance: boolean): Uint8Array {
  const sec = 1800;
  return fitFile([
    fitMessage(0, [[0, 'u8', 4]]),
    ...devices.map(device),
    ...Array.from({ length: sec + 1 }, (_, i) => fitMessage(20, [
      [253, 'u32', FIT_START + i], [3, 'u8', 140], [5, 'u32', i * 250], [6, 'u16', 2500], ...(balance ? [[84, 'u16', 5000] as RawField] : []),
    ])),
    fitMessage(18, [[253, 'u32', FIT_START + sec], [2, 'u32', FIT_START], [5, 'u8', 1], [7, 'u32', sec * 1000], [8, 'u32', sec * 1000], [9, 'u32', sec * 250]]),
  ]);
}

async function read(devices: Device[], balance = false) {
  const bytes = recording(devices, balance);
  const streams = (await readActivityFile(bytes)).streams!;
  expect(await readHeartSensor(bytes)).toBe(streams.heartSensor);
  const quality = buildActivityDetail(streams, { source: 'import' })!.quality;
  return { sensor: streams.heartSensor, seen: quality.chestStrapSeen === true, throughout: strapThroughout(streams) };
}

describe('strap or wrist, from the list of sensors', () => {
  it('a pod at the waist with the heart rate of the wrist is the wrist, although the balance is there', async () => {
    for (const type of [30, undefined]) {
      const pod: Device = { maker: 1, product: 2593, source: 1, type };
      expect(await read([WATCH, WRIST, pod], true)).toEqual({ sensor: 'wrist', seen: false, throughout: false });
    }
  });
  it('a strap without running dynamics counts, over ANT+ and over Bluetooth, next to the sensor of the wrist', async () => {
    for (const strap of [{ type: 120, source: 1, maker: 1, product: 3299 }, { type: 1, source: 3, maker: 1, product: 4606 }, { type: 120, source: 1, maker: 1, product: 23 }]) {
      expect(await read([WATCH, WRIST, strap])).toEqual({ sensor: 'strap', seen: true, throughout: true });
    }
  });
  it('an external sensor of an unknown make proves nothing: then the balance decides', async () => {
    const other: Device = { type: 120, source: 1, maker: 123, product: 9 };
    expect(await read([WATCH, WRIST, other])).toEqual({ sensor: undefined, seen: false, throughout: false });
    expect(await read([WATCH, WRIST, other], true)).toEqual({ sensor: undefined, seen: true, throughout: true });
  });
  it('nor does an external sensor without a type: it can be a strap', async () => {
    for (const other of [{ source: 3, maker: 123 }, { source: 1, maker: 123, product: 9 }]) {
      expect(await read([WATCH, WRIST, other])).toEqual({ sensor: undefined, seen: false, throughout: false });
      expect(await read([WATCH, WRIST, other], true)).toEqual({ sensor: undefined, seen: true, throughout: true });
    }
  });
  it('a strap that joined halfway says nothing about the run, and one in a list written at the end does', async () => {
    const strap: Device = { type: 120, source: 1, maker: 1, product: 4130 };
    expect((await read([WATCH, WRIST, { ...strap, at: 900 }])).sensor).toBeUndefined();
    expect((await read([{ ...WATCH, at: 1800 }, { ...WRIST, at: 1800 }, { ...strap, at: 1800 }])).sensor).toBe('strap');
  });
  it('without a list, or with another kind of file, there is no answer', async () => {
    expect((await read([])).sensor).toBeUndefined();
    expect((await read([WATCH])).sensor).toBeUndefined();
    expect(await readHeartSensor(new TextEncoder().encode('<gpx></gpx>'))).toBeUndefined();
  });
});
