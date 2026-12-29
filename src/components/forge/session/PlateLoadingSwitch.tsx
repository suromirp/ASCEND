// The switch under the keys of the number pad: both sides of a machine carry the same, or the plates hang anywhere and
// only the total counts. It never touches the number; the drawing and the step follow the stored choice.

import { useState } from 'react';
import { gymWeightsText } from '../../../text/gymWeights';
import { haptics } from '../../../utils/haptics';

export interface PlateLoadingProps {
  exerciseId: string;
  oneTotal: boolean;
  /** Stores the choice; false when that failed or took too long. */
  onChange: (oneTotal: boolean) => Promise<boolean>;
}

const text = gymWeightsText.loading;

export function PlateLoadingSwitch({ oneTotal, onChange }: PlateLoadingProps) {
  const [failed, setFailed] = useState(false);
  const choose = (next: boolean) => {
    haptics.tap();
    setFailed(false);
    void onChange(next).then((saved) => setFailed(!saved));
  };
  return (
    <div className="px-3 pt-2">
      <div role="group" aria-label={text.label} className="grid grid-cols-2 rounded-xl" style={{ background: 'var(--color-surface)' }}>
        {[false, true].map((value) => {
          const on = value === oneTotal;
          return (
            <button
              key={String(value)}
              type="button"
              aria-pressed={on}
              // Keeps the focus outside the panel, like the keys.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(value)}
              className="flex h-11 p-0.5 font-sans text-sm"
              style={{ color: on ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}
            >
              <span className="flex flex-1 items-center justify-center rounded-[10px]" style={on ? { background: 'var(--color-card)', boxShadow: 'inset 0 0 0 1px var(--color-control-border)' } : undefined}>
                {value ? text.oneTotal : text.twoSides}
              </span>
            </button>
          );
        })}
      </div>
      {failed && <p role="alert" className="pt-1 text-center font-sans text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{text.failed}</p>}
    </div>
  );
}
