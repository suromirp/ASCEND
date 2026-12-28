// The screen "Run in detail", full screen above the log sheet. The run itself stays in view at the top and folds while
// you scroll; below it the run in words, tiles that open in place, and every number. The engine does the calculating.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SessionLog } from '../../../models/training';
import { fromFile } from '../../../engine/history/logSource';
import { minutesText } from '../../../engine/integrations/activityText';
import { isIndoorLog } from '../../../engine/history/sports';
import { clock } from '../../../engine/running/detailView/detailText';
import { edgePauseLine, heartNote, sourceLine } from '../../../engine/running/detailView/detailLines';
import { pieceOf, spotAt } from '../../../engine/running/detailView/runPieces';
import { runReadout, type ReadSubject } from '../../../engine/running/detailView/runReadout';
import { readsInsight } from '../../../engine/running/meaningCard';
import { judgmentOptions, testState } from '../../../engine/running/testJudgment';
import { useAppData } from '../../../state/AppDataContext';
import { runDetailText } from '../../../text/runDetail';
import { formatDateNL } from '../../../utils/dates';
import { isNum } from '../../../utils/guards';
import { useSheetClose } from '../../../utils/useSheetClose';
import { Portal } from '../../core/Portal';
import { Card } from '../../core/ui';
import { TestVerdictCard } from '../TestVerdictCard';
import { useDetailsOn } from '../useRunInsight';
import { RunCompare } from './RunCompare';
import { RunDetailInsight } from './RunDetailInsight';
import { RunEmpty } from './RunEmpty';
import { graphSize, type ExtraLine } from './graphSize';
import { RunGraph } from './RunGraph';
import { RunPieceList, type PieceKind } from './RunPieceList';
import { RunStretchCards } from './RunStretchCards';
import { RunTileGrid } from './RunTileGrid';
import { LineChips, Readout, RunTop } from './RunTop';
import { useElementSize } from './useElementSize';
import { useRemembered } from './useRemembered';
import { useRunDetailView, type RunDetailView } from './useRunDetailView';

const dim = { color: 'var(--color-ink-dim)' };
const text = runDetailText;
// The graph folds slower than you scroll, so the page below never runs into it.
const FOLD_PER_PX = 0.8;
// The row with the extra lines, in pixels; it folds away too.
const CHIPS = 56;

interface Choice { kind: PieceKind | 'stretch'; index: number }

export function RunDetailScreen({ logId, templateName, onClose }: { logId: string; templateName: string; onClose: () => void }) {
  const { sessionLogs } = useAppData();
  const { closing, requestClose } = useSheetClose(onClose, 200);
  const log = sessionLogs.find((l) => l.id === logId);
  // A log deleted while this is open closes the screen.
  useEffect(() => {
    if (!log) onClose();
  }, [log, onClose]);

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-[70] overflow-y-auto ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
        style={{ background: 'var(--color-bg)' }}
        role="dialog"
        aria-label={text.screen}
        // useOverlayA11y lets Escape click the top layer; without this backdrop click Escape did nothing here.
        onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}
      >
        <div className="mx-auto max-w-md pb-16">
          {log && <Page log={log} title={templateName} onClose={requestClose} />}
        </div>
      </div>
    </Portal>
  );
}

function Page({ log, title, onClose }: { log: SessionLog; title: string; onClose: () => void }) {
  const view = useRunDetailView(log);
  const eyebrow = [formatDateNL(log.completedDate), view ? clock(view.totals.sec) : minutesText(log.durationMinutes), isIndoorLog(log) ? text.treadmill : undefined].filter(Boolean).join(' · ');
  if (!view) return <RunEmpty log={log} eyebrow={eyebrow} title={title} onBack={onClose} />;
  return <Filled log={log} view={view} eyebrow={eyebrow} title={title} onClose={onClose} />;
}

function Filled({ log, view, eyebrow, title, onClose }: { log: SessionLog; view: RunDetailView; eyebrow: string; title: string; onClose: () => void }) {
  const { has, toggle } = useRemembered();
  const [choice, setChoice] = useState<Choice | null>(null);
  // Who has once chosen a block knows what the blocks are; the line about them stays until the next visit.
  const [explain] = useState(() => !has('knows'));
  const pick = useCallback((kind: Choice['kind'], index: number) => {
    if (!has('knows')) toggle('knows');
    setChoice((now) => (now?.kind === kind && now.index === index ? null : { kind, index }));
  }, [has, toggle]);
  return (
    <>
      <FoldingRun view={view} eyebrow={eyebrow} title={title} choice={choice} onPick={pick} has={has} toggle={toggle} onClose={onClose} />
      <Below log={log} view={view} explain={explain} choice={choice} onPick={pick} has={has} toggle={toggle} />
    </>
  );
}

