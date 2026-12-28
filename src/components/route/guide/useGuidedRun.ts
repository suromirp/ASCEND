// The course of a guided run: reading the turns, starting on the phone, following and stopping.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { TurnAnswer, TurnLine } from '../../../models/turnCue';
import { LEAD_SEC, cueLabels, soundsMissing, type CueChoice } from '../../../engine/route/turns/cueChoice';
import type { OtherWay } from '../../../engine/route/turns/otherWays';
import { withRoundabouts } from '../../../engine/route/turns/roundabouts';
import { turnCues, withoutRounds } from '../../../engine/route/turns/turnCues';
import { findTurns, guidedLine, type TurnSource } from '../../../engine/route/turns/turnRequest';
import { tracedLine } from '../../../engine/route/turns/turnTrace';
import { brouterTurns } from '../../../integrations/brouter';
import { cueSounds } from '../../../integrations/cueSounds';
import { requestFineAppLocationPermission } from '../../../integrations/geolocation';
import { notificationPort } from '../../../integrations/notifications';
import { routeGate } from '../../../integrations/routing';
import { fetchRoundabouts } from '../../../integrations/overpass';
import { routeCues, type GuidedState } from '../../../integrations/routeCues';
import { valhallaPaths, valhallaTurns } from '../../../integrations/valhalla';
import { foundTurns, keepFoundTurns } from '../../../storage/route/foundTurns';
import { forgetRunningLine, keepRunningLine } from '../../../state/guidedRun';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { withTimeout } from '../../../utils/withTimeout';
import { NOTICE_SIGNS } from './guideLook';

export type GuideStage = 'reading' | 'unread' | 'ready' | 'starting' | 'running' | 'done';

const READ_MS = 75_000;
// Per request, so that a silent service leaves time for the other one.
const ANSWER_MS = 8_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// Someone reads the question of the phone before answering it.
const ASK_MS = 60_000;
// Turns kept without the roundabouts are good enough to start with when the planner is slow.
const KEPT_AFTER_MS = 6_000;
const START_MS = 15_000;

