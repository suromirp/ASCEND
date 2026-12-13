import { useEffect, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { backupOutcomeText } from '../../../engine/manualBackup';
import { backupAge } from '../../../engine/settingsAttention';
import { longDate } from '../../../engine/settingsSummary';
import { getPersistenceStatus, requestPersistentStorage, type PersistenceStatus } from '../../../storage/persistence';
import { backupErrorText } from '../../../storage/backupMessage';
import { backupFileName } from '../../../storage/backupExport';
import { backupFileText } from '../../../storage/backupFile';
import { listSnapshots, restoreSnapshot } from '../../../storage/backupApply';
import { webBackupFileAdapter } from '../../../storage/backupFileAdapter';
import { chooseBackupFolder } from '../../../storage/autoBackup';
import type { PreImportSnapshot } from '../../../storage/backupTypes';
import { runGuarded } from '../../../utils/guardedAction';
import { checkForUpdate } from '../../../utils/appUpdate';
import { bootFailureNote, type BootFailureNote } from '../../../storage/bootFailures';
import { TextButton } from '../../TextButton';
import { buildLabel } from '../../../utils/buildLabel';
import { formatDateNL, localDateOf, localTimeOf, todayISO } from '../../../utils/dates';
import { BaselineEvidenceCard } from '../../BaselineEvidenceCard';
import { SettingsList } from '../SettingsList';
import { ActivityStreamsRepo } from '../../../storage/database';
import { formatBytes } from '../../../engine/streamPack';
import { Sheet } from '../Sheet';
import { logsNotInLastBackup } from '../../../engine/backupSince';

// Back-up: maken en terugzetten. "Back-up maken" is de ene gouden knop van het blad.
export function BackupSheet({ onClose, onImport }: { onClose: () => void; onImport: () => void }) {
  const { exportData, settings, sessionLogs } = useAppData();
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const age = backupAge(settings.lastExportedAt, todayISO());
  const since = logsNotInLastBackup(sessionLogs, settings);
  const line = age.days === null
    ? 'Nog nooit gemaakt. Alles staat alleen op deze telefoon.'
    : `Laatste op ${longDate(localDateOf(settings.lastExportedAt!))}, ${age.days === 0 ? 'vandaag' : age.days === 1 ? 'gisteren' : `${age.days} dagen geleden`}.`;

  async function make() {
    setBusy(true);
    try {
      const result = await exportData();
      setStatus(backupOutcomeText(result));
      setFailed(result.status === 'failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow="Gegevens en back-up" title="Back-up" line={line} onClose={onClose}>
      {() => (
        <>
          <div className="st-btns col first">
            <button type="button" className="st-btn gold" disabled={busy} onClick={() => void make()}>{busy ? 'Back-up maken…' : 'Back-up maken'}</button>
            <button type="button" className="st-btn" onClick={() => onImport()}>Back-up terugzetten</button>
          </div>
          {busy && <p className="st-hint" style={{ marginLeft: 0 }} role="status">Met veel reeksen kan dit een paar seconden duren.</p>}
          {!busy && status && <p className={`st-hint${failed ? ' warn' : ''}`} style={{ marginLeft: 0 }} role="status">{status}</p>}
          {!busy && !status && since > 0 && (
            <p className="st-hint" style={{ marginLeft: 0 }}>{`Sinds de laatste back-up ${since === 1 ? 'is 1 training' : `zijn ${since} trainingen`} gelogd.`}</p>
          )}
        </>
      )}
    </Sheet>
  );
}

// Vaste map: waar "Back-up maken" automatisch naartoe schrijft, zonder opslaanvenster.
export function FolderSheet({ chosen, onChanged, onClose }: { chosen: boolean; onChanged: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet eyebrow="Gegevens en back-up" title="Vaste map" line="Hier schrijft Back-up maken naartoe, zonder opslaanvenster." onClose={onClose}>
      <div className="st-btns first">
        <button
          type="button"
          className="st-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await chooseBackupFolder();
              onChanged();
            } finally {
              setBusy(false);
            }
          }}
        >
          {chosen ? 'Map wijzigen' : 'Map kiezen'}
        </button>
      </div>
    </Sheet>
  );
}

