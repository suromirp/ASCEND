// The start of your loop at Thuis. Using where you are now asks for your place once, with a time limit and a visible
// outcome, and keeps it as the place Thuis (storage/route/places.ts), which travels in your backup. Clearing it asks
// first. The point itself is never on the screen.

import { useEffect, useRef, useState } from 'react';
import { startFailureReason, type RouteStartMode } from '../../../engine/route/routeStart';
import { clearRouteStartPoint, getRouteStartPoint, locateStartHere } from '../../../storage/route/routeStart';
import { readPlaceStore } from '../../../storage/route/places';
import { homeOf } from '../../../engine/route/places';
import { wipeQuestion } from '../../../engine/route/placesPage';
import { withTimeout } from '../../../utils/withTimeout';

export function RouteStartFooter({ mode }: { mode: RouteStartMode }) {
  const [saved, setSaved] = useState<boolean | undefined>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  // Wis startpunt was tapped: the question is open.
  const [asking, setAsking] = useState<string | undefined>();
  const stop = useRef(new AbortController());

  useEffect(() => {
    let alive = true;
    void getRouteStartPoint().then((p) => alive && setSaved(p !== undefined));
    const ctl = stop.current;
    return () => {
      alive = false;
      ctl.abort();
    };
  }, []);

  async function startHere() {
    setBusy(true);
    setNote('Je locatie wordt bepaald. Dat duurt hoogstens 15 seconden.');
    const found = await locateStartHere({ signal: stop.current.signal });
    if (stop.current.signal.aborted) return;
    setBusy(false);
    if (found.ok) {
      setSaved(true);
      setNote(mode === 'exact' ? 'Thuis staat op dit toestel.' : 'Thuis staat op dit toestel. Kies Thuis om er standaard te beginnen.');
    } else {
      setNote(startFailureReason(found.reason));
    }
  }

  async function ask() {
    setNote('');
    const read = await withTimeout(readPlaceStore(), 3000).catch(() => undefined);
    const home = read?.ok ? homeOf(read.places) : undefined;
    setAsking(home ? wipeQuestion(home, read?.routes ?? []) : 'Je startpunt wissen? Je trainingen blijven staan.');
  }

  async function wipe() {
    setAsking(undefined);
    setBusy(true);
    const gone = await withTimeout(clearRouteStartPoint(), 4000).catch(() => false);
    setBusy(false);
    setSaved(!gone);
    setNote(gone ? 'Je startpunt is gewist.' : 'Wissen lukte niet of duurt langer dan verwacht. Kijk zo nog eens.');
  }

  return (
    <>
      <p className="st-hint" style={{ marginLeft: 0 }}>
        {saved ? 'Er staat een startpunt op dit toestel. Het gaat mee in je back-up.' : 'Er staat nog geen startpunt op dit toestel.'}
      </p>
      <div className="st-btns">
        <button type="button" className="st-btn" disabled={busy} onClick={() => void startHere()}>Gebruik waar ik nu ben</button>
        {!asking && <button type="button" className="st-btn" disabled={busy || !saved} onClick={() => void ask()}>Wis startpunt</button>}
      </div>
      {asking && (
        <>
          <p className="st-hint" style={{ marginLeft: 0, color: 'var(--color-ink)' }}>{asking}</p>
          <div className="st-btns">
            <button type="button" className="st-btn" disabled={busy} onClick={() => void wipe()}>Wissen</button>
            <button type="button" className="st-btn" disabled={busy} onClick={() => setAsking(undefined)}>Annuleren</button>
          </div>
        </>
      )}
      <p className="st-hint" role="status" style={{ marginLeft: 0 }}>{note}</p>
    </>
  );
}
