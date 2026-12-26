// A lighter week of strength that you take yourself, this week or next. Fewer sets is a mark that only Forge reads. No
// strength at all changes the planning, so it goes through the same proposal as a period in Week. Both wait for
// Akkoord, and both can be taken back.
import { useMemo, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { LeavePlan } from '../../../engine/week/leaveProposal';
import type { Advice } from '../../../engine/today/adviceEngine';
import { lightMeaningLine, lightRow, lightWeekOn, withLightOff, withLightWeek } from '../../../engine/forge/program/lightWeek';
import { dayMonth } from '../../../engine/forge/program/strengthBlock';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW } from '../../../engine/planning/blockEnd';
import { asFreeWeek, freeWeekPeriod, noGymIn, openStrengthIn } from '../../../engine/week/strengthFreePlan';
import type { LeavePeriod } from '../../../models/leave';
import { noStrengthDayLeft, strengthFreeWeek } from '../../../engine/week/strengthFreeWeek';
import { describePeriodDates } from '../../../engine/week/leave';
import { writeLightChange, type ModelChange } from '../../../storage/planning/blockEndWrite';
import { lightWeekText } from '../../../text/lightWeek';
import { addDays, mondayOfWeek, todayISO } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { Segmented } from '../../core/ui';
import { ProposalSheet } from '../../planning/ProposalSheet';
import { Sheet } from '../../settings/Sheet';
import { AskButtons } from '../strengthBlock/AskButtons';

const T = lightWeekText.own;
const REFRESH_MS = 8000;
const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

// Also a week you took on Friday, which is without strength from that day on.
const withoutStrength = (periods: readonly LeavePeriod[], week: string): boolean => strengthFreeWeek(periods, week) || noStrengthDayLeft(periods, week, todayISO());

export function OwnLightWeekRow({ blockId }: { blockId: string }) {
  const [open, setOpen] = useState(false);
  const { settings, program, leavePeriods } = useAppData();
  const monday = mondayOfWeek(todayISO());
  // What already holds stands on the row, so an answer is visible at once.
  const now = [{ week: monday, when: T.thisWeek }, { week: addDays(monday, 7), when: T.nextWeek }].flatMap(({ week, when }) => {
    const what = withoutStrength(leavePeriods, week) ? T.none : lightWeekOn(settings.strengthModel, week, program) ? T.lighter : undefined;
    return what ? [T.rowNow(when, what.toLowerCase())] : [];
  }).join(', ');
  return (
    <>
      <SheetRow title={T.row} sub={now || T.rowSub} onClick={() => setOpen(true)} sheetFrom />
      {open && <OwnLightWeekSheet blockId={blockId} onClose={() => setOpen(false)} />}
    </>
  );
}

