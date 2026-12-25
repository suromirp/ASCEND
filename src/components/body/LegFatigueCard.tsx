import { useMemo } from 'react';
import { legFactorsOf, ownFactorLine } from '../../engine/body/legIndexLearning';
import { nextTestOrRace } from '../../engine/running/testRaceUpcoming';
import { useAppData } from '../../state/AppDataContext';
import { fatigueBand, fatigueStatus, fatigueWord, FATIGUE_THRESHOLDS, legFatigueOn } from '../../engine/body/legFatigue';
import { addDays, formatWeekdayDayMonthNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { Card } from '../core/ui';
import { useLegFatigueInputs } from './useLegFatigueInputs';

// Without its own title and info button: those stand in the sky of the screen (pages/StandingDetail.tsx). The word is in
// plain ink; a warning is an amber dot in front of the line about your test or race, never a coloured word.

const SCALE = 20;
// Same limits as the word above the bar (fatigueWord). No gradient: between mint and amber it reads as brown.
const LEVEL_COLOR = ['var(--color-progress)', 'var(--color-sage)', 'var(--color-effort-4)'];
const ZONE_EDGES = [0, FATIGUE_THRESHOLDS.test.fresh, FATIGUE_THRESHOLDS.hard.fresh, SCALE];

export function LegFatigueCard() {
  const { plannedSessions, sessionLogs, templates, settings } = useAppData();
  // The word and the bar follow your own factor; the line about the test calculates like the planner, never below 1.
  const inputs = useLegFatigueInputs({ shown: true });
  const safeInputs = useLegFatigueInputs();
  const own = legFactorsOf(settings).shown;
  const today = inputs.today;
  const now = useMemo(() => legFatigueOn(today, inputs), [today, inputs]);
  // The index is the state of this morning: a training of today only counts from tomorrow. When today already loaded
  // the legs, the card says what that means for tomorrow.
  const tomorrow = useMemo(() => legFatigueOn(addDays(today, 1), inputs), [today, inputs]);
  const doneToday = tomorrow.contributions.filter((c) => c.date === today && c.logged);

  const upcoming = useMemo(() => nextTestOrRace(plannedSessions, sessionLogs, today, templates), [plannedSessions, sessionLogs, today, templates]);
  const next = upcoming?.session;
  const nextResult = useMemo(() => (next ? legFatigueOn(next.scheduledDate, safeInputs) : undefined), [next, safeInputs]);
  const purpose = upcoming?.kind ?? 'test';
  const nextStatus = nextResult ? fatigueStatus(nextResult, purpose) : undefined;
  const band = nextResult ? fatigueBand(nextResult.index, purpose) : undefined;

  const { word, level } = fatigueWord(now.index);
  const color = LEVEL_COLOR[level];
  const pct = (v: number) => `${Math.min(100, (v / SCALE) * 100)}%`;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-2xl leading-tight" style={{ color: 'var(--color-ink)' }}>{word}</span>
        <span className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>index {formatNumberNL(now.index, 1)}</span>
      </div>
      {own !== 1 && <p className="-mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ownFactorLine(own)}</p>}

      <div className="relative h-2" role="img" aria-label={`Beenvermoeidheid ${formatNumberNL(now.index, 1)}: ${word.toLowerCase()}`}>
        <div className="flex h-full gap-[2px] overflow-hidden rounded-full" aria-hidden>
          {LEVEL_COLOR.map((zone, i) => (
            <span key={i} style={{ flexGrow: ZONE_EDGES[i + 1]! - ZONE_EDGES[i]!, flexBasis: 0, background: zone }} />
          ))}
        </div>
        <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: pct(now.index), background: 'var(--color-ink)', borderColor: color, transition: 'left 400ms' }} aria-hidden />
      </div>
      <div className="flex justify-between text-xs" style={{ color: 'var(--color-ink-dim)' }} aria-hidden>
        <span>fris</span>
        <span>wat vermoeid</span>
        <span>vermoeid</span>
      </div>

      {now.contributions.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Werkt nog door</p>
          {now.contributions.slice(0, 3).map((c) => (
            <div key={c.id} className="flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate" style={{ color: 'var(--color-ink)' }}>{c.name} <span style={{ color: 'var(--color-ink-dim)' }}>· {formatWeekdayDayMonthNL(c.date)}</span></span>
              <span className="shrink-0 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{formatNumberNL(c.points, 1)} {c.points === 1 ? 'punt' : 'punten'}</span>
            </div>
          ))}
        </div>
      )}

      {doneToday.length > 0 && (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          {doneToday.map((c) => c.name).join(' en ')} van vandaag {doneToday.length === 1 ? 'telt' : 'tellen'} vanaf morgen mee. Morgen ongeveer <span className="tabular-nums" style={{ color: 'var(--color-ink)' }}>{formatNumberNL(tomorrow.index, 1)}</span>, {fatigueWord(tomorrow.index).word.toLowerCase()}.
        </p>
      )}

      {next && nextResult && nextStatus && (
        // A warning is shown in full, as a normal line.
        <p className="flex gap-2 text-xs leading-relaxed" style={{ color: 'var(--color-ink)' }} data-leg-test-line>
          {(nextStatus !== 'fris' || band?.nearLine) && <span aria-label="Let op" role="img" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
          <span>
            {purpose === 'race' ? 'Wedstrijd' : 'Testloop'} {formatWeekdayDayMonthNL(next.scheduledDate)}: <span className="tabular-nums">{formatNumberNL(nextResult.index, 1)}</span>
            {band && <span className="tabular-nums" style={{ color: 'var(--color-ink-dim)' }}> (ongeveer {formatNumberNL(band.low, 0)} tot {formatNumberNL(band.high, 0)})</span>}, {band?.nearLine ? 'op de grens' : nextStatus}
            {band?.nearLine && <span style={{ color: 'var(--color-ink-dim)' }}>. Voelen je benen bij het inlopen zwaarder dan normaal, dan een dag later.</span>}
            {nextStatus !== 'fris' && nextResult.contributions[0] && (
              <span style={{ color: 'var(--color-ink-dim)' }}> · grens {FATIGUE_THRESHOLDS[purpose].fresh}. Het zwaarst telt {nextResult.contributions[0].name} van {formatWeekdayDayMonthNL(nextResult.contributions[0].date)} ({formatNumberNL(nextResult.contributions[0].points, 1)}){nextResult.contributions[0].logged ? '.' : ': doe het korter, of na de ' + (purpose === 'race' ? 'wedstrijd' : 'test') + '.'}</span>
            )}
            {nextResult.painRecent && <span style={{ color: 'var(--color-ink-dim)' }}> Je meldde pijn, dus dit telt nooit vanzelf als fris.</span>}
          </span>
        </p>
      )}
    </Card>
  );
}
