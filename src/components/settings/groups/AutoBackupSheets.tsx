import { useState } from 'react';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveAutoBackup, resolveAutoBackupKeep } from '../../../engine/integrations/autoBackup';
import type { SettingsFacts } from '../../../engine/settings/summary/summaryTypes';
import { lastAutoBackupLine } from '../../../engine/integrations/manualBackup';
import { APP_BACKUP_LABEL, appBackupFolder } from '../../../integrations/backupFolder';
import { clearAutoBackupFailure } from '../../../storage/integrations/autoBackup';
import { useAppData } from '../../../state/AppDataContext';
import { withTimeout } from '../../../utils/withTimeout';
import { Eyebrow } from '../../core/ui';
import { ChoiceList, Sheet } from '../Sheet';

const options = <T extends string | number>(def: { options: { value: T; label: string; note?: string }[] }) =>
  def.options.map((o) => ({ value: o.value, label: o.label, note: o.note }));

// How often, and how many files stay in the folder. In the browser without a fixed folder there is nothing to clean
// up, because the files are in your downloads, so Bewaren is not there.
export function AutoBackupSheet({ facts, onClose }: { facts: SettingsFacts; onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const frequency = resolveAutoBackup(settings.autoBackup);
  const keep = resolveAutoBackupKeep(settings.autoBackupKeep);
  const app = facts.autoBackup?.platform === 'app';
  const folder = facts.autoBackup?.folder;
  const how = app
    ? `In de app komt het bestand vanzelf in ${folder ?? APP_BACKUP_LABEL}, de eerste keer dat je de app opent na het moment.`
    : folder
      ? `Je browser schrijft het stil in ${folder} als hij die map zonder vragen vrijgeeft. Anders staat er op het moment een kaart op Vandaag.`
      : 'Een browser mag niet zelf een bestand opslaan. Op het moment staat er een kaart op Vandaag met Back-up maken.';
  return (
    <Sheet eyebrow={CHOICES.autoBackup.group} title={CHOICES.autoBackup.title} line={CHOICES.autoBackup.line} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <ChoiceList
          label={CHOICES.autoBackup.title}
          options={options(CHOICES.autoBackup)}
          value={frequency}
          advice={CHOICES.autoBackup.advice}
          onPick={(v) => void updateSettings({ autoBackup: v })}
        />
        {frequency !== 'off' && (app || folder) && (
          <div id="instelling-backup-bewaren">
            <Eyebrow>{CHOICES.autoBackupKeep.title}</Eyebrow>
            <ChoiceList
              label={CHOICES.autoBackupKeep.title}
              options={options(CHOICES.autoBackupKeep)}
              value={keep}
              advice={CHOICES.autoBackupKeep.advice}
              onPick={(v) => void updateSettings({ autoBackupKeep: v })}
            />
          </div>
        )}
      </div>
      {frequency !== 'off' && <p className="st-hint" style={{ marginLeft: 0 }}>{how}</p>}
      {frequency !== 'off' && (app || folder) && (
        <p className="st-hint" style={{ marginLeft: 0 }}>Alleen je oudere eigen back-ups verdwijnen uit de map, andere bestanden blijven staan.</p>
      )}
    </Sheet>
  );
}

// The fixed folder of the app is always Documents/ASCEND on the internal storage. From Android 11 ASCEND may write
// there without permission and there is nothing to set. Only on Android 10 and older (access is not 'ready') a button
// asks for the permission.
export function AppFolderSheet({ facts, onChanged, onClose }: { facts: SettingsFacts; onChanged: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [granted, setGranted] = useState(false);
  const [note, setNote] = useState<{ text: string; warn: boolean } | null>(null);
  const label = facts.autoBackup?.folder ?? APP_BACKUP_LABEL;
  const needsTap = facts.autoBackup?.access !== undefined && facts.autoBackup.access !== 'ready' && !granted;
  async function check() {
    const folder = appBackupFolder();
    if (!folder) return;
    setBusy(true);
    try {
      const ok = await withTimeout(folder.requestAccess(), 15_000).catch(() => false);
      if (ok) await clearAutoBackupFailure();
      setGranted(ok);
      setNote(ok
        ? { text: 'Toegang tot de map. De volgende back-up komt er vanzelf in.', warn: false }
        : { text: 'Geen toegang. Geef ASCEND toegang tot bestanden in de instellingen van je telefoon, of maak de back-up zelf.', warn: true });
      onChanged();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet eyebrow="De app" title="Vaste map" line={`De automatische back-up gaat naar ${label} op je telefoon.`} onClose={onClose}>
      <p className="st-hint" style={{ marginLeft: 0, marginTop: 0 }}>
        {needsTap ? 'Op deze telefoon heeft ASCEND eerst toestemming nodig om in die map te schrijven.' : 'In de app is de map vast. Je hoeft niets te doen.'}
        {' '}Die map zie je in je bestandsbeheerder. Wil je hem ook in Google Drive, laat dan een app die mappen kopieert deze map meenemen.
      </p>
      <p className="st-hint" style={{ marginLeft: 0 }}>{lastAutoBackupLine(facts.autoBackup?.lastAutoAt, label)}</p>
      {needsTap && (
        <div className="st-btns">
          <button type="button" className="st-btn" disabled={busy} onClick={() => void check()}>
            {busy ? 'Even kijken…' : 'Toegang geven'}
          </button>
        </div>
      )}
      {note && <p className={`st-hint${note.warn ? ' warn' : ''}`} style={{ marginLeft: 0 }} role="status">{note.text}</p>}
    </Sheet>
  );
}
