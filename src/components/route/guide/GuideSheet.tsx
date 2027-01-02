// The sheet under the map while you run: closed it shows what is left with a small height graph, pulled up the whole
// graph with the ground. It follows the finger and is never dragged away, because the run goes on.

import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { climbLeft, climbsOf, groundAt, slopeNow, type Terrain } from '../../../engine/route/turns/terrain';
import { paceOfSpeed, type PaceAim } from '../../../engine/route/turns/paceBand';
import { formatPace } from '../../../engine/running/racePaces';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import type { RoutePoint } from '../../../models/route';
import { useHeartStrap } from '../../../state/heartStrap';
import { guideText } from '../../../text/guide';
import { formatClock } from '../../../utils/clock';
import { formatNumberNL } from '../../../utils/number';
import { usePullSheet } from '../../../utils/usePullSheet';
import { Icon } from '../../core/icons';
import { metresText, percentText } from './guideLook';
import { PaceNow, type Effort } from './PaceNow';
import { StepComing, StepNext, StepNextShort, StepNow, type StepsNow } from './StepNow';
import { ClimbLegend, Fact, GroundLegend, RunButton } from './GuideParts';
import { GroundBand, TerrainGraph } from './TerrainGraph';

const CLOSED_GRAPH = 58;
// On a short phone the map keeps room above the open sheet.
const openGraph = () => Math.round(Math.max(110, Math.min(180, window.innerHeight * 0.2)));
const FLAT_M = 15;
const FLAT_GRAPH = 80;
const SCALE_HEIGHT = 22;
const MORE_HEIGHT = 86;
// On a short phone the height goes into the sheet you pull up, so that the map keeps its room.
const SHORT_PX = 700;
const NEXT_SEC = 30;
// The row of numbers above the graph, the margins and the band of the ground.
const GRAPH_EXTRA = 48;

const grown = (closed: number, open: number): CSSProperties['height'] => `calc(${closed}px + var(--p) * ${open - closed}px)`;

