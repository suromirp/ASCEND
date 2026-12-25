import { plural } from '../../../text/plural';
import { useState } from 'react';
import type { Stretch } from '../../../models/training';
import { StretchItems } from './StretchList';
import { DayRow } from '../../today/yourDay/DayRow';
import { TodaySheet } from '../../today/yourDay/TodaySheet';
import { Icon } from '../../core/icons';
import { PrimaryButton } from '../../core/ui';

/** Opens the stretches in a sheet; the round button ticks the routine without opening anything. */
export function DailyStretchCard({
  label,
  title,
  stretches,
  completed,
  onToggleComplete,
}: {
  // "Ochtend" or "Avond".
  label: string;
  title: string;
  stretches: Stretch[];
  completed: boolean;
  onToggleComplete: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <DayRow
        label={label}
        state={completed ? 'done' : 'todo'}
        onClick={() => setOpen(true)}
        chevron={false}
        action={
          <button
            onClick={onToggleComplete}
            aria-pressed={completed}
            aria-label={completed ? `${title} afgevinkt, tik om ongedaan te maken` : `${title} afvinken`}
            className="flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <span style={{ color: completed ? 'var(--color-progress)' : 'var(--color-control-border)' }}>
              <Icon key={completed ? 'on' : 'off'} name={completed ? 'gedaan' : 'gepland'} size={26} className={completed ? 'mx-check mx-check-draw' : 'mx-check'} />
            </span>
          </button>
        }
      >
        {title}, {stretches.length} {plural(stretches.length, 'oefening', 'oefeningen')}
      </DayRow>
      {open && (
        <TodaySheet eyebrow={label} title={title} onClose={() => setOpen(false)}>
          {(close) => (
            <>
              <StretchItems stretches={stretches} className="flex flex-col" />
              <div className="mt-5">
                <PrimaryButton onClick={() => { if (!completed) onToggleComplete(); close(); }}>{completed ? 'Klaar' : 'Gedaan'}</PrimaryButton>
              </div>
            </>
          )}
        </TodaySheet>
      )}
    </>
  );
}
