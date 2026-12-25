// The table that both a CSV and a sheet of an xlsx are read into, so that the recognition of columns exists once. Kept
// small on purpose: it loads with the readers, while the zip library loads only for an xlsx.

import { pad } from '../../utils/pad';

export type Cell = string | number;

export interface SheetTable {
  /** The name of the worksheet; for a CSV the file name, or empty. */
  name: string;
  rows: Cell[][];
}

export function cellText(cell: Cell | undefined): string {
  if (cell === undefined) return '';
  return typeof cell === 'number' ? String(cell) : cell;
}

/** An xlsx is a zip, and a zip starts with "PK\x03\x04". */
export function isXlsx(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export type DateKind = 'date' | 'time' | 'datetime';

/** Dates between 1954 and 2119: a plain number in a column called "Date" is read as a serial when it falls in here. */
export const SERIAL_MIN = 20000;
export const SERIAL_MAX = 80000;

// Excel counts days from the start of 1900 (day 1), with the time of day as the fraction, and wrongly treats 1900 as a
// leap year; past that extra day the count therefore starts two days before 1900. The Mac system (date1904) counts from
// the start of 1904.
const DAY_MS = 86400000;

function clock(seconds: number, hourDigits = 1): string {
  return `${String(Math.floor(seconds / 3600)).padStart(hourDigits, '0')}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

/**
 * "2026-10-14" for a whole day, "2026-10-14T18:05:00" with a time of day. A format with only a time, or a serial below
 * 1, gives "18:05:00", and the hours keep counting past 24 for a duration ("26:30:00").
 */
export function excelSerialToText(serial: number, kind: DateKind = 'datetime', date1904 = false): string {
  const total = Math.round(serial * 86400);
  if (kind === 'time' || serial < 1) return clock(total);
  const days = Math.floor(total / 86400);
  const sod = total - days * 86400;
  const origin = date1904 ? Date.UTC(1904, 0, 1) : days >= 61 ? Date.UTC(1899, 11, 30) : Date.UTC(1899, 11, 31);
  const d = new Date(origin + days * DAY_MS);
  const date = `${String(d.getUTCFullYear()).padStart(4, '0')}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return sod === 0 ? date : `${date}T${clock(sod, 2)}`;
}
