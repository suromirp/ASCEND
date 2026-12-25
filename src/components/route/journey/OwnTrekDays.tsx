// The days of a trek of your own: a calendar of when you walk, and an average day beside your best one. Only what the
// goal holds; the app knows no stages of this route and makes none up.

import { useNavigate } from 'react-router-dom';
import { ownDays, leadingBlanks, type OwnDayRow, type OwnTrek } from '../../../engine/route/trekStages';
import { coreText } from '../../../text/core';
import { trekDaysText } from '../../../text/trekDays';
import { formatDateNL, formatHoursMinutesNL } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';
import { DataTile } from '../../core/stage/tiles';
import { Card, Meter, PrimaryButton, SecondaryButton, StatusPill } from '../../core/ui';

const t = trekDaysText;
const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };

function TrekCalendar({ trek }: { trek: OwnTrek & { days: number } }) {
  const days = ownDays(trek.start, trek.days);
  const label = trek.start && trek.end ? t.calendar(t.days(trek.days), t.range(formatDateNL(trek.start), formatDateNL(trek.end))) : t.calendarUndated(t.days(trek.days));
  return (
    <div role="img" aria-label={label}>
      {trek.start && (
        <div className="grid grid-cols-7 pb-1 text-center text-xs font-medium" style={DIM}>
          {coreText.weekdaysInText.map((d) => <span key={d}>{d}</span>)}
        </div>
      )}
      <div className="grid grid-cols-7 gap-y-1.5">
        {Array.from({ length: leadingBlanks(trek.start) }, (_, i) => <span key={`blank-${i}`} />)}
        {days.map(({ day, date }, i) => {
          const column = (leadingBlanks(trek.start) + i) % 7;
          const [first, last] = [day === 1, day === trek.days];
          const now = trek.dayNow === day;
          return (
            <span
              key={day}
              className={`flex h-9 items-center justify-center text-sm tabular-nums ${first || column === 0 ? 'rounded-l-full' : ''} ${last || column === 6 ? 'rounded-r-full' : ''} ${first || last || now ? 'font-semibold' : ''}`}
              style={{ background: 'var(--color-track)', color: 'var(--color-ink)' }}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full" style={{ boxShadow: now ? 'inset 0 0 0 2px var(--color-status)' : first || last ? 'inset 0 0 0 1.5px var(--color-ink-dim)' : undefined }}>
                {date ? Number(date.slice(8)) : day}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

const AMOUNT: Record<OwnDayRow['key'], (n: number) => string> = {
  time: formatHoursMinutesNL,
  distance: (n) => `${formatNumberNL(n, 1)} km`,
  up: (n) => `${formatNumberNL(n, 0)} m`,
  down: (n) => `${formatNumberNL(n, 0)} m`,
};

function DayTile({ title, rows }: { title: string; rows: OwnDayRow[] }) {
  // Without a single walked day three empty bars say the same thing three times: one line does.
  const compare = rows.some((r) => r.best);
  const asked = rows.some((r) => r.best !== undefined);
  return (
    <DataTile title={title} caption={compare ? t.window : asked ? t.noBest : undefined}>
      <div className="flex flex-col gap-4">
        {rows.map((r) => (
          <div key={r.key} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm" style={DIM}>{t[r.key]}</span>
              <span className="text-xl font-semibold leading-none tabular-nums" style={INK}>{AMOUNT[r.key](r.need)}</span>
            </div>
            {compare && r.best !== undefined && (
              <>
                <Meter value={r.best / r.need} label={`${t[r.key]}, ${t.best(AMOUNT[r.key](r.best))}`} />
                <span className="text-xs tabular-nums" style={DIM}>{t.best(AMOUNT[r.key](r.best))}</span>
              </>
            )}
          </div>
        ))}
      </div>
    </DataTile>
  );
}

export function OwnTrekDays({ trek, onGr5, failed }: { trek: OwnTrek; onGr5: () => void; failed: boolean }) {
  const navigate = useNavigate();
  const { days, start, end, dayNow, missing } = trek;
  return (
    <>
      {days !== undefined && (
        <Card className="flex flex-col gap-4">
          <div>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold tabular-nums" style={INK}>{t.days(days)}</h2>
              {dayNow !== undefined && <StatusPill>{t.dayOf(dayNow, days)}</StatusPill>}
            </div>
            {start && end && <p className="mt-0.5 text-sm tabular-nums" style={DIM}>{days === 1 ? formatDateNL(start) : t.range(formatDateNL(start), formatDateNL(end))}</p>}
          </div>
          <TrekCalendar trek={{ ...trek, days }} />
        </Card>
      )}
      {trek.average.length > 0 && <DayTile title={t.averageDay} rows={trek.average} />}
      {trek.heavy.length > 0 && <DayTile title={t.heavyDay} rows={trek.heavy} />}
      {missing.length > 0 && (
        <Card className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-semibold" style={INK}>{t.missingTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed" style={DIM}>{t.missingLine}</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {missing.map((m) => <li key={m}><StatusPill tone="neutral">{t.missing[m]}</StatusPill></li>)}
          </ul>
          {/* One mint accent: with a day on screen the bars already have it. */}
          {trek.average.length > 0 ? <SecondaryButton onClick={() => navigate('/ascend')}>{t.toGoal}</SecondaryButton> : <PrimaryButton onClick={() => navigate('/ascend')}>{t.toGoal}</PrimaryButton>}
        </Card>
      )}
      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-semibold" style={INK}>{t.gr5Question}</h2>
          <p className="mt-1 text-sm leading-relaxed" style={DIM}>{t.gr5Line}</p>
        </div>
        <SecondaryButton onClick={onGr5}>{t.gr5Yes}</SecondaryButton>
        {failed && <p role="status" className="text-sm" style={{ color: 'var(--color-warning)' }}>{t.failed}</p>}
      </Card>
    </>
  );
}
