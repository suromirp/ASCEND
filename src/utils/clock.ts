// The one notation for a time of day: "13:05", in the time zone of the device. An unreadable time gives an empty
// text, so the caller decides what to show.

const two = (n: number): string => String(n).padStart(2, '0');

export function formatClock(moment: Date | number | string): string {
  const d = moment instanceof Date ? moment : new Date(moment);
  if (Number.isNaN(d.getTime())) return '';
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

// "07:45" as minutes since midnight; undefined for anything else.
export function clockMinutes(raw: unknown): number | undefined {
  const m = typeof raw === 'string' ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(raw) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : undefined;
}

// The hours a time of day may be chosen in, both ends included: `{ fromHour: 0, toHour: 10 }` runs to 10:59.
export interface HourRange {
  fromHour: number;
  toHour: number;
}

export const ANY_HOUR: HourRange = { fromHour: 0, toHour: 23 };

export function cleanClock(raw: unknown, range: HourRange = ANY_HOUR): string | undefined {
  const minutes = clockMinutes(raw);
  return minutes !== undefined && minutes >= range.fromHour * 60 && minutes < (range.toHour + 1) * 60 ? (raw as string) : undefined;
}
