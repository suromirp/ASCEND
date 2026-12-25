// Makes the packed series of one run smaller for a backup, and gives back exactly the same bytes. Neighbouring samples
// are nearly equal, so every series is written as the difference with the sample before it, first all low bytes and
// then the higher ones, and the whole is deflated in one go. A checksum over the original bytes decides on reading:
// a run that does not come back exactly is refused, because deflate can turn one wrong character into other numbers.

import type { ActivityStreams, DeflatedActivityStreams, DeflatedSeries, StreamKindStored } from '../../models/activityStreams';
import { isRecord } from '../../utils/guards';
import { BYTES_PER_TYPE, PACK_SPECS, fromBase64, toBase64 } from './streamPack';

export interface DeflateCodec {
  deflate(bytes: Uint8Array): Uint8Array;
  /** At most `size` bytes: a longer outcome is cut off without an error, so only the checksum tells damage. */
  inflate(bytes: Uint8Array, size: number): Uint8Array;
}

// On differences a higher level is slower and gains almost nothing.
const DEFLATE_LEVEL = 1;

/** fflate loads here, on demand. The same code runs on every device, so a file reads back wherever it was made. */
export async function loadDeflateCodec(): Promise<DeflateCodec> {
  const { deflateSync, inflateSync } = await import('fflate');
  return {
    deflate: (bytes) => deflateSync(bytes, { level: DEFLATE_LEVEL }),
    inflate: (bytes, size) => inflateSync(bytes, { out: new Uint8Array(size) }),
  };
}

