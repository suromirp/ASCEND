// An easy run and leg strength on consecutive days both count as heavy legs, yet give no warning when `legSpacingDays`
// is 0. This names the second training of such a pair, with a short text for the row and a sentence for the action
// sheet. It is information only and uses the same rule as the planning.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { findHeavyConflicts, isHardRun, isLegHeavyTemplate, legSpacingDays } from '../planning/scheduler';
import { isTestOrRace } from '../planning/templateRoles';

type AllowedPairKind = 'run-after-strength' | 'strength-after-run';

export interface AllowedPair {
  withId: string;
  kind: AllowedPairKind;
  rowNote: string;
  sheetText: string;
  source: string;
}

const MORNING = "Voel je 's ochtends spierpijn, sleep hem dan gewoon naar een dag later.";

const TEXT: Record<AllowedPairKind, Pick<AllowedPair, 'rowNote' | 'sheetText' | 'source'>> = {
  'run-after-strength': {
    rowNote: 'mag na beenkracht',
    sheetText: `Een rustige loop mag de dag na beenkracht. Hij vraagt vooral uithouding en je spieren krijgen er weinig extra schade bij. ${MORNING}`,
    source: 'Bron: Burt, Doma en Connor 2023. Onder 75% van je maximale zuurstofopname was het effect van beenkracht op de loopeconomie verwaarloosbaar (bewijs: matig).',
  },
  'strength-after-run': {
    rowNote: 'mag na rustige loop',
    sheetText: `Beenkracht mag de dag na een rustige loop. Zo'n loop is vooral volume en na een dag heb je je kracht weer terug. ${MORNING}`,
    source: 'Bron: Sporer en Wenger 2003. Na een duurtraining was de beenkracht na 24 uur weer op niveau (bewijs: zwak tot matig).',
  },
};

// An easy run is a run for which `legSpacingDays` gives 0 next to leg strength.
const isEasyRun = (t: SessionTemplate): boolean => t.type !== 'strength' && legSpacingDays(t, { ...t, type: 'strength' }) === 0 && !isHardRun(t) && !isTestOrRace(t);
const isLegStrength = (t: SessionTemplate): boolean => t.type === 'strength' && isLegHeavyTemplate(t);

/** The second training of each allowed pair by id, over all given sessions, also across the edge of a week. */
export function allowedPairs(
  sessions: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[] = [],
): Map<string, AllowedPair> {
  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const live = sessions.filter((s) => s.status !== 'skipped' && templateMap.has(s.templateId));
  const out = new Map<string, AllowedPair>();
  for (const second of live) {
    const tSecond = templateMap.get(second.templateId)!;
    const kind: AllowedPairKind | undefined = isEasyRun(tSecond) && isLegHeavyTemplate(tSecond)
      ? 'run-after-strength'
      : isLegStrength(tSecond) ? 'strength-after-run' : undefined;
    if (!kind) continue;
    const first = live.find((f) => {
      if (f.id === second.id || daysBetween(f.scheduledDate, second.scheduledDate) !== 1) return false;
      const tFirst = templateMap.get(f.templateId)!;
      const fits = kind === 'run-after-strength' ? isLegStrength(tFirst) : isEasyRun(tFirst) && isLegHeavyTemplate(tFirst);
      return fits && legSpacingDays(tFirst, tSecond) === 0;
    });
    if (!first) continue;
    // The same check as the planning: the second may not clash with the first.
    const clash = findHeavyConflicts(second.id, tSecond, second.scheduledDate, live, templateMap, logs);
    if (clash.some((c) => c.id === first.id)) continue;
    out.set(second.id, { withId: first.id, kind, ...TEXT[kind] });
  }
  return out;
}
