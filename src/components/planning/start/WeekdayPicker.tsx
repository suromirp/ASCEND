import { addDays, mondayOfWeek, weekdayLongNL } from '../../../utils/dates';
import { haptics } from '../../../utils/haptics';

/** The seven days of the week to switch on and off, at the start and later in the settings. 1 is Monday. */
export function WeekdayPicker({ label, days, today, onChange }: { label: string; days: readonly number[]; today: string; onChange: (days: number[]) => void }) {
  const monday = mondayOfWeek(today);
  return (
    <div role="group" aria-label={label} className="grid grid-cols-7 gap-0.5">
      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
        const date = addDays(monday, day - 1);
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={weekdayLongNL(date)}
            onClick={() => {
              haptics.tap();
              onChange(on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b));
            }}
            className="flex min-h-[48px] min-w-[44px] items-center justify-center rounded-xl border text-sm font-medium"
            style={{
              borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)',
              background: on ? 'var(--color-action-muted)' : 'transparent',
              color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)',
            }}
          >
            {weekdayLongNL(date).slice(0, 2)}
          </button>
        );
      })}
    </div>
  );
}
