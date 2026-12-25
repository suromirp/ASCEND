import { PAGE_ROWS } from '../../../data/settingsLayout';
import { useAppData } from '../../../state/AppDataContext';
import { SettingsSection } from '../SettingsList';
import { ShownPointer } from '../ShownPointer';
import { BodyGroup } from './BodyGroup';
import { ConnectionsGroup } from './ConnectionsGroup';
import { SummaryRow } from './SummaryRow';
import { anyShown, shownTitles } from './rowShown';
import type { GroupProps } from './types';

// "Lijf en horloge": your body, then what comes from your watch and goes to it. The sheets live with the part they
// are about; this file only holds the one "Fijn afstellen" of the page.
export function BodyAndWatchGroup(props: GroupProps) {
  const { facts, setSheet } = props;
  const { updateSettings } = useAppData();
  const advanced = PAGE_ROWS.lichaam.advanced;
  return (
    <>
      <BodyGroup {...props} />
      <ConnectionsGroup {...props} />
      {anyShown(advanced, facts) && (
        <SettingsSection
          advancedTitles={shownTitles(advanced, facts)}
          advanced={
            <>
              <SummaryRow id="intensiteit" title="Intensiteit tellen" facts={facts} onClick={() => setSheet('intensiteit')} />
              <SummaryRow id="tempo-stukken" title="Tempo uit stabiele stukken" facts={facts} onChange={(on) => void updateSettings({ tempoStablePieces: on })} />
              <SummaryRow id="bundel-inzicht" title="Inzicht na een training" facts={facts} onClick={() => setSheet('bundel-inzicht')} />
              <SummaryRow id="bundel-run-detail" title="Run in detail" facts={facts} onClick={() => setSheet('bundel-run-detail')} />
              <SummaryRow id="oude-lopen" title="Oudere lopen ophalen" facts={facts} onClick={() => setSheet('oude-lopen')} />
              <SummaryRow id="strava-tekst-inhoud" title="Tekst voor Strava" facts={facts} onClick={() => setSheet('strava-tekst-inhoud')} />
            </>
          }
        >
          {null}
        </SettingsSection>
      )}
      <SettingsSection>
        <ShownPointer place="training" />
      </SettingsSection>
    </>
  );
}