function OwnLightWeekSheet({ blockId, onClose }: { blockId: string; onClose: () => void }) {
  const { settings, program, plannedSessions, sessionLogs, templates, leavePeriods, planLeave, applyLeave, planPreviewPass, updateSettings } = useAppData();
  const today = todayISO();
  const monday = mondayOfWeek(today);
  const data = useMemo(() => ({ sessions: plannedSessions, logs: sessionLogs, templates }), [plannedSessions, sessionLogs, templates]);
  const openIn = (week: string) => openStrengthIn(freeWeekPeriod(week, today, ''), data).length;
  // Without strength left this week there is nothing to choose there, so the sheet opens on the next one.
  const [week, setWeek] = useState(() => (openIn(monday) > 0 ? monday : addDays(monday, 7)));
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  const [plan, setPlan] = useState<LeavePlan | null>(null);
  // After Akkoord this sheet has nothing left to ask.
  const taken = useRef(false);
  const previewPass = useMemo(() => (plan ? (sessions: Parameters<typeof planPreviewPass>[0]) => planPreviewPass(sessions, plan.periodsAfter) : undefined), [plan, planPreviewPass]);

  const light = lightWeekOn(settings.strengthModel, week, program);
  const free = withoutStrength(leavePeriods, week);
  const noGym = noGymIn(freeWeekPeriod(week, today, ''), leavePeriods);
  const some = openIn(week) > 0;
  const setsFactor = resolveStrengthSettings(normalizeStrengthSettings(settings.strengthModel)).lightWeekSets;
  const lightLine = lightMeaningLine(setsFactor, T.weekOf(dayMonth(week, today)));

  async function save(change: ModelChange, after?: () => void) {
    if (busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      await writeLightChange(change);
      await withTimeout<unknown>(updateSettings({}), REFRESH_MS).catch(() => undefined);
      setAsking(false);
      after?.();
    } catch (err) {
      setNote(err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED);
    } finally {
      setBusy(false);
    }
  }
  const takeLighter = (close: () => void) =>
    save((m) => {
      const row = lightRow({ weekStart: week, setsFactor, from: 'zelf', at: new Date().toISOString() });
      return row ? withLightWeek(m, blockId, row) : { ...(m ?? {}) };
    }, close);
  const trainThrough = () => save((m) => withLightOff(m, blockId, week, new Date().toISOString(), program));

  const advice: Advice | null = plan && {
    id: `leave:${plan.period.id}`,
    trigger: 'plan_update',
    ruleId: 'LEAVE',
    title: T.period,
    effect: plan.proposal.consequences,
    why: plan.proposal.explanation,
    priority: 0,
    proposal: plan.proposal,
  };

  return (
    <>
      <Sheet eyebrow={T.block} title={T.title} above onClose={onClose}>
        {(close) => (
          <div className="flex flex-col gap-4 pb-2">
            <Segmented
              tall
              label={T.which}
              value={week}
              options={[{ value: monday, label: T.thisWeek }, { value: addDays(monday, 7), label: T.nextWeek }]}
              onChange={(v) => { setWeek(v); setAsking(false); setNote(undefined); }}
            />
            {free ? (
              <p className="text-sm leading-snug" style={INK}>{T.noneOn}</p>
            ) : !some ? (
              <p className="text-sm leading-snug" style={INK}>{T.noneAlready}</p>
            ) : asking ? (
              <div className="flex flex-col gap-4">
                <p className="text-sm leading-snug" style={INK}>{lightLine}</p>
                <AskButtons onNo={() => setAsking(false)} onYes={() => void takeLighter(close)} busy={busy} />
              </div>
            ) : (
              <>
                {light && <p className="text-sm leading-snug" style={INK}>{T.lightAlready}</p>}
                <SheetRows>
                  {light && <SheetRow title={T.trainThrough} sub={T.trainThroughSub} onClick={() => void trainThrough()} disabled={busy} />}
                  {!light && <SheetRow title={T.lighter} sub={T.lighterSub(Math.round(setsFactor * 100))} onClick={() => setAsking(true)} />}
                  {!noGym && <SheetRow title={T.none} sub={T.noneSub} onClick={() => setPlan(asFreeWeek(planLeave('add', freeWeekPeriod(week, todayISO(), makeId('leave'))), data))} sheetFrom />}
                </SheetRows>
                {noGym && <p className="text-sm leading-snug" style={DIM}>{T.noGymAlready}</p>}
              </>
            )}
            {note && <p className="text-sm leading-snug" style={note === T.stale ? DIM : WARN} role="alert">{note}</p>}
          </div>
        )}
      </Sheet>
      {plan && advice && (
        <ProposalSheet
          above
          advice={advice}
          eyebrow={`${T.block} · ${describePeriodDates(plan.period, true)}`}
          previewPass={previewPass}
          notes={plan.notes}
          extraLines={plan.lengths}
          emptyText={T.empty}
          onRespond={async (response) => {
            if (response !== 'accepted') return;
            const stale = (await applyLeave(plan)) === 'stale';
            setNote(stale ? T.stale : undefined);
            taken.current = !stale;
          }}
          onClose={() => { setPlan(null); if (taken.current) onClose(); }}
        />
      )}
    </>
  );
}
