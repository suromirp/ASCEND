import { describe, it, expect, beforeAll } from 'vitest';
import type { ActivityStreams, StoredSeries } from '../../models/activityStreams';
import { deflateStreams, inflateStreams, loadDeflateCodec, type DeflateCodec } from './streamDeflate';
import { PACK_SPECS, deserializeStreams, packStreams, serializeStreams } from './streamPack';

let codec: DeflateCodec;
beforeAll(async () => {
  codec = await loadDeflateCodec();
});

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const meta = { logId: 'l1', externalId: 'made_1', fetchedAt: '2026-11-01T09:00:00.000Z', wholeKm: 8, wholeMinutes: 50 };
const ARRAYS = { u8: Uint8Array, u16: Uint16Array, i16: Int16Array, u32: Uint32Array, f32: Float32Array };
const bytesOf = (data: ArrayBuffer | undefined) => (data ? [...new Uint8Array(data)] : undefined);

// A series of any raw bits, also the ones the packer never writes.
function rawSeries(n: number, word: (width: number) => number): ActivityStreams['series'] {
  const series: ActivityStreams['series'] = {};
  for (const spec of PACK_SPECS) {
    const width = ARRAYS[spec.type].BYTES_PER_ELEMENT;
    const words = width === 1 ? new Uint8Array(n) : width === 2 ? new Uint16Array(n) : new Uint32Array(n);
    for (let i = 0; i < n; i++) words[i] = word(width);
    series[spec.kind] = { type: spec.type, scale: spec.scale, missing: 0, data: words.buffer } as StoredSeries;
  }
  return series;
}

function expectSameBytes(stored: ActivityStreams) {
  const written = JSON.parse(JSON.stringify(deflateStreams(stored, codec)));
  const opened = inflateStreams(written, codec) as unknown as ActivityStreams;
  expect(Object.keys(opened.series).sort()).toEqual(Object.keys(stored.series).sort());
  for (const [kind, s] of Object.entries(stored.series)) {
    expect({ kind, bytes: bytesOf(opened.series[kind as keyof typeof opened.series]!.data) }).toEqual({ kind, bytes: bytesOf(s!.data) });
  }
  expect(bytesOf(opened.rrMs)).toEqual(bytesOf(stored.rrMs));
  return written as Record<string, unknown>;
}

