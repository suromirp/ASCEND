// ASCEND: een doeltijd zoals mensen hem typen naar minuten. Puur.
//
// Gangbaar: 49:30 (mm:ss), 1:45:00 (u:mm:ss), 49.30 en 1.45.00 (punt als dubbele punt, alleen met twee
// cijfers achter elke punt, dus nooit een decimaal), 1u45 of 1u45m, 49m30s, en een heel getal is een aantal
// minuten (105). Een komma of één cijfer achter de punt (49,5) is dubbelzinnig en krijgt een melding.

export interface RaceTimeParsed {
  minutes?: number;
  // Een korte melding bij het veld; leeg als de invoer goed is of leeg.
  problem?: string;
}

const HINT = 'Typ de tijd als 49:30 of 1:45:00.';
const MIN_MINUTES = 5;
const MAX_MINUTES = 24 * 60;

function checked(minutes: number): RaceTimeParsed {
  if (minutes < MIN_MINUTES) return { problem: `Dat is minder dan ${MIN_MINUTES} minuten. ${HINT}` };
  if (minutes > MAX_MINUTES) return { problem: `Dat is meer dan 24 uur. ${HINT}` };
  return { minutes };
}

function fromParts(h: number, m: number, s: number): RaceTimeParsed {
  if (m > 59 || s > 59) return { problem: HINT };
  return checked(h * 60 + m + s / 60);
}

export function parseRaceTime(raw: string): RaceTimeParsed {
  const text = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (text === '') return {};
  if (/^\d{1,4}$/.test(text)) return checked(Number(text));
  // 49:30 en 1:45:00, ook met punt (49.30, 1.45.00): elke groep na de eerste heeft twee cijfers.
  const sep = text.includes(':') ? ':' : text.includes('.') && !text.includes(',') ? '.' : undefined;
  if (sep) {
    const parts = text.split(sep);
    if (parts.every((p) => /^\d+$/.test(p)) && parts.slice(1).every((p) => p.length === 2) && parts[0].length <= 3) {
      const n = parts.map(Number);
      if (n.length === 2) return fromParts(0, n[0], n[1]);
      if (n.length === 3) return fromParts(n[0], n[1], n[2]);
    }
  }
  // 1u45, 1u45m, 1h45, 49m30s, 49min
  const hm = /^(\d{1,2})(?:u|h|uur)(\d{1,2})?(?:m|min)?$/.exec(text);
  if (hm) return fromParts(Number(hm[1]), Number(hm[2] ?? 0), 0);
  const ms = /^(\d{1,3})(?:m|min)(?:(\d{1,2})s?)?$/.exec(text);
  if (ms) return Number(ms[1]) > 59 ? checked(Number(ms[1]) + Number(ms[2] ?? 0) / 60) : fromParts(0, Number(ms[1]), Number(ms[2] ?? 0));
  return { problem: HINT };
}

// De tijd zoals het veld hem toont: 49:30, 1:45:00. Dezelfde klok als op de kaart (formatRaceTime).
export function raceTimeText(minutes: number | undefined): string {
  if (minutes === undefined || !(minutes > 0)) return '';
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
