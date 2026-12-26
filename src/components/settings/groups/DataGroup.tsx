import { useContext, useState } from 'react';
import { ImportWizard } from '../../integrations/ImportWizard';
import { useAppData } from '../../../state/AppDataContext';
import { SettingsSection } from '../SettingsList';
import { SettingsAdvancedContext } from '../jumpContext';
import { BundleSheet } from './BundleSheet';
import { BackupSheet, BaselineSheet, FolderSheet, RebuildSheet, ResetSheet, SnapshotsSheet, StorageSheet, StreamsSheet } from './DataSheets';
import { VersionSheet } from './VersionSheet';
import { SummaryRow } from './SummaryRow';
import { AppFolderSheet, AutoBackupSheet } from './AutoBackupSheets';
import { autoBackupFailureText } from '../../../engine/integrations/autoBackup';
import { PermissionsSheet } from './PermissionSheets';
import { useMorningBackupOff } from './MorningBackupOff';
import { ChoiceFromDef } from './ChoiceFromDef';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveStreamsBackup } from '../../../engine/integrations/streamsBackup';
import { resolveProposalTidyMonths } from '../../../engine/planning/proposalTidy';
import type { GroupProps } from './types';

// Everything is on this phone; here you save it and put it back. An action is in the sheet of a row, never on the page
// itself.
export function DataGroup({ facts, reload, sheet, setSheet }: GroupProps) {
  const close = () => setSheet(null);
  const { onAdvanced } = useContext(SettingsAdvancedContext);
  // A choice in a sheet opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  const closeInner = () => setInner(null);
  const { updateSettings } = useAppData();
  // Turning it off without a source removes the saved mornings, so it asks first (MorningBackupOff.tsx).
  const morningOff = useMorningBackupOff();
  return (
    <>
      <SettingsSection title="Back-up">
        <SummaryRow id="backup" title="Laatste back-up" facts={facts} onClick={() => setSheet('backup')} />
        <SummaryRow id="auto-backup" title="Automatische back-up" facts={facts} onClick={() => setSheet('auto-backup')} />
        <SummaryRow id="backupmap" title="Vaste map" facts={facts} onClick={() => setSheet('backupmap')} />
        <SummaryRow id="toestemmingen" title="Toestemmingen" facts={facts} onClick={() => setSheet('toestemmingen')} />
        <SummaryRow id="bundel-opslag" title="Opslag en kopieën" facts={facts} onClick={() => setSheet('bundel-opslag')} />
      </SettingsSection>
      {/* A failed automatic backup is never silent: one line with what you can do. */}
      {!onAdvanced && facts.autoBackup?.failure && (
        <p className="st-hint warn" role="status">{autoBackupFailureText(facts.autoBackup.failure, facts.autoBackup.platform)}</p>
      )}

      <SettingsSection>
        <SummaryRow id="wissen" title="Alles verwijderen" facts={facts} kind="danger" onClick={() => setSheet('wissen')} />
      </SettingsSection>

      {sheet === 'bundel-opslag' && (
        <BundleSheet eyebrow="De app" title="Opslag en kopieën" line="Wat er op dit toestel bewaard wordt en mee gaat in je back-up." onClose={close} footer={morningOff.notice}>
          <SummaryRow id="ruimte-app" title="Ruimte op dit toestel" facts={facts} kind="static" />
          <SummaryRow id="momentopnamen" title="Kopieën van voor een import" facts={facts} onClick={() => setInner('momentopnamen')} />
          <SummaryRow id="reeksen-bewaren" title="Volledige reeks bewaren" facts={facts} onChange={(on) => void updateSettings({ keepStreams: on })} />
          <SummaryRow id="reeksen-backup" title="Reeksen in back-up" facts={facts} onClick={() => setInner('reeksen-backup')} />
          <SummaryRow id="reeksen-ruimte" title="Ruimte van reeksen" facts={facts} onClick={() => setInner('reeksen')} />
          <SummaryRow id="ochtend-backup" title="Ochtendgetallen in back-up" facts={facts} onChange={(on) => void morningOff.onChange(on)} />
        </BundleSheet>
      )}
      {sheet === 'bundel-onderhoud' && (
        <BundleSheet eyebrow="De app" title="Onderhoud" line="Bijwerken, opruimen en opnieuw rekenen." onClose={close}>
          <SummaryRow id="auto-bijwerken" title="Automatisch bijwerken" facts={facts} onChange={(on) => void updateSettings({ autoUpdate: on })} />
          <SummaryRow id="voorstellen-opruimen" title="Oude voorstellen opruimen" facts={facts} onClick={() => setInner('voorstellen-opruimen')} />
          <SummaryRow id="herbouwen" title="Adviezen opnieuw berekenen" facts={facts} onClick={() => setInner('herbouwen')} />
          <SummaryRow id="startniveau" title="Startniveau zelf invullen" facts={facts} onClick={() => setInner('startniveau')} />
        </BundleSheet>
      )}

      {sheet === 'backup' && <BackupSheet onClose={close} onImport={() => setSheet('import')} />}
      {sheet === 'import' && <ImportWizard onClose={close} />}
      {sheet === 'auto-backup' && <AutoBackupSheet facts={facts} onClose={close} />}
      {sheet === 'backupmap' && (facts.autoBackup?.platform === 'app'
        ? <AppFolderSheet facts={facts} onChanged={reload} onClose={close} />
        : <FolderSheet chosen={facts.folderChosen} onChanged={reload} onClose={close} />)}
      {sheet === 'toestemmingen' && <PermissionsSheet facts={facts} onChanged={reload} onStorage={() => setSheet('opslag')} onClose={close} />}
      {sheet === 'opslag' && <StorageSheet onChanged={reload} onClose={close} />}
      {inner === 'reeksen' && <StreamsSheet onChanged={reload} onClose={closeInner} />}
      {inner === 'reeksen-backup' && (
        <ChoiceFromDef
          def={CHOICES.reeksenBackup}
          value={resolveStreamsBackup(facts.settings)}
          // The old switch follows, so it never contradicts your own choice (engine/integrations/streamsBackup.ts).
          onPick={(v) => void updateSettings({ streamsBackup: v, streamsInBackup: v !== 'none' })}
          onClose={closeInner}
        />
      )}
      {inner === 'voorstellen-opruimen' && (
        <ChoiceFromDef def={CHOICES.voorstellenOpruimen} value={resolveProposalTidyMonths(facts.settings.proposalTidyMonths)} onPick={(v) => void updateSettings({ proposalTidyMonths: v })} onClose={closeInner} />
      )}
      {morningOff.sheet}
      {inner === 'momentopnamen' && <SnapshotsSheet onChanged={reload} onClose={closeInner} />}
      {sheet === 'versie' && <VersionSheet onClose={close} />}
      {inner === 'startniveau' && <BaselineSheet onClose={closeInner} />}
      {inner === 'herbouwen' && <RebuildSheet onClose={closeInner} />}
      {sheet === 'wissen' && <ResetSheet onClose={close} onBackup={() => setSheet('backup')} />}
    </>
  );
}
