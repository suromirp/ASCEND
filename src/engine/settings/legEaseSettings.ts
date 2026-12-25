// Apart from engine/body/legDayEase.ts, so the settings do not load the whole calculation. 'voorstel' is the card with
// buttons, 'regel' only the line with the fact, and 'uit' nothing, also not the quiet line when you move a training. A
// missing or damaged value means the advice.
export type LegEaseMode = 'voorstel' | 'regel' | 'uit';
const LEG_EASE_MODES: LegEaseMode[] = ['voorstel', 'regel', 'uit'];
const DEFAULT_LEG_EASE: LegEaseMode = 'voorstel';

// 'standaard': at least 3 reps in reserve and one set less per exercise. 'alleen-gewicht': at least 3 reps in reserve,
// all sets stay. 'extra': at least 4 reps in reserve and one set less.
export type LegEaseHow = 'standaard' | 'alleen-gewicht' | 'extra';
const LEG_EASE_HOWS: LegEaseHow[] = ['standaard', 'alleen-gewicht', 'extra'];
const DEFAULT_LEG_EASE_HOW: LegEaseHow = 'standaard';

// Reads defensively: a backup can come from an older or damaged version.
export function resolveLegEase(raw: { legEase?: unknown } | undefined | null): LegEaseMode {
  return LEG_EASE_MODES.find((m) => m === raw?.legEase) ?? DEFAULT_LEG_EASE;
}

export function resolveLegEaseHow(raw: { legEaseHow?: unknown } | undefined | null): LegEaseHow {
  return LEG_EASE_HOWS.find((m) => m === raw?.legEaseHow) ?? DEFAULT_LEG_EASE_HOW;
}
