// The old day of a missed training that now stands in another week: where it went, and a tap goes there.

import { caughtUpNoteFor, type MovedAway } from '../../engine/week/catchUp';
import type { SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { formatWeekdayDayMonthNL } from '../../utils/dates';
import { Icon } from '../core/icons';
import { SportDisc } from '../history/SportDisc';

export function MovedAwayRow({ moved: { from, to }, template, day, size, onOpen }: { moved: MovedAway; template: SessionTemplate; day: string; size: number; onOpen: (date: string) => void }) {
  return (
    <button
      type="button"
      data-moved-away={from.id}
      onClick={() => onOpen(to.scheduledDate)}
      aria-label={weekText.moved.open(template.name, formatWeekdayDayMonthNL(from.scheduledDate), formatWeekdayDayMonthNL(to.scheduledDate))}
      className="flex min-h-[52px] w-full items-center gap-3 border-t px-3 py-1.5 text-left transition-colors active:opacity-75 first:border-t-0"
      style={{ borderColor: 'var(--color-card-border)' }}
    >
      <span className="shrink-0 opacity-55"><SportDisc template={template} size={size} /></span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{template.name}</span>
        <span className="mt-0.5 block text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{day} · {caughtUpNoteFor(to, from)}</span>
      </span>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
    </button>
  );
}
