// The course of a guided run: reading the turns, starting on the phone, following and stopping.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { TurnLine } from '../../../models/turnCue';
import { zoneBar } from '../../../engine/body/liveZone';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import { LEAD_SEC, cueLabels, soundsMissing, type CueChoice } from '../../../engine/route/turns/cueChoice';
import { beginsBehind, jumpEnds } from '../../../engine/route/turns/newRoute';
import type { OtherWay } from '../../../engine/route/turns/otherWays';
import { turnCues, withoutRounds } from '../../../engine/route/turns/turnCues';
import type { RunStep } from '../../../engine/running/runSteps';
import { cueSounds, longerSounds, stepSounds } from '../../../integrations/cueSounds';
import { requestFineAppLocationPermission } from '../../../integrations/geolocation';
import { notificationPort } from '../../../integrations/notifications';
import { noWaysHere } from '../../../integrations/phoneRoutes';
import { routeCues, type GuidedState } from '../../../integrations/routeCues';
import { foundTurns } from '../../../storage/route/foundTurns';
import { forgetRunningLine, keepRunningLine } from '../../../state/guidedRun';
import { followTurns, type TurnStep } from '../../../state/routeTurns';
import { guideText } from '../../../text/guide';
import { locale } from '../../../text/language';
import { withTimeout } from '../../../utils/withTimeout';
import { NOTICE_SIGNS } from './guideLook';

export type GuideStage = 'reading' | 'unread' | 'ready' | 'starting' | 'running' | 'done';

// Someone reads the question of the phone before answering it.
const ASK_MS = 60_000;
const START_MS = 15_000;

