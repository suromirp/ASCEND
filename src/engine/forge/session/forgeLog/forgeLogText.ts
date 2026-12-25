import type { ForgeEvent, ForgeSetState } from '../../../../models/forgeLog';
import type { WorkoutExercise } from '../forgeWorkout/workoutRow';
import { kgLabel } from '../../../../utils/kg';

export const stateText = (s: ForgeSetState | undefined): string => {
  if (!s) return '';
  const kg = s.kg !== undefined ? kgLabel(s.kg, 2) : '';
  const reps = s.reps !== undefined ? `${s.reps}` : '';
  if (kg && reps) return `${kg} × ${reps}`;
  return kg || (reps ? `${reps} herh.` : '');
};

// Whether the adjustment went heavier. Derived from the weights, so that the stored shape stays the same. Assistance
// is stored negative, so less assistance is a higher number and counts as heavier too.
const wentUp = (ev: ForgeEvent): boolean => ev.from?.kg !== undefined && ev.to?.kg !== undefined && ev.to.kg > ev.from.kg;

const lowerFirst = (t: string) => (t ? t[0].toLowerCase() + t.slice(1) : t);
const noPeriod = (t: string) => t.replace(/\.\s*$/, '');

// A reason as part of a sentence, without a capital and a full stop.
export function reasonPart(ev: ForgeEvent): string {
  switch (ev.kind) {
    case 'bijgestuurd':
      return wentUp(ev) ? 'bijgestuurd met Zwaarder' : 'bijgestuurd met Lichter';
    case 'doorgevoerd': {
      const base = ev.via ? `doorgevoerd vanuit set ${ev.via}` : 'doorgevoerd uit je eigen wijziging';
      return ev.fact ? `${base}, ${lowerFirst(noPeriod(ev.fact))}` : base;
    }
    case 'eigen':
      return ev.fact ? `gewicht zelf aangepast, ${lowerFirst(noPeriod(ev.fact))}` : 'zelf aangepast';
    case 'meegerekend': {
      const from = ev.from?.kg;
      const to = ev.to?.kg;
      const cause = ev.via ? `set ${ev.via}` : 'je vorige set';
      if (from !== undefined && to !== undefined && to < from) return `lichter gezet omdat ${cause} zwaarder ging dan Forge vroeg`;
      if (from !== undefined && to !== undefined && to > from) return `zwaarder gezet omdat ${cause} beter ging dan Forge vroeg`;
      return `herhalingen aangepast aan ${cause}`;
    }
    case 'onder':
      return ev.fact ? lowerFirst(noPeriod(ev.fact)) : 'onder het bereik';
    case 'past-niet':
      return ev.fact ? lowerFirst(noPeriod(ev.fact)) : 'geen gewicht van dit toestel past';
    case 'spotter':
      return 'zonder spotter minstens 1 over';
    case 'toegevoegd':
      return 'zelf toegevoegd';
    case 'weggehaald':
      return 'zelf weggehaald';
  }
}

export function joinReasons(parts: string[]): string {
  const list = [...new Set(parts.filter(Boolean))];
  if (list.length === 0) return '';
  const text = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} en ${list[list.length - 1]}`;
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/** Before the first tick nothing has happened yet; after that everything went as planned. */
export function forgeLogEmptyText(workout: WorkoutExercise[] | undefined): string {
  const started = !workout || workout.some((ex) => ex.rows.some((r) => r.done));
  return started ? 'Geen wijzigingen, alles volgens schema.' : 'Nog niets veranderd.';
}
