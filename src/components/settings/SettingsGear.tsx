import { Link } from 'react-router-dom';
import { Icon } from '../core/icons';

// The gear is in the same place on every tab, at the top right of SkyBand. It sits inside the scroll area, so it moves
// with the page and does not hang over the content. The tap target is 44 by 44 px.
export function SettingsGear({ from }: { from: string }) {
  return (
    <Link
      to="/more"
      state={{ from }}
      aria-label="Meer: instellingen, gegevens, koppelingen en gidsen"
      className="flex h-11 w-11 shrink-0 items-center justify-center"
      style={{ color: 'var(--color-on-light)' }}
    >
      <Icon name="tandwiel" size={24} />
    </Link>
  );
}
