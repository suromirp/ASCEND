// The container of a .fit file: a header, records that each point at a definition, and a checksum. This file knows
// the byte layout only; what a message means is in fitActivity.ts. Fields of a maker of its own (developer fields) are
// stepped over.

/** 'other': not a .fit file. 'damaged': it is one, but it ends too early or a byte is wrong. */
export class FitFormatError extends Error {
  readonly kind: 'other' | 'damaged';
  constructor(kind: 'other' | 'damaged') {
    super(kind);
    this.name = 'FitFormatError';
    this.kind = kind;
  }
}

/** Raw numbers per field number, without scale. A field without a value is absent; a gap inside a list is null. */
export interface FitMessage {
  num: number;
  fields: ReadonlyMap<number, number | (number | null)[]>;
}

const TIMESTAMP_FIELD = 253;
// Four days with a point and a list of heartbeats every second stay below this.
const MAX_MESSAGES = 700_000;
const MAX_FIELDS = 8_000_000;

interface BaseType {
  size: number;
  read: (v: DataView, at: number, little: boolean) => number;
  invalid: number;
}

// By the low five bits of the type byte. Text, bytes and 64-bit numbers are not needed and stay out.
const BASE_TYPES: Record<number, BaseType> = {
  0: { size: 1, read: (v, at) => v.getUint8(at), invalid: 0xff },
  1: { size: 1, read: (v, at) => v.getInt8(at), invalid: 0x7f },
  2: { size: 1, read: (v, at) => v.getUint8(at), invalid: 0xff },
  3: { size: 2, read: (v, at, le) => v.getInt16(at, le), invalid: 0x7fff },
  4: { size: 2, read: (v, at, le) => v.getUint16(at, le), invalid: 0xffff },
  5: { size: 4, read: (v, at, le) => v.getInt32(at, le), invalid: 0x7fffffff },
  6: { size: 4, read: (v, at, le) => v.getUint32(at, le), invalid: 0xffffffff },
  8: { size: 4, read: (v, at, le) => v.getFloat32(at, le), invalid: NaN },
  9: { size: 8, read: (v, at, le) => v.getFloat64(at, le), invalid: NaN },
  10: { size: 1, read: (v, at) => v.getUint8(at), invalid: 0 },
  11: { size: 2, read: (v, at, le) => v.getUint16(at, le), invalid: 0 },
  12: { size: 4, read: (v, at, le) => v.getUint32(at, le), invalid: 0 },
};

interface FieldDef {
  num: number;
  size: number;
  type: BaseType | undefined;
}

interface Definition {
  num: number;
  little: boolean;
  fields: FieldDef[];
  size: number;
  /** Where the time stands, so that a message nobody wants costs no walk through its fields. */
  time?: { at: number; def: FieldDef };
}

const CRC_TABLE = [0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400];

export function fitCrc(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc = ((crc >> 4) & 0x0fff) ^ CRC_TABLE[crc & 0xf] ^ CRC_TABLE[byte & 0xf];
    crc = ((crc >> 4) & 0x0fff) ^ CRC_TABLE[crc & 0xf] ^ CRC_TABLE[(byte >> 4) & 0xf];
  }
  return crc;
}

export function isFit(bytes: Uint8Array): boolean {
  return bytes.length >= 14 && bytes[0] >= 12 && String.fromCharCode(...bytes.subarray(8, 12)) === '.FIT';
}

function valueOf(view: DataView, at: number, def: FieldDef, little: boolean): number | (number | null)[] | undefined {
  const type = def.type;
  if (!type || def.size < type.size || def.size % type.size !== 0) return undefined;
  const one = (i: number): number | null => {
    const raw = type.read(view, at + i * type.size, little);
    return raw === type.invalid || !Number.isFinite(raw) ? null : raw;
  };
  const count = def.size / type.size;
  if (count === 1) return one(0) ?? undefined;
  const list = Array.from({ length: count }, (_, i) => one(i));
  return list.some((v) => v !== null) ? list : undefined;
}

/** Two whole files glued together: the format allows it, and only the first would be read. */
export function hasSecondFile(bytes: Uint8Array): boolean {
  const end = bytes[0] + new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) + 2;
  return isFit(bytes.subarray(end));
}

/** Only the messages in `wanted`, in the order of the file. Throws a FitFormatError. */
export function decodeFit(bytes: Uint8Array, wanted: ReadonlySet<number>): FitMessage[] {
  if (!isFit(bytes)) throw new FitFormatError('other');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = bytes[0];
  const end = start + view.getUint32(4, true);
  if (end + 2 > bytes.length) throw new FitFormatError('damaged');
  // Zero means that the maker did not fill it in.
  const crc = view.getUint16(end, true);
  if (crc !== 0 && crc !== fitCrc(bytes.subarray(0, end))) throw new FitFormatError('damaged');

  const definitions = new Map<number, Definition>();
  const out: FitMessage[] = [];
  let at = start;
  let read = 0;
  let lastTime: number | undefined;
  const need = (n: number) => {
    if (at + n > end) throw new FitFormatError('damaged');
  };

  while (at < end) {
    const header = bytes[at++];
    const compressed = (header & 0x80) !== 0;
    const local = compressed ? (header >> 5) & 0x3 : header & 0xf;

    if (!compressed && header & 0x40) {
      need(5);
      const little = bytes[at + 1] === 0;
      const num = view.getUint16(at + 2, little);
      const count = bytes[at + 4];
      at += 5;
      need(count * 3);
      const fields: FieldDef[] = [];
      let size = 0;
      let time: Definition['time'];
      for (let i = 0; i < count; i++, at += 3) {
        const field = { num: bytes[at], size: bytes[at + 1], type: BASE_TYPES[bytes[at + 2] & 0x1f] };
        fields.push(field);
        if (field.num === TIMESTAMP_FIELD) time = { at: size, def: field };
        size += bytes[at + 1];
      }
      if (header & 0x20) {
        need(1);
        const own = bytes[at++];
        need(own * 3);
        for (let i = 0; i < own; i++, at += 3) size += bytes[at + 1];
      }
      definitions.set(local, { num, little, fields, size, time });
      continue;
    }

    const def = definitions.get(local);
    if (!def) throw new FitFormatError('damaged');
    need(def.size);
    let time = def.time && valueOf(view, at + def.time.at, def.time.def, def.little);
    // A compressed header holds only the last five bits of the time.
    if (compressed && lastTime !== undefined) time = lastTime + (((header & 0x1f) - (lastTime & 0x1f)) & 0x1f);
    if (typeof time === 'number') lastTime = time;
    if (!wanted.has(def.num)) {
      at += def.size;
      continue;
    }
    read += def.fields.length;
    if (def.size === 0 || out.length >= MAX_MESSAGES || read > MAX_FIELDS) throw new FitFormatError('damaged');
    const fields = new Map<number, number | (number | null)[]>();
    let fieldAt = at;
    for (const field of def.fields) {
      const value = valueOf(view, fieldAt, field, def.little);
      if (value !== undefined) fields.set(field.num, value);
      fieldAt += field.size;
    }
    if (time !== undefined) fields.set(TIMESTAMP_FIELD, time);
    at += def.size;
    out.push({ num: def.num, fields });
  }
  return out;
}
