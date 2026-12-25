import { useNavigate } from 'react-router-dom';
import { isOutOfSight } from '../../engine/settings/fixedSettings';
import { useAppData } from '../../state/AppDataContext';
import type { SettingsPageId } from '../../data/settingsLayout';
import { Icon } from '../core/icons';
import { jumpRoute } from './jump';

// From a place in the app to the setting that belongs to it. The jump goes to the group and lights up the row for a
// moment.
export function SettingsLinkRow({ page, row, label = 'Instellingen' }: { page: SettingsPageId; row: string; label?: string }) {
  const navigate = useNavigate();
  const { settings } = useAppData();
  // No link to a row that is not there (engine/settings/fixedSettings.ts).
  if (isOutOfSight(row, settings)) return null;
  return (
    <button
      type="button"
      onClick={() => {
        const r = jumpRoute(page, { jumpTo: row });
        navigate(r.to, { state: r.state });
      }}
      className="mt-2 flex min-h-[44px] w-full items-center justify-between gap-3 border-t text-left text-sm"
      style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}
    >
      <span>{label}</span>
      <Icon name="verder" size={16} />
    </button>
  );
}

// A row at the top of a page about a source (Garmin, MacroFactor) to what you can set about it.
export function SettingsPageLink({ page, row, label }: { page: SettingsPageId; row?: string; label: string }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => {
        const r = jumpRoute(page, row ? { jumpTo: row } : {});
        navigate(r.to, { state: r.state });
      }}
      className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-4 text-left text-sm"
      style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
    >
      <span>{label}</span>
      <Icon name="verder" size={16} />
    </button>
  );
}