// Opslag beschermen: vraagt de telefoon om je gegevens niet zomaar op te ruimen.
export function StorageSheet({ onChanged, onClose }: { onChanged: () => void; onClose: () => void }) {
  const [status, setStatus] = useState<PersistenceStatus | null>(null);
  useEffect(() => {
    void getPersistenceStatus().then(setStatus);
  }, []);
  return (
    <Sheet
      eyebrow="Gegevens en back-up"
      title="Opslag beschermd"
      line={status === 'protected' ? 'Je browser ruimt je gegevens niet zomaar op.' : 'Je browser mag je gegevens opruimen als er ruimte nodig is.'}
      onClose={onClose}
    >
      {status === 'not_protected' && (
        <>
          <p className="st-hint" style={{ marginLeft: 0 }}>Zet de app op je beginscherm (in Safari: Deel, Zet op beginscherm) en maak regelmatig een back-up.</p>
          <div className="st-btns">
            <button type="button" className="st-btn" onClick={() => void requestPersistentStorage().then((s) => { setStatus(s); onChanged(); })}>Opnieuw vragen</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// De ruimte van de volledige reeksen op dit toestel, en ze verwijderen. De samenvatting en de
// kilometers van elke run blijven staan; de reeksen komen terug zodra je een run opent, zolang
// intervals.icu ze nog geeft (of met een herstel uit een back-up die ze bevat).
export function StreamsSheet({ onChanged, onClose }: { onChanged: () => void; onClose: () => void }) {
  const [size, setSize] = useState<{ bytes: number; rows: number } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    void ActivityStreamsRepo.totalBytes().then(setSize).catch(() => setSize({ bytes: 0, rows: 0 }));
  }, []);

  async function wipe() {
    setBusy(true);
    try {
      await ActivityStreamsRepo.clear();
      setSize({ bytes: 0, rows: 0 });
      setConfirm(false);
      setMessage('De reeksen zijn verwijderd. De kilometers van je lopen staan er nog.');
      onChanged();
    } catch {
      setMessage('Verwijderen lukte niet. Er is niets veranderd.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      eyebrow="Gegevens en back-up"
      title="Ruimte van reeksen"
      line={size === null ? 'Even tellen.' : size.rows === 0 ? 'Er zijn nog geen reeksen bewaard.' : `${formatBytes(size.bytes)} voor ${size.rows} ${size.rows === 1 ? 'loop of tocht' : 'lopen en tochten'}.`}
      onClose={onClose}
    >
      {message && <p className="st-hint" role="status" style={{ marginLeft: 0 }}>{message}</p>}
      {size !== null && size.rows > 0 && !confirm && (
        <div className="st-btns">
          <button type="button" className="st-btn red" onClick={() => setConfirm(true)}>Reeksen verwijderen</button>
        </div>
      )}
      {confirm && (
        <>
          <p className="st-hint" style={{ marginLeft: 0 }}>Alle reeksen op deze telefoon gaan weg. Zonder back-up met reeksen of een koppeling kun je ze niet terughalen.</p>
          <div className="st-btns">
            <button type="button" className="st-btn red" disabled={busy} onClick={() => void wipe()}>{busy ? 'Bezig…' : 'Ja, verwijderen'}</button>
            <button type="button" className="st-btn" disabled={busy} onClick={() => setConfirm(false)}>Annuleren</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

// Kopieën van voor een import: de manier om een import ongedaan te maken. De laatste vijf blijven bewaard.
export function SnapshotsSheet({ onChanged, onClose }: { onChanged: () => void; onClose: () => void }) {
  const { refresh } = useAppData();
  const [snapshots, setSnapshots] = useState<PreImportSnapshot[] | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void listSnapshots().then(setSnapshots);
  }, []);

  async function restore(id: string) {
    setBusy(true);
    try {
      await restoreSnapshot(id);
      await refresh();
      setMessage('Teruggezet. Trainingen die je sindsdien hebt gelogd, zijn bewaard.');
      setSnapshots(await listSnapshots());
      onChanged();
    } catch (err) {
      setMessage(backupErrorText(err, 'Terugzetten lukte niet. Er is niets veranderd. Probeer het nog eens.'));
    } finally {
      setBusy(false);
      setConfirmId(null);
    }
  }

  async function download(snapshot: PreImportSnapshot) {
    const blob = new Blob([backupFileText(snapshot.envelope)], { type: 'application/json' });
    await webBackupFileAdapter.saveBackup(blob, backupFileName(snapshot.createdAt));
  }

  return (
    <Sheet eyebrow="Gegevens en back-up" title="Kopieën van voor een import" line="Zet er een terug om een import ongedaan te maken." onClose={onClose}>
      {snapshots && snapshots.length === 0 && <p className="st-hint" style={{ marginLeft: 0 }}>Nog geen kopieën. Vlak voor elke import komt hier een kopie van je gegevens.</p>}
      {snapshots && snapshots.length > 0 && (
        <SettingsList>
          {snapshots.map((s) => {
            const logs = 'sessionLogs' in s.envelope.payload ? s.envelope.payload.sessionLogs.length : 0;
            return (
              <div key={s.id} style={{ padding: '12px 16px', borderTop: '1px solid var(--color-card-border)' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="st-num" style={{ color: 'var(--color-ink)' }}>{formatDateNL(localDateOf(s.createdAt))}, {localTimeOf(s.createdAt)}</span>
                  <span className="st-num" style={{ color: 'var(--color-ink-dim)', fontSize: 13 }}>{logs} trainingen</span>
                </div>
                {confirmId === s.id ? (
                  <>
                    <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-warning)' }}>Je planning, doelen en instellingen gaan terug naar dit moment. Trainingen blijven bewaard.</p>
                    <div className="st-btns">
                      <button type="button" className="st-btn" disabled={busy} onClick={() => setConfirmId(null)}>Annuleren</button>
                      <button type="button" className="st-btn" disabled={busy} onClick={() => void restore(s.id)}>Ja, terugzetten</button>
                    </div>
                  </>
                ) : (
                  <div className="st-btns">
                    <button type="button" className="st-btn" onClick={() => setConfirmId(s.id)}>Terugzetten</button>
                    <button type="button" className="st-btn" onClick={() => void download(s)}>Downloaden</button>
                  </div>
                )}
              </div>
            );
          })}
        </SettingsList>
      )}
      {message && <p className="st-hint" style={{ marginLeft: 0 }} role="status">{message}</p>}
    </Sheet>
  );
}

// Versie: wanneer deze versie gebouwd is, en zoeken naar een nieuwere.
export function VersionSheet({ onClose }: { onClose: () => void }) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  // Een herstelstap die bij het openen faalt, geteld over de starts heen (I-35). Alleen als er een is.
  // De zin zelf zonder technische naam; de stapnamen staan ingeklapt achter Details (I-134).
  const [bootNote, setBootNote] = useState<BootFailureNote | undefined>(undefined);
  const [bootDetails, setBootDetails] = useState(false);
  useEffect(() => {
    let live = true;
    void bootFailureNote().then((note) => {
      if (live) setBootNote(note);
    });
    return () => {
      live = false;
    };
  }, []);
  async function check() {
    setChecking(true);
    setResult(null);
    const out = await runGuarded(() => checkForUpdate(), { ms: 20000, failText: 'Controleren lukte niet. Probeer het nog eens.', slowText: 'Zoeken duurde te lang. Probeer het later nog eens.' });
    setChecking(false);
    if (!out.ok) {
      setResult(out.text);
      return;
    }
    const r = out.value;
    setResult(r === 'slow'
      ? 'Zoeken duurde te lang. Probeer het later nog eens.'
      : r === 'update'
      ? 'Er is een nieuwe versie. Zodra die binnen is verschijnt onderin Bijwerken.'
      : r === 'offline'
        ? 'Je bent offline. Zoeken kan zodra je verbinding hebt.'
        : r === 'latest'
          ? 'Je hebt de nieuwste versie.'
          : 'Controleren lukt hier niet. Herlaad de pagina om de nieuwste versie te krijgen.');
  }
  return (
    <Sheet eyebrow="Gegevens en back-up" title="Versie" line={`Gebouwd op ${buildLabel().replace(',', ' om')}.`} onClose={onClose}>
      <div className="st-btns first">
        <button type="button" className="st-btn" disabled={checking} onClick={() => void check()}>{checking ? 'Zoeken' : 'Zoeken naar update'}</button>
      </div>
      {result && <p className="st-hint" style={{ marginLeft: 0 }} role="status">{result}</p>}
      {bootNote && <p className="st-hint warn" style={{ marginLeft: 0 }} role="status">{bootNote.line}</p>}
      {bootNote && bootNote.details.length > 0 && (
        <>
          <TextButton tone="dim" icon="omlaag" flipped={bootDetails} aria-expanded={bootDetails} onClick={() => setBootDetails((v) => !v)}>Details</TextButton>
          {bootDetails && bootNote.details.map((d) => <p key={d} className="st-hint" style={{ marginLeft: 0 }}>{d}</p>)}
        </>
      )}
    </Sheet>
  );
}

// Startniveau zelf invullen: meestal niet nodig, ASCEND vraagt zelf wat nog ontbreekt.
export function BaselineSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet eyebrow="Gegevens en back-up" title="Startniveau" line="Meestal niet nodig. De vraag komt vanzelf." onClose={onClose}>
      <BaselineEvidenceCard />
    </Sheet>
  );
}

// Adviezen opnieuw berekenen: ASCEND kijkt nu meteen opnieuw. Er wordt niets verwijderd.
export function RebuildSheet({ onClose }: { onClose: () => void }) {
  const { rebuildRecommendations } = useAppData();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Sheet eyebrow="Gegevens en back-up" title="Adviezen opnieuw" line="Gebeurt vanzelf bij openen. Er wordt niets verwijderd." onClose={onClose}>
      <div className="st-btns first">
        <button
          type="button"
          className="st-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(null);
            const out = await runGuarded(() => rebuildRecommendations(), { ms: 30000, failText: 'Opnieuw berekenen lukte niet. Er is niets veranderd. Probeer het nog eens.', slowText: 'Opnieuw berekenen duurde te lang. Probeer het later nog eens.' });
            setBusy(false);
            setDone(out.ok);
            if (!out.ok) setFailed(out.text);
          }}
        >
          {busy ? 'Bezig' : 'Nu berekenen'}
        </button>
      </div>
      {done && <p className="st-hint" style={{ marginLeft: 0 }} role="status">Opnieuw gekeken. Nieuwe adviezen verschijnen zodra er iets is.</p>}
      {failed && <p className="st-hint warn" style={{ marginLeft: 0 }} role="alert">{failed}</p>}
    </Sheet>
  );
}

// Alles verwijderen: biedt eerst een back-up aan en vraagt dan nog één keer. Dit kan niet terug.
export function ResetSheet({ onClose, onBackup }: { onClose: () => void; onBackup: () => void }) {
  const { resetDemoData } = useAppData();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <Sheet eyebrow="Gegevens en back-up" title="Alles verwijderen" line="Wist alles op deze telefoon. Dit kan niet terug." onClose={onClose}>
      {(close) => (
        <>
          <div className="st-btns col first">
            <button type="button" className="st-btn" onClick={() => onBackup()}>Eerst een back-up</button>
          </div>
          {confirming && <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-danger-text)' }} role="alert">Weet je het zeker? Al je gegevens gaan definitief verloren.</p>}
          {failed && <p className="st-hint warn" style={{ marginLeft: 0 }} role="alert">{failed}</p>}
          <div className="st-btns">
            <button type="button" className="st-btn" disabled={busy} onClick={close}>Annuleren</button>
            {confirming ? (
              <button
                type="button"
                className="st-btn red"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setFailed(null);
                  const out = await runGuarded(() => resetDemoData(), { ms: 60000, failText: 'Verwijderen lukte niet. Probeer het nog eens.', slowText: 'Verwijderen duurde te lang. Sluit de app en open haar opnieuw om te zien wat er is gebeurd.' });
                  setBusy(false);
                  if (out.ok) close();
                  else setFailed(out.text);
                }}
              >
                {busy ? 'Bezig' : 'Ja, alles verwijderen'}
              </button>
            ) : (
              <button type="button" className="st-btn red" onClick={() => setConfirming(true)}>Verwijderen</button>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}