describe('the series of a run deflated for a backup', () => {
  it('gives back every sample, with gaps, extremes and heartbeats', () => {
    const r = rng(5);
    const n = 1500;
    const time = Array.from({ length: n }, (_, i) => (i < 700 ? i : i + 240));
    const gap = <T,>(v: T) => (r() < 0.05 ? null : v);
    const stored = packStreams({
      timeSec: time,
      distanceM: time.map((t) => gap(Math.round(t * 2.87 * 100) / 100)),
      heartRate: time.map(() => gap(Math.round(r() * 254))),
      speedMs: time.map(() => gap(r() < 0.5 ? 0 : 65.534)),
      altitudeM: time.map((t) => gap(Math.round((-412.4 + 900 * Math.sin(t / 90)) * 5) / 5)),
      temperatureC: time.map(() => gap(Math.round((r() * 60 - 30) * 10) / 10)),
      verticalSpeedMs: time.map(() => gap(Math.round((r() * 65 - 32.5) * 1000) / 1000)),
      rrMs: Array.from({ length: 4000 }, () => 300 + Math.round(r() * 1500)),
    } as never, meta)!;
    const written = expectSameBytes(stored);
    expect(written.series).toMatchObject({ distance: { form: 'hundredths' }, altitude: { form: 'hundredths' } });
    // Read as the import does, it is the same row as through the older form.
    expect(deserializeStreams(inflateStreams(written, codec))).toEqual(deserializeStreams(JSON.parse(JSON.stringify(serializeStreams(stored)))));
  });

  it('gives back any bits, also of floats that are no hundredths', () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = rng(seed);
      const n = 1 + Math.floor(r() * 300);
      const stored: ActivityStreams = { ...meta, version: 1, sampleCount: n, series: rawSeries(n, (width) => Math.floor(r() * 2 ** (width * 8))) };
      const written = expectSameBytes(stored);
      expect(JSON.stringify(written.series)).not.toContain('hundredths');
    }
    for (const value of [1 / 3, 1e30, Number.POSITIVE_INFINITY, 21474836.48]) {
      const distance: StoredSeries = { type: 'f32', scale: 1, missing: Number.NaN, data: Float32Array.of(1.25, value, Number.NaN).buffer };
      const time: StoredSeries = { type: 'u32', scale: 1, missing: 0xffffffff, data: Uint32Array.of(0, 1, 2).buffer };
      expectSameBytes({ ...meta, version: 1, sampleCount: 3, series: { time, distance } });
    }
  });

  it('keeps minus zero, a height at sea level, beside gaps and real numbers', () => {
    const altitude: StoredSeries = { type: 'f32', scale: 1, missing: Number.NaN, data: Float32Array.of(-0, 0, Number.NaN, -0.2, -0).buffer };
    const time: StoredSeries = { type: 'u32', scale: 1, missing: 0xffffffff, data: Uint32Array.of(0, 1, 2, 3, 4).buffer };
    const written = expectSameBytes({ ...meta, version: 1, sampleCount: 5, series: { time, altitude } });
    expect(written.series).toMatchObject({ altitude: { form: 'hundredths' } });
  });

  it('leaves a run that does not open again to the older form', () => {
    const time: StoredSeries = { type: 'u32', scale: 1, missing: 0xffffffff, data: Uint32Array.of(0, 1, 2).buffer };
    const broken: DeflateCodec = { deflate: codec.deflate, inflate: (_bytes, size) => new Uint8Array(size) };
    expect(deflateStreams({ ...meta, version: 1, sampleCount: 3, series: { time } }, broken)).toBeUndefined();
  });

  it('is at most 40 percent of the older form on a run with calm series', () => {
    const r = rng(9);
    const time = Array.from({ length: 3000 }, (_, i) => i);
    const stored = packStreams({
      timeSec: time,
      distanceM: time.map((t) => Math.round(t * 2.9 * 100) / 100),
      heartRate: time.map((t) => 140 + Math.round(8 * Math.sin(t / 300) + r())),
      speedMs: time.map((t) => Math.round((2.9 + 0.2 * Math.sin(t / 60) + r() * 0.02) * 1000) / 1000),
    } as never, meta)!;
    expect(JSON.stringify(deflateStreams(stored, codec)).length).toBeLessThan(JSON.stringify(serializeStreams(stored)).length * 0.4);
  });

  it('refuses a run with one wrong character, a wrong length or a missing part', () => {
    const time = Array.from({ length: 400 }, (_, i) => i);
    const stored = packStreams({ timeSec: time, heartRate: time.map((t) => 120 + (t % 37)) } as never, meta)!;
    const good = JSON.parse(JSON.stringify(deflateStreams(stored, codec))) as Record<string, unknown> & { deflated: string };
    expect(inflateStreams(good, codec)).toBeDefined();
    const at = (i: number) => good.deflated.slice(0, i) + (good.deflated[i] === 'A' ? 'B' : 'A') + good.deflated.slice(i + 1);
    // The last characters can hold bits after the end of the data, which change nothing.
    for (let i = 0; i < good.deflated.length - 8; i += 7) expect(inflateStreams({ ...good, deflated: at(i) }, codec)).toBeUndefined();
    for (const bad of [
      { ...good, deflated: good.deflated.slice(0, 40) },
      { ...good, deflated: 'geen base64!' },
      { ...good, deflated: '' },
      { ...good, deflated: 5 },
      { ...good, check: 1 },
      { ...good, check: undefined },
      { ...good, sampleCount: 399 },
      { ...good, sampleCount: 401 },
      { ...good, sampleCount: 4e9 },
      { ...good, sampleCount: '400' },
      { ...good, beats: -1 },
      { ...good, beats: 12 },
      { ...good, series: {} },
      { ...good, series: { ...(good.series as object), onbekend: { type: 'u8', scale: 1 } } },
      { ...good, series: null },
      null,
      'x',
    ]) expect(inflateStreams(bad, codec)).toBeUndefined();
  });

  it('leaves a run of an unexpected shape to the older form', () => {
    const time: StoredSeries = { type: 'u32', scale: 1, missing: 0xffffffff, data: Uint32Array.of(0, 1, 2).buffer };
    const short: StoredSeries = { type: 'u8', scale: 1, missing: 255, data: Uint8Array.of(100, 101).buffer };
    expect(deflateStreams({ ...meta, version: 1, sampleCount: 3, series: { time, heartRate: short } }, codec)).toBeUndefined();
    expect(deflateStreams({ ...meta, version: 1, sampleCount: 3, series: { time, nieuw: time } as never }, codec)).toBeUndefined();
  });
});
