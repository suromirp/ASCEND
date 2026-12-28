// The full screen after one training: did it do its job, are you getting better, and what do you do now. What it
// shows comes from engine/history/done/; this file puts the blocks in their order.

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { SessionLog } from '../../../models/training';
import { doneBetter } from '../../../engine/history/done/doneBetter';
import { isWalkOrTripLog } from '../../../engine/history/sports';
import { hasSignificantPain } from '../../../engine/body/pain';
import type { InsightLine } from '../../../engine/running/insight/insightModel';
import { readsInsight, runDetailAvailable } from '../../../engine/running/meaningCard';
import { quoteFirstLanguage } from '../../../engine/settings/quoteSettings';
import { useAppData } from '../../../state/AppDataContext';
import { useInSheetRow } from '../../../state/sheetRow';
import { doneText as text } from '../../../text/doneScreen';
import { useSheetClose } from '../../../utils/useSheetClose';
import { SweatAfterRow } from '../../body/SweatAfter';
import { useSweatAfter } from '../../body/useSweatAfter';
import { ZoneUpdateCard } from '../../body/ZoneUpdateCard';
import { Icon } from '../../core/icons';
import { Portal } from '../../core/Portal';
import { TextButton } from '../../core/TextButton';
import { Card, Eyebrow, PrimaryButton } from '../../core/ui';
import { RunDetailScreen } from '../../running/runDetail/RunDetailScreen';
import { RunInsightSheet } from '../../running/RunInsightSheet';
import { TestVerdictCard } from '../../running/TestVerdictCard';
import { useMeaningCard } from '../../running/useMeaningCard';
import { useDetailsOn } from '../../running/useRunInsight';
import { AdviceItem } from '../../today/CoachCard';
import { ClothingFeedback } from '../../weather/ClothingFeedback';
import type { CelebrationEvent } from '../CompletionMoment';
import { CompletionQuote } from '../CompletionQuote';
import { LeftOutCard } from '../LeftOutCard';
import { DoneChart } from './DoneChart';
import { DoneRoadTile } from './DoneRoadTile';
import { BetterTile, Figures, NextTile, RepeatsTile, SetsTile, TestTile, TomorrowTile, VerdictRow, ZonesTile } from './DoneTiles';
import { useDoneScreen } from './useDoneScreen';
import '../completion.css';

const CLOSE_MS = 200;
// A read shorter than this is over while the screen still fades in, so it needs no place of its own.
const HOLD_AFTER_MS = 300;
const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

// Once something is read for longer than the fade, its place stays, also when nothing comes.
function useHeld(reading: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!reading || held) return;
    const t = setTimeout(() => setHeld(true), HOLD_AFTER_MS);
    return () => clearTimeout(t);
  }, [reading, held]);
  return held;
}

/** One block; the blocks rise shortly after each other. */
function Rise({ at, className = 'mt-3', children }: { at: number; className?: string; children: ReactNode }) {
  return <div className={`completion-rise empty:hidden ${className}`} style={{ '--d': `${at}ms` } as CSSProperties}>{children}</div>;
}

function Coach({ note, pain }: { note: string; pain: boolean }) {
  return (
    <Card>
      <p className="flex items-start gap-3 text-sm leading-snug" style={ink}>
        <span aria-hidden="true" className="shrink-0" style={pain ? { color: 'var(--color-warning)' } : dim}><Icon name={pain ? 'letOp' : 'infoRond'} size={20} /></span>
        {note}
      </p>
    </Card>
  );
}

