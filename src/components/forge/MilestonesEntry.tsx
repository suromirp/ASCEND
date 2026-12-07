// ASCEND: de rij Mijlpalen op Forge (Krachtblok-wizard fase 4, ontwerp 4.4): de laatst gehaalde als waarde, een tik
// opent het blad. Eén rij, geen teller en geen balk. De stand komt uit useStrengthMilestones; het blad krijgt hem mee.
import { useState } from 'react';
import { latestMilestoneLine, MILESTONES_FAILED, MILESTONES_TITLE } from '../../engine/milestonesSheet';
import { todayISO } from '../../utils/dates';
import { SheetRow, SheetRows } from '../SheetRows';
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
