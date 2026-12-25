import { useEffect, useMemo, useRef, useState } from 'react';
import { withSportNames } from '../../engine/history/sportTemplate';
import { useAppData } from '../../state/AppDataContext';
import type { Advice } from '../../engine/today/adviceEngine';
import type { WeekReplanPlan } from '../../storage/week/weekReplan';
import { REPLAN_NO_CHANGE, REPLAN_TITLE, replanPreview, replanSummary } from '../../engine/week/replanWeek';
import { formatShortDayNL } from '../../utils/dates';
import { ProposalSheet } from '../planning/ProposalSheet';
import { SheetRow } from '../core/SheetRows';
import { REPLAN_BUSY, REPLAN_FAILED, REPLAN_SUB } from '../../engine/week/weekList';

// Works out the proposal only on request, and nothing changes without Akkoord. Without a difference the sheet says so,
// with only Begrepen. Week.tsx passes the week as the key, so another week starts afresh.
type State = { step: 'idle' } | { step: 'busy' } | { step: 'failed' } | { step: 'open'; plan: WeekReplanPlan };

const withLead = (lead: string | undefined, summary: string | undefined) => [lead, summary].filter(Boolean).join(' ');

// `lead` opens the proposal when the week was something else than ordinary (a week with only what matters most) and
// something of it really returns.
export function WeekReplanRow({ weekStart, sub = REPLAN_SUB, lead }: { weekStart: string; sub?: string; lead?: string }) {
  const { planWeekReplan, applyWeekReplan, templates } = useAppData();
  const [state, setState] = useState<State>({ step: 'idle' });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const ask = async () => {
    if (state.step === 'busy') return;
    setState({ step: 'busy' });
    try {
      const plan = await planWeekReplan(weekStart);
      if (!mounted.current) return;
      setState(plan ? { step: 'open', plan } : { step: 'failed' });
    } catch (err) {
      console.error('Week opnieuw plannen kon niet worden uitgerekend:', err);
      if (mounted.current) setState({ step: 'failed' });
    }
  };

  const plan = state.step === 'open' ? state.plan : undefined;
  // The list in the sheet and the number of changes must come from the same source: `plan.diff`.
  const preview = useMemo(() => (plan ? replanPreview(plan.stored, plan.after, plan.diff, withSportNames(templates)) : undefined), [plan, templates]);
  const changes = preview?.moves.length ?? 0;
  const advice: Advice | undefined = plan && {
    id: `replan:${plan.weekStart}`, trigger: 'plan_update', ruleId: 'WEEK-REPLAN', title: REPLAN_TITLE, effect: '', why: '', priority: 0,
    proposal: plan.proposal,
  };

  return (
    <>
      <SheetRow title={REPLAN_TITLE} sub={state.step === 'busy' ? REPLAN_BUSY : state.step === 'failed' ? REPLAN_FAILED : sub} onClick={() => void ask()} sheetFrom />
      {plan && advice && (
        <ProposalSheet
          advice={advice}
          eyebrow="Week"
          summary={changes === 0 ? undefined : withLead(plan.lapsedBack ? lead : undefined, replanSummary({ changes, yours: plan.hadYours, caughtUp: plan.caughtUp, nextWeek: plan.nextWeek, fromTomorrow: plan.fromTomorrow, testMove: plan.testMove && { name: plan.testMove.name, toLabel: formatShortDayNL(plan.testMove.to) } }))}
          emptyText={REPLAN_NO_CHANGE}
          answerless={changes === 0}
          notes={changes > 0 ? plan.notes : undefined}
          preview={preview}
          onRespond={async (response) => {
            if (response === 'accepted') await applyWeekReplan(plan);
          }}
          onClose={() => setState({ step: 'idle' })}
        />
      )}
    </>
  );
}
