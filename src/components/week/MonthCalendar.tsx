import { useMemo } from 'react';
import { logDay, plannedByIdOf, withoutLog } from '../../engine/history/logDay';
import type { PlannedSession, SessionLog } from '../../models/training';
import { isoWeekday, monthBounds, parseISODate, todayISO, toISODate } from '../../utils/dates';
import { SPORT_LOOK, sportKeyOfLog, type SportKey } from '../history/logbook/sportLook';

// This calendar shows what you did and is no planner, so planned days get a quiet ring and never mint.

const WEEKDAY_LABELS = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

export function MonthCalendar({
  anchor,
  plannedSessions,
  sessionLogs,
  isRest = () => false,
  onPickDay,
  notedDates,
}: {
  anchor: string;
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  isRest?: (session: PlannedSession) => boolean;
  // Only days up to and including today can be tapped.
  onPickDay?: (date: string) => void;
  // The mark never shows the reason in the note.
  notedDates?: ReadonlySet<string>;
}) {
  const { start, end } = monthBounds(anchor);
  const today = todayISO();

  const plannedById = useMemo(() => plannedByIdOf(plannedSessions), [plannedSessions]);
  const sportsByDate = useMemo(() => {
    const map = new Map<string, SportKey[]>();
    for (const l of sessionLogs) {
      const day = logDay(l, plannedById);
      if (day < start || day > end || l.type === 'recovery') continue;
      const list = map.get(day) ?? [];
      list.push(sportKeyOfLog(l));
      map.set(day, list);
    }
    return map;
  }, [sessionLogs, plannedById, start, end]);

  const restDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of plannedSessions) {
      if (s.scheduledDate < start || s.scheduledDate > end || s.status === 'skipped') continue;
      if (isRest(s)) set.add(s.scheduledDate);
    }
    return set;
  }, [plannedSessions, start, end, isRest]);

  // A session with a log is done and no longer counts as planned.
  const plannedDates = useMemo(() => {
    const set = new Set<string>();
    for (const s of withoutLog(plannedSessions, sessionLogs)) {
      if (s.scheduledDate < today || s.scheduledDate < start || s.scheduledDate > end || s.status === 'skipped') continue;
      if (!isRest(s)) set.add(s.scheduledDate);
    }
    return set;
  }, [plannedSessions, sessionLogs, today, start, end, isRest]);

  const cells = useMemo(() => {
    const firstWeekday = isoWeekday(start);
    const daysInMonth = parseISODate(end).getDate();
    const monthStart = parseISODate(start);
    const list: (string | null)[] = Array.from({ length: firstWeekday - 1 }, () => null);
    for (let day = 1; day <= daysInMonth; day++) list.push(toISODate(new Date(monthStart.getFullYear(), monthStart.getMonth(), day)));
    return list;
  }, [start, end]);

  const hasDone = sportsByDate.size > 0;
  const hasPlanned = [...plannedDates].some((d) => !sportsByDate.has(d));

  // Each tap target is 44 by 44 px without overlap. The negative margin uses the padding of the card, so a column is at
  // least 44 px wide on a 360 px screen.
  return (
    <div className="-mx-2">
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium" style={{ color: 'var(--color-ink-dim)' }}>
        {WEEKDAY_LABELS.map((label) => <span key={label}>{label}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7">
        {cells.map((date, i) => {
          if (!date) return <div key={`blank-${i}`} className="h-11" />;
          const sports = sportsByDate.get(date);
          const done = !!sports && sports.length > 0;
          const dots = [...new Set(sports ?? [])].slice(0, 2);
          const planned = !done && plannedDates.has(date);
          const rest = !done && !planned && restDates.has(date);
          const isToday = date === today;
          const day = parseISODate(date).getDate();
          const label = sports ? `${day}: ${sports.map((k) => SPORT_LOOK[k].label.toLowerCase()).join(', ')}` : planned ? `${day}: gepland` : rest ? `${day}: rustdag` : `${day}`;
          const tappable = !!onPickDay && date <= today;
          const noted = notedDates?.has(date) === true;
          const circle = (
              <span
                className="relative flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold tabular-nums"
                style={{
                  color: done ? 'var(--color-ink)' : planned ? 'var(--color-ink)' : 'var(--color-ink-dim)',
                  boxShadow: planned ? 'inset 0 0 0 1.5px var(--color-track)' : undefined,
                  outline: isToday ? '2px solid var(--color-status)' : undefined,
                  outlineOffset: 2,
                }}
              >
                {day}
                {dots.length > 0 && (
                  <span className="absolute -bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5" aria-hidden>
                    {dots.map((k) => <span key={k} className="h-1.5 w-1.5 rounded-full" style={{ background: SPORT_LOOK[k].color }} />)}
                  </span>
                )}
                {noted && <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-ink-dim)' }} aria-hidden />}
              </span>
          );
          if (!tappable) {
            return (
              <div key={date} className="flex h-11 items-center justify-center" role="img" aria-label={isToday ? `${label}, vandaag` : label}>
                {circle}
              </div>
            );
          }
          return (
            <div key={date} className="flex h-11 items-center justify-center">
              <button
                type="button"
                onClick={() => onPickDay(date)}
                aria-label={`${isToday ? `${label}, vandaag` : label}. Dag bekijken.${noted ? ' Met een notitie.' : ''}`}
                data-sheet-from
                className="relative flex h-11 w-full items-center justify-center"
              >
                {circle}
              </button>
            </div>
          );
        })}
      </div>
      {(hasDone || hasPlanned) && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {hasDone && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: 'var(--color-ink-dim)' }} aria-hidden />Gedaan: een stip in de kleur van je sport</span>}
          {hasPlanned && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--color-track)' }} aria-hidden />Gepland: omcirkeld</span>}
        </div>
      )}
    </div>
  );
}
