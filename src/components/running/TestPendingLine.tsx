// One quiet line on Vandaag while a slow test waits for your answer, else the paces stay on the previous test
// without a reason. No card, no filled button (2026-10-27-reading-the-test-run-addition.md).

import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { effortOfferLine, pendingTestLine } from '../../engine/running/testJudgment';
import { Icon } from '../core/icons';
import { LogDetailSheet } from '../history/LogDetailSheet';

export function TestPendingLine() {
  const { sessionLogs, settings, templateById, templates } = useAppData();
  const [open, setOpen] = useState(false);
  // A doubtful test goes first; never two lines. Then a best 5 km that waits for Akkoord.
  const line = pendingTestLine(sessionLogs, settings, templates) ?? effortOfferLine(sessionLogs, settings, templates);
  const log = line ? sessionLogs.find((l) => l.id === line.logId) : undefined;
  if (!line || !log) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] w-full items-center gap-2 px-1 text-left text-sm active:opacity-70"
        style={{ color: 'var(--color-ink-dim)' }}
      >
        <span className="min-w-0 flex-1">{line.text}</span>
        <span className="shrink-0"><Icon name="verder" size={16} /></span>
      </button>
      {open && <LogDetailSheet log={log} templateName={templateById.get(log.templateId)?.name ?? log.templateId} onClose={() => setOpen(false)} />}
    </>
  );
}
