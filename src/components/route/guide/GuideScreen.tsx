// The full map of a guided run, from the start to the finish. It stands over the app like a navigation app of its own.
// No sheetRef: you drag a map and a sheet here, so the screen itself does not close on a swipe.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { TurnLine } from '../../../models/turnCue';
import { bearing, cumulative } from '../../../engine/route/routeGeometry';
import { zoomEnd } from '../../../engine/route/turns/guideCamera';
import { GUIDE_ATTRIBUTION, isDarkOutside } from '../../../engine/route/turns/guideMap';
import { resolveCueChoice, type CueChoice } from '../../../engine/route/turns/cueChoice';
import type { OtherWay } from '../../../engine/route/turns/otherWays';
import { resolveRouteStart } from '../../../engine/route/routeStart';
import { pastJump, pieceAhead } from '../../../engine/route/turns/newRoute';
import { paceAim, type PaceAim } from '../../../engine/route/turns/paceBand';
import { zoneAim } from '../../../engine/body/heartRateZones';
import type { RunStep } from '../../../engine/running/runSteps';
import { pointAt, terrainOf } from '../../../engine/route/turns/terrain';
import { judgmentOptions, pacesFromLogs } from '../../../engine/running/testJudgment';
import { routeCues } from '../../../integrations/routeCues';
import { useAppData } from '../../../state/useAppData';
import { guideZoom } from '../../../storage/route/guideZoom';
import { setTestMode, testModeOn } from '../../../storage/route/testMode';
import { guideText } from '../../../text/guide';
import { useAppHold } from '../../../utils/useAppHold';
import { useSheetClose } from '../../../utils/useSheetClose';
import { useMotionMode } from '../../core/motion';
import { Portal } from '../../core/Portal';
import { CueChoiceView } from './CueChoiceView';
import { CueLegend } from './CueLegend';
import { metresText } from './guideLook';
import { GuideMap } from './GuideMap';
import type { GuideMapView } from './guideMapView';
import { MapRound, MapSize, RunButton } from './GuideParts';
import { GuideSheet } from './GuideSheet';
import { GuideStart, type GuidePanel } from './GuideStart';
import { ShareLastRun } from './RunLogs';
import { RunPills } from './RunPills';
import { SoundPanel, SoundSign } from './SoundPanel';
import { stopRun } from './stopRun';
import { TestRuns } from './TestRuns';
import { TurnStrip } from './TurnStrip';
import { useGuidedRun } from './useGuidedRun';
import { useNewRoute } from './useNewRoute';
import { useOtherWays } from './useOtherWays';
import { useRunSteps } from './useRunSteps';
import { useRunSound } from './useRunSound';

// So near the line its own direction says where to go, not the way to it.
const ON_IT_M = 20;
// On a hill a turn of the route counts only when you run up to it.
const NEAR_TURN_M = 60;

