import type { ReactNode } from 'react';
import type { SessionLog } from '../../../models/training';
import { weekdayLongNL } from '../../../utils/dates';
import type { WeekPlan } from '../../../engine/week/dayPlan';
import type { EmptyDayKind } from '../../../engine/week/emptyDay';
import { weekText } from '../../../text/week';
import { Icon } from '../../core/icons';
import { Pictogram, type PictogramName } from '../../core/pictograms';
import { LightCard } from '../../core/ui';
import { sportColor, sportPictogram } from '../../history/sportKind';
import { lookOfLog } from '../../history/logbook/sportLook';

// Two trainings on one day are small below each other, in the order of the day view. The sport colours are the dark
// variants for a light surface: the strip is in a `LightCard`, and `.on-light` switches them.

const MAX_PER_DAY = 2;
const EMPTY: Record<EmptyDayKind, { icon: PictogramName; color: string }> = {
  rest: { icon: 'rust', color: 'var(--color-ink-dim)' },
  free: { icon: 'vrij', color: 'var(--color-status)' },
  ill: { icon: 'ziek', color: 'var(--color-status)' },
};

function DayGlyph({ icon, done, small }: { icon: PictogramName; done: boolean; small: boolean }) {
  const size = small ? 18 : 24;
  const badge = small ? 10 : 12;
  return (
    <span className="relative flex">
      <Pictogram name={icon} size={size} />
      {done && (
        <span
          className="absolute flex items-center justify-center rounded-full"
          style={{
            width: badge,
            height: badge,
            right: small ? -4 : -5,
            bottom: small ? -2 : -3,
            background: 'var(--color-action-fill)',
            color: 'var(--color-on-action)',
            boxShadow: '0 0 0 1px var(--color-action)',
          }}
        >
          <Icon name="vinkje" size={badge - 3} strokeWidth={3.4} />
        </span>
      )}
    </span>
  );
}

// A button over the whole column (at least 44 by 44 px), or just the day when there is nothing to open.
function DayTap({ tap, children }: { tap?: { hint: string; open: () => void }; children: ReactNode }) {
  if (!tap) return <div className="flex flex-col items-center gap-1.5">{children}</div>;
  return (
    <button
      type="button"
      onClick={tap.open}
      aria-label={tap.hint}
      data-sheet-from=""
      className="flex min-h-[44px] w-full min-w-[44px] flex-col items-center gap-1.5 rounded-xl active:opacity-70"
    >
      {children}
    </button>
  );
}

export function WeekStrip({
  plan,
  today,
  plain = false,
  loose = [],
  tap,
  emptyKind,
}: {
  // A done training is on the day it was done.
  plan: WeekPlan;
  today: string;
  // Dark, for a sheet: without the light card around it, and a past day that was not done is dim, without red and
  // without a cross.
  plain?: boolean;
  // Trainings without a plan, on a day without a planned training: they show as done as well.
  loose?: SessionLog[];
  // Per day what a tap opens, with the sentence for the screen reader. A day without an entry is not a button.
  tap?: ReadonlyMap<string, { hint: string; open: () => void }>;
  // What a day without a training is (`engine/week/emptyDay.ts`).
  emptyKind: (date: string) => EmptyDayKind;
}) {
  const Wrap = plain ? 'div' : LightCard;
  return (
    <Wrap>
      {/* Seven columns of 44 px do not fit inside the card at 360 px, so with taps the row uses part of its padding. */}
      <ol className={`grid grid-cols-7 ${tap ? 'gap-0' : 'gap-1'} ${tap && !plain ? '-mx-2.5' : ''}`} aria-label="Je week">
        {plan.days.map(({ date, strip, walk }) => {
          // A walk shows as itself on a day without a training.
          const training = strip.length === 0 && walk ? [walk] : strip;
          const empty = EMPTY[emptyKind(date)];
          const letter = weekdayLongNL(date).slice(0, 2);
          const isToday = date === today;
          const shown = training.slice(0, MAX_PER_DAY);
          const state = (done: boolean) => (done ? 'gedaan' : date < today ? 'niet gedaan' : 'gepland');
          // Done on another day than planned: the strip names the planned day, and Week names the day it was done.
          const what = training.length > 0
            ? training.map((t) => `${t.template.name}${t.plannedOn ? ` van ${t.plannedOn}` : ''}, ${state(t.done)}`).join(' en ')
            : weekText.empty[emptyKind(date)].toLowerCase();
          const label = weekdayLongNL(date);
          return (
            <li key={date} className="flex flex-col items-center" aria-label={`${label.charAt(0).toUpperCase()}${label.slice(1)}${isToday ? ' (vandaag)' : ''}: ${what}`}>
              <DayTap tap={tap?.get(date)}>
              <div aria-hidden="true" className="flex h-10 flex-col items-center justify-center gap-[3px]">
                {shown.length > 0 ? (
                  shown.map((t) => (
                    <span key={t.session.id} className="flex" style={{ color: sportColor(t.template), opacity: plain && date < today && !t.done ? 0.4 : undefined }}>
                      <DayGlyph icon={sportPictogram(t.template)} done={t.done} small={shown.length > 1} />
                    </span>
                  ))
                ) : plain && loose.some((l) => l.completedDate === date && l.type !== 'recovery') ? (
                  <span className="flex" style={{ color: lookOfLog(loose.find((l) => l.completedDate === date && l.type !== 'recovery')!).color }}>
                    <DayGlyph icon={lookOfLog(loose.find((l) => l.completedDate === date && l.type !== 'recovery')!).icon} done small={false} />
                  </span>
                ) : (
                  <span className="flex" style={{ color: empty.color }}><Pictogram name={empty.icon} size={24} /></span>
                )}
              </div>
              <span
                aria-hidden="true"
                className={`flex items-center justify-center text-xs tabular-nums ${isToday ? 'mx-pulse-once h-7 w-7 rounded-full font-bold' : 'h-7 w-7 font-medium'}`}
                style={isToday ? { background: 'var(--color-status)', color: 'var(--color-on-status)' } : { color: 'var(--color-ink-dim)' }}
              >
                {letter}
              </span>
              </DayTap>
            </li>
          );
        })}
      </ol>
    </Wrap>
  );
}
