// What the rows of run insight say.

import { formSwitchesLine, resolveRunInsight } from '../../running/runInsightSettings';
import type { RowSummary, SettingsFacts } from './summaryTypes';
import { isOutOfSight } from '../fixedSettings';
import { countOn } from './summaryFormat';

export function insightRow(rowId: string, f: SettingsFacts): RowSummary | undefined {
  const s = f.settings;

  switch (rowId) {
    case 'bundel-run-detail':
      return { sub: `Loopvorm: ${formSwitchesLine(resolveRunInsight(s.runInsight).detail.form)}` };
    case 'bundel-inzicht': {
      // A topic that is out of sight does not count in "x van y" (fixedSettings.ts).
      const { topics } = resolveRunInsight(s.runInsight);
      const shown = ([['loop-efficientie', topics.efficiency], ['loop-langedagen', topics.longDays], ['loop-berg', topics.climbing], ['loop-vorm', topics.form]] as const)
        .filter(([id]) => !isOutOfSight(id, s))
        .map(([, on]) => on);
      return shown.length > 0 ? { value: `${countOn(shown)} van ${shown.length} aan` } : {};
    }
    case 'run-detail-patronen':
      return { checked: resolveRunInsight(s.runInsight).detail.patterns };
    case 'run-detail-advies':
      return { checked: resolveRunInsight(s.runInsight).detail.advice };
    case 'loopvorm-cadans':
      return { checked: resolveRunInsight(s.runInsight).detail.form.cadence };
    case 'loopvorm-grondcontact':
      return { checked: resolveRunInsight(s.runInsight).detail.form.stanceTimeMs };
    case 'loopvorm-staplengte':
      return { checked: resolveRunInsight(s.runInsight).detail.form.stepLengthM };
    case 'loopvorm-oscillatie':
      return { checked: resolveRunInsight(s.runInsight).detail.form.oscillationMm };
    case 'loopvorm-balans':
      return { checked: resolveRunInsight(s.runInsight).detail.form.stanceBalanceLeftPct };
    case 'run-detail':
      return { checked: resolveRunInsight(s.runInsight).detail.show };
    case 'loopinzicht':
      return { checked: resolveRunInsight(s.runInsight).enabled };
    case 'loop-efficientie':
      return { checked: resolveRunInsight(s.runInsight).topics.efficiency };
    case 'loop-langedagen':
      return { checked: resolveRunInsight(s.runInsight).topics.longDays };
    case 'loop-berg':
      return { checked: resolveRunInsight(s.runInsight).topics.climbing };
    case 'loop-vorm':
      return { checked: resolveRunInsight(s.runInsight).topics.form };
    case 'loopweer':
      return { checked: resolveRunInsight(s.runInsight).weather };
    case 'borstband':
      return { checked: resolveRunInsight(s.runInsight).chestStrap };
    default:
      return undefined;
  }
}
