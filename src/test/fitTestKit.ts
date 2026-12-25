// Writes a small .fit file for the tests. Every number in it is made up.

import { fitCrc } from '../integrations/activityFile/fitDecode';

type Size = 'u8' | 'i8' | 'u16' | 'i32' | 'u32';
const TYPES: Record<Size, { code: number; size: number }> = {
  u8: { code: 0x02, size: 1 }, i8: { code: 0x01, size: 1 }, u16: { code: 0x84, size: 2 }, i32: { code: 0x85, size: 4 }, u32: { code: 0x86, size: 4 },
};
/** Field number, type and raw value; a list becomes a field with several values. */
export type RawField = [num: number, type: Size, value: number | number[]];

/** A Saturday morning in June at 07:00 UTC, on the clock of the format. */
export const FIT_START = Date.UTC(2026, 5, 6, 7) / 1000 - 631_065_600;

export function fitMessage(num: number, fields: RawField[], options: { big?: boolean; ownFieldBytes?: number } = {}): number[] {
  const little = !options.big;
  const own = options.ownFieldBytes ?? 0;
  const write = (value: number, size: number) => {
    const out = Array.from({ length: size }, (_, i) => Math.floor((value < 0 ? value + 2 ** (size * 8) : value) / 2 ** (8 * i)) & 0xff);
    return little ? out : out.reverse();
  };
  const list = (v: number | number[]) => (Array.isArray(v) ? v : [v]);
  return [
    own ? 0x60 : 0x40, 0, little ? 0 : 1, ...write(num, 2), fields.length,
    ...fields.flatMap(([f, t, v]) => [f, TYPES[t].size * list(v).length, TYPES[t].code]),
    ...(own ? [1, 0, own, 0] : []),
    0, ...fields.flatMap(([, t, v]) => list(v).flatMap((n) => write(n, TYPES[t].size))), ...Array.from({ length: own }, () => 7),
  ];
}

export function fitFile(messages: number[][]): Uint8Array {
  const body = messages.flat();
  const size = [0, 8, 16, 24].map((s) => (body.length >>> s) & 0xff);
  const bytes = new Uint8Array([14, 0x20, 0, 0, ...size, 0x2e, 0x46, 0x49, 0x54, 0, 0, ...body]);
  const crc = fitCrc(bytes);
  return new Uint8Array([...bytes, crc & 0xff, crc >> 8]);
}

export interface TestRun {
  sport?: number;
  subSport?: number;
  /** Seconds, one point per second. */
  sec?: number;
  /** Metres per second. */
  speed?: number;
  startSec?: number;
  /** Difference of the local clock with UTC in hours. */
  zone?: number;
  sessionExtra?: RawField[];
}

/** A steady run with a heart rate, a cadence per foot and a place, in two laps. */
export function fitRun({ sport = 1, subSport = 0, sec = 1800, speed = 2.5, startSec = FIT_START, zone = 2, sessionExtra = [] }: TestRun = {}): Uint8Array {
  const semicircles = (deg: number) => Math.round(deg * (2 ** 31 / 180));
  const records = Array.from({ length: sec + 1 }, (_, i) => fitMessage(20, [
    [253, 'u32', startSec + i], [0, 'i32', semicircles(10 + i * 2e-5)], [1, 'i32', semicircles(20)], [2, 'u16', (100 + 500) * 5],
    [3, 'u8', 140], [4, 'u8', 84], [5, 'u32', Math.round(i * speed * 100)], [6, 'u16', Math.round(speed * 1000)],
  ]));
  const half = Math.floor(sec / 2);
  const lap = (from: number, length: number) => fitMessage(19, [
    [253, 'u32', startSec + from + length], [2, 'u32', startSec + from], [7, 'u32', length * 1000], [8, 'u32', length * 1000], [9, 'u32', Math.round(length * speed * 100)], [15, 'u8', 140], [23, 'u8', 0],
  ]);
  return fitFile([
    fitMessage(0, [[0, 'u8', 4]]),
    ...records,
    lap(0, half),
    lap(half, sec - half),
    fitMessage(18, [
      [253, 'u32', startSec + sec], [2, 'u32', startSec], [5, 'u8', sport], [6, 'u8', subSport], [7, 'u32', (sec + 60) * 1000], [8, 'u32', sec * 1000],
      [9, 'u32', Math.round(sec * speed * 100)], [16, 'u8', 140], [17, 'u8', 151], [18, 'u8', 84], [22, 'u16', 12], [23, 'u16', 11], ...sessionExtra,
    ]),
    fitMessage(34, [[253, 'u32', startSec + sec], [5, 'u32', startSec + sec + zone * 3600]]),
  ]);
}
