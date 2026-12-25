import type { ReactNode } from 'react';
import { haptics } from '../../../utils/haptics';
import { Icon } from '../icons';

export interface PictureOption<T extends string> {
  value: T;
  label: string;
  /** A second, smaller line: a number or two words. */
  sub?: string;
  /** The drawing, in the colours of a chosen or an open card. It says nothing the label does not. */
  picture: (on: boolean) => ReactNode;
}

// One choice out of three, as cards with a drawing. The chosen one has a check, so colour is not the only sign. `value`
// stays empty as long as nothing was chosen. For numbers and longer lists: ChoicePills.
export function PictureChoice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly PictureOption<T>[]; value: T | undefined; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => { haptics.tap(); onChange(o.value); }}
            className="relative flex min-w-0 flex-col items-center rounded-2xl border px-1 pb-2 pt-3 text-center transition-colors duration-150"
            style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-control-border)', background: on ? 'var(--chip-on)' : 'transparent', color: 'var(--color-ink)' }}
          >
            {on && <span className="absolute right-1.5 top-1.5" style={{ color: 'var(--color-action)' }}><Icon name="vinkje" size={16} /></span>}
            <span aria-hidden className="block w-full">{o.picture(on)}</span>
            <span data-choice className="mt-1.5 block max-w-full hyphens-auto break-words text-sm font-semibold leading-5">{o.label}</span>
            {o.sub && <span className="block max-w-full text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{` ${o.sub}`}</span>}
          </button>
        );
      })}
    </div>
  );
}
