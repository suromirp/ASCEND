// Weight, heart rate and what you noted.

import { choiceShort } from '../../../data/settingsChoices';
import { resolveFigureSetting } from '../figureSettings';
import { resolveIntensityCounting } from '../intensitySettings';
import { EASY_JUDGE_ADVICE, resolveEasyJudge } from '../../running/easyRunVerdict';
import { resolveHrGapSec } from '../../history/hrTime';
import { heartIsAuto, type AutoField } from '../../body/heartMode';
import type { AdviceRule } from './diffTypes';
import { flag, choice } from './diffBuilders';

// Automatic, or set yourself: also "Alleen tonen" of an older back-up is set yourself.
const heartMode = (id: string, field: AutoField, reset: ReturnType<AdviceRule['reset']>): AdviceRule => ({
  id,
  differs: (s) => !heartIsAuto(s, field),
  value: (s) => choiceShort('eigenMaximum', heartIsAuto(s, field) ? 'auto' : 'off'),
  reset: () => reset,
});

export const BODY_RULES: AdviceRule[] = [
  flag('vetpercentage', 'showBodyFat'),
  flag('gewicht-kaart', 'weightCard'),
  choice('gewicht-eigen', 'weightForLoad', 'gewichtEigen'),
  choice('gewicht-periode', 'weightRange', 'gewichtPeriode'),
  flag('gewichtstrend', 'weightTrend'),
  {
    id: 'figuur',
    differs: (s) => resolveFigureSetting(s) !== 'auto',
    value: (s) => choiceShort('figuur', resolveFigureSetting(s)),
    reset: () => ({ figure: undefined }),
  },
  flag('wat-teken', 'influenceSign'),
  choice('wat-oorzaak', 'influenceCause', 'oorzaak'),
  flag('wat-overzicht', 'influenceOverview'),
  flag('wat-test', 'influenceTestMove'),
  flag('wat-namen', 'influenceNames'),
  {
    id: 'hartslag-gat',
    differs: (s) => resolveHrGapSec(s) !== 10,
    value: (s) => choiceShort('hartslagGat', resolveHrGapSec(s)),
    reset: () => ({ hrTimeMaxGapSec: undefined }),
  },
  {
    id: 'intensiteit',
    differs: (s) => resolveIntensityCounting(s) !== 'heartrate',
    value: (s) => choiceShort('intensiteit', resolveIntensityCounting(s)),
    reset: () => ({ intensityCounting: undefined }),
  },
  {
    id: 'oordeel-marge',
    differs: (s) => resolveEasyJudge(s).marginBpm !== EASY_JUDGE_ADVICE.marginBpm,
    value: (s) => choiceShort('oordeelMarge', resolveEasyJudge(s).marginBpm),
    reset: () => ({ easyJudgeMargin: undefined }),
  },
  heartMode('zones-na-test', 'lthr', { zonesAfterTest: undefined }),
  heartMode('hartslag-eigen-max', 'maxHr', { ownMaxHr: undefined }),
  heartMode('hartslag-bronnen', 'restingHr', { sourceAnchors: undefined }),
  flag('oordeel-zwaarte', 'easyJudgeFeel'),
  flag('oordeel-drift', 'easyJudgeDrift'),
];
