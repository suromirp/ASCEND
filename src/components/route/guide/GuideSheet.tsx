// The sheet under the map while you run: closed it shows what is left with a small height graph, pulled up the whole
// graph with the ground. It follows the finger and is never dragged away, because the run goes on.

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { climbLeft, climbsOf, groundAt, slopeNow, type Terrain } from '../../../engine/route/turns/terrain';
import type { PaceAim } from '../../../engine/route/turns/paceBand';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import type { RoutePoint } from '../../../models/route';
import { useHeartStrap } from '../../../state/heartStrap';
import { guideText } from '../../../text/guide';
import { formatClock } from '../../../utils/clock';
import { formatNumberNL } from '../../../utils/number';
import { Icon } from '../../core/icons';
import { metresText, percentText } from './guideLook';
import { PaceNow } from './PaceNow';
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
// The row of numbers above the graph, the margins and the band of the ground.
const GRAPH_EXTRA = 48;
const TAP_PX = 8;
// A quick flick counts, however short: pixels per millisecond over the last moment before you let go.
const FLICK = 0.3;
const FLICK_MS = 80;
// This share of the way is enough to go on by itself.
const ENOUGH = 0.33;

const grown = (closed: number, open: number): CSSProperties['height'] => `calc(${closed}px + var(--p) * ${open - closed}px)`;

