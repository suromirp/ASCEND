import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { noticesNeed, permissionRows, type DevicePermissions, type PermissionId, type PermissionRow } from '../../../engine/core/deviceNotices';
import { notificationPort } from '../../../integrations/notifications';
import type { SettingsFacts } from '../../../engine/settings/summary/summaryTypes';
import { SecondaryButton } from '../../core/ui';
import { SettingsList, SettingsRow } from '../SettingsList';
import { Sheet } from '../Sheet';
import { SummaryRow } from './SummaryRow';
import { useLocationSwitch } from './LocationSwitch';

// One row per permission. What the phone allows is only asked by integrations/notifications.ts.

// Where you find it yourself when Android no longer shows the window.
const WHERE: Record<Exclude<PermissionId, 'health'>, string> = {
  meldingen: 'Android toont de vraag niet meer. Zet meldingen aan in de instellingen van je telefoon: Apps, ASCEND, Meldingen.',
  wekker: 'Lukte het niet? Je vindt het in de instellingen van je telefoon: Apps, ASCEND, Alarmen en herinneringen.',
};

const WHY: Record<PermissionId, string> = {
  meldingen: 'Voor de ochtendvraag, het einde van je rust, de weekmelding en je herinneringen.',
  wekker: 'Zodat je telefoon trilt als je rust voorbij is, op de seconde en ook met het scherm uit.',
  health: 'Zet Health Connect aan bij Lijf en horloge. Dan vraagt Android welke gegevens je vrijgeeft.',
};

async function ask(id: PermissionId): Promise<boolean> {
  const port = notificationPort();
  if (id === 'meldingen') return (await port.requestNotifications()) === 'granted';
  if (id === 'wekker') return (await port.requestExactAlarm()) === 'granted';
  return false;
}

// For a row that is off: one sentence, and the button that opens the screen of Android or the browser.
function PermissionAskSheet({ row, onDone, onClose }: { row: PermissionRow; onDone: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Sheet eyebrow="Toestemmingen" title={row.title} line={WHY[row.id]} onClose={onClose}>
      {(close) => (
        <>
          {failed && row.id !== 'health' && <p className="st-hint" role="status" style={{ marginLeft: 0 }}>{WHERE[row.id]}</p>}
          {row.canAsk && (
            <div className="st-btns">
              <SecondaryButton
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void ask(row.id)
                    .then((ok) => {
                      onDone();
                      if (ok) close();
                      else setFailed(true);
                    })
                    .catch(() => setFailed(true))
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? 'Bezig…' : 'Toestemming geven'}
              </SecondaryButton>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}

export function PermissionsSheet({ facts, onChanged, onStorage, onClose }: { facts: SettingsFacts; onChanged: () => void; onStorage: () => void; onClose: () => void }) {
  const { settings } = useAppData();
  // Your location is with the permissions, because turning it on asks for one and shows the outcome.
  const location = useLocationSwitch();
  const [open, setOpen] = useState<PermissionRow | null>(null);
  const device = facts.device && facts.device !== 'unknown' ? facts.device : undefined;
  const rows = device ? permissionRows(device, noticesNeed(settings, device)) : [];
  return (
    <Sheet eyebrow="De app" title="Toestemmingen" line="Wat je telefoon toestaat. Zonder een toestemming werkt alleen dat ene ding niet." onClose={onClose}>
      <SettingsList>
        {!device && <SettingsRow id="toestemming-laden" title="Meldingen" kind="static" value={facts.device === 'unknown' ? 'Onbekend' : 'Even kijken'} dim />}
        {rows.map((r) => (
          <SettingsRow
            key={r.id}
            id={`toestemming-${r.id}`}
            title={r.title}
            sub={r.line}
            value={r.value}
            dim={!r.on}
            dot={r.warn ? 'warn' : undefined}
            kind={r.on ? 'static' : 'nav'}
            onClick={r.on ? undefined : () => setOpen(r)}
          />
        ))}
        <SummaryRow id="locatie" title="Je locatie" facts={facts} onChange={(on) => void location.onChange(on)} />
        {/* Protected storage is a question to the browser; in the app the phone does not clean up by itself. */}
        {!device?.timed && facts.storage !== undefined && facts.storage !== 'unsupported' && <SummaryRow id="opslag" title="Opslag beschermd" facts={facts} sub="Je telefoon ruimt je gegevens niet zomaar op" onClick={onStorage} />}
      </SettingsList>
      {location.status}
      {open && <PermissionAskSheet row={open} onDone={onChanged} onClose={() => setOpen(null)} />}
    </Sheet>
  );
}

// Below the Meldingen sheet, only when a chosen notice misses a permission it needs.
export function PermissionAskButton({ device, need, onDone }: { device: DevicePermissions; need: { notifications: boolean; exactAlarm: boolean }; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<PermissionId | null>(null);
  const missing: PermissionId | null = need.notifications && device.notifications !== 'granted' ? 'meldingen' : need.exactAlarm && device.exactAlarm !== 'granted' ? 'wekker' : null;
  if (!missing) return null;
  return (
    <div style={{ marginTop: 16 }}>
      <p className="st-hint" style={{ marginLeft: 0 }}>{failed ? WHERE[failed as Exclude<PermissionId, 'health'>] : missing === 'meldingen' ? 'Toestemming voor meldingen staat uit.' : 'De exacte wekker staat uit, dus het einde van je rust kan wat later komen.'}</p>
      <div className="st-btns">
        <SecondaryButton
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void ask(missing)
              .then((ok) => setFailed(ok ? null : missing))
              .catch(() => setFailed(missing))
              .finally(() => {
                setBusy(false);
                onDone();
              });
          }}
        >
          {busy ? 'Bezig…' : 'Toestemming geven'}
        </SecondaryButton>
      </div>
    </div>
  );
}
