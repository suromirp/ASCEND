import type { Exercise } from '../../models/exercise';
import { shareSource } from '../../data/bodyweightShares';
import { formatDayMonthNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import type { LoadWeight } from './weightTrend';

/** Only an exercise where (a share of) your own weight is the resistance. */
export function carriesBodyweight(exercise: Exercise | undefined): exercise is Exercise & { bodyweightFraction: number } {
  return !!exercise && exercise.bodyweightFraction !== undefined && (exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight');
}

export interface BodyLoadView {
  // "70,2 kg · 50%", or without a weight "Gewicht invullen · 50%".
  chip: string;
  // The fields below are for the sheet behind the chip.
  weight?: string;
  weightLabel: string;
  share: string;
  shareLine: string;
  explain: string;
  source: string;
}

const pct = (f: number) => `${formatNumberNL(f * 100, 0)}%`;
const kg = (v: number) => `${formatNumberNL(v, 1)} kg`;

export function bodyLoadView(exercise: Exercise | undefined, load: LoadWeight | undefined, mode: 'trend' | 'latest' | undefined): BodyLoadView | undefined {
  if (!carriesBodyweight(exercise)) return undefined;
  const f = exercise.bodyweightFraction;
  const share = pct(f);
  const source = shareSource(exercise.id);
  if (!load) {
    return { chip: `Gewicht invullen · ${share}`, weightLabel: 'Nog geen gewicht', share, shareLine: share, explain: `Bij deze oefening telt ${share} van je gewicht mee als weerstand. Vul je gewicht in, dan rekent Forge je last uit.`, source };
  }
  const shareKg = f * load.kg;
  const asked = mode === 'latest' ? 'latest' : 'trend';
  const weightLabel = load.isTrend
    ? `Je trend, je laatste weging was ${kg(load.latest.kg)}`
    : asked === 'latest'
      ? `Je laatste weging, ${formatDayMonthNL(load.latest.date)}`
      : `Je laatste weging, ${formatDayMonthNL(load.latest.date)}, want er zijn te weinig wegingen voor een trend`;
  return {
    chip: `${kg(load.kg)} · ${share}`,
    weight: kg(load.kg),
    weightLabel,
    share,
    shareLine: `${share}, ${kg(shareKg)}`,
    explain: `Bij deze oefening telt ${share} van je gewicht mee als weerstand, dus ${kg(shareKg)}. Forge rekent je last en je extra gewicht daarmee uit.`,
    source,
  };
}