export function GuideSheet({ points, along, terrain, alongM, open, onOpen, markM, onMark, backAtMs, pace, hr, locked, asking, onAsk, stopping, onStop }: {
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
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y: number; from: number; p: number; trail: { y: number; t: number }[]; moved: boolean } | null>(null);
  // Flat ground fills only the foot of the graph, so there it stays low.
  const [tall] = useState(() => (terrain.highM - terrain.lowM < FLAT_M ? FLAT_GRAPH : openGraph()));
  const [low] = useState(() => window.innerHeight < SHORT_PX);
  const short = low && pace !== undefined;
  const closed = short ? 0 : CLOSED_GRAPH;
  const travel = tall - closed + SCALE_HEIGHT + MORE_HEIGHT + (short ? GRAPH_EXTRA : 0);
  const hasGraph = terrain.heights.length > 1;

  const place = (p: number, moving: boolean) => {
    sheet.current?.style.setProperty('--p', String(p));
    sheet.current?.setAttribute('data-moving', String(moving));
  };
  useLayoutEffect(() => place(open ? 1 : 0, false), [open]);

  const down = (e: PointerEvent) => {
    if (!hasGraph || (e.target as HTMLElement).closest('[data-still]')) return;
    const from = open ? 1 : 0;
    drag.current = { id: e.pointerId, y: e.clientY, from, p: from, trail: [{ y: e.clientY, t: e.timeStamp }], moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientY - d.y) < TAP_PX) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    d.trail = [...d.trail, { y: e.clientY, t: e.timeStamp }].filter((q) => e.timeStamp - q.t <= FLICK_MS);
    d.p = Math.max(0, Math.min(1, d.from + (d.y - e.clientY) / travel));
    place(d.p, true);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.moved) return;
    const [first] = d.trail.filter((q) => e.timeStamp - q.t <= FLICK_MS);
    const speed = first ? (first.y - e.clientY) / Math.max(16, e.timeStamp - first.t) : 0;
    const next = Math.abs(speed) > FLICK ? speed > 0 : d.from === 0 ? d.p > ENOUGH : d.p > 1 - ENOUGH;
    place(next ? 1 : 0, false);
    if (next !== open) toggle(next);
  };
  const toggle = (next: boolean) => {
    if (!next) onMark(undefined);
    onOpen(next);
  };

  // Read here and not in the screen, so that a beat every second does not draw the map again.
  const strap = useHeartStrap(pace !== undefined);
  // Without a pace to aim for a strap that drops out keeps its place, so that the sheet and the map do not jump.
  const [beaten, setBeaten] = useState(false);
  if (strap.bpm !== undefined && !beaten) setBeaten(true);
  const back = backAtMs === undefined ? undefined : formatClock(new Date(backAtMs));
  const ground = groundAt(terrain, alongM);
  const climb = climbLeft(points, along, alongM);
  const climbs = useMemo(() => climbsOf(terrain), [terrain]);
  const slope = slopeNow(terrain, climbs, alongM);
  const far = slope.inM === undefined ? undefined : metresText(slope.inM);
  return (
    <div
      ref={sheet}
      className="guide-sheet pointer-events-auto rounded-t-3xl border-t px-4"
      style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', touchAction: 'none', paddingBottom: 'max(var(--edge-bottom), 16px)' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {hasGraph ? (
        <button type="button" aria-expanded={open} aria-label={open ? guideText.less : guideText.more} onClick={() => toggle(!open)} className="mx-auto flex h-11 w-24 items-start justify-center pt-2.5 -mb-5">
          <span className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
        </button>
      ) : <div className="h-4" />}
      {pace && (
        <div className="mb-3 flex pt-0.5"><PaceNow speedMps={pace.speedMps} aim={pace.aim} back={back} bpm={strap.bpm} beaten={beaten} unsure={strap.loose === true} hr={hr} /></div>
      )}
      {asking ? (
        <div className="flex min-h-14 items-center gap-2" data-still>
          <p className="min-w-0 flex-1 text-base font-semibold leading-snug">{guideText.stopAsk}</p>
          {/* Annuleren stands where Stoppen was, so a double tap by accident ends nothing. */}
          <RunButton filled disabled={stopping} onClick={onStop}>{stopping ? guideText.stopping : guideText.stop}</RunButton>
          <RunButton disabled={stopping} onClick={() => onAsk(false)}>{guideText.cancel}</RunButton>
        </div>
      ) : (
        <div className="flex min-h-14 items-center gap-5">
          <Fact label={guideText.left} value={formatNumberNL(Math.max(0, terrain.totalM - alongM) / 1000, 1)} unit="km" />
          {back !== undefined && (!pace || pace.aim || beaten) && <Fact label={guideText.backAround} value={back} />}
          <span className="ml-auto" data-still><RunButton onClick={() => onAsk(true)}>{locked && <Icon name="slot" size={18} />}{guideText.stop}</RunButton></span>
        </div>
      )}
      {hasGraph && (
        <div className={`mt-1 ${short ? 'guide-size overflow-hidden' : 'pb-1'}`} aria-hidden={short && !open} style={short ? { height: grown(0, tall + SCALE_HEIGHT + MORE_HEIGHT + GRAPH_EXTRA) } : undefined}>
          <div className="flex items-start gap-3">
            <div className="w-[72px] shrink-0 pt-4">
              <p className="whitespace-nowrap text-[13px] leading-[18px]" style={{ color: 'var(--color-ink-dim)' }}>{far ? guideText.slopeIn(`${far.value} ${far.unit}`) : guideText.slopeNow}</p>
              <p className="whitespace-nowrap text-[32px] font-bold leading-10 tabular-nums tracking-tight">{percentText(slope.grade)}<span className="ml-0.5 text-xl">%</span></p>
            </div>
            <div className="min-w-0 flex-1">
              <TerrainGraph terrain={terrain} alongM={alongM} markM={open ? markM : undefined} onMark={open ? onMark : undefined} height={short ? tall : grown(CLOSED_GRAPH, tall)}>
                <div className="mt-1.5"><GroundBand terrain={terrain} height={grown(8, 14)} /></div>
                <div className="guide-size flex items-end justify-between overflow-hidden text-xs tabular-nums" aria-hidden={!open} style={{ height: grown(0, SCALE_HEIGHT), opacity: 'var(--p)', color: 'var(--color-ink-dim)' }}>
                  <span>0</span><span>{formatNumberNL(terrain.totalM / 2000, 1)}</span><span>{guideText.km(formatNumberNL(terrain.totalM / 1000, 1))}</span>
                </div>
              </TerrainGraph>
            </div>
          </div>
          <div className="guide-size overflow-hidden" aria-hidden={!open} style={{ height: grown(0, MORE_HEIGHT), opacity: 'var(--p)' }}>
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
