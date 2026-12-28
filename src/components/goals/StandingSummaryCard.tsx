import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { useEasyPace } from '../../state/useEasyPace';
import { useLegFatigueInputs } from '../body/useLegFatigueInputs';
import { withoutReturnWeeks } from '../../engine/history/durationLearning';
import { fatigueWord, legFatigueOn } from '../../engine/body/legFatigue';
import { LOAD_JUMP, loadVersusBefore, weeklyLoad } from '../../engine/goals/standing';
import { standingLines, type TomorrowEntry } from '../../engine/today/yourDay';
import { ChevronGlyph } from '../today/yourDay/glyphs';

/**
 * The block "Stand en morgen" under "Je dag". The value is never a coloured word; attention is only an amber dot
 * before the fixed word. `tomorrow` is absent when the large card already says that nothing is planned for tomorrow.
 */
export function StandingSummaryCard({ tomorrow, legsElsewhere, trainedSinceAnswer }: { tomorrow?: TomorrowEntry; legsElsewhere?: boolean; trainedSinceAnswer?: boolean }) {
  const navigate = useNavigate();
  const { sessionLogs, plannedSessions, templates, settings } = useAppData();
  const inputs = useLegFatigueInputs({ shown: true });
  const today = inputs.today;
  const easyPace = useEasyPace();
  const legs = useMemo(() => legFatigueOn(today, inputs), [today, inputs]);
  const load = useMemo(() => loadVersusBefore(weeklyLoad({ logs: sessionLogs, plannedSessions, templates, today, minutesOf: inputs.minutesOf, easyPace, usualLogs: withoutReturnWeeks(sessionLogs, settings.reentryWeeks) }, 4, 0)), [sessionLogs, plannedSessions, templates, today, inputs.minutesOf, easyPace, settings.reentryWeeks]);
  const { word, level } = fatigueWord(legs.index);
  const lines = standingLines({ legsWord: word, legsLevel: level, load, loadJump: LOAD_JUMP, tomorrow, legsElsewhere, trainedSinceAnswer });
  if (lines.length === 0) return null;

  return (
    <ul aria-label="Stand en morgen" className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {lines.map((line) => (
        <li key={line.key} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
          <button
            type="button"
            onClick={() => navigate(line.to, line.to === '/week' ? undefined : { state: { from: 'vandaag' } })}
            aria-label={`${line.label}: ${line.value}${line.warn ? ', let op' : ''}`}
            data-standing-line={line.key}
            className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left"
          >
            <span className="flex w-[76px] shrink-0 items-center gap-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
              {line.warn && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
              {line.label}
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{line.value}</span>
            <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
