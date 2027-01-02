import type { ScheduleProposal } from '../../engine/planning/scheduleProposals';
import { newWeekName } from '../../engine/week/weekName';
import { formatWeekdayDayMonthNL, todayISO } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { haptics } from '../../utils/haptics';
import { Portal } from '../core/Portal';
import { Card, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { Icon } from '../core/icons';
import { SheetHeader } from '../core/SheetHeader';
import { useLegMoveNotes } from '../body/useLegMoveNote';

export function RescheduleDialog({
  proposal,
  onApply,
  onCancel,
}: {
  proposal: ScheduleProposal;
  onApply: () => void;
  onCancel: () => void;
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onCancel);
  // Information only: roughly how tired your legs are on the new day.
  const legNotes = useLegMoveNotes(proposal.changes.filter((c) => !c.restore && c.toDate !== c.fromDate).map((c) => ({ sessionId: c.sessionId, toDate: c.toDate })));

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={requestClose}
      >
        <div ref={sheetRef} className={`relative w-full max-w-md ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-6">
            <div className="-mt-2"><SheetHeader eyebrow={proposal.swap ? 'Ruilen' : 'Schema-aanpassing'} onClose={requestClose} /></div>
            <div className="mt-3 flex flex-col gap-3">
              {proposal.changes.map((c) => (
                <div key={c.sessionId} className="flex flex-col gap-0.5 text-sm">
                  <span className="font-medium" style={{ color: 'var(--color-ink)' }}>{c.templateName}</span>
                  {c.restore ? (
                    <span style={{ color: 'var(--color-ink-dim)' }}>weer op <span style={{ color: 'var(--color-ink)' }}>{formatWeekdayDayMonthNL(c.toDate)}</span></span>
                  ) : c.toDate === c.fromDate ? (
                    <span style={{ color: 'var(--color-ink-dim)' }}>{formatWeekdayDayMonthNL(c.fromDate)} <span style={{ color: 'var(--color-danger-text)' }}>wordt overgeslagen</span></span>
                  ) : (
                    <span style={{ color: 'var(--color-ink-dim)' }}>
                      {formatWeekdayDayMonthNL(c.fromDate)} <Icon name="verder" size={14} className="inline align-[-2px]" /> <span style={{ color: 'var(--color-ink)' }}>{[formatWeekdayDayMonthNL(c.toDate), newWeekName(c.fromDate, c.toDate, todayISO())].filter(Boolean).join(', ')}</span>
                    </span>
                  )}
                </div>
              ))}
            </div>
            {legNotes.map((n) => (
              <p key={n.line} className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
                {n.line} {n.explain}
              </p>
            ))}
            <p
              className="mt-4 text-xs leading-relaxed"
              style={{ color: proposal.resolved ? 'var(--color-ink-dim)' : 'var(--color-warning)' }}
            >
              {proposal.reason}
            </p>
            {/* An unresolved clash never sits under the same button as a clean move. Keeping the plan is the
                default and moving anyway is a conscious second choice. */}
            {/* A swap follows the same structure, with "Toch ruilen" as the second choice. */}
            {proposal.resolved ? (
              <div className="mt-5 flex gap-3">
                <SecondaryButton onClick={requestClose}>Liever niet</SecondaryButton>
                <PrimaryButton onClick={() => { haptics.tap(); onApply(); }} fullWidth={false}>Akkoord</PrimaryButton>
              </div>
            ) : proposal.confirm ? (
              // This is a question and not a proposal: leaving it here is the default.
              <div className="mt-5 flex flex-col gap-3">
                <PrimaryButton onClick={requestClose}>{proposal.confirm.no}</PrimaryButton>
                <SecondaryButton onClick={onApply}>{proposal.confirm.yes}</SecondaryButton>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-3">
                <PrimaryButton onClick={requestClose}>Liever niet</PrimaryButton>
                <SecondaryButton onClick={onApply}>{proposal.swap ? 'Toch ruilen' : proposal.changes[0]?.restore ? 'Toch doen' : 'Toch verplaatsen'}</SecondaryButton>
              </div>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}
