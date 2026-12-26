import { activeReentry, reentryTodayLine } from '../../engine/body/reentry';
import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { activeIllness, recoveryRamp, type IllnessChange, type IllnessPlan, ILLNESS_GUIDANCE, ILLNESS_HINT, ILLNESS_LABEL } from '../../engine/body/illness';
import type { IllnessKind } from '../../models/illness';
import { formatDateNL, todayISO, weekdayInTextNL } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { ProposalSheet } from '../planning/ProposalSheet';
import type { Advice } from '../../engine/today/adviceEngine';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { withTimeout } from '../../utils/withTimeout';
import type { WeekFloorPlan } from '../../engine/week/weekFloor';
import { WeekFloorSheet } from '../week/WeekFloorRow';
import { coachText } from '../../text/coach';

const SAVE_LIMIT_MS = 15_000;

// Beside what the proposal names nothing moves (engine/planning/yourMoves.ts), so the days show just that.
const asNamed = <T,>(sessions: T): T => sessions;

// Reporting sick and being better are a proposal with Akkoord. When the planning does not change, the period is saved
// at once; otherwise the proposal comes first, and Liever niet leaves everything as it was.
function useIllnessProposal() {
  const { planIllness, applyIllness } = useAppData();
  const [plan, setPlan] = useState<IllnessPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = async (change: IllnessChange) => {
    if (busy) return;
    setError(null);
    const next = planIllness(change);
    if (!next) return;
    if (!next.changesPlanning) {
      setBusy(true);
      try {
        await withTimeout(applyIllness(next), SAVE_LIMIT_MS, 'Opslaan');
      } catch {
        setError('Dat lukte nu niet. Probeer het zo nog eens.');
      } finally {
        setBusy(false);
      }
      return;
    }
    setPlan(next);
  };
  const sheet = plan && (
    <ProposalSheet
      advice={illnessAdvice(plan)}
      eyebrow={plan.change.action === 'recover' ? 'Weer beter' : 'Ziek melden'}
      summary={plan.change.action === 'recover' ? coachText.illness.recover : 'Dit gaat van je planning als je je ziek meldt.'}
      emptyText={coachText.illness.nothingGoes}
      extraLines={plan.lengths}
      scope={plan.scope}
      previewPass={asNamed}
      onRespond={async (response) => { if (response === 'accepted') await applyIllness(plan); }}
      onClose={() => setPlan(null)}
    />
  );
  return { request, sheet, busy, error };
}

function illnessAdvice(plan: IllnessPlan): Advice {
  return {
    id: `illness:${plan.proposal.id}`,
    trigger: 'plan_update',
    ruleId: 'ILLNESS',
    title: 'Zo ziet je planning eruit',
    effect: plan.preview,
    why: plan.proposal.explanation,
    priority: 0,
    proposal: plan.proposal,
  };
}

const KINDS: IllnessKind[] = ['above_neck', 'below_neck', 'stomach'];

