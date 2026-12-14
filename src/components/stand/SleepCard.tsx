import { Card } from '../ui';
import { sleepPatternSentence, SLEEP_PATTERN_RULES, type SleepPattern } from '../../engine/sleepPattern';
import { shortSleepLabel } from '../../engine/shortNight';
import { weekdayShortNL } from '../../utils/dates';

// Het scherm Slaap onder Je stand (I-433): één zin met de duur van de laatste twee weken en veertien stipjes, één per
// nacht. Alleen lezen: het verandert je planning niet. Amber is een nacht onder 6 uur (let op, zoals Benen), grijs een
// gemeten nacht, een holle stip een nacht zonder meting. Geen mint, geen score, geen fasen.

const DOT = 10;

function nightLabel(d: { date: string; minutes?: number }): string {
  const day = weekdayShortNL(d.date);
  return d.minutes === undefined ? `${day}: niet gemeten` : `${day}: ${shortSleepLabel(d.minutes)}`;
}

export function SleepCard({ pattern }: { pattern: SleepPattern }) {
  const rules = SLEEP_PATTERN_RULES;
  const shown = pattern.state !== 'none';
  return (
    <Card className="flex flex-col gap-3">
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{sleepPatternSentence(pattern)}</p>
      {shown && (
        <>
          <ul className="flex items-center justify-between gap-1" aria-label="De laatste twee weken, een stip per nacht">
            {pattern.days.map((d) => {
              const short = d.minutes !== undefined && d.minutes < rules.shortNightMinutes;
              return (
                <li key={d.date} aria-label={nightLabel(d)} title={nightLabel(d)} className="flex h-6 min-w-0 flex-1 items-center justify-center">
                  <span
                    aria-hidden
                    className="rounded-full border"
                    style={{
                      width: DOT,
                      height: DOT,
                      borderColor: short ? 'var(--color-warning)' : 'var(--color-ink-dim)',
                      background: short ? 'var(--color-warning)' : d.minutes === undefined ? 'transparent' : 'var(--color-ink-dim)',
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
            Een stip per nacht, de laatste rechts. Amber is onder 6 uur, een holle stip een nacht zonder meting.
          </p>
        </>
      )}
    </Card>
  );
}
