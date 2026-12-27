import { useForgeWords } from '../forge/session/useForgeWords';
import { effortWords } from '../../engine/forge/session/forgeWords';
import { ChangeRows, ProposalChangeList, ProposalSheet } from '../planning/ProposalSheet';
import { useState, type ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { Advice, AdviceTrigger } from '../../engine/today/adviceEngine';
import { Card, Eyebrow, PrimaryButton, SecondaryButton } from '../core/ui';
import { AdviceSource } from '../planning/AdviceSource';
import { WhyPanel } from '../core/Why';
import { TextButton } from '../core/TextButton';
import { adviceBrief, adviceLead } from '../../engine/today/adviceText';
import { TodaySheet } from './yourDay/TodaySheet';
import { DayRow } from './yourDay/DayRow';
import { coachText } from '../../text/coach';
import { Icon } from '../core/icons';
import { isPlanChangedMeanwhile, proposalFailureLine } from '../core/scheduleOrTell';
import { weekText } from '../../text/week';
import { useAdviceAccept } from './useAdviceAccept';
import { PLANNER_RULE } from '../../engine/planning/plannerCard';
import { WAITING_LINE } from '../../engine/today/oneAnswerPerDay';

// `warn`: only "Zwaar" and "Blessure" get the amber dot before the eyebrow; the other kinds get a dim eyebrow.
const KIND: Record<AdviceTrigger, { label: string; color: string; warn?: boolean; icon: ReactNode }> = {
  session_missed: {
    label: 'Gemist',
    color: 'var(--color-warning)',
    icon: <path d="M4 7h16M4 7v12h16V7M8 3v4M16 3v4M9 14l2 2 4-4" />,
  },
  session_too_hard: {
    label: 'Zwaar',
    warn: true,
    color: 'var(--color-warning)',
    icon: <path d="M4 16a8 8 0 1 1 16 0M12 16l4-5M4 16h2M18 16h2" />,
  },
  session_too_light: {
    label: 'Kan meer',
    color: 'var(--color-status)',
    icon: <path d="M3 18l6-6 4 4 8-8M15 8h6v6" />,
  },
  injury_active: {
    label: 'Blessure',
    warn: true,
    color: 'var(--color-danger-text)',
    icon: <path d="M12 7v10M7 12h10M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />,
  },
  same_muscles_back_to_back: {
    label: 'Herstel',
    color: 'var(--color-status)',
    icon: <path d="M6 5v14M18 5v14M6 12h12" />,
  },
  strength_irregular: {
    label: 'Kracht',
    color: 'var(--color-action)',
    icon: <path d="M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12" />,
  },
  plan_update: {
    label: 'Planning',
    color: 'var(--color-action)',
    icon: <path d="M4 6h16M4 12h10M4 18h6M17 15l3 3-3 3" />,
  },
};

function KindIcon({ trigger }: { trigger: AdviceTrigger }) {
  const kind = KIND[trigger];
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
      style={{ background: 'var(--color-charcoal)', color: kind.color, boxShadow: 'inset 0 0 0 1px var(--color-card-border)' }}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {kind.icon}
      </svg>
    </span>
  );
}