function day(iso: string): string {
  return `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;
}

/**
 * The status cards while ill or building back. `quiet` outlines "Ik ben weer beter" instead of filling it, because
 * the main button of the mission already holds the one mint accent of the screen.
 */
export function IllnessStatusCard({ quiet = false }: { quiet?: boolean }) {
  const { settings } = useAppData();
  const { request, sheet, busy, error } = useIllnessProposal();
  const [again, setAgain] = useState(false);
  const active = activeIllness(settings.illnessEpisodes);
  const ramp = recoveryRamp(settings.illnessEpisodes, todayISO());
  const reentry = activeReentry(settings.reentryWeeks, todayISO());

  if (active) {
    return (
      <>
      {sheet}
      <Card className="flex flex-col gap-2" >
        <Eyebrow>Ziek</Eyebrow>
        <p className="font-display text-lg" style={{ color: 'var(--color-ink)' }}>{ILLNESS_LABEL[active.kind]}</p>
        <p className="-mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Sinds {day(active.startDate)}</p>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{ILLNESS_GUIDANCE[active.kind]}</p>
        {quiet ? (
          <SecondaryButton disabled={busy} onClick={() => void request({ action: 'recover' })}>
            {busy ? 'Even bewaren…' : 'Ik ben weer beter'}
          </SecondaryButton>
        ) : (
          <PrimaryButton disabled={busy} onClick={() => void request({ action: 'recover' })}>
            {busy ? 'Even bewaren…' : 'Ik ben weer beter'}
          </PrimaryButton>
        )}
        {error && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{error}</p>}
        {active.kind === 'above_neck' && (
          <TextButton
            onClick={() => void request({ action: 'report', kind: 'below_neck' })}
            className="self-start text-left"
          >
            Toch koorts of klachten op je borst?
          </TextButton>
        )}
      </Card>
      </>
    );
  }

  if (ramp) {
    const heavyBack = ramp.heavyFrom <= todayISO();
    return (
      <>
      {sheet}
      {again && <IllnessSheet onPick={async (kind) => { setAgain(false); await request({ action: 'report', kind }); }} onClose={() => setAgain(false)} />}
      <Card className="flex flex-col gap-1.5">
        <Eyebrow>Weer opbouwen</Eyebrow>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          {heavyBack ? coachText.illness.rampHeavy(ramp.until > todayISO() ? day(ramp.until) : undefined) : coachText.illness.ramp(day(ramp.heavyFrom))}
        </p>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{coachText.illness.rampStop}</p>
        <TextButton disabled={busy} onClick={() => setAgain(true)} className="self-start text-left">{busy ? 'Even bewaren…' : coachText.illness.stillIll}</TextButton>
        {error && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{error}</p>}
      </Card>
      </>
    );
  }
  // Easing in after a break was already agreed to, so this only explains.
  if (reentry) {
    return (
      <>
      {sheet}
      <Card className="flex flex-col gap-1.5">
        <Eyebrow>Rustiger instap</Eyebrow>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{reentryTodayLine(reentry, settings.reentryWeeks)}</p>
      </Card>
      </>
    );
  }
  return sheet;
}

/**
 * "Niet fit?" with its three choices; hidden while already ill. `plain` and `outlined` are the two looks next to
 * Verplaatsen on the mission card.
 */
export function NotFitLink({ plain = false, outlined = false }: { plain?: boolean; outlined?: boolean }) {
  const { settings, program, templates, weekFloor } = useAppData();
  const { request, sheet } = useIllnessProposal();
  const [open, setOpen] = useState(false);
  // The plan of the moment of tapping: after Akkoord there is none any more.
  const [floor, setFloor] = useState<WeekFloorPlan | null>(null);
  if (activeIllness(settings.illnessEpisodes)) return <>{sheet}</>;
  return (
    <>
      <button onClick={() => setOpen(true)} className={outlined ? 'flex-1 min-h-[44px] rounded-xl px-3 py-2 text-sm font-medium transition-all active:scale-[0.97] active:opacity-70' : plain ? 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sm font-medium' : 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center self-center text-xs font-medium'} style={outlined ? { border: '1.5px solid color-mix(in srgb, var(--color-action) 75%, transparent)', color: 'var(--color-action)' } : { color: 'var(--color-ink-dim)' }}>
        Niet fit?
      </button>
      {open && <IllnessSheet onPick={async (kind) => { setOpen(false); await request({ action: 'report', kind }); }} onClose={() => setOpen(false)} onBusy={program && weekFloor ? () => { setOpen(false); setFloor(weekFloor); } : undefined} />}
      {floor && <WeekFloorSheet plan={floor} templates={templates} onClose={() => setFloor(null)} />}
      {sheet}
    </>
  );
}

/** The normal sick report behind a button, for a card that itself asks how you feel. `onDone` runs after a choice. */
export function IllnessReportButton({ label, onDone }: { label: string; onDone?: () => void }) {
  const { request, sheet } = useIllnessProposal();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SecondaryButton onClick={() => setOpen(true)}>{label}</SecondaryButton>
      {open && <IllnessSheet onPick={async (kind) => { setOpen(false); await request({ action: 'report', kind }); onDone?.(); }} onClose={() => setOpen(false)} />}
      {sheet}
    </>
  );
}

// `onBusy` adds the way for a week that is too much without being ill; absent when nothing would lapse.
function IllnessSheet({ onPick, onClose, onBusy }: { onPick: (kind: IllnessKind) => void; onClose: () => void; onBusy?: () => void }) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  return (
    <Portal>
      <div
        className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={requestClose}
      >
        <div ref={sheetRef} className={`relative w-full max-w-md ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-6">
            <Eyebrow>Niet fit?</Eyebrow>
            <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
              {coachText.illness.choose}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {KINDS.map((kind) => <Choice key={kind} title={ILLNESS_LABEL[kind]} hint={ILLNESS_HINT[kind]} onClick={() => onPick(kind)} />)}
              {onBusy && <Choice title={coachText.floor.notFit} hint={coachText.floor.notFitHint} onClick={onBusy} />}
            </div>
            <p className="mt-3 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              {coachText.illness.doctor}
            </p>
            <button onClick={requestClose} className="min-h-[44px] mt-4 w-full text-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              Sluiten
            </button>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function Choice({ title, hint, onClick }: { title: string; hint: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-xl border px-3 py-3 text-left transition-all active:scale-[0.98]"
      style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
    >
      <span className="block text-sm" style={{ color: 'var(--color-ink)' }}>{title}</span>
      <span className="mt-0.5 block text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{hint}</span>
    </button>
  );
}
