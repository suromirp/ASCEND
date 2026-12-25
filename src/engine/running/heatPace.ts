// Heat and dew point against the pace of a run (2026-10-31-data-opportunities-step-0.md). Marathons got slower when
// warmer and more humid, slower runners more (Ely et al. 2007, moderate evidence, averages over thousands),
// hence a band and the advice to run on heart rate. The limits are an own translation:
// warm is a felt 22 degrees or dew point 16, hot is 28 or 20. Outdoor runs only. Pure.

import type { SessionTemplate } from '../../models/training';
import type { SessionWeather } from '../weather/weather';
import { isTestOrRace } from '../planning/templateRoles';

const WARM_FEELS_C = 22;
const HOT_FEELS_C = 28;
const HUMID_DEW_C = 16;
const MUGGY_DEW_C = 20;

export interface HeatPace {
  level: 'warm' | 'heet';
  // Seconds per km slower, about (0 for repeats: no band).
  slowerFrom: number;
  slowerTo: number;
  text: string;
}

export function heatPace(
  w: Pick<SessionWeather, 'feelsC' | 'dewPointC' | 'bad'>,
  run: 'steady' | 'reps' = 'steady',
): HeatPace | undefined {
  const feels = Math.round(w.feelsC);
  const dew = w.dewPointC === undefined ? undefined : Math.round(w.dewPointC);
  const humid = dew !== undefined && dew >= HUMID_DEW_C;
  const warm = feels >= WARM_FEELS_C || humid;
  if (!warm) return undefined;
  const hot = feels >= HOT_FEELS_C || (dew !== undefined && dew >= MUGGY_DEW_C);
  const onlyHumid = !hot && feels < WARM_FEELS_C;
  const [slowerFrom, slowerTo] = hot ? [20, 40] : onlyHumid ? [5, 10] : [10, 20];
  const what = humid ? (feels >= WARM_FEELS_C ? 'Warm en vochtig' : 'Vochtig') : 'Warm';
  const detail = humid ? `voelt als ${feels} graden, dauwpunt ${dew}` : `voelt als ${feels} graden`;
  const level = hot ? 'heet' : 'warm';
  if (run === 'reps') {
    return {
      level,
      slowerFrom: 0,
      slowerTo: 0,
      text: `${what} (${detail}). Herhalingen voelen zwaarder: neem wat meer rust ertussen en drink vooraf.`,
    };
  }
  return {
    level,
    slowerFrom,
    slowerTo,
    text: `${what} (${detail}). Loop op hartslag: je tempo ligt dan zo'n ${slowerFrom} tot ${slowerTo} seconden per km trager, en dat is goed.`,
  };
}

/** Repeats (intensity high) get no pace band and no heart rate advice: the heart rate lags in short repeats.
 * A test run or race is continuous, and so is a template without a profile. */
export function heatRunKind(template: Pick<SessionTemplate, 'id' | 'roles' | 'baseStressProfile'>): 'steady' | 'reps' {
  if (isTestOrRace(template)) return 'steady';
  return template.baseStressProfile?.intensity === 'high' ? 'reps' : 'steady';
}