// More samples or beats than this is a damaged file, not a trek: 500,000 seconds is almost six days.
const MAX_SAMPLES = 500_000;
const RR_BYTES = 2;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function crc32(parts: readonly ArrayBuffer[]): number {
  let c = 0xffffffff;
  for (const part of parts) {
    const bytes = new Uint8Array(part);
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function wordsOf(data: ArrayBuffer, width: number): Uint8Array | Uint16Array | Uint32Array {
  return width === 1 ? new Uint8Array(data) : width === 2 ? new Uint16Array(data) : new Uint32Array(data);
}

// The difference with the word before it, with the sign in the lowest bit, so that a small step either way is a small
// number. Everything counts modulo the width, so any input comes back.
function writeDeltas(words: ArrayLike<number>, width: number, out: Uint8Array, at: number): void {
  const n = words.length;
  const shift = 32 - width * 8;
  let before = 0;
  for (let i = 0; i < n; i++) {
    const step = ((words[i] - before) << shift) >> shift;
    before = words[i];
    const folded = (step << 1) ^ (step >> 31);
    for (let b = 0; b < width; b++) out[at + b * n + i] = folded >>> (b * 8);
  }
}

function readDeltas(bytes: Uint8Array, at: number, n: number, width: number): ArrayBuffer {
  const data = new ArrayBuffer(n * width);
  const words = wordsOf(data, width);
  let before = 0;
  for (let i = 0; i < n; i++) {
    let folded = 0;
    for (let b = 0; b < width; b++) folded |= bytes[at + b * n + i] << (b * 8);
    // The typed array keeps the lowest bits, which is the count modulo the width.
    before += (folded >>> 1) ^ -(folded & 1);
    before |= 0;
    words[i] = before;
  }
  return data;
}

// Distance and height are floats of a number with at most two decimals, and the bits of two such floats differ wildly.
// As whole hundredths they step evenly. Used only when every sample comes back to the same bits; a gap and minus zero
// (a height at sea level) have no whole number and get one of their own.
const HUNDREDTHS_GAP = 0x80000000;
const HUNDREDTHS_MINUS_ZERO = 0x80000001;
const FLOAT_GAP_BITS = new Uint32Array(Float32Array.of(Number.NaN).buffer)[0];
const FLOAT_MINUS_ZERO_BITS = 0x80000000;

function toHundredths(data: ArrayBuffer): Uint32Array | undefined {
  const values = new Float32Array(data);
  const bits = new Uint32Array(data);
  const out = new Uint32Array(values.length);
  const check = new Float32Array(1);
  const checkBits = new Uint32Array(check.buffer);
  for (let i = 0; i < values.length; i++) {
    if (bits[i] === FLOAT_GAP_BITS) {
      out[i] = HUNDREDTHS_GAP;
      continue;
    }
    if (bits[i] === FLOAT_MINUS_ZERO_BITS) {
      out[i] = HUNDREDTHS_MINUS_ZERO;
      continue;
    }
    const whole = Math.round(values[i] * 100);
    if (!(Math.abs(whole) < 0x7fffffff)) return undefined;
    check[0] = whole / 100;
    if (checkBits[0] !== bits[i]) return undefined;
    out[i] = whole;
  }
  return out;
}

function fromHundredths(data: ArrayBuffer): ArrayBuffer {
  const whole = new Int32Array(data);
  const out = new Float32Array(whole.length);
  const outBits = new Uint32Array(out.buffer);
  for (let i = 0; i < whole.length; i++) {
    if (whole[i] === (HUNDREDTHS_GAP | 0)) outBits[i] = FLOAT_GAP_BITS;
    else if (whole[i] === (HUNDREDTHS_MINUS_ZERO | 0)) outBits[i] = FLOAT_MINUS_ZERO_BITS;
    else out[i] = whole[i] / 100;
  }
  return out.buffer;
}

/**
 * Undefined when the series have an unexpected shape or do not come back exactly; the caller then writes them as they
 * are. Every run is opened once here, because a fault would otherwise show only at the restore, when the original may
 * be gone.
 */
export function deflateStreams(stored: ActivityStreams, codec: DeflateCodec): DeflatedActivityStreams | undefined {
  const { series: storedSeries, rrMs, ...rest } = stored;
  const n = stored.sampleCount;
  const known = PACK_SPECS.filter((spec) => storedSeries[spec.kind]);
  if (known.length === 0 || known.length !== Object.keys(storedSeries).length || n > MAX_SAMPLES) return undefined;
  const beats = (rrMs?.byteLength ?? 0) / RR_BYTES;
  if (!Number.isInteger(beats) || beats > MAX_SAMPLES) return undefined;
  const size = known.reduce((sum, spec) => sum + n * BYTES_PER_TYPE[spec.type], 0) + beats * RR_BYTES;
  const bytes = new Uint8Array(size);
  const series: DeflatedActivityStreams['series'] = {};
  const originals: ArrayBuffer[] = [];
  let at = 0;
  for (const spec of known) {
    const s = storedSeries[spec.kind];
    const width = BYTES_PER_TYPE[spec.type];
    if (!s || s.type !== spec.type || s.data.byteLength !== n * width) return undefined;
    const hundredths = s.type === 'f32' ? toHundredths(s.data) : undefined;
    writeDeltas(hundredths ?? wordsOf(s.data, width), width, bytes, at);
    series[spec.kind] = { type: s.type, scale: s.scale, ...(hundredths ? { form: 'hundredths' as const } : {}) };
    originals.push(s.data);
    at += n * width;
  }
  if (rrMs && beats > 0) {
    writeDeltas(new Uint16Array(rrMs), RR_BYTES, bytes, at);
    originals.push(rrMs);
  }
  const out: DeflatedActivityStreams = { ...rest, series, ...(beats > 0 ? { beats } : {}), check: crc32(originals), deflated: toBase64(codec.deflate(bytes)) };
  return inflateStreams(out, codec) ? out : undefined;
}

/** Whether a row of the file holds the form of `deflateStreams`; a row in the older form has its data per series. */
export function isDeflated(raw: unknown): raw is Record<string, unknown> {
  return isRecord(raw) && 'deflated' in raw;
}

/**
 * The same row with the bytes per series, for `deserializeStreams`. Undefined when anything is damaged: the checksum
 * covers the whole run.
 */
export function inflateStreams(raw: unknown, codec: DeflateCodec): Record<string, unknown> | undefined {
  if (!isDeflated(raw) || typeof raw.deflated !== 'string' || !isRecord(raw.series)) return undefined;
  const { deflated, check, beats = 0, series: described, ...rest } = raw;
  const n = raw.sampleCount;
  const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_SAMPLES;
  if (!isCount(n) || n === 0 || !isCount(beats)) return undefined;
  const known = PACK_SPECS.filter((spec) => described[spec.kind] !== undefined);
  if (known.length === 0 || known.length !== Object.keys(described).length) return undefined;
  const size = known.reduce((sum, spec) => sum + n * BYTES_PER_TYPE[spec.type], 0) + beats * RR_BYTES;
  const packed = fromBase64(deflated as string);
  if (!packed) return undefined;
  let bytes: Uint8Array;
  try {
    bytes = codec.inflate(new Uint8Array(packed), size);
  } catch {
    // Some damaged input throws, the rest fails on the checksum. The caller counts the run as skipped.
    return undefined;
  }
  if (bytes.length !== size) return undefined;
  const series: Partial<Record<StreamKindStored, DeflatedSeries & { data: ArrayBuffer }>> = {};
  const originals: ArrayBuffer[] = [];
  let at = 0;
  for (const spec of known) {
    const s = described[spec.kind];
    if (!isRecord(s) || s.type !== spec.type) return undefined;
    const width = BYTES_PER_TYPE[spec.type];
    const words = readDeltas(bytes, at, n, width);
    const data = s.form === 'hundredths' ? fromHundredths(words) : words;
    series[spec.kind] = { type: spec.type, scale: s.scale as number, data };
    originals.push(data);
    at += n * width;
  }
  const rrMs = beats > 0 ? readDeltas(bytes, at, beats, RR_BYTES) : undefined;
  if (rrMs) originals.push(rrMs);
  if (crc32(originals) !== check) return undefined;
  return { ...rest, series, ...(rrMs ? { rrMs } : {}) };
}
