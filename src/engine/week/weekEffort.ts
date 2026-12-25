// How many minutes of a period were easy and how many hard, split as in `intensityMix`: easy is zone 2 or lower. Per
// training, in this order: measured heart rate zones (when counting by heart rate is on, there is a profile and the
// heart rate covers enough of the training), then your own effort (sRPE above EASY_RPE_TOP is hard), then what the plan
// says (`plannedEffortKind`). Strength counts only with an effort of your own and is otherwise `uncounted`. A rest day
// never counts.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { HeartRateSettings } from '../body/heartRateZones';
import { minutesByZone } from '../body/intensityMinutes';
import type { IntensityCounting } from '../settings/intensitySettings';
import { plannedEffortKind } from '../goals/standing';
import { EASY_RPE_TOP } from '../today/coach';
import { hoursMinutes } from '../../utils/hoursMinutes';

export interface EffortMinutes { easy: number; hard: number; uncounted: number }

export function effortMinutes(logs: SessionLog[], templateById: Map<string, SessionTemplate>, hr?: HeartRateSettings, counting: IntensityCounting = 'heartrate'): EffortMinutes {
  const out: EffortMinutes = { easy: 0, hard: 0, uncounted: 0 };
  for (const l of logs) {
    if (l.type === 'recovery') continue;
    const minutes = l.durationMinutes || 0;
    if (minutes <= 0) continue;
    const measured = l.type === 'strength' || counting === 'plan' ? undefined : minutesByZone(l, hr);
    if (measured) {
      out.easy += measured.easy;
      out.hard += measured.middle + measured.hard;
    } else if (l.rpe !== undefined) {
      out[l.rpe > EASY_RPE_TOP ? 'hard' : 'easy'] += minutes;
    } else if (l.type === 'strength') {
      out.uncounted += minutes;
    } else {
      out[plannedEffortKind(templateById.get(l.templateId)) === 'easy' ? 'easy' : 'hard'] += minutes;
    }
  }
  return { easy: Math.round(out.easy), hard: Math.round(out.hard), uncounted: Math.round(out.uncounted) };
}

const clock = (m: number): string => (m >= 60 ? `${hoursMinutes(m)} uur` : `${m} min`);

/** For example "1:20 uur rustig, 36 min hard", or nothing when there is nothing to say. */
export function effortLine(e: EffortMinutes): string | undefined {
  const parts = [e.easy > 0 ? `${clock(e.easy)} rustig` : '', e.hard > 0 ? `${clock(e.hard)} hard` : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : undefined;
}
