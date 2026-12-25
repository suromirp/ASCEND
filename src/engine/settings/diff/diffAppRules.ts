// Quotes, sound, motion, sky, run insight and navigation.

import { choiceShort } from '../../../data/settingsChoices';
import { resolveMotion } from '../motionSettings';
import { defaultQuoteLanguage, resolveQuoteLanguage } from '../quoteSettings';
import { resolveNavigation, resumeLabel } from '../navigationSettings';
import { resolveSky } from '../skySettings';
import type { AdviceRule } from './diffTypes';
import { flag, overviewFlag, insightFlag, detailFlag, formFlag, insightTopic } from './diffBuilders';

export const APP_RULES: AdviceRule[] = [
  overviewFlag('citaten', 'completionMoment'),
  flag('geluid', 'introSoundEnabled', { resetTo: true }),
  {
    id: 'dagcitaat',
    differs: (s) => resolveQuoteLanguage(s) !== defaultQuoteLanguage(),
    value: (s) => choiceShort('dagcitaat', resolveQuoteLanguage(s)),
    reset: () => ({ quoteLanguage: undefined }),
  },
  {
    id: 'beweging',
    differs: (s) => resolveMotion(s) !== 'full',
    value: (s) => choiceShort('beweging', resolveMotion(s)),
    reset: () => ({ motion: undefined }),
  },
  {
    id: 'lucht',
    differs: (s) => resolveSky(s).sky !== 'auto',
    value: (s) => choiceShort('lucht', resolveSky(s).sky),
    reset: () => ({ sky: undefined }),
  },
  {
    id: 'lucht-vanaf',
    differs: (s) => resolveSky(s).nightFrom !== 'zon',
    value: (s) => choiceShort('luchtVanaf', resolveSky(s).nightFrom),
    reset: () => ({ skyNightFrom: undefined }),
  },
  insightFlag('loopinzicht', 'enabled'),
  insightTopic('loop-efficientie', 'efficiency'),
  insightTopic('loop-langedagen', 'longDays'),
  insightTopic('loop-berg', 'climbing'),
  insightTopic('loop-vorm', 'form'),
  detailFlag('run-detail', 'show'),
  detailFlag('run-detail-patronen', 'patterns'),
  detailFlag('run-detail-advies', 'advice'),
  formFlag('loopvorm-cadans', 'cadence'),
  formFlag('loopvorm-grondcontact', 'stanceTimeMs'),
  formFlag('loopvorm-staplengte', 'stepLengthM'),
  formFlag('loopvorm-oscillatie', 'oscillationMm'),
  formFlag('loopvorm-balans', 'stanceBalanceLeftPct'),
  insightFlag('loopweer', 'weather'),
  insightFlag('borstband', 'chestStrap'),
  {
    id: 'terugknop',
    differs: (s) => resolveNavigation(s).tabBack !== 'today',
    value: (s) => choiceShort('terugknop', resolveNavigation(s).tabBack),
    reset: () => ({ tabBack: undefined }),
  },
  {
    id: 'hervatten',
    differs: (s) => resolveNavigation(s).resumeMinutes !== resolveNavigation(undefined).resumeMinutes,
    value: (s) => resumeLabel(resolveNavigation(s).resumeMinutes),
    reset: () => ({ resumeMinutes: undefined }),
  },
];
