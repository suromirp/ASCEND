import { useNavigate } from 'react-router-dom';
import { settingsPageRoute } from '../../data/settingsLayout';
import { SHOWN_PAGE, type ShownPlace } from '../../engine/settings/shownSettings';
import { settingsText } from '../../text/settings';
import { SettingsRow } from './SettingsList';

// The last row where switches moved away: it goes to their section on "Laat zien en vraagt". In a sheet, `onLeave`
// closes that sheet first.
export function ShownPointer({ place, onLeave }: { place: ShownPlace; onLeave?: () => void }) {
  const navigate = useNavigate();
  return (
    <SettingsRow
      id={`${SHOWN_PAGE}-${place}`}
      title={settingsText.shown.title}
      sub={settingsText.shown.line}
      onClick={() => {
        onLeave?.();
        navigate(settingsPageRoute(SHOWN_PAGE), { state: { place } });
      }}
    />
  );
}
