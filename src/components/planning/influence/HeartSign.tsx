import type { SignState } from '../../../engine/planning/influence';
import { Icon } from '../../core/icons';

/**
 * Marks a training whose heart rate stands out. Amber until you open the sheet or choose something, dim after that.
 * It never shows the reason itself.
 */
export function HeartSign({ state }: { state: SignState }) {
  const label = state === 'open' ? 'Hartslag wijkt af, nog niets ingevuld' : 'Hartslag wijkt af, ingevuld of bekeken';
  return (
    <span className="inline-flex shrink-0" style={{ color: state === 'open' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>
      <Icon name="hartslag" size={16} label={label} />
    </span>
  );
}
