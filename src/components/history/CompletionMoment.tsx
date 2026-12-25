import { useState, type CSSProperties } from 'react';
import type { Quote } from '../../data/quoteLibrary';
import { QuoteWords } from '../today/QuoteWords';
import { QUOTE_NL } from '../../data/quoteTranslations';
import type { LeftOutMoment } from '../../engine/forge/session/leftOutExercise';
import { quoteFirstLanguage } from '../../engine/settings/quoteSettings';
import { runDetailAvailable } from '../../engine/running/meaningCard';
import { useAppData } from '../../state/AppDataContext';
import { useSheetClose } from '../../utils/useSheetClose';
import { useInSheetRow } from '../../state/sheetRow';
import { Portal } from '../core/Portal';
import { StatusStrip } from '../core/StatusStrip';
import { Card, Eyebrow, PrimaryButton } from '../core/ui';
import { Icon } from '../core/icons';
import { LeftOutCard } from './LeftOutCard';
import { ClothingFeedback } from '../weather/ClothingFeedback';
import { MeaningCardView } from '../running/MeaningCard';
import { useMeaningCard } from '../running/useMeaningCard';
import { useDetailsOn } from '../running/useRunInsight';
import { RunDetailScreen } from '../running/runDetail/RunDetailScreen';
import { TextButton } from '../core/TextButton';
import { TestVerdictCard } from '../running/TestVerdictCard';
import { ZoneUpdateCard } from '../body/ZoneUpdateCard';
import { SweatAfterRow } from '../body/SweatAfter';
import { useSweatAfter } from '../body/useSweatAfter';
import './completion.css';

export interface CelebrationEvent {
  id: string;
  kind: 'milestone' | 'session' | 'recovery';
  // Only set for kind 'milestone'.
  title?: string;
  // Absent when "Citaten na een training" is off. A cleared milestone always has one.
  quote?: Quote;
  // The coach's one-line reaction to what you filled in.
  coachNote?: string;
  // The strength milestones this log reached, at most two.
  milestoneLines?: string[];
  // The logs this moment is about: one for a training, several for "Alles opslaan". Empty for a milestone you marked
  // yourself.
  logIds?: string[];
  // The log whose meaning the moment also tells: one training you ticked off or just answered for. Empty for "Alles
  // opslaan" and for what was taken over by itself.
  meaningLogId?: string;
  // The exercises you left out and what happens with them.
  leftOut?: LeftOutMoment;
  // After "Hoe ging het?": the contour lines are there at once, without sound or quote.
  calm?: boolean;
}

const CLOSE_MS = 200;
const EYEBROW: Record<CelebrationEvent['kind'], string> = { milestone: 'Kamp behaald', session: 'Gedaan', recovery: 'Herstel gedaan' };

// Mounted once in App.tsx and driven by the `celebration` state, so it works on every screen that can log. It stays
// until you go on, so the quote gets read.
export function CompletionMoment({ event, onDismiss }: { event: CelebrationEvent | null; onDismiss: () => void }) {
  if (!event) return null;
  return <CompletionScreen key={event.id} event={event} onDismiss={onDismiss} />;
}

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

