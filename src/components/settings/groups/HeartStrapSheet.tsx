// The chest strap: find it once, and from then on see your heart rate and zone live here.

import { useCallback, useEffect, useRef, useState } from 'react';
import { shownHeartRate } from '../../../engine/body/ageMax';
import { heartStrap, type FoundStrap, type HeartStrap, type StrapCheck, type StrapState } from '../../../integrations/heartStrap';
import { useAppData } from '../../../state/AppDataContext';
import { useHeartStrap } from '../../../state/heartStrap';
import { heartStrapText as text } from '../../../text/heartStrap';
import { settingsText } from '../../../text/settings';
import { todayISO } from '../../../utils/dates';
import { withTimeout } from '../../../utils/withTimeout';
import { SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { HeartNow } from '../../running/HeartNow';
import { SettingsList, SettingsRow } from '../SettingsList';
import { Sheet } from '../Sheet';

const CALL_MS = 5000;
// Somebody reads the question of the phone before answering it.
const ASK_MS = 60_000;
// The phone ends a search itself after 25 seconds, and can hold back the start for half a minute after many tries.
const FIND_MS = 65_000;

const STOPPED = { permission: text.noPermission, bluetooth: text.bluetoothOff, failed: text.findFailed };

export function HeartStrapSheet({ onClose }: { onClose: () => void }) {
  const [port] = useState(heartStrap);
  return (
    <Sheet eyebrow={settingsText.groups.body} title={text.title} line={text.line} onClose={onClose}>
      {port ? <StrapPanel port={port} /> : <p className="st-hint">{text.visibleWhen}</p>}
    </Sheet>
  );
}

function StrapPanel({ port }: { port: HeartStrap }) {
  const { settings } = useAppData();
  const [check, setCheck] = useState<StrapCheck>();
  const [busy, setBusy] = useState<'asking' | 'finding'>();
  const [found, setFound] = useState<FoundStrap[]>([]);
  const [trouble, setTrouble] = useState<{ line: string; phase: StrapState['phase'] }>();
  const alive = useRef(true);
  const paired = check?.name !== undefined;
  const state = useHeartStrap(paired);
  // What went wrong belongs to the phase it happened in: with another one it no longer holds.
  const problem = trouble?.phase === state.phase ? trouble.line : undefined;
  const setProblem = (line: string | undefined) => setTrouble(line === undefined ? undefined : { line, phase: state.phase });

  const look = useCallback(async () => {
    const next = await withTimeout(port.check(), CALL_MS);
    if (alive.current) setCheck(next);
    return next;
  }, [port]);

  useEffect(() => {
    alive.current = true;
    const first = () => void look().catch(() => alive.current && setTrouble({ line: text.failed, phase: 'none' }));
    first();
    // Back from the settings of the phone: something may have been allowed there.
    const back = () => {
      if (document.hidden) return;
      setTrouble(undefined);
      first();
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', back);
      void port.stopFind().catch(() => undefined);
    };
  }, [look, port]);

  async function run(kind: 'asking' | 'finding', work: () => Promise<string | undefined>) {
    if (busy) return;
    setBusy(kind);
    setProblem(undefined);
    let line: string | undefined;
    try {
      line = await work();
    } catch {
      line = text.failed;
    }
    if (!alive.current) return;
    setBusy(undefined);
    setProblem(line);
    void look().catch(() => undefined);
  }

  /** What still stands in the way, after asking for it; undefined when nothing does. */
  async function allow(): Promise<string | undefined> {
    const now = await look();
    if (!now.radio) return text.noRadio;
    const permission = now.permission === 'granted' ? 'granted' : await withTimeout(port.ask(), ASK_MS);
    if (permission === 'denied') return now.byPlace ? text.deniedPlace : text.denied;
    if (permission !== 'granted') return text.noPermission;
    if (!now.bluetooth && !(await withTimeout(port.turnOn(), ASK_MS))) return text.bluetoothOff;
    return now.place ? undefined : text.placeOff;
  }

  const find = () => run('finding', async () => {
    setFound([]);
    const wrong = await allow();
    if (wrong || !alive.current) return wrong;
    let any = false;
    const why = await withTimeout(port.find((strap) => {
      any = true;
      if (alive.current) setFound((list) => (list.some((s) => s.id === strap.id) ? list.map((s) => (s.id === strap.id && !s.name ? strap : s)) : [...list, strap]));
    }), FIND_MS);
    return why ? STOPPED[why] : any ? undefined : text.noneFound;
  });

  const choose = async (strap: FoundStrap) => {
    try {
      await withTimeout(port.pair(strap), CALL_MS);
      const next = await look();
      if (alive.current && next.name !== undefined) setFound([]);
    } catch {
      if (alive.current) setProblem(text.failed);
    }
  };

  const forget = async () => {
    setProblem(undefined);
    try {
      await withTimeout(port.forget(), CALL_MS);
      await look();
    } catch {
      if (alive.current) setProblem(text.failed);
    }
  };

  if (!check) {
    return problem ? (
      <>
        <p className="st-hint warn" role="alert">{problem}</p>
        <div className="st-btns"><SecondaryButton disabled={busy !== undefined} onClick={() => void run('asking', async () => void (await look()))}>{text.again}</SecondaryButton></div>
      </>
    ) : <div style={{ minHeight: 160 }} />;
  }

  if (!paired) {
    return (
      <>
        <p className="st-lead">{found.length > 0 ? text.found : text.wear}</p>
        {found.length > 0 && (
          <SettingsList className="mt-4">
            {found.map((s) => <SettingsRow key={s.id} id={`band-${s.id}`} title={s.name || text.nameless} onClick={() => void choose(s)} />)}
          </SettingsList>
        )}
        {problem && <p className="st-hint warn" role="alert">{problem}</p>}
        <div className="st-btns">
          <SecondaryButton disabled={busy !== undefined} onClick={() => void find()}>{busy ? text.finding : text.find}</SecondaryButton>
        </div>
      </>
    );
  }

  const zones = shownHeartRate(settings, todayISO());
  const stuck = state.phase === 'permission' || state.phase === 'bluetooth';
  const noPlace = state.phase === 'searching' && !check.place;
  const line = noPlace ? text.placeOff
    : state.phase === 'permission' ? text.noPermission
      : state.phase === 'bluetooth' ? text.bluetoothOff
      : state.phase !== 'on' ? (state.lost ? text.lost : text.seeking)
        : state.loose ? text.loose
          : state.bpm === undefined ? text.noBeat
            : zones.estimated ? text.estimated : zoneless(settings.heartRate) ? text.noZones : '';
  return (
    <>
      <HeartNow bpm={state.bpm} hr={zones.hr} unsure={state.loose} />
      {/* Always the room of two lines, so that nothing jumps when the strap comes and goes. */}
      <p className={`st-hint${stuck || noPlace || state.loose ? ' warn' : ''}`} role="status" style={{ minHeight: 36 }}>{line}</p>
      {stuck && (
        <div className="st-btns first">
          <SecondaryButton disabled={busy !== undefined} onClick={() => void run('asking', allow)}>{state.phase === 'permission' ? text.allow : text.turnOn}</SecondaryButton>
        </div>
      )}
      {problem && problem !== line && <p className="st-hint warn" role="alert">{problem}</p>}
      <SettingsList className="mt-4">
        <SettingsRow id="jouw-band" title={check.name || text.nameless} kind="static" sub={state.phase === 'on' ? text.connected : text.notConnected} dot={state.phase === 'on' ? 'ok' : 'no'} />
      </SettingsList>
      <TextButton tone="dim" className="mt-2" onClick={() => void forget()}>{text.forget}</TextButton>
    </>
  );
}

const zoneless = (hr: { lthr?: number; maxHr?: number } | undefined) => hr?.lthr === undefined && hr?.maxHr === undefined;
