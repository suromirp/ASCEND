// A proposal that did not get the box above the days. The sheet shows the same advice as the card, and nothing changes
// without Akkoord.

import { useState } from 'react';
import type { Advice } from '../../engine/today/adviceShared';
import { proposalRow } from '../../engine/week/weekList';
import { AdviceItem } from '../today/CoachCard';
import { Sheet } from '../settings/Sheet';
import { SheetRow } from '../core/SheetRows';

export function WeekProposalRow({ advice }: { advice: Advice }) {
  const [open, setOpen] = useState(false);
  const row = proposalRow(advice);
  return (
    <>
      <SheetRow title={row.title} sub={row.sub} onClick={() => setOpen(true)} sheetFrom />
      {open && (
        <Sheet eyebrow="Week" title={advice.title} onClose={() => setOpen(false)}>
          <div className="pb-2"><AdviceItem advice={advice} compact /></div>
        </Sheet>
      )}
    </>
  );
}
