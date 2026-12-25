import { useNavigate } from 'react-router-dom';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveLanguage } from '../../../engine/settings/languageSettings';
import { useAppData } from '../../../state/AppDataContext';
import { useHasTrekGoal } from '../../route/journey/useHasTrekGoal';
import { SettingsRow, SettingsSection } from '../SettingsList';
import { ChoiceFromDef } from './ChoiceFromDef';
import { SummaryRow } from './SummaryRow';
import type { GroupProps } from './types';

// Below "Opzoeken" there is nothing to set, only to open.
export function GuidesGroup({ facts, sheet, setSheet }: GroupProps) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
  const trek = useHasTrekGoal();
  const all: [string, string, string][] = [
    ['weer-gids', 'Weer en kleding', '/weer'],
    ['kennisbank', 'Kennisbank', '/kennis'],
    ['plekken', 'Trainingsplekken', '/plekken'],
    ['datavelden-bekijken', 'Datavelden bekijken', '/horloge/datavelden'],
    ['bronnen', 'Bronnen', '/bronnen'],
  ];
  const rows = all.filter(([id]) => trek || id !== 'kennisbank');
  return (
    <>
      <SettingsSection title="App">
        <SummaryRow id="taal" title="Taal" facts={facts} onClick={() => setSheet('taal')} />
      </SettingsSection>
      <SettingsSection title="Opzoeken">
        {rows.map(([id, title, to]) => <SettingsRow key={id} id={id} title={title} onClick={() => navigate(to)} />)}
      </SettingsSection>
      {sheet === 'taal' && <ChoiceFromDef def={CHOICES.taal} value={resolveLanguage(settings)} onPick={(v) => void updateSettings({ language: v })} onClose={() => setSheet(null)} />}
    </>
  );
}