// Advice that changes the plan is never answered from the card itself: "Bekijk" comes first, and "Akkoord" is in the
// sheet.
// `skipId`: the proposal that already has its own row above the mission.
export function CoachCard({ skipId }: { skipId?: string }) {
  const { advice: all, respondToAdvice, showFailure } = useAppData();
  const advice = all.filter((a) => a.id !== skipId);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (advice.length === 0) return null;
  const first = advice[0];
  const kind = KIND[first.trigger];
  const plain = !(first.proposal || first.restWeekSkip || first.repeatWeek || first.goalChange || first.goalTargetTime || first.noGoalWaves || first.reentry || first.beginnerLadder || first.planUpdate || first.raceLeadIn);
  const more = advice.length - 1;
  return (
    <Card className="flex flex-col gap-3" data-advice-ids={advice.map((a) => a.id).join(' ')}>
      <div className="flex items-center justify-between">
        <Eyebrow>Advies, {kind.label.toLowerCase()}</Eyebrow>
        {more > 0 && (
          <button onClick={() => setOpen(true)} className="-mr-2 min-h-[44px] px-2 text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>
            nog {more}
          </button>
        )}
      </div>
      <div className="-mt-2 flex gap-3">
        <KindIcon trigger={first.trigger} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{first.title}</p>
          <p className="mt-1 line-clamp-2 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{adviceBrief(first)}</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        {plain && (
          <SecondaryButton disabled={busy} onClick={() => { setBusy(true); void respondToAdvice(first, 'accepted').catch(() => showFailure(weekText.failed, weekText.answerNotSaved)).finally(() => setBusy(false)); }}>Begrepen</SecondaryButton>
        )}
        <SecondaryButton onClick={() => setOpen(true)}>{plain ? 'Uitleg' : 'Bekijk voorstel'}</SecondaryButton>
      </div>
      {open && (
        <TodaySheet eyebrow={advice.length === 1 ? 'Advies' : `${advice.length} adviezen`} onClose={() => setOpen(false)}>
          <div className="flex flex-col">
            {advice.map((a, i) => (
              <div key={a.id} className={i > 0 ? 'mt-4 border-t pt-4' : ''} style={{ borderColor: 'var(--color-card-border)' }}>
                <AdviceItem advice={a} primary={advice.length === 1} onOutdated={() => setOpen(false)} />
              </div>
            ))}
          </div>
        </TodaySheet>
      )}
    </Card>
  );
}

/** A proposal about the whole plan, as one row above the mission with the proposal behind it. */
export function PlanWaitingRow({ advice }: { advice: Advice }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ol aria-label={coachText.planWaiting} data-advice-ids={advice.id} className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
        <DayRow label={coachText.planWaiting} icon="week" alert onClick={() => setOpen(true)} sheetFrom>{advice.title}</DayRow>
      </ol>
      {open && (
        <TodaySheet eyebrow="Advies" onClose={() => setOpen(false)}>
          <AdviceItem advice={advice} primary onOutdated={() => setOpen(false)} />
        </TodaySheet>
      )}
    </>
  );
}

// All rows are in the sheet behind "Zo ziet je week eruit".
const LIST_ROWS = 6;