export function useGuidedRun(loop: readonly RoutePoint[], running: TurnLine | undefined, quiet: boolean, templateId?: string, steps?: RunStep[], free?: 'new' | 'running') {
  const [kept] = useState(() => {
    const found = running || free ? undefined : foundTurns(loop);
    return found?.whole ? found.line : undefined;
  });
  const known = running ?? kept;
  const [line, setLine] = useState(known);
  const [stage, setStage] = useState<GuideStage>(running || free === 'running' ? 'running' : known || free ? 'ready' : 'reading');
  const [step, setStep] = useState<TurnStep>('turns');
  const [problem, setProblem] = useState<string>();
  const [state, setState] = useState<GuidedState>({ phase: 'waiting' });
  const [earbuds, setEarbuds] = useState(true);
  // What the installed app can do; an older one leaves both out.
  const [can, setCan] = useState<{ testMode: boolean; heartLog: boolean; spokenMetres: boolean; changeSound: boolean; otherWay: boolean; newRoute: boolean; roundabouts: boolean; steps: boolean; saysLonger: boolean; hills: boolean; freeRun: boolean }>();
  const [saver, setSaver] = useState(false);
  // The phone kept this run, so there is something to share afterwards.
  const [logged, setLogged] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);
  // The way you run now: you may have turned round while a new route was sought.
  const heading = useRef<number>(undefined);
  useEffect(() => {
    heading.current = state.bearing;
  });
  const cues = useMemo(() => (line ? turnCues(line) : []), [line]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (known || free) return;
    return followTurns(loop, quiet, (now, answer) => {
      setStep(now);
      if (!answer) return;
      if (answer.ok) {
        setLine(answer.line);
        setStage('ready');
        return setProblem(undefined);
      }
      setStage('unread');
      setProblem(answer.reason === 'offline' || noWaysHere(loop) ? guideText.offline : answer.reason === 'busy' ? guideText.busy : guideText.noTurns);
    });
  }, [loop, known, free, attempt, quiet]);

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
        setCan({ testMode: c.testMode === true, heartLog: c.heartLog === true, spokenMetres: c.spokenMetres === true, changeSound: c.changeSound === true, otherWay: c.otherWay === true, newRoute: c.newRoute === true, roundabouts: c.roundabouts === true, steps: c.steps === true, saysLonger: c.saysLonger === true, hills: c.hills === true, freeRun: c.freeRun === true });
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

  const start = useCallback(async (choice: CueChoice, test: boolean, hr?: HeartRateSettings) => {
    const phone = routeCues();
    if (!(line || free) || !phone || phone === 'missing') return;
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
      const withSteps = phoneCan.steps && steps && steps.length > 1 ? steps : undefined;
      const started = await withTimeout(
        phone.start({
          points: line?.points ?? [],
          ...(line ? {} : { free: true as const }),
          cues: phoneCan.roundabouts ? cues : withoutRounds(cues),
          sounds: { ...sounds, ...(withSteps ? stepSounds(choice, withSteps, sounds) : {}), ...(phoneCan.saysLonger ? longerSounds(choice, sounds) : {}) },
          ...(withSteps ? { steps: withSteps.map((s) => s.seconds ?? 0), ...(phoneCan.hills && withSteps.some((s) => s.hill) ? { hills: withSteps.map((s) => s.hill === true) } : {}) } : {}),
          vibrate: choice.vibrate,
          leadSec: LEAD_SEC[choice.moment],
          language: locale(),
          ...(test ? { log: { app: __APP_VERSION__, built: __BUILD_TIME__, language: locale(), ...choice, ...(phoneCan.heartLog ? { zones: zoneBar(0, hr)?.parts.map((p) => p.from) } : {}) } } : {}),
          texts: { testMode: guideText.testMode, channel: guideText.channel, stop: guideText.stop, waiting: guideText.waiting, distance: guideText.overMetres, distanceKm: guideText.overKm, left: guideText.leftKm, back: guideText.backAt, ran: guideText.free.ranKm, toStart: guideText.free.awayFrom, saver: guideText.saverNotice, labels: { ...cueLabels() } },
          signs: NOTICE_SIGNS,
        }),
        START_MS,
      );
      if (!started) return refuse(guideText.refused);
      if (!alive.current) return void phone.stop().catch(() => undefined);
      keepRunningLine(line, templateId, steps);
      setLogged(false);
      setState({ phase: 'waiting' });
      setStage('running');
    } catch {
      // It may still start after the limit; then nobody would see it.
      void phone.stop().catch(() => undefined);
      refuse(guideText.refused);
    }
  }, [line, free, cues, templateId, steps]);

  /** The run goes on on another line; the phone first, so that the map never shows what you do not hear. */
  const goOn = useCallback(async (way: Pick<OtherWay, 'line' | 'sameM'> & { longM?: number; backM?: number }, choice: CueChoice): Promise<boolean> => {
    const phone = routeCues();
    if (!phone || phone === 'missing') return false;
    const turns = turnCues(way.line);
    const jumps = jumpEnds(way.line);
    const behind = beginsBehind(way.line, way.sameM, heading.current);
    // With the phone in your pocket you do not see why it turns you round, or that it is a long way.
    const why = !can?.saysLonger ? undefined : behind && way.backM !== undefined ? ({ say: 'aroundBack', sayM: way.backM } as const) : way.longM !== undefined ? ({ say: behind ? 'aroundLonger' : 'longer', sayM: way.longM } as const) : undefined;
    const say = why ? { say: why.say, sayM: Math.round(why.sayM / 50) * 50 } : behind ? { say: 'around' as const } : {};
    const asked = phone.goOn({ points: way.line.points, cues: can?.roundabouts ? turns : withoutRounds(turns), leadSec: LEAD_SEC[choice.moment], sameM: way.sameM, ...(jumps.length > 0 ? { jumps } : {}), ...say });
    // Also when the answer comes after the limit: the map shows what the phone runs.
    const follow = asked.then((taken) => {
      if (!taken) return false;
      keepRunningLine(way.line, templateId, steps);
      if (alive.current) setLine(way.line);
      return true;
    }, () => false);
    return withTimeout(follow, START_MS).catch(() => false);
  }, [can, templateId, steps]);

  const retry = useCallback(() => {
    setStage('reading');
    setProblem(undefined);
    setAttempt((n) => n + 1);
  }, []);

  // Back on the network it goes on by itself.
  useEffect(() => {
    if (stage !== 'unread' || problem !== guideText.offline) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [stage, problem, retry]);

  /** Stopped with the button; the screen stays for what comes after it. */
  const end = useCallback(() => {
    setState({ phase: 'none' });
    setStage('done');
  }, []);

  return { line, cues, stage, step, problem, state, earbuds, saver, can, logged, start, goOn, retry, end };
}