export function useGuidedRun(loop: readonly RoutePoint[], running: TurnLine | undefined, quiet: boolean, templateId?: string) {
  const [kept] = useState(() => (running ? undefined : foundTurns(loop)));
  const known = running ?? (kept?.whole ? kept.line : undefined);
  const [line, setLine] = useState(known);
  const [stage, setStage] = useState<GuideStage>(running ? 'running' : known ? 'ready' : 'reading');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [state, setState] = useState<GuidedState>({ phase: 'waiting' });
  const [earbuds, setEarbuds] = useState(true);
  // What the installed app can do; an older one leaves both out.
  const [can, setCan] = useState<{ testMode: boolean; spokenMetres: boolean; changeSound: boolean; otherWay: boolean; roundabouts: boolean }>();
  const [saver, setSaver] = useState(false);
  // The phone kept this run, so there is something to share afterwards.
  const [logged, setLogged] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  const cues = useMemo(() => (line ? turnCues(line) : []), [line]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (known) return;
    let current = true;
    // The gate of the whole app: one request per second. After the limit or on closing nothing more goes out.
    const gated = <T,>(job: () => Promise<T>) => routeGate<T | { ok: false; reason: 'none' }>(job, () => (current ? undefined : { ok: false, reason: 'none' }));
    const sources: TurnSource[] = [
      (route) => guidedLine(route, (vias) => gated(() => brouterTurns(vias, { quiet, timeoutMs: ANSWER_MS }))),
      (route) => tracedLine(route, (line) => gated(() => valhallaTurns(line, { timeoutMs: ANSWER_MS })), (line) => gated(() => valhallaPaths(line, { timeoutMs: ANSWER_MS }))),
    ];
    const roundabouts = fetchRoundabouts(loop);
    let early = false;
    const slow = kept && setTimeout(() => {
      if (!current) return;
      early = true;
      setBusy(false);
      setLine(kept.line);
      setStage('ready');
    }, KEPT_AFTER_MS);
    withTimeout(findTurns(loop, sources, wait, () => current && !early && setBusy(true)), READ_MS)
      .catch((): TurnAnswer => ({ ok: false, reason: 'busy' }))
      .then(async (answer) => {
        const rings = answer.ok ? await roundabouts : undefined;
        if (!current) return;
        current = false;
        clearTimeout(slow);
        setBusy(false);
        if (answer.ok) {
          const line = rings ? withRoundabouts(answer.line, rings) : answer.line;
          // Without the roundabouts it is good enough for now; the next time asks again.
          keepFoundTurns(loop, line, !!rings);
          // You may be running on the line that stands there already.
          if (early) return;
          setLine(line);
          setStage('ready');
          return setProblem(undefined);
        }
        if (early) return;
        if (kept) {
          setLine(kept.line);
          return setStage('ready');
        }
        setStage('unread');
        setProblem(answer.reason === 'offline' || navigator.onLine === false ? guideText.offline : answer.reason === 'busy' ? guideText.busy : guideText.noTurns);
      });
    return () => {
      current = false;
      clearTimeout(slow);
    };
  }, [loop, known, kept, attempt, quiet]);

  useEffect(() => {
    if (stage !== 'ready' && stage !== 'reading' && stage !== 'running') return;
    const phone = routeCues();
    if (!phone || phone === 'missing') return;
    const look = () => {
      if (document.visibilityState !== 'visible') return;
      phone.check().then((c) => {
        if (!alive.current) return;
        setEarbuds(c.earbuds);
        setSaver(c.saver === true);
        setCan({ testMode: c.testMode === true, spokenMetres: c.spokenMetres === true, changeSound: c.changeSound === true, otherWay: c.otherWay === true, roundabouts: c.roundabouts === true });
      }, () => undefined);
    };
    look();
    // You come back from the settings of the phone.
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [stage]);

  useEffect(() => {
    if (stage !== 'running') return;
    const phone = routeCues();
    if (!phone || phone === 'missing') return;
    const take = (next: GuidedState) => {
      if (!alive.current) return;
      // Stopped from the notification.
      const ended = next.phase === 'none' || next.phase === 'done' || next.phase === 'stopped';
      if (ended) {
        forgetRunningLine();
        setStage('done');
      }
      if (next.log === 'on') setLogged(true);
      setState(next);
    };
    const ask = () => {
      if (document.visibilityState === 'visible') phone.status().then(take, () => undefined);
    };
    const off = phone.onState(take);
    ask();
    // With the screen off the messages stand still.
    document.addEventListener('visibilitychange', ask);
    return () => {
      off();
      document.removeEventListener('visibilitychange', ask);
    };
  }, [stage]);

  // Only the run itself stands above the lock screen; whatever comes after it waits for your code.
  useEffect(() => {
    const phone = routeCues();
    if (stage !== 'running' || !phone || phone === 'missing') return;
    void phone.overLock(true);
    return () => void phone.overLock(false);
  }, [stage]);

  const start = useCallback(async (choice: CueChoice, test: boolean) => {
    const phone = routeCues();
    if (!line || !phone || phone === 'missing') return;
    setStage('starting');
    setProblem(undefined);
    const refuse = (why: string) => {
      if (!alive.current) return;
      setProblem(why);
      setStage('ready');
    };
    try {
      // Android refuses the question about the place while it is off for the whole phone.
      const phoneCan = await withTimeout(phone.check(), START_MS);
      if (!phoneCan.gps) return refuse(guideText.gpsOff);
      if ((await withTimeout(requestFineAppLocationPermission(), ASK_MS)) !== 'granted') return refuse(guideText.placeDenied);
      const notices = notificationPort();
      // The notification carries the stop button; without permission the run works as well.
      if ((await withTimeout(phone.check(), START_MS)).notifications === false) await withTimeout(notices.requestNotifications(), ASK_MS).catch(() => undefined);
      const sounds = await withTimeout(cueSounds(choice), START_MS);
      if (soundsMissing(choice, sounds)) return refuse(guideText.noSound);
      if (!alive.current) return;
      const started = await withTimeout(
        phone.start({
          points: line.points,
          cues: phoneCan.roundabouts ? cues : withoutRounds(cues),
          sounds,
          vibrate: choice.vibrate,
          leadSec: LEAD_SEC[choice.moment],
          language: locale(),
          ...(test ? { log: { app: __APP_VERSION__, built: __BUILD_TIME__, language: locale(), ...choice } } : {}),
          texts: { testMode: guideText.testMode, channel: guideText.channel, stop: guideText.stop, waiting: guideText.waiting, distance: guideText.overMetres, distanceKm: guideText.overKm, left: guideText.leftKm, back: guideText.backAt, saver: guideText.saverNotice, labels: { ...cueLabels() } },
          signs: NOTICE_SIGNS,
        }),
        START_MS,
      );
      if (!started) return refuse(guideText.refused);
      if (!alive.current) return void phone.stop().catch(() => undefined);
      keepRunningLine(line, templateId);
      setLogged(false);
      setState({ phase: 'waiting' });
      setStage('running');
    } catch {
      // It may still start after the limit; then nobody would see it.
      void phone.stop().catch(() => undefined);
      refuse(guideText.refused);
    }
  }, [line, cues, templateId]);

  /** The run goes on on another line; the phone first, so that the map never shows what you do not hear. */
  const goOn = useCallback(async (way: OtherWay, choice: CueChoice): Promise<boolean> => {
    const phone = routeCues();
    if (!phone || phone === 'missing') return false;
    const turns = turnCues(way.line);
    const asked = phone.goOn({ points: way.line.points, cues: can?.roundabouts ? turns : withoutRounds(turns), leadSec: LEAD_SEC[choice.moment], sameM: way.sameM });
    // Also when the answer comes after the limit: the map shows what the phone runs.
    const follow = asked.then((taken) => {
      if (!taken) return false;
      keepRunningLine(way.line, templateId);
      if (alive.current) setLine(way.line);
      return true;
    }, () => false);
    return withTimeout(follow, START_MS).catch(() => false);
  }, [can, templateId]);

  const retry = useCallback(() => {
    setStage('reading');
    setProblem(undefined);
    setAttempt((n) => n + 1);
  }, []);

  /** Stopped with the button; the screen stays for what comes after it. */
  const end = useCallback(() => {
    setState({ phase: 'none' });
    setStage('done');
  }, []);

  return { line, cues, stage, busy, problem, state, earbuds, saver, can, logged, start, goOn, retry, end };
}
