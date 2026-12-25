import { coreText } from '../../../text/core';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../icons';

// One choice out of a few, as pills of 44 px that wrap. The chosen one has a check, so colour is not the only sign; the
// advised one says so, chosen or not. `value` stays empty as long as nothing was chosen.
export function ChoicePills<T extends string | number>({ label, options, value, onChange, disabled = false }: {
  label: string;
  options: readonly { value: T; label: string; advised?: boolean }[];
  // A list when more than one can be chosen at once.
  value: T | readonly T[] | undefined;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = Array.isArray(value) ? value.includes(o.value) : o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => { haptics.tap(); onChange(o.value); }}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-4 text-sm tabular-nums transition-colors duration-150 disabled:opacity-40 ${on ? 'font-semibold' : ''}`}
            style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)', background: on ? 'var(--chip-on)' : 'transparent', color: 'var(--color-ink)' }}
          >
            {on && <span style={{ color: 'var(--color-action)' }}><Icon name="vinkje" size={16} /></span>}
            {o.label}
            {o.advised && <span className="rounded-full border px-1.5 text-xs font-normal leading-[18px]" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink-dim)' }}>{coreText.advised}</span>}
          </button>
        );
      })}
    </div>
  );
}
