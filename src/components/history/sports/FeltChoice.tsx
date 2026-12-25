// The four words stand for an RPE of 3, 5, 7 and 9. Only the choice; the caller decides what happens with it.

import { FELT_LABEL, FELT_RPE, type FeltWord } from '../../../engine/planning/sessionLoad';
import { Chip, Eyebrow } from '../../core/ui';
import '../../settings/settings.css';

const WORDS = Object.keys(FELT_RPE) as FeltWord[];

export function FeltChoice({ value, onPick, note }: { value: FeltWord | undefined; onPick: (word: FeltWord) => void; note?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Eyebrow>Hoe zwaar voelde het?</Eyebrow>
      <div className="st-chips" role="group" aria-label="Hoe zwaar voelde het?">
        {WORDS.map((w) => (
          <Chip key={w} selected={value === w} onClick={() => onPick(w)}>
            {FELT_LABEL[w]}
          </Chip>
        ))}
      </div>
      {note && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
    </div>
  );
}