interface Shared {
  view: RunDetailView;
  choice: Choice | null;
  onPick: (kind: Choice['kind'], index: number) => void;
  has: (key: string) => boolean;
  toggle: (key: string) => void;
}

// Scrolling and a finger over the graph change only this part, so the page below is not drawn again with every step.
function FoldingRun({ view, eyebrow, title, choice, onPick, has, toggle, onClose }: Shared & { eyebrow: string; title: string; onClose: () => void }) {
  const { settings } = useAppData();
  const hr = settings.heartRate;
  const { rd, bars, laps, stretches } = view;
  const [spot, setSpot] = useState<number | null>(null);

  const extras = (['cadence', 'powerW'] as const).filter((key) => (key !== 'cadence' || view.cadenceOn) && (rd.line[key] ?? []).some(isNum));
  const lanes = extras.filter((key) => has(`line.${key}`));
  const chips = extras.length > 0 && has('lines');

  // The full height of the top keeps its place in the page, so nothing below jumps while it folds.
  const [measure, , headHeight] = useElementSize();
  const size = graphSize(lanes.length);
  const chipsFull = chips ? CHIPS : 0;
  const folds = size.fold + chipsFull;
  const end = Math.ceil(folds / FOLD_PER_PX);
  const place = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(0);
  useEffect(() => {
    const page = place.current?.closest('[role=dialog]');
    if (!page) return;
    // Past the end nothing folds any more, so the value stays and nothing is drawn.
    const read = () => setScrolled(Math.max(0, Math.min(end, page.scrollTop)));
    read();
    page.addEventListener('scroll', read, { passive: true });
    return () => page.removeEventListener('scroll', read);
  }, [end]);
  const fold = Math.min(1, (scrolled * FOLD_PER_PX) / folds);

  // The row of lines folds away while you scroll, so a tap down the page first goes back to where you can see it.
  function openLines() {
    const folded = fold > 0.5;
    if (folded) place.current?.closest('[role=dialog]')?.scrollTo({ top: 0 });
    if (!folded || !chips) toggle('lines');
  }

  const subject = useMemo((): ReadSubject => {
    if (spot !== null) return { kind: 'spot', spot: spotAt(rd.line, spot), sec: rd.line.timeSec[spot] };
    if (choice?.kind === 'stretch' && stretches[choice.index]) return { kind: 'piece', piece: stretches[choice.index], label: text.read.piece, timed: stretches[choice.index].timed };
    if (choice?.kind === 'km') {
      const k = rd.kms.find((x) => x.index === choice.index);
      if (k) return { kind: 'piece', piece: pieceOf(k), label: text.read.km, ...(k.partial ? {} : { name: `km ${k.index}` }) };
    }
    if (choice?.kind === 'lap') {
      const l = laps.find((x) => x.index === choice.index);
      const name = bars?.by === 'lap' ? bars.bars.find((b) => b.index === choice.index)?.label : undefined;
      const word = l?.kind === 'work' ? (view.hills ? text.read.hill : text.read.work) : l?.kind === 'recovery' ? text.read.recovery : text.read.lap;
      if (l) return { kind: 'piece', piece: pieceOf(l), label: word, ...(name ? { name } : {}) };
    }
    return { kind: 'whole', totals: view.totals };
  }, [spot, choice, rd, stretches, laps, bars, view.hills, view.totals]);
  const range = subject.kind === 'piece' ? { startM: subject.piece.startM, endM: subject.piece.endM } : undefined;

  return (
    <>
      <div ref={place} className="sticky top-0 z-10 h-0">
        <div className="absolute inset-x-0 top-0">
          <RunTop measure={measure} eyebrow={eyebrow} title={title} onBack={onClose} onLines={extras.length > 0 ? openLines : undefined} linesOpen={chips}>
            <Readout cells={runReadout(rd, subject, hr)} chosen={subject.kind !== 'whole'} />
          </RunTop>
          {chips && (
            <div className="overflow-hidden" style={{ height: CHIPS * (1 - fold), opacity: 1 - fold, background: 'var(--color-bg)' }} inert={fold > 0.5}>
              <LineChips options={[...extras]} on={lanes} onToggle={(key: ExtraLine) => toggle(`line.${key}`)} />
            </div>
          )}
          <RunGraph rd={rd} bars={bars} band={view.band} best={view.best} range={range} spot={spot} lanes={lanes} fold={fold} hr={hr} onSpot={setSpot} onPick={(i) => onPick(bars?.by ?? 'km', i)} />
          <div className="pointer-events-none h-3.5" style={{ background: 'linear-gradient(var(--color-bg), transparent)' }} aria-hidden="true" />
        </div>
      </div>
      <div style={{ height: headHeight + chipsFull + size.full }} aria-hidden="true" />
    </>
  );
}