// Only advice with its own `lead` gets the list instead of the paragraph; the others keep their effect, so that
// nothing disappears.
// `primary`: "Akkoord" is filled mint because it is the only choice in the sheet; otherwise it is outlined.
// `onOutdated`: the plan changed since, so the sheet around it closes and the notice below it shows.
export function AdviceItem({ advice, compact = false, primary = false, onOutdated }: { advice: Advice; compact?: boolean; primary?: boolean; onOutdated?: () => void }) {
  const { respondToAdvice, showFailure } = useAppData();
  const words = useForgeWords();
  // Some advice changes the program and has its own proposal. The answer to the advice is recorded only after the
  // "Akkoord" in that proposal.
  const { horizon, ownProposal, accept } = useAdviceAccept(advice);
  const [open, setOpen] = useState(false);
  const [showWeek, setShowWeek] = useState(false);
  const [busy, setBusy] = useState(false);
  // The sheet with the advice stays open, so a failed write is said here and not in the notice below it.
  const [failed, setFailed] = useState<string | null>(null);
  const kind = KIND[advice.trigger];
  const glance = !!advice.lead && !!advice.proposal;

  async function respond(response: 'accepted' | 'declined') {
    if (response === 'accepted' && await accept()) return;
    setBusy(true);
    setFailed(null);
    try {
      await respondToAdvice(advice, response);
    } catch (err) {
      console.error('Advies beantwoorden mislukt:', err);
      // The advice may be gone by now, and this item with it, so that one goes in the notice that stays.
      if (isPlanChangedMeanwhile(err)) {
        showFailure(weekText.failed, weekText.changedMeanwhile);
        onOutdated?.();
      } else setFailed(`${weekText.failed} ${response === 'declined' ? weekText.answerNotSaved : proposalFailureLine(err)}`);
    } finally {
      setBusy(false);
    }
  }

  const actions = (
    <div className="mt-3 flex items-center gap-3">
      {advice.proposal || advice.restWeekSkip || advice.repeatWeek || advice.goalChange || advice.goalTargetTime || advice.noGoalWaves || advice.reentry || advice.beginnerLadder || advice.planUpdate || advice.raceLeadIn ? (
        <>
          <SecondaryButton onClick={() => void respond('declined')} disabled={busy || horizon.busy} className={primary && !ownProposal ? 'min-h-[52px]' : ''}>Liever niet</SecondaryButton>
          {primary && !ownProposal
            ? <PrimaryButton onClick={() => void respond('accepted')} disabled={busy || horizon.busy} fullWidth={false}>Akkoord</PrimaryButton>
            : <SecondaryButton onClick={() => void respond('accepted')} disabled={busy || horizon.busy}>{ownProposal ? 'Bekijk voorstel' : 'Akkoord'}</SecondaryButton>}
        </>
      ) : (
        <SecondaryButton onClick={() => void respond('accepted')} disabled={busy}>Begrepen</SecondaryButton>
      )}
    </div>
  );
  const failedLine = failed && <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-warning)' }} role="alert">{failed}</p>;
  // Other advice for the same day or training waits for this answer.
  const waitingLine = !!advice.waiting?.length && (
    <p className="mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{WAITING_LINE}</p>
  );
  const whyToggle = (
    <TextButton tone="dim" size="xs" icon="omlaag" flipped={open} onClick={() => setOpen((v) => !v)} aria-expanded={open} className="mt-1 self-start">Waarom?</TextButton>
  );

  const weekToggle = advice.proposal && (
    <button
      onClick={() => setShowWeek(true)}
      className="mt-3 flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border px-3 text-left text-xs"
      style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
    >
      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="var(--color-action)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 9.5h17M8 3v4M16 3v4" />
      </svg>
      <span className="flex-1">Zo ziet je week eruit{advice.options && advice.options.length > 1 ? <span style={{ color: 'var(--color-ink-dim)' }}> · {advice.options.length} opties</span> : null}</span>
      <span style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="verder" size={16} /></span>
    </button>
  );
  const weekPreview = showWeek && advice.proposal && <ProposalSheet advice={advice} onClose={() => setShowWeek(false)} onOutdated={onOutdated} summary={advice.ruleId === PLANNER_RULE ? advice.tip : undefined} />;

  const why = open && <WhyPanel accent={kind.color} className="mt-1">{advice.why}{advice.rule && <AdviceSource rule={advice.rule} className="mt-3" />}</WhyPanel>;
  const weekLoadParts = ownProposal && (
    <>
      {horizon.note && <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} role="status">{horizon.note}</p>}
      {horizon.sheet}
    </>
  );

  // The change is known already: it comes first, and the words below it.
  const shown = !!advice.moves?.length && <ChangeRows moves={advice.moves} max={LIST_ROWS} />;

  if (compact) {
    return (
      <div>
        {shown && <div className="mb-3">{shown}</div>}
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{effortWords(advice.effect, words)}</p>
        {actions}
        {failedLine}
        {waitingLine}
        <div className="flex flex-col">{whyToggle}</div>
        {why}
        {weekToggle}
        {weekPreview}
        {weekLoadParts}
      </div>
    );
  }

  return (
    <div>
      <div className={`flex gap-3 ${shown ? 'items-center' : ''}`}>
        <KindIcon trigger={advice.trigger} />
        <div className="min-w-0 flex-1">
          {/* In a sheet with one piece of advice "Advies" is already above it, so the kind would be a second eyebrow.
 */}
          {!primary && <Eyebrow warn={kind.warn} tone="var(--color-ink-dim)">{kind.label}</Eyebrow>}
          <p className={`${primary ? '' : 'mt-0.5 '}text-sm font-medium leading-snug`} style={{ color: 'var(--color-ink)' }}>{advice.title}</p>
          {shown ? null : advice.lines ? (
            advice.lines.map((l) => <p key={l} className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{l}</p>)
          ) : glance ? (
            <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{adviceLead(advice)}</p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{effortWords(advice.effect, words)}</p>
          )}
        </div>
      </div>
      {shown && (
        <>
          <div className="mt-3">{shown}</div>
          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{effortWords(advice.effect, words)}</p>
        </>
      )}
      {glance && advice.proposal && <div className="mt-3"><ProposalChangeList proposal={advice.proposal} max={LIST_ROWS} /></div>}
      {glance && advice.tip && <p className="mt-2 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{advice.tip}</p>}
      {actions}
      {failedLine}
      {waitingLine}
      <div className="flex flex-col">{whyToggle}</div>
      {why}
      {weekToggle}
      {weekPreview}
      {weekLoadParts}
    </div>
  );
}
