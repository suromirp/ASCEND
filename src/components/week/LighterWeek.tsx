// "Voorstel voor je week": busy or tired, so a training gets a later day in this week, or is skipped when none fits.
// One reason, one sentence, the days now and after, and nothing changes before Akkoord. The rule is in
// engine/week/lighterWeek.ts; the reason in engine/body/tiredReason.ts.

import { useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { lighterWeekCardId, lighterWeekDays, lighterWeekLead, lighterWeekLeave, type LighterWeekPlan } from '../../engine/week/lighterWeek';
import type { TiredReason } from '../../engine/body/tiredReason';
import { todayISO, weekdayLongNL } from '../../utils/dates';
import { coachText } from '../../text/coach';
import { weekText } from '../../text/week';
import { Card, PrimaryButton, SecondaryButton } from '../core/ui';
import { SheetRow } from '../core/SheetRows';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { MoveDays } from './MoveDays';
import { useLighterWeek } from './useLighterWeek';

const text = coachText.floor;

/**
 * The sheet. `byItself` is the card that showed without a tap: "Liever niet" is then remembered for today.
 * `onOwn` opens the place where you pick a day yourself.
 */
export function LighterWeekSheet({ plan, reason, byItself = false, onOwn, onClose }: { plan: LighterWeekPlan; reason?: TiredReason; byItself?: boolean; onOwn?: () => void; onClose: () => void }) {
  const { plannedSessions, templates, templateById, applyProposal, commitPlanChange, respondToAdvice, showFailure } = useAppData();
  const [busy, setBusy] = useState(false);
  const after = useRef<(() => void) | null>(null);
  const name = templateById.get(plan.session.templateId)?.name ?? '';
  const days = lighterWeekDays(plan, plannedSessions.filter((s) => s.status !== 'skipped').map((s) => ({ id: s.id, date: s.scheduledDate, name: templateById.get(s.templateId)?.name ?? '' })));
  const leave = useMemo(() => lighterWeekLeave(plan, templates), [plan, templates]);

  async function accept(close: () => void) {
    if (busy) return;
    setBusy(true);
    try {
      if (plan.move) await applyProposal(plan.move.proposal);
      else if (leave?.proposal && !(await commitPlanChange(leave.proposal, leave.title))) showFailure(text.failed, weekText.changedMeanwhile);
    } catch (err) {
      console.error(text.logSave, err);
      showFailure(text.failed, weekText.tryAgain);
    }
    close();
  }

  function decline(close: () => void) {
    if (byItself) {
      void respondToAdvice({ id: lighterWeekCardId(todayISO(), plan.session.id), trigger: 'plan_update', ruleId: 'LIGHTER-WEEK', title: text.sheetTitle, effect: '', why: '', priority: 0 }, 'declined').catch((err) => { console.error(text.logSave, err); showFailure(text.failed, weekText.tryAgain); });
    }
    close();
  }

  return (
    <TodaySheet eyebrow={text.eyebrow} title={text.sheetTitle} onClose={() => { onClose(); after.current?.(); }}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>
            {reason ? `${text.because[reason]} ` : ''}{lighterWeekLead(plan, name, weekdayLongNL)}
          </p>
          <MoveDays days={days} />
          {plan.leave && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{text.leaveWhy[plan.leave.why](text.kinds[plan.leave.kind])}</p>}
          <div className="flex items-center gap-2">
            <PrimaryButton disabled={busy} onClick={() => void accept(close)}>{text.agree}</PrimaryButton>
            <TextButton tone="dim" className="shrink-0 whitespace-nowrap px-3" onClick={() => decline(close)}>{text.ratherNot}</TextButton>
          </div>
          {onOwn && <div className="-mt-2 flex"><TextButton tone="dim" icon="verder" onClick={() => { after.current = onOwn; close(); }}>{text.own}</TextButton></div>}
        </div>
      )}
    </TodaySheet>
  );
}

/** The row in Week you tap yourself. Absent when nothing is open this week. */
export function LighterWeekRow({ onOwn }: { onOwn?: (sessionId: string) => void }) {
  const { plan, reason } = useLighterWeek();
  const [open, setOpen] = useState(false);
  if (!plan) return null;
  return (
    <>
      <SheetRow title={text.rowTitle} sub={text.rowSub} onClick={() => setOpen(true)} sheetFrom />
      {open && <LighterWeekSheet plan={plan} reason={reason} onOwn={onOwn && (() => onOwn(plan.session.id))} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The card that shows by itself in Week: one sentence and the way to the proposal. */
export function LighterWeekCard({ onOwn }: { onOwn?: (sessionId: string) => void }) {
  const { plan, reason, shows } = useLighterWeek();
  const { templateById } = useAppData();
  const [open, setOpen] = useState(false);
  if (!plan || !reason || (!shows && !open)) return null;
  const name = templateById.get(plan.session.templateId)?.name ?? '';
  return (
    <>
      {shows && (
        <Card className="flex flex-col gap-3">
          <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>{text.because[reason]} {lighterWeekLead(plan, name, weekdayLongNL)}</p>
          <SecondaryButton className="w-full" onClick={() => setOpen(true)}>{text.cardButton}</SecondaryButton>
        </Card>
      )}
      {open && <LighterWeekSheet plan={plan} reason={reason} byItself onOwn={onOwn && (() => onOwn(plan.session.id))} onClose={() => setOpen(false)} />}
    </>
  );
}
