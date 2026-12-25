import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adviceDifferences, groupDifferences, type AdviceDifference } from '../../engine/settings/settingsDiff';
import { settingsPageTitle, type SettingsPageId } from '../../data/settingsLayout';
import type { SettingsFacts } from '../../engine/settings/summary/summaryTypes';
import { adviceTarget, settingAvailabilityOnPage } from '../../engine/settings/settingsAvailability';
import { TextButton } from '../core/TextButton';
import { jumpRoute } from './jump';
import { SettingsList } from './SettingsList';
import { Sheet } from './Sheet';
import { useAdviceReset } from './useAdviceReset';

// Back to the advice. What touches the planning goes through a proposal with Akkoord (useAdviceReset).

function DifferenceLine({ d, facts, onTap }: { d: AdviceDifference; facts: SettingsFacts; onTap?: () => void }) {
  const availability = settingAvailabilityOnPage(d.id, facts);
  const sub = availability.available ? `Nu ${d.value}, advies ${d.advice}` : `Nu ${d.value}, advies ${d.advice}. ${availability.reason}`;
  return (
    <div className={`st-row two${onTap ? ' go' : ''}`}>
      {onTap && <button type="button" className="st-hit" aria-label={`${d.title}, nu ${d.value}, advies ${d.advice}`} onClick={onTap} />}
      <span className="t"><span className="st-title-text">{d.title}</span></span>
      <span className="s st-num">{sub}</span>
    </div>
  );
}

// The sheet with everything that differs: a tap opens the setting, and one button at the bottom puts everything back
// after a confirmation. `advice` belongs to the overview and not to this sheet: the sheet closes as soon as you put
// things back, while the proposal and the outcome stay on the page.
export function AdjustedSheet({ facts, advice, onClose }: { facts: SettingsFacts; advice: ReturnType<typeof useAdviceReset>; onClose: () => void }) {
  const navigate = useNavigate();
  const diffs = useMemo(() => adviceDifferences(facts.settings), [facts.settings]);
  const { reset, busy: planBusy } = advice;
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<{ to: string; state: unknown } | null>(null);

  // The jump waits until the sheet is closed, so the back button keeps working as expected.
  function go(d: AdviceDifference, close: () => void) {
    const target = adviceTarget(d.id, facts);
    if (!target) return;
    const r = jumpRoute(target.page, { jumpTo: target.row, openSheet: target.sheet, reason: target.reason });
    pending.current = { to: r.to, state: r.state };
    close();
  }

  return (
    <>
      <Sheet
        eyebrow="Instellingen"
        title="Wat je zelf veranderde"
        line={diffs.length === 0 ? 'Alles staat op het advies.' : 'Dit koos je zelf anders dan het advies. Een stipje bij een instelling betekent hetzelfde. Tik op een regel om hem te openen.'}
        onClose={() => {
          onClose();
          const next = pending.current;
          pending.current = null;
          if (next) navigate(next.to, { state: next.state });
        }}
      >
        {(close) => (
          <>
            <SettingsList>
              {diffs.map((d) => <DifferenceLine key={d.id} d={d} facts={facts} onTap={() => go(d, close)} />)}
            </SettingsList>
            {diffs.length > 0 && !confirm && (
              <div className="st-btns">
                <button type="button" className="st-btn" onClick={() => setConfirm(true)}>Alles terug naar het advies</button>
              </div>
            )}
            {diffs.length > 0 && confirm && (
              <>
                <p className="st-hint" style={{ marginLeft: 0 }}>
                  {diffs.length === 1 ? 'Deze instelling gaat terug naar het advies.' : `Deze ${diffs.length} instellingen gaan terug naar het advies.`}
                  {diffs.some((d) => d.plan) ? ' Raakt het je planning, dan zie je eerst een voorstel.' : ''}
                </p>
                <div className="st-btns">
                  <button type="button" className="st-btn" onClick={() => setConfirm(false)}>Annuleren</button>
                  <button
                    type="button"
                    className="st-btn gold"
                    disabled={busy || planBusy}
                    onClick={() => {
                      setBusy(true);
                      void reset(diffs.map((d) => d.id), 'Alle instellingen: terug naar het advies').finally(() => {
                        setBusy(false);
                        close();
                      });
                    }}
                  >
                    Terugzetten
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}

// At the bottom of a group: puts the whole group back, only when something in it differs. A sheet first shows what
// changes.
export function GroupReset({ page, facts }: { page: SettingsPageId; facts: SettingsFacts }) {
  const [open, setOpen] = useState(false);
  const diffs = useMemo(() => groupDifferences(facts.settings, page), [facts.settings, page]);
  const { reset, impact, note, busy: planBusy } = useAdviceReset();
  const [busy, setBusy] = useState(false);

  if (diffs.length === 0) return impact ? <>{impact}</> : null;
  const ids = diffs.map((d) => d.id);
  return (
    <>
      <div className="st-eyebrow-gap" />
      <div className="st-foot" style={{ textAlign: 'center' }}>
        <TextButton onClick={() => setOpen(true)}>Alles in deze groep terug naar het advies</TextButton>
      </div>
      {note && <p className="st-hint" role="status">{note}</p>}
      {open && (
        <Sheet eyebrow={settingsPageTitle(page)} title="Terug naar het advies" line="Dit staat nu anders dan het advies." onClose={() => setOpen(false)}>
          {(close) => (
            <>
              <SettingsList>
                {diffs.map((d) => <DifferenceLine key={d.id} d={d} facts={facts} />)}
              </SettingsList>
              {diffs.some((d) => d.plan) && (
                <p className="st-hint" style={{ marginLeft: 0 }}>Raakt het je planning, dan zie je eerst een voorstel.</p>
              )}
              <div className="st-btns">
                <button type="button" className="st-btn" onClick={close}>Annuleren</button>
                <button
                  type="button"
                  className="st-btn gold"
                  disabled={busy || planBusy}
                  onClick={() => {
                    setBusy(true);
                    void reset(ids, `${settingsPageTitle(page)}: terug naar het advies`).finally(() => {
                      setBusy(false);
                      close();
                    });
                  }}
                >
                  Terugzetten
                </button>
              </div>
            </>
          )}
        </Sheet>
      )}
      {impact}
    </>
  );
}
