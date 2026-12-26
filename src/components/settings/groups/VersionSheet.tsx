import { useEffect, useState } from 'react';
import { liveUpdatePort } from '../../../integrations/liveUpdate';
import { bootFailureNote, type BootFailureNote } from '../../../storage/core/bootFailures';
import { checkForUpdate } from '../../../utils/appUpdate';
import { buildLabel } from '../../../utils/buildLabel';
import { runGuarded } from '../../../utils/guardedAction';
import { TextButton } from '../../core/TextButton';
import { Sheet } from '../Sheet';
import { AppUpdateSearch } from './AppUpdateSearch';

export function VersionSheet({ onClose }: { onClose: () => void }) {
  // A repair step that fails at the start, counted over the starts. The sentence has no technical name; the names of
  // the steps are folded behind Details.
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
  return (
    <Sheet eyebrow="De app" title="Versie" line={`Gebouwd op ${buildLabel().replace(',', ' om')}.`} onClose={onClose}>
      {liveUpdatePort().available ? <AppUpdateSearch /> : <BrowserUpdateSearch />}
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

// In the browser the service worker looks for a new version.
function BrowserUpdateSearch() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<string | null>(null);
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
    <>
      <div className="st-btns first">
        <button type="button" className="st-btn" disabled={checking} onClick={() => void check()}>{checking ? 'Zoeken' : 'Zoeken naar update'}</button>
      </div>
      {result && <p className="st-hint" style={{ marginLeft: 0 }} role="status">{result}</p>}
    </>
  );
}