export function GuideScreen({ loop, running, templateId, sessionId, kept, onClose }: { loop: readonly RoutePoint[]; running: TurnLine | undefined; /** The training it is for. */ templateId?: string; sessionId?: string; /** The steps the phone is already counting. */ kept?: RunStep[]; onClose: () => void }) {
  const { settings, updateSettings, sessionLogs, templates } = useAppData();
  // From the start on these stay: the phone counts them, also when a sync changes your paces meanwhile.
  const [held, setHeld] = useState(kept);
  const steps = useRunSteps(templateId, sessionId, held);
  const run = useGuidedRun(loop, running, settings.routeAvoidBigRoads !== false, templateId, steps);
  const { stage, state } = run;
  if (!held && steps && (stage === 'starting' || stage === 'running')) setHeld(steps);
  const points = run.line?.points ?? loop;
  const along = useMemo(() => cumulative([...points]), [points]);
  const terrain = useMemo(() => terrainOf(points), [points]);
  const [choice, setChoice] = useState(() => resolveCueChoice(settings.routeCues));
  // Over the start: what you hear, what it means, and the runs of the test mode. Back goes to the one before.
  const [panels, setPanels] = useState<GuidePanel[]>([]);
  const [test, setTest] = useState(testModeOn);
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState<'busy' | 'failed'>();
  const [asking, setAsking] = useState(false);
  const [tilted, setTilted] = useState(false);
  const [free, setFree] = useState(false);
  const [size, setSize] = useState(guideZoom);
  const [markM, setMarkM] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<GuideMapView>();
  const [night, setNight] = useState(() => isDarkOutside(points[0], new Date()));
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const above = useRef<HTMLDivElement>(null);
  const aim = useMemo(() => paceAim(templateId, pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces), [templateId, sessionLogs, settings, templates]);
  const going = stage === 'running';
  const at = state.step;
  // The phone follows you up and down; the route draws the hill as often as it likes.
  const onHill = going && run.can?.hills === true && at !== undefined && steps?.[at]?.hill === true;
  const others = useOtherWays(run.line, terrain.totalM, state, going && run.can?.otherWay === true && !onHill, settings.routeAvoidBigRoads !== false, takeWay);
  // With "Ongeveer" your exact place never leaves the phone.
  const newWay = settings.routeNewWay !== false && resolveRouteStart(settings.routeStart) !== 'approx';
  const fresh = useNewRoute(run.line, state, {
    can: going && run.can?.newRoute === true,
    wanted: newWay,
    quiet: settings.routeAvoidBigRoads !== false,
    take: (route) => run.goOn(route, choice),
    takeByHand: async (route) => ((await unlocked()) ? run.goOn(route, choice) : undefined),
  });
  const counted = going && steps && steps.length > 1 && at !== undefined ? { all: steps, at, leftSec: state.stepLeftSec, goneSec: state.stepSec ?? 0, goneM: state.stepM, onNext: () => void nextStep(at) } : undefined;
  const sound = useRunSound(choice, state.silent === true, choose, counted?.all, run.can?.saysLonger);
  // Without the clock of the phone nobody knows in which step you are.
  const now = counted ? steps?.[counted.at] : steps?.length === 1 ? steps[0] : undefined;
  const bpm = now && !now.free && !now.pace && now.zone <= 3 ? zoneAim(now.zone, settings.heartRate) : undefined;
  const target = now && bpm !== undefined ? { bpm, zone: now.zone } : undefined;
  const aimNow: PaceAim | undefined = !counted ? aim : now?.pace ? { range: now.pace, zone: now.zone === 1 ? 2 : now.zone, whole: true } : aim?.whole && now?.part === 'easy' ? aim : undefined;
  // Without one heart rate or a pace to hold: the zone the hard piece is in, or how it has to feel.
  const effort = !now || now.pace || now.free ? (now?.part === 'stride' ? { feel: guideText.steps.feel } : undefined) : bpm === undefined && now.zone === 4 ? { zone: now.zone } : undefined;
  const still = useMotionMode() !== 'full';
  // During a run the back button asks first, as Stoppen does.
  const { closing, requestClose } = useSheetClose(onClose, 200, () => {
    if (!going && panels.length > 0) {
      back();
      return false;
    }
    if (going && sound.open) sound.close();
    else if (going && open) closeGraph();
    else if (going && asking) setAsking(false);
    else if (going) void askStop();
    return !going && stage !== 'starting';
  });
  useAppHold(going || stage === 'starting');

  // Above the lock screen you only look: stopping asks for the code of the phone first.
  async function unlocked() {
    const phone = routeCues();
    return !phone || phone === 'missing' || (await phone.unlock());
  }
  // The settings of the phone stand behind its lock.
  async function openSaver() {
    const phone = routeCues();
    if (phone && phone !== 'missing' && (await unlocked())) await phone.openSaver();
  }
  async function askStop() {
    if (await unlocked()) setAsking(true);
  }
  async function nextStep(from: number) {
    const phone = routeCues();
    if (phone && phone !== 'missing') await phone.nextStep(from);
  }
  async function stop() {
    if (!(await unlocked())) return;
    setStopping('busy');
    if (await stopRun()) return run.logged ? run.end() : onClose();
    setStopping('failed');
    setAsking(false);
  }
  // Another route asks for the code, as stopping does.
  async function takeWay(way: OtherWay, inTime: () => boolean) {
    return (await unlocked()) && inTime() ? run.goOn(way, choice) : undefined;
  }
  function choose(chosen: CueChoice) {
    setChoice(chosen);
    void updateSettings({ routeCues: chosen }).catch(() => undefined);
  }
  const show = (panel: GuidePanel) => setPanels((open) => [...open, panel]);
  const back = () => setPanels((open) => open.slice(0, -1));
  function closeGraph() {
    setOpen(false);
    setMarkM(undefined);
  }

  useEffect(() => {
    const timer = setInterval(() => setNight(isDarkOutside(points[0], new Date())), 60_000);
    return () => clearInterval(timer);
  }, [points]);

  const panel = panels[panels.length - 1];
  const ended = stage === 'done' && state.phase === 'done';
  const alongM = ended ? terrain.totalM : going ? Math.min(terrain.totalM, pastJump(run.line, state.alongM ?? 0)) : 0;
  const me = state.lat !== undefined && state.lon !== undefined ? { lat: state.lat, lon: state.lon } : undefined;
  const found = going && state.found === true;
  const off = going && state.phase === 'off';
  // Never the place where you left it: that lies behind you.
  const ahead = off && me ? pieceAhead(run.line ?? { points }, along, { me, alongM, found }) : undefined;
  const next = going && state.nextM !== undefined ? (state.alongM ?? 0) + state.nextM : undefined;
  const turnM = state.nextKey === 'end' ? undefined : next;

  useEffect(() => {
    view?.show({ alongM, me, accuracyM: state.accuracyM, heading: state.bearing, off, backM: ahead?.m, turnM, found, ended });
    // The place itself, not the new object of every message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, alongM, me?.lat, me?.lon, state.bearing, off, turnM, found, ended]);
  useEffect(() => {
    view?.camera(!found || open ? 'whole' : free ? 'free' : 'follow');
  }, [view, found, open, free]);
  useEffect(() => view?.tilt(tilted), [view, tilted]);
  useEffect(() => view?.mark(markM), [view, markM]);

  const waysKey = others.ways.map((w) => `${Math.round(w.sameM)}:${w.minutes}`).join(' ');
  useEffect(() => {
    view?.ways(others.ways.map((w) => ({ way: w.way, text: guideText.wayMinutes(w.minutes), label: guideText.takeWay(w.minutes) })), (i) => others.choose(others.ways[i]));
    // Only when there are other ones: the buttons stay the same under your finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, waysKey, others.choose]);

  // The map keeps clear of what lies over it, once the sheet has come to rest.
  useEffect(() => {
    const measure = () => {
      const sheetTop = bottom.current?.getBoundingClientRect().top ?? 0;
      const corners = [...(above.current?.querySelectorAll('[data-corner]') ?? [])].map((el) => el.getBoundingClientRect()).map((box) => ({ left: box.left, right: box.right, high: sheetTop - box.top }));
      view?.insets(top.current?.offsetHeight ?? 0, bottom.current?.offsetHeight ?? 0, corners);
    };
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 120);
    });
    let timer = setTimeout(measure, 0);
    if (top.current) observer.observe(top.current);
    if (bottom.current) observer.observe(bottom.current);
    if (above.current) observer.observe(above.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [view, stage, panel]);

  const strip = () => {
    if (state.phase === 'waiting') return <TurnStrip title={guideText.waiting} sub={guideText.waitingSub} />;
    if (state.phase === 'lost') return <TurnStrip title={guideText.cues.lost} sub={guideText.lostSub} />;
    if (off && state.backwards) {
      const home = state.homeM === undefined ? undefined : metresText(state.homeM);
      const far = home && `${home.value} ${home.unit}`;
      if (state.turned) return <TurnStrip alert title={far ? guideText.toStart : guideText.cues.wrongWay} sub={far ? guideText.leftTo(far) : guideText.followBack} />;
      return <TurnStrip alert sign="wrongWay" title={guideText.cues.wrongWay} sub={far ? guideText.homeOver(far) : guideText.wrongWaySub} />;
    }
    if (off) {
      const far = ahead && metresText(ahead.far);
      const way = me && ahead ? (ahead.far > ON_IT_M ? bearing(me, pointAt(points, along, ahead.m)) : bearing(pointAt(points, along, ahead.m), pointAt(points, along, ahead.m + ON_IT_M))) : 0;
      const turnDeg = way - (state.bearing ?? way);
      // The new route is there; you only have to turn onto it.
      if (fresh.turning && fresh.taken && !fresh.busy) return <TurnStrip sign="off" title={fresh.taken.home ? guideText.toStart : guideText.newRoute} sub={guideText.followNew} turnDeg={turnDeg} />;
      return <TurnStrip alert sign="off" title={guideText.cues.off} sub={fresh.busy ? guideText.newRouteBusy : far ? guideText.backOver(`${far.value} ${far.unit}`) : guideText.offSub} turnDeg={turnDeg} />;
    }
    const key = state.nextKey ?? 'end';
    if (onHill && (key === 'end' || (state.nextM ?? 0) > NEAR_TURN_M)) return <TurnStrip icon="heuvel" title={guideText.steps.hill} sub={guideText.steps.hillSub} />;
    return <TurnStrip sign={key} metres={state.nextM} sub={key === 'end' ? guideText.finish : guideText.cues[key]} />;
  };

  return (
    <Portal>
      <div role="dialog" aria-label={guideText.screen} className={`fixed inset-0 z-[60] overflow-hidden ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} style={{ background: 'var(--color-bg)', color: 'var(--color-ink)' }}>
        <GuideMap points={points} jumps={run.line?.jumps} night={night} still={still} onView={(next) => {
          setView(next);
          // A new map, after sunset, does not know where you had dragged the old one.
          setFree(false);
        }} onSize={setSize} onFree={() => setFree(true)} onFailed={setFailed} />
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: 'calc(env(safe-area-inset-top, 0px) + 12px)', background: 'linear-gradient(var(--color-bg), transparent)' }} />
        <div ref={top} className="absolute inset-x-0 top-0 px-3" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}>
          {going ? strip() : <MapRound label={guideText.close} icon="sluiten" onClick={requestClose} />}
          {going && !open && <RunPills state={state} onSaver={() => void openSaver()} fresh={off ? undefined : fresh.taken} />}
          {going && fresh.failed && <p role="alert" className="mt-2 rounded-xl px-4 py-3 text-sm leading-snug" style={{ background: 'var(--color-bg)', color: 'var(--color-warning)' }}>{guideText.newRouteFailed}</p>}
          {going && stopping === 'failed' && <p role="alert" className="mt-2 rounded-xl px-4 py-3 text-sm leading-snug" style={{ background: 'var(--color-bg)', color: 'var(--color-warning)' }}>{guideText.stopFailed}</p>}
          {going && others.refused && <p role="alert" className="mt-2 rounded-xl px-4 py-3 text-sm leading-snug" style={{ background: 'var(--color-bg)', color: 'var(--color-warning)' }}>{others.refused === 'passed' ? guideText.wayPassed : guideText.wayRefused}</p>}
          {failed && <p role="status" className="mt-2 rounded-xl px-4 py-3 text-sm leading-snug" style={{ background: 'var(--color-bg)', color: 'var(--color-ink)' }}>{guideText.mapFailed}</p>}
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0">
          <div ref={above} className="flex items-end justify-between px-3 pb-3">
            <span className="flex flex-col items-start gap-2">
              {found && !open && <MapSize end={zoomEnd(size)} onStep={(step) => view?.resize(step)} />}
              <span data-corner className="rounded px-1.5 text-xs" style={{ background: 'color-mix(in srgb, var(--color-bg) 78%, transparent)', color: 'var(--color-ink-dim)' }}>{GUIDE_ATTRIBUTION}</span>
            </span>
            {going && !open && (
              <span data-corner className="flex flex-col gap-2">
                {found && free && <MapRound label={guideText.recentre} onClick={() => setFree(false)}><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="5.5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></svg></MapRound>}
                {run.can?.changeSound && <MapRound label={guideText.sound} on={sound.open} onClick={sound.toggle}><SoundSign sound={sound.now} /></MapRound>}
                {found && <MapRound label={tilted ? guideText.flat : guideText.tilt} onClick={() => { setTilted(!tilted); setFree(false); }}>{tilted ? '2D' : '3D'}</MapRound>}
              </span>
            )}
          </div>
          {going && sound.open && !open && <SoundPanel now={sound.now} busy={sound.busy} problem={sound.problem} onPick={(next) => void sound.pick(next)} />}
          <div ref={bottom}>
            {going ? (
              <GuideSheet points={points} along={along} terrain={terrain} alongM={alongM} open={open} onOpen={setOpen} markM={markM} onMark={setMarkM} backAtMs={off ? undefined : state.backAtMs} pace={run.can?.changeSound ? { speedMps: state.speedMps, aim: aimNow } : undefined} steps={counted} target={target} effort={effort} hr={settings.heartRate} locked={state.locked === true} asking={asking} onAsk={(on) => (on ? void askStop() : setAsking(false))} stopping={stopping === 'busy'} onStop={() => void stop()} fresh={fresh.taken && { busy: fresh.busy, home: fresh.taken.home === true, toOld: fresh.toOld, toStart: fresh.toStart }} />
            ) : (
              <div key={panel ?? 'start'} className="pointer-events-auto max-h-[78dvh] overflow-y-auto rounded-t-3xl border-t px-5 pt-5" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', paddingBottom: 'max(var(--edge-bottom), 16px)' }}>
                {stage === 'done' ? (
                  <div className="flex flex-col gap-4">
                    <h2 className="font-display text-[26px] leading-8">{ended ? guideText.cues.end : guideText.stopped}</h2>
                    <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{state.phase === 'stopped' ? `${guideText.stoppedSub} ` : ''}{guideText.notRecorded}</p>
                    {run.logged && <ShareLastRun />}
                    <RunButton onClick={requestClose}>{guideText.done}</RunButton>
                  </div>
                ) : panel === 'legend' ? <CueLegend choice={choice} onBack={back} /> : panel === 'runs' ? <TestRuns onBack={back} /> : panel === 'cue' ? (
                  <CueChoiceView
                    choice={choice}
                    metres={run.can?.spokenMetres === true}
                    onLegend={() => show('legend')}
                    onBack={back}
                    onChange={choose}
                  />
                ) : (
                  <GuideStart points={points} along={along} terrain={terrain} turns={run.cues.length} around={run.cues.filter((c) => c.key === 'around').length} newWay={run.can?.newRoute === true && newWay} stage={stage} step={run.step} problem={run.problem} choice={choice} earbuds={run.earbuds} saver={run.saver} onSaver={() => void openSaver()} canTest={run.can?.testMode} heart={run.can?.heartLog === true} test={test} onTest={(on) => setTest(setTestMode(on) && on)} onStart={() => void run.start(choice, test && run.can?.testMode === true, settings.heartRate)} onRetry={run.retry} onOpen={show} />
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}
