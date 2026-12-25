// "Alleen het belangrijkste" for this week: the row, and the proposal with what stays and what lapses. Nothing changes
// before Akkoord. The rules are in engine/week/weekFloor.ts.

import { useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { weekFloorAdvice, weekFloorSub, weekFloorTitle, type WeekFloorPlan } from '../../engine/week/weekFloor';
import { MergeProposalSheet } from '../history/MergeProposal';
import { SheetRow } from '../core/SheetRows';
import { coachText } from '../../text/coach';

const text = coachText.floor;

/** The proposal, worked out once when it opens. Also behind "Niet fit?" on Vandaag. */
export function WeekFloorSheet({ plan, templates, onClose }: { plan: WeekFloorPlan; templates: SessionTemplate[]; onClose: () => void }) {
  const [advice] = useState(() => weekFloorAdvice(plan, templates));
  return <MergeProposalSheet advice={advice} eyebrow={text.eyebrow} failed={text.failed} notesTitle={text.whyTitle} onClose={onClose} />;
}

export function WeekFloorRow({ plan, templates }: { plan: WeekFloorPlan; templates: SessionTemplate[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SheetRow title={weekFloorTitle(plan)} sub={weekFloorSub(plan)} onClick={() => setOpen(true)} sheetFrom />
      {open && <WeekFloorSheet plan={plan} templates={templates} onClose={() => setOpen(false)} />}
    </>
  );
}
