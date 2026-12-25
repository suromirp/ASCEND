// Reads a goal time the way people type it: 49:30, 1:45:00, 49.30 and 1.45.00, 1u45, 49m30s, and a whole number as
// minutes. A dot works as a colon only with two digits after each dot. A comma, or one digit after the dot (49,5),
// can mean two things and gets a message.

export interface RaceTimeParsed {
  minutes?: number;
  /** A short message at the field. Absent when the input is fine or empty. */
  problem?: string;
}

const HINT = 'Typ de tijd als 49:30 of 1:45:00.';
const MIN_MINUTES = 5;
const MAX_MINUTES = 24 * 60;

// A sensible range per distance, in minutes: wide enough for a fast and for an easy runner, and narrow enough to see
// that 1:45 for a half marathon is hours and minutes without the seconds.
const RANGES: { km: number; min: number; max: number }[] = [
  { km: 5, min: 12, max: 90 },
  { km: 10, min: 25, max: 120 },
  { km: 21.1, min: 55, max: 240 },
  { km: 42.2, min: 120, max: 420 },
];

function rangeFor(km: number | undefined) {
  return km === undefined ? undefined : RANGES.find((r) => Math.abs(r.km - km) < 0.5);
}

function checked(minutes: number, km?: number): RaceTimeParsed {
  const range = rangeFor(km);
  if (range && minutes >= MIN_MINUTES && minutes <= MAX_MINUTES && (minutes < range.min || minutes > range.max)) {
    return { problem: `Dat past niet bij ${String(range.km).replace('.', ',')} km. ${HINT}` };
  }
  if (minutes < MIN_MINUTES) return { problem: `Dat is minder dan ${MIN_MINUTES} minuten. ${HINT}` };
  if (minutes > MAX_MINUTES) return { problem: `Dat is meer dan 24 uur. ${HINT}` };
  return { minutes };
}

function fromParts(h: number, m: number, s: number, km?: number): RaceTimeParsed {
  if (m > 59 || s > 59) return { problem: HINT };
  return checked(h * 60 + m + s / 60, km);
}

/**
 * With the distance it knows a sensible range. When "1:45" falls outside it as minutes and seconds but 1:45:00 fits,
 * it asks instead of silently taking the time.
 */
export function parseRaceTime(raw: string, km?: number): RaceTimeParsed {
  const text = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (text === '') return {};
  if (/^\d{1,4}$/.test(text)) return checked(Number(text), km);
  const sep = text.includes(':') ? ':' : text.includes('.') && !text.includes(',') ? '.' : undefined;
  if (sep) {
    const parts = text.split(sep);
    if (parts.every((p) => /^\d+$/.test(p)) && parts.slice(1).every((p) => p.length === 2) && parts[0].length <= 3) {
      const n = parts.map(Number);
      if (n.length === 2) {
        const asked = fromParts(0, n[0], n[1], km);
        const range = rangeFor(km);
        if (range && asked.problem && n[0] >= 1 && n[0] < 10 && n[1] < 60) {
          const alt = n[0] * 60 + n[1];
          if (alt >= range.min && alt <= range.max) return { problem: `Bedoel je ${n[0]}:${parts[1]}:00?` };
        }
        return asked;
      }
      if (n.length === 3) return fromParts(n[0], n[1], n[2], km);
    }
  }
  // 1u45, 1u45m, 1h45, 49m30s, 49min
  const hm = /^(\d{1,2})(?:u|h|uur)(\d{1,2})?(?:m|min)?$/.exec(text);
  if (hm) return fromParts(Number(hm[1]), Number(hm[2] ?? 0), 0, km);
  const ms = /^(\d{1,3})(?:m|min)(?:(\d{1,2})s?)?$/.exec(text);
  if (ms) return Number(ms[1]) > 59 ? checked(Number(ms[1]) + Number(ms[2] ?? 0) / 60, km) : fromParts(0, Number(ms[1]), Number(ms[2] ?? 0), km);
  return { problem: HINT };
}

/**
 * What stands in the field while you type: a number keyboard has no colon, so digits get theirs from the right, 4930
 * becomes 49:30 and 14500 becomes 1:45:00. Anything with another sign stays as you typed it.
 */
export function typedRaceTime(raw: string): string {
  if (!/^[\d:]+$/.test(raw)) return raw;
  const digits = raw.replaceAll(':', '');
  return digits.length > 6 ? raw : digits.replace(/\B(?=(\d{2})+$)/g, ':');
}

/** The same clock as on the goal card (formatRaceTime). */
export function raceTimeText(minutes: number | undefined): string {
  if (minutes === undefined || !(minutes > 0)) return '';
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
