// The moon phase of a day, calculated so it works offline: the mean month (29.53 days) from a
// known new moon in January 2000. It can be half a day off, fine for "volle maan" and
// "nieuwe maan" within a day and a half. Only a line of text.

const SYNODIC_DAYS = 29.530588853;
const NEW_MOON_2000_MS = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;
// Full and new count a day and a half either side, well above the error.
const NEAR_DAYS = 1.5;

type MoonPhase = 'full' | 'new';

export interface MoonNote {
  phase: MoonPhase;
  text: string;
}

// Days since the last new moon at 18:00 UTC of that day; NaN for an invalid date, which callers
// handle.
export function moonAge(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const at = Date.UTC(y, m - 1, d, 18, 0);
  const days = (at - NEW_MOON_2000_MS) / DAY_MS;
  return ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
}

// Lit share of the moon: 0 at new, 1 at full.
export function moonIllumination(dateIso: string): number {
  return (1 - Math.cos((2 * Math.PI * moonAge(dateIso)) / SYNODIC_DAYS)) / 2;
}

// A line at full or new moon, otherwise nothing.
export function moonNote(dateIso: string): MoonNote | undefined {
  const age = moonAge(dateIso);
  if (!Number.isFinite(age)) return undefined;
  if (Math.abs(age - SYNODIC_DAYS / 2) <= NEAR_DAYS) return { phase: 'full', text: 'Volle maan, je ziet het pad meestal zonder lamp.' };
  if (age <= NEAR_DAYS || SYNODIC_DAYS - age <= NEAR_DAYS) return { phase: 'new', text: 'Nieuwe maan, het wordt echt donker; neem een goede lamp mee.' };
  return undefined;
}

// Only when you are out after sunset or sleep outside.
export function eveningMoonNote(dateIso: string, ctx: { endsAfterSunset: boolean; overnight: boolean }): MoonNote | undefined {
  return ctx.endsAfterSunset || ctx.overnight ? moonNote(dateIso) : undefined;
}
