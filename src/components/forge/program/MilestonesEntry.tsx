// The row Mijlpalen on Forge with the last one you reached as its value. No counter and no bar.
import { useState } from 'react';
import { latestMilestoneLine, MILESTONES_FAILED, MILESTONES_TITLE } from '../../../engine/forge/program/milestonesSheet';
import { todayISO } from '../../../utils/dates';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { MilestonesSheet } from './MilestonesSheet';
import { useStrengthMilestones } from './useStrengthMilestones';

export function MilestonesEntry() {
  const [open, setOpen] = useState(false);
  const { state, retry } = useStrengthMilestones();
  const sub = state.phase === 'ready' ? (latestMilestoneLine(state.rows, todayISO()) ?? 'Nog geen mijlpalen') : state.phase === 'failed' ? MILESTONES_FAILED : 'Laden…';
  return (
    <>
      <SheetRows>
        <SheetRow title={MILESTONES_TITLE} sub={sub} onClick={() => setOpen(true)} sheetFrom />
      </SheetRows>
      {open && <MilestonesSheet state={state} onRetry={retry} onClose={() => setOpen(false)} />}
    </>
  );
}