export function GuideSheet({ points, along, terrain, alongM, open, onOpen, markM, onMark, backAtMs, pace, hr, locked, asking, onAsk, stopping, onStop, fresh, steps, target, effort, facts }: {
  points: readonly RoutePoint[];
  along: readonly number[];
  terrain: Terrain;
  alongM: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  markM: number | undefined;
  onMark: (m: number | undefined) => void;
  /** Back at the start, when your pace is known. */
  backAtMs: number | undefined;
  /** Left out by an app that does not know your pace. */
  pace: { speedMps: number | undefined; aim: PaceAim | undefined } | undefined;
  /** For the zones of the chest strap. */
  hr: HeartRateSettings | undefined;
  /** Stopping asks for the code of the phone first. */
  locked: boolean;
  /** Asks once before it stops. */
  asking: boolean;
  onAsk: (asking: boolean) => void;
  stopping: boolean;
  onStop: () => void;
  /** Only for a training in more than one step, in an app that keeps their clock. */
  steps?: StepsNow;
  /** The one heart rate to steer on now. */
  target?: { bpm: number; zone: 1 | 2 | 3 | 4 };
  /** What to hold in a hard piece without a heart rate or pace to steer on. */
  effort?: Effort;
  /** Without a route: what stands in place of how far you still have to go. */
  facts?: ReactNode;
  /** You got a new route: your old one and the way to the start stay near for a while. */
  fresh?: { busy: boolean; home: boolean; toOld: () => void; toStart: () => void };
}) {
  // Flat ground fills only the foot of the graph, so there it stays low.
  const [full] = useState(() => (terrain.highM - terrain.lowM < FLAT_M ? FLAT_GRAPH : openGraph()));
  const [low] = useState(() => window.innerHeight < SHORT_PX);
  // The steps take the place of the height, which you still pull up.
  const short = (low || steps !== undefined) && pace !== undefined;
  const closed = short ? 0 : CLOSED_GRAPH;
  // With the steps too the open sheet would cover the next turn on a short phone.
  const tight = low && steps !== undefined;
  const more = tight ? 0 : MORE_HEIGHT;
  const tall = tight ? FLAT_GRAPH : full;
  const travel = tall - closed + SCALE_HEIGHT + more + (short ? GRAPH_EXTRA : 0);
  const hasGraph = terrain.heights.length > 1;

  const toggle = (next: boolean) => {
    if (!next) onMark(undefined);
    onOpen(next);
  };
  const { sheet, pull } = usePullSheet({ open, travel, onToggle: toggle, still: !hasGraph });

  // Read here and not in the screen, so that a beat every second does not draw the map again.
  const strap = useHeartStrap(pace !== undefined);
  // Without a pace to aim for a strap that drops out keeps its place, so that the sheet and the map do not jump.
  const [beaten, setBeaten] = useState(false);
  if (strap.bpm !== undefined && !beaten) setBeaten(true);
  const back = backAtMs === undefined ? undefined : formatClock(new Date(backAtMs));
  // On a short phone what comes next takes the room of the map only when it is near, or when it waits for your tap.
  const near = low && steps?.all[steps.at] && (open || steps.all[steps.at].part === 'up' || steps.leftSec === undefined || steps.leftSec <= NEXT_SEC);
  const steer = target !== undefined && (strap.bpm !== undefined || beaten);
  const speed = paceOfSpeed(pace?.speedMps);
  const ground = groundAt(terrain, alongM);
  const climb = climbLeft(points, along, alongM);
  const climbs = useMemo(() => climbsOf(terrain), [terrain]);
  const slope = slopeNow(terrain, climbs, alongM);
  const far = slope.inM === undefined ? undefined : metresText(slope.inM);
  return (
    <div
      ref={sheet}
      className="pull-sheet pointer-events-auto rounded-t-3xl border-t px-4"
      style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', touchAction: 'none', paddingBottom: 'max(var(--edge-bottom), 16px)' }}
      {...pull}
    >
      {hasGraph ? (
        <button type="button" aria-expanded={open} aria-label={open ? guideText.less : guideText.more} onClick={() => toggle(!open)} className="mx-auto flex h-11 w-24 items-start justify-center pt-2.5 -mb-5">
          <span className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
        </button>
      ) : <div className="h-4" />}
      {steps && <StepNow steps={steps} />}
      {pace && (
        <div className="mb-3 flex pt-0.5"><PaceNow speedMps={pace.speedMps} aim={pace.aim} back={back} bpm={strap.bpm} beaten={beaten} unsure={strap.loose === true} hr={hr} target={target} effort={effort} byPace={steps?.all[steps.at]?.pace !== undefined} /></div>
      )}
      {/* Above Stoppen, which so never moves away under your finger. */}
      {steps && low && open && !asking && <StepComing steps={steps} />}
      {steps && !low && !asking && (!fresh || !steps.all[steps.at]?.seconds) && <StepNext steps={steps} />}
      {asking ? (
        <div className="flex min-h-14 items-center gap-2" data-still>
          <p className="min-w-0 flex-1 text-base font-semibold leading-snug">{guideText.stopAsk}</p>
          {/* Annuleren stands where Stoppen was, so a double tap by accident ends nothing. */}
          <RunButton filled disabled={stopping} onClick={onStop}>{stopping ? guideText.stopping : guideText.stop}</RunButton>
          <RunButton disabled={stopping} onClick={() => onAsk(false)}>{guideText.cancel}</RunButton>
        </div>
      ) : (
        <div className="flex min-h-14 items-center gap-5">
          {near ? <span data-still className="flex min-w-0 flex-1"><StepNextShort steps={steps} open={open} /></span> : facts ?? <>
          <Fact label={guideText.left} value={formatNumberNL(Math.max(0, terrain.totalM - alongM) / 1000, 1)} unit="km" />
          {steer ? <Fact label={guideText.paceNow} value={speed === undefined ? '…' : formatPace(speed)} unit="/km" /> : back !== undefined && (!pace || pace.aim || beaten || effort) && <Fact label={guideText.backAround} value={back} />}
          </>}
          <span className="ml-auto" data-still><RunButton onClick={() => onAsk(true)}>{locked && <Icon name="slot" size={18} />}{guideText.stop}</RunButton></span>
        </div>
      )}
      {fresh && !asking && (
        <div className="mt-2 flex gap-2" data-still>
          <span className="grid flex-1"><RunButton slim disabled={fresh.busy} onClick={fresh.toOld}>{guideText.oldRoute}</RunButton></span>
          {!fresh.home && <span className="grid flex-1"><RunButton slim disabled={fresh.busy} onClick={fresh.toStart}>{guideText.goToStart}</RunButton></span>}
        </div>
      )}
      {hasGraph && (
        <div className={`mt-1 ${short ? 'pull-size overflow-hidden' : 'pb-1'}`} aria-hidden={short && !open} style={short ? { height: grown(0, tall + SCALE_HEIGHT + more + GRAPH_EXTRA) } : undefined}>
          <div className="flex items-start gap-3">
            <div className="w-[72px] shrink-0 pt-4">
              <p className="whitespace-nowrap text-[13px] leading-[18px]" style={{ color: 'var(--color-ink-dim)' }}>{far ? guideText.slopeIn(`${far.value} ${far.unit}`) : guideText.slopeNow}</p>
              <p className="whitespace-nowrap text-[32px] font-bold leading-10 tabular-nums tracking-tight">{percentText(slope.grade)}<span className="ml-0.5 text-xl">%</span></p>
            </div>
            <div className="min-w-0 flex-1">
              <TerrainGraph terrain={terrain} alongM={alongM} markM={open ? markM : undefined} onMark={open ? onMark : undefined} height={short ? tall : grown(CLOSED_GRAPH, tall)}>
                <div className="mt-1.5"><GroundBand terrain={terrain} height={grown(8, 14)} /></div>
                <div className="pull-size flex items-end justify-between overflow-hidden text-xs tabular-nums" aria-hidden={!open} style={{ height: grown(0, SCALE_HEIGHT), opacity: 'var(--p)', color: 'var(--color-ink-dim)' }}>
                  <span>0</span><span>{formatNumberNL(terrain.totalM / 2000, 1)}</span><span>{guideText.km(formatNumberNL(terrain.totalM / 1000, 1))}</span>
                </div>
              </TerrainGraph>
            </div>
          </div>
          <div className="pull-size overflow-hidden" aria-hidden={!open} style={{ height: grown(0, more), opacity: 'var(--p)' }}>
            <div className="mt-2 flex items-start gap-5">
              {climb !== undefined && climb > 0 && <Fact label={guideText.climbLeft} value={climb} unit="m" />}
              {ground && <Fact label={guideText.ground} value={guideText.grounds[ground]} />}
              <ClimbLegend />
            </div>
            <div className="mt-1.5"><GroundLegend terrain={terrain} /></div>
          </div>
        </div>
      )}
    </div>
  );
}
