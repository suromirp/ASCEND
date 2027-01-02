// "Voorstel voor je week": busy or tired, so a training gets a later day in this week, or is skipped when none fits.
// One reason, one sentence, the days now and after, and nothing changes before Akkoord. The rule is in
// engine/week/lighterWeek.ts; the reason in engine/body/tiredReason.ts.

import { useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { lighterWeekDays, lighterWeekLead, lighterWeekLeave, sameLighterWeek, type LighterWeekPlan } from '../../engine/week/lighterWeek';
import type { TiredReason } from '../../engine/body/tiredReason';
import { weekdayLongNL } from '../../utils/dates';
import { coachText } from '../../text/coach';
import { weekText } from '../../text/week';
import { PrimaryButton } from '../core/ui';
import { SheetRow } from '../core/SheetRows';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { MoveDays } from './MoveDays';
import { useLighterWeek } from './useLighterWeek';

const text = coachText.floor;

/**
 * The sheet. `plan` is the proposal of the moment of tapping: the caller keeps it, so the training under Akkoord
 * never changes while the sheet is open. `onOwn` opens the place where you pick a day yourself.
 */
export function LighterWeekSheet({ plan, reason, onOwn, onClose }: { plan: LighterWeekPlan; reason?: TiredReason; onOwn?: () => void; onClose: () => void }) {
  const { plannedSessions, templates, templateById, applyProposal, commitPlanChange, showFailure, lighterWeekNow, refresh } = useAppData();
  const [busy, setBusy] = useState(false);
  const after = useRef<(() => void) | null>(null);
  const name = templateById.get(plan.session.templateId)?.name ?? '';
  // The days as they stood when the sheet opened: after Akkoord the plan below it is already the new one.
  const [days] = useState(() => lighterWeekDays(plan, plannedSessions.filter((s) => s.status !== 'skipped').map((s) => ({ id: s.id, date: s.scheduledDate, name: templateById.get(s.templateId)?.name ?? '' }))));
  const leave = useMemo(() => lighterWeekLeave(plan, templates), [plan, templates]);

  async function accept(close: () => void) {
    if (busy) return;
    setBusy(true);
    try {
      // The proposal is the one of the tap. A log, a move or a skip since then makes it another: write nothing.
      if (!sameLighterWeek(plan, lighterWeekNow())) showFailure(text.failed, weekText.changedMeanwhile);
      else if (plan.move) await applyProposal(plan.move.proposal);
      else if (leave?.proposal && !(await commitPlanChange(leave.proposal, leave.title))) showFailure(text.failed, weekText.changedMeanwhile);
    } catch (err) {
      console.error(text.logSave, err);
      showFailure(text.failed, weekText.tryAgain);
      await refresh().catch(() => undefined);
    }
    close();
  }

  return (
    <TodaySheet eyebrow={text.eyebrow} title={text.sheetTitle} onClose={() => { onClose(); after.current?.(); }}>
      {(close) => (
        <div className="flex flex-col gap-4">
          {/* The reason of this morning is about today's training only. */}
          <p className="text-balance text-[15px] leading-relaxed" style={{ color: 'var(--color-ink)' }}>
            {reason && plan.today ? `${text.because[reason]} ` : ''}{lighterWeekLead(plan, name, weekdayLongNL)}
          </p>
          <MoveDays days={days} />
          {plan.leave && <p className="text-balance text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{text.leaveWhy[plan.leave.why](text.kinds[plan.leave.kind])} {text.notMissed}</p>}
          <div className="flex items-center gap-2">
            <PrimaryButton disabled={busy} onClick={() => void accept(close)}>{text.agree}</PrimaryButton>
            <TextButton tone="dim" className="shrink-0 whitespace-nowrap px-3" onClick={close}>{text.ratherNot}</TextButton>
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
  // The proposal of the moment of tapping: after Akkoord the next training would take its place under the open sheet.
  const [open, setOpen] = useState<LighterWeekPlan | null>(null);
  if (!plan && !open) return null;
  return (
    <>
      {plan && <SheetRow title={text.rowTitle} sub={text.rowSub} onClick={() => setOpen(plan)} sheetFrom />}
      {open && <LighterWeekSheet plan={open} reason={reason} onOwn={onOwn && (() => onOwn(open.session.id))} onClose={() => setOpen(null)} />}
    </>
  );
}