function CompletionScreen({ event, onDismiss }: { event: CelebrationEvent; onDismiss: () => void }) {
  // In the shared row of sheets: the sheet with important advice waits until this moment is gone.
  useInSheetRow('completion');
  const { closing, requestClose } = useSheetClose(onDismiss, CLOSE_MS);
  const { sessionLogs, settings, templates } = useAppData();
  const { summary, moment, card, adviceItems, log: onlyLog } = useMeaningCard({
    place: 'moment',
    logIds: event.logIds ?? [],
    meaningLogId: event.meaningLogId,
    milestoneTitle: event.kind === 'milestone' ? event.title : undefined,
  });
  const { facts } = summary;
  // Only for a single run with data from the watch; going back returns to this moment.
  const detailsOn = useDetailsOn();
  const [detailOpen, setDetailOpen] = useState(false);
  const showRunDetail = event.kind === 'session' && summary.count === 1 && runDetailAvailable(onlyLog, detailsOn, settings.runInsight);
  // Only for a single run, walk or trek. Not after "Hoe ging het?", because that log is already ticked off and
  // answered.
  const sweatLog = event.kind === 'session' && summary.count === 1 && !event.calm ? sessionLogs.find((l) => l.id === event.logIds?.[0]) : undefined;
  const sweat = useSweatAfter(sweatLog);
  const [goingOn, setGoingOn] = useState(false);
  async function goOn() {
    if (goingOn) return;
    setGoingOn(true);
    const ok = await sweat.save();
    setGoingOn(false);
    if (ok) requestClose();
  }
  const flag = event.kind === 'milestone';

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-[60] overflow-y-auto ${closing ? 'completion-out' : 'completion-in'}${event.calm ? ' completion-calm' : ''}`}
        style={{ background: 'var(--color-bg)' }}
        data-bar-layer=""
        aria-label={flag ? 'Kamp behaald' : 'Training gedaan'}
        onClick={(e) => {
          if (e.target === e.currentTarget) requestClose();
        }}
      >
        <StatusStrip />
        <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col px-4">
          <Contours flag={flag} />

          <div className="relative flex flex-1 flex-col pb-32 pt-14">
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 mt-[14px]" style={{ height: 80 }} aria-hidden="true" />
              <div className="completion-rise" style={delay(300)}>
                <Eyebrow>{summary.count > 1 ? 'Opgeslagen' : EYEBROW[event.kind]}</Eyebrow>
              </div>
              <h1 className="completion-rise mt-2 font-display text-[28px] leading-tight" style={{ color: 'var(--color-ink)', ...delay(320) }}>
                {summary.title}
              </h1>
              {facts.main.length > 0 && (
                <p className="completion-rise mt-2 text-balance text-[15px] tabular-nums" style={{ color: 'var(--color-ink-dim)', ...delay(360) }}>
                  {facts.main.join(' · ')}
                </p>
              )}
              {facts.extra.length > 0 && (
                <p className="completion-rise mt-1 text-balance text-[13px] tabular-nums" style={{ color: 'var(--color-ink-dim)', ...delay(380) }}>
                  {facts.extra.join(' · ')}
                </p>
              )}
              {facts.fromWatch && (
                <p className="completion-rise mt-1 text-xs" style={{ color: 'var(--color-ink-dim)', ...delay(400) }}>
                  Cijfers van je horloge
                </p>
              )}
            </div>

            {moment.testLogId && (
              <div className="completion-rise mt-5" style={delay(420)}>
                <Card>
                  <TestVerdictCard logId={moment.testLogId} />
                  <ZoneUpdateCard logId={moment.testLogId} />
                </Card>
              </div>
            )}

            {event.coachNote && (
              <p
                className="completion-rise mt-5 border-l-2 pl-3 text-[14.5px] leading-snug"
                style={{ borderColor: 'var(--color-action)', color: 'var(--color-ink)', ...delay(440) }}
              >
                {event.coachNote}
              </p>
            )}

            {event.milestoneLines && event.milestoneLines.length > 0 && (
              <div className="completion-rise mt-3 grid gap-1" style={delay(500)}>
                {event.milestoneLines.map((line) => (
                  <p key={line} className="text-[14.5px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>
                ))}
              </div>
            )}

            {event.leftOut && (
              <div className="completion-rise mt-5" style={delay(520)}>
                <LeftOutCard moment={event.leftOut} />
              </div>
            )}

            {card.rows.length > 0 && <MeaningCardView card={card} adviceItems={adviceItems} animated className="mt-5" />}

            {showRunDetail && (
              <div className="completion-rise mt-1 flex justify-center" style={delay(660)}>
                <TextButton tone="dim" onClick={() => setDetailOpen(true)}>Run in detail</TextButton>
              </div>
            )}

            {summary.items && summary.items.length > 1 && <ItemList items={summary.items} at={560} />}

            {event.kind === 'session' && summary.count === 1 && !event.calm && <ClothingFeedback logId={event.logIds?.[0]} />}

            {sweat.show && (
              <div className="completion-rise mt-4" style={delay(700)}>
                <Card>
                  <SweatAfterRow sweat={sweat} />
                </Card>
              </div>
            )}

            {event.quote && <QuoteBlock quote={event.quote} dutchFirst={quoteFirstLanguage(settings) === 'nl'} at={720} />}

          </div>
          {/* "Verder" always stays at the bottom of the screen, also with a long list. */}
          <div
            className="completion-rise fixed inset-x-0 bottom-0 z-10 mx-auto w-full max-w-md px-4 pb-[max(var(--edge-bottom),20px)] pt-6"
            style={{ background: 'linear-gradient(to top, var(--color-bg) 65%, transparent)', ...delay(780) }}
          >
            <PrimaryButton onClick={() => void goOn()} disabled={goingOn}>Verder</PrimaryButton>
          </div>
        </div>
      </div>
      {detailOpen && onlyLog && <RunDetailScreen logId={onlyLog.id} templateName={templates.find((t) => t.id === onlyLog.templateId)?.name ?? summary.title} onClose={() => setDetailOpen(false)} />}
    </Portal>
  );
}

// The ring and the tick are drawn first, then two contours are inked in. For a cleared milestone the glyph is the
// peak, and the flag goes up once.
function Contours({ flag }: { flag: boolean }) {
  const CX = 195;
  const CY = 110;
  const rings = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ rx: 70 + i * 34, ry: 54 + i * 27, opacity: 0.22 - i * 0.026 }));
  return (
    <svg
      viewBox="0 0 390 360"
      preserveAspectRatio="xMidYMin slice"
      className="pointer-events-none absolute inset-x-0 top-0 h-[360px] w-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="completion-glow" cx="50%" cy="31%" r="55%">
          <stop offset="0%" stopColor="var(--color-action)" stopOpacity="0.1" />
          <stop offset="100%" stopColor="var(--color-action)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="390" height="360" fill="url(#completion-glow)" className="completion-appear" style={delay(0)} />
      <g className="completion-appear" style={delay(0)}>
        {rings.map((r) => (
          <ellipse key={r.rx} cx={CX} cy={CY} rx={r.rx} ry={r.ry} fill="none" stroke="var(--color-action)" strokeOpacity={r.opacity} strokeWidth="1" />
        ))}
      </g>
      <ellipse cx={CX} cy={CY} rx="138" ry="108" fill="none" stroke="var(--color-action)" strokeWidth="1.8" strokeLinecap="round" pathLength={100} strokeDashoffset={-52} opacity="0.9" className="completion-ink" style={{ '--ink': '38 62', '--d': '560ms' } as CSSProperties} />
      <ellipse cx={CX} cy={CY} rx="104" ry="81" fill="none" stroke="var(--color-action)" strokeWidth="1.4" strokeLinecap="round" pathLength={100} strokeDashoffset={-58} opacity="0.6" className="completion-ink" style={{ '--ink': '22 78', '--d': '700ms' } as CSSProperties} />
      <circle cx={CX} cy={CY} r="40" fill="var(--color-bg)" fillOpacity="0.7" className="completion-appear" style={delay(0)} />
      <circle cx={CX} cy={CY} r="39" fill="none" stroke="var(--color-action)" strokeWidth="1.5" pathLength={100} className="completion-draw" style={{ ...delay(100), transformOrigin: `${CX}px ${CY}px`, transform: 'rotate(-90deg)' }} />
      {flag ? (
        <g transform={`translate(${CX - 20} ${CY - 20}) scale(1.667)`} fill="none" stroke="var(--color-action)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 19l6-10 3.5 5.5 2.5-3.5L21 19z" pathLength={100} className="completion-draw" style={{ ...delay(420), '--t': '0.5s' } as CSSProperties} />
          <path d="M15 11V5.5l3 1-3 1" className="completion-flag" style={delay(820)} />
        </g>
      ) : (
        <path d={`M${CX - 15} ${CY + 1} l9 9 l21 -21`} fill="none" stroke="var(--color-action)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pathLength={100} className="completion-draw" style={{ ...delay(420), '--t': '0.28s' } as CSSProperties} />
      )}
    </svg>
  );
}

// "Alle 53 trainingen", folded so that the screen stays short.
function ItemList({ items, at }: { items: string[]; at: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="completion-rise mt-3" style={delay(at)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 text-sm"
        style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
      >
        <span>{open ? 'Lijst verbergen' : `Alle ${items.length} trainingen bekijken`}</span>
        <span style={{ color: 'var(--color-ink-dim)', transform: open ? 'rotate(-90deg)' : 'rotate(90deg)' }}>
          <Icon name="verder" size={18} />
        </span>
      </button>
      {open && (
        <ul className="mt-2 flex flex-col gap-1 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      )}
    </div>
  );
}

// The quote in the language of "Citaat op Vandaag" with its source; a tap shows the other language, as on Vandaag.
// Without a translation the original words and the author.
function QuoteBlock({ quote, dutchFirst, at }: { quote: Quote; dutchFirst: boolean; at: number }) {
  const nl = QUOTE_NL[quote.id];
  const [flipped, setFlipped] = useState(false);
  const showDutch = !!nl && (dutchFirst ? !flipped : flipped);
  const dutchSource = nl ? [nl.author, nl.source].filter(Boolean).join(', ') : undefined;
  return (
    <figure className="completion-rise mx-3 mt-6 text-center" style={delay(at)}>
      {nl ? (
        <QuoteWords quote={quote} translation={nl} showDutch={showDutch} onFlip={() => setFlipped((v) => !v)} className="font-display text-[17px] leading-relaxed" color="var(--color-ink)" />
      ) : (
        <blockquote className="font-display text-[17px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>“{quote.quote}”</blockquote>
      )}
      {/* Both source lines in one cell, like the words: a longer Dutch source may wrap and must not move the screen. */}
      <figcaption className="mt-1.5 grid place-items-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {dutchSource && <span className={`col-start-1 row-start-1 ${showDutch ? '' : 'invisible'}`} aria-hidden={!showDutch}>{dutchSource}</span>}
        <span className={`col-start-1 row-start-1 ${showDutch ? 'invisible' : ''}`} aria-hidden={showDutch}>{quote.author}</span>
      </figcaption>
    </figure>
  );
}