export function DoneMoment({ event, log, onDismiss }: { event: CelebrationEvent; log: SessionLog; onDismiss: () => void }) {
  // In the shared row of sheets: the sheet with important advice waits until this moment is gone.
  useInSheetRow('completion');
  const { closing, requestClose } = useSheetClose(onDismiss, CLOSE_MS);
  const { settings } = useAppData();
  const detailsOn = useDetailsOn();
  const { summary, moment, adviceItems, insight, phase, notCompared } = useMeaningCard({ place: 'moment', logIds: [log.id], meaningLogId: event.meaningLogId });
  const screen = useDoneScreen(log, summary.title, detailsOn);
  const [why, setWhy] = useState<InsightLine | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const line = insight?.better;
  const better = doneBetter(line);
  const reading = screen.line === 'loading' || (readsInsight(log, detailsOn) && phase === 'loading');
  const held = useHeld(reading);

  // Not after "Hoe ging het?", because that log is already ticked off and answered.
  const sweat = useSweatAfter(event.calm ? undefined : log);
  const [goingOn, setGoingOn] = useState(false);
  async function goOn() {
    if (goingOn) return;
    setGoingOn(true);
    const ok = await sweat.save();
    setGoingOn(false);
    if (ok) requestClose();
  }
  const showDetail = runDetailAvailable(log, detailsOn, settings.runInsight);

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-[60] flex flex-col ${closing ? 'completion-out' : 'completion-in'}${event.calm ? ' completion-calm' : ''}`}
        style={{ background: 'var(--color-bg)', paddingTop: 'var(--edge-top)' }}
        data-bar-layer=""
        aria-label={text.screen}
        onClick={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <header className="mx-auto flex w-full max-w-md shrink-0 items-center gap-1 px-1 py-1">
          <button type="button" onClick={requestClose} aria-label={text.close} className="flex h-11 w-11 shrink-0 items-center justify-center" style={dim}>
            <Icon name="sluiten" size={24} />
          </button>
          <div className="min-w-0 flex-1 pr-3">
            <Eyebrow tone="var(--color-ink-dim)">{screen.eyebrow}</Eyebrow>
            <h1 className="line-clamp-2 break-words font-display text-2xl leading-tight" style={ink}>{screen.title}</h1>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          <div className="mx-auto w-full max-w-md px-4 pb-6 pt-2">
            <Rise at={80} className=""><VerdictRow verdict={screen.verdict} /></Rise>
            <Rise at={140} className=""><DoneChart chart={screen.chart} phase={screen.line} hike={isWalkOrTripLog(log)} /></Rise>
            <Rise at={200}><Figures figures={screen.figures} /></Rise>
            {(showDetail || screen.figures.fromWatch) && (
              <Rise at={220} className="mt-1 flex min-h-6 items-center justify-between gap-3">
                <span className="text-xs" style={dim}>{screen.figures.fromWatch ? text.fromWatch : ''}</span>
                {showDetail && <TextButton tone="ink" icon="verder" onClick={() => setDetailOpen(true)}>{text.detail}</TextButton>}
              </Rise>
            )}
            {screen.lessData && (
              <Rise at={240} className="mt-2">
                <p className="flex items-start gap-3 text-sm leading-snug" style={dim}>
                  <span aria-hidden="true" className="shrink-0"><Icon name={screen.figures.fromWatch ? 'infoRond' : 'horloge'} size={20} /></span>
                  {screen.lessData}
                </p>
              </Rise>
            )}

            {event.coachNote && <Rise at={260}><Coach note={event.coachNote} pain={hasSignificantPain(log)} /></Rise>}
            {moment.testLogId && (
              <Rise at={280}>
                <Card>
                  <TestVerdictCard logId={moment.testLogId} />
                  <ZoneUpdateCard logId={moment.testLogId} />
                </Card>
              </Rise>
            )}
            {moment.meaning && <Rise at={300}><TestTile meaning={moment.meaning} /></Rise>}

            {screen.sets && <Rise at={260}><SetsTile sets={screen.sets} /></Rise>}
            {event.milestoneLines && event.milestoneLines.length > 0 && (
              <Rise at={300}>
                <Card>
                  {event.milestoneLines.map((l) => <p key={l} className="text-sm leading-snug" style={ink}>{l}</p>)}
                </Card>
              </Rise>
            )}
            {event.leftOut && <Rise at={320}><LeftOutCard moment={event.leftOut} /></Rise>}

            <Rise at={280}><ZonesTile zones={screen.zones} phase={screen.line} /></Rise>
            {screen.repeats && <Rise at={320}><RepeatsTile repeats={screen.repeats} /></Rise>}
            {screen.next && <Rise at={340}><NextTile next={screen.next} /></Rise>}
            {(better || held) && (
              <Rise at={360}>
                <BetterTile better={better} title={line?.title} phase={reading ? 'loading' : phase} note={insight?.note} onOpen={() => line && setWhy(line)} />
              </Rise>
            )}
            {moment.shortTest && (
              <Rise at={380}>
                <Card>
                  <Eyebrow tone="var(--color-ink-dim)">{text.test.short}</Eyebrow>
                  <p className="mt-1.5 text-base leading-snug" style={ink}>{moment.shortTest.headline}</p>
                  <p className="mt-1 text-sm leading-snug" style={dim}>{moment.shortTest.note}</p>
                </Card>
              </Rise>
            )}
            {adviceItems.length > 0 && (
              <Rise at={390}>
                <Card>
                  {adviceItems.map((a, i) => (
                    <div key={a.id} className={i > 0 ? 'mt-3 border-t pt-3' : ''} style={{ borderColor: 'var(--color-card-border)' }}>
                      <p className="text-xs" style={dim}>{a.title}</p>
                      <div className="mt-1"><AdviceItem advice={a} compact /></div>
                    </div>
                  ))}
                </Card>
              </Rise>
            )}
            {screen.road && <Rise at={400}><DoneRoadTile road={screen.road} /></Rise>}
            {screen.tomorrow && <Rise at={420}><TomorrowTile tomorrow={screen.tomorrow} /></Rise>}

            {!event.calm && <ClothingFeedback logId={log.id} />}
            {sweat.show && <Rise at={440}><Card><SweatAfterRow sweat={sweat} /></Card></Rise>}
            {event.quote && <CompletionQuote quote={event.quote} dutchFirst={quoteFirstLanguage(settings) === 'nl'} at={460} />}
          </div>
        </div>

        <div className="relative z-10 shrink-0 border-t" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
          <div className="mx-auto max-w-md px-4 pt-3" style={{ paddingBottom: 'calc(var(--edge-bottom) + 12px)' }}>
            <PrimaryButton onClick={() => void goOn()} disabled={goingOn}>{text.go}</PrimaryButton>
          </div>
        </div>
      </div>
      {why && <RunInsightSheet model={why} notCompared={notCompared} onClose={() => setWhy(null)} />}
      {detailOpen && <RunDetailScreen logId={log.id} templateName={screen.title} onClose={() => setDetailOpen(false)} />}
    </Portal>
  );
}
