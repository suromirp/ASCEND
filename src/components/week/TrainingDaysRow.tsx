import { useState } from 'react';
import { trainingDaysWords } from '../../engine/settings/summary/summaryFormat';
import { trainingDaysNow } from '../../engine/week/trainingDays';
import { useAppData } from '../../state/AppDataContext';
import { trainingDaysText } from '../../text/trainingDays';
import { SheetRow } from '../core/SheetRows';
import { TrainingDaysSheet } from '../settings/groups/TrainingDaysSheet';

/** The days you train on, in Week itself: the same sheet as in the settings. */
export function TrainingDaysRow() {
  const { settings, goalEngineConfig } = useAppData();
  const [open, setOpen] = useState(false);
  return (
    <>
      <SheetRow title={trainingDaysText.title} sub={trainingDaysWords(trainingDaysNow(settings, goalEngineConfig.availability.allowedDays))} onClick={() => setOpen(true)} sheetFrom />
      {open && <TrainingDaysSheet onClose={() => setOpen(false)} />}
    </>
  );
}
