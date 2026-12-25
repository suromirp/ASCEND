import { useContext } from 'react';
import { settingsAnchor } from '../../../data/settingsAnchor';
import { PAGE_ROWS } from '../../../data/settingsLayout';
import { TextButton } from '../../core/TextButton';
import { SettingsSection } from '../SettingsList';
import { ShownPointer } from '../ShownPointer';
import { SettingsAdvancedContext } from '../jumpContext';
import { DataGroup } from './DataGroup';
import { TodayGroup } from './TodayGroup';
import { SummaryRow } from './SummaryRow';
import { anyShown, shownTitles } from './rowShown';
import type { GroupProps } from './types';

// "De app": notices, weather, look and sound, then your data. The sheets live with the part they are about; this file
// holds the one "Fijn afstellen" of the page and the version.
export function AppGroup(props: GroupProps) {
  const { facts, setSheet } = props;
  const { onAdvanced } = useContext(SettingsAdvancedContext);
  const advanced = PAGE_ROWS.app.advanced;
  return (
    <>
      <TodayGroup {...props} />
      <DataGroup {...props} />
      {anyShown(advanced, facts) && (
        <SettingsSection
          advancedTitles={shownTitles(advanced, facts)}
          advanced={
            <>
              <SummaryRow id="dagcitaat" title="Citaat op Vandaag" facts={facts} onClick={() => setSheet('dagcitaat')} />
              <SummaryRow id="bundel-momenten" title="Ochtend en avond" facts={facts} onClick={() => setSheet('bundel-momenten')} />
              <SummaryRow id="terugknop" title="Terugknop op een tab" facts={facts} onClick={() => setSheet('terugknop')} />
              <SummaryRow id="hervatten" title="Na een herstart" facts={facts} onClick={() => setSheet('hervatten')} />
              <SummaryRow id="bundel-onderhoud" title="Onderhoud" facts={facts} onClick={() => setSheet('bundel-onderhoud')} />
            </>
          }
        >
          {null}
        </SettingsSection>
      )}
      <SettingsSection>
        <ShownPointer place="today" />
      </SettingsSection>
      {/* The version is no setting; a tap looks for an update. */}
      {!onAdvanced && (
        <p className="st-foot" id={settingsAnchor('versie')} data-row="versie">
          <TextButton onClick={() => setSheet('versie')}>
            Versie <span className="st-num">{facts.buildLabel}</span>
          </TextButton>
        </p>
      )}
    </>
  );
}