function Below({ log, view, explain, choice, onPick, has, toggle }: Shared & { log: SessionLog; explain: boolean }) {
  const { sessionLogs, settings, templates } = useAppData();
  const hr = settings.heartRate;
  const { rd, bars, kind } = view;
  const isTest = kind === 'test';
  const test = useMemo(() => (isTest ? testState(sessionLogs, judgmentOptions(settings, templates), log.id) : undefined), [isTest, sessionLogs, settings, templates, log.id]);
  // The open question of a test comes first; once answered it moves to the end.
  const asks = test?.standing === 'pending' || test?.standing === 'held';
  const testCard = test ? <Card><TestVerdictCard logId={log.id} /></Card> : null;
  const detailsOn = useDetailsOn();
  const coverage = log.detail?.quality.heartRateCoveragePct;
  const zoned = !!bars && bars.bars.some((b) => b.hr !== undefined) && !!(hr?.lthr || hr?.maxHr);
  const notes = [
    heartNote(rd, coverage),
    rd.pauseSec > 0 ? text.note.stopped(clock(rd.pauseSec)) : undefined,
    edgePauseLine(view.edge),
    `${sourceLine(view.indoor ? undefined : coverage, fromFile(log))}${view.indoor ? ` ${text.note.indoor}` : ''}`,
  ].filter((n): n is string => !!n);

  return (
    <div className="flex flex-col gap-3 px-4 pt-3">
      {view.stale && <p className="text-sm leading-snug" style={dim}>{text.note.corrected}</p>}
      {view.verdict.tone === 'measure' && (
        <Card>
          <p className="text-base font-semibold" style={{ color: 'var(--color-warning)' }}>{view.verdict.word}</p>
          <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{view.verdict.sentence}</p>
        </Card>
      )}
      {asks && testCard}
      {explain && bars && <p className="text-xs leading-snug" style={dim}>{(zoned ? text.legend : text.legendNoZone)[bars.by]}</p>}
      {view.stretches.length > 0
        ? <RunStretchCards stretches={view.stretches} bars={bars?.bars ?? []} hr={hr} selected={choice?.kind === 'stretch' ? choice.index : undefined} onSelect={(i) => onPick('stretch', i)} />
        : view.verdict.tone === 'short' && <p className="text-sm leading-snug" style={dim}>{text.note.short}</p>}
      <RunTileGrid tiles={view.tiles} isOpen={(key) => has(`tile.${key}`)} onToggle={(key) => toggle(`tile.${key}`)} rd={view.rules} line={rd.line} formKeys={view.formKeys} mapLine={view.mapLine} advice={view.advice} />
      <RunCompare rd={view.rules} comparison={view.compare.result} reason={view.compare.reason} test={isTest} open={has('compare')} onToggle={() => toggle('compare')} />
      {readsInsight(log, detailsOn) && <RunDetailInsight logId={log.id} />}
      <RunPieceList
        rd={rd}
        laps={view.laps}
        first={bars?.by ?? 'km'}
        hr={hr}
        open={has('list')}
        onToggle={() => toggle('list')}
        selected={choice && choice.kind !== 'stretch' ? { kind: choice.kind, index: choice.index } : undefined}
        onSelect={onPick}
      />
      {!asks && testCard}
      <div className="flex flex-col gap-1 pt-1">
        {notes.map((n) => <p key={n} className="font-sans text-xs leading-snug tabular-nums" style={dim}>{n}</p>)}
      </div>
    </div>
  );
}
