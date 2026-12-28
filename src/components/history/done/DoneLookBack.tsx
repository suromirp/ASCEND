// A done training opened again: the screen after a training without what belongs to that moment, and behind one row
// the log sheet with everything you can change.

import { useEffect, useState } from 'react';
import { canRejectAutoLog } from '../../../engine/core/autoTick';
import { lookBackFeel } from '../../../engine/history/done/doneLookBack';
import { resolveAfterRunQuestions } from '../../../engine/running/afterRun';
import type { SessionLog } from '../../../models/training';
import { useAppData } from '../../../state/AppDataContext';
import { WatchAskSheet } from '../../integrations/WatchAskSheet';
import { watchAnswers } from '../../today/yourDay/useWatchQuestion';
import { LogDetailSheet } from '../LogDetailSheet';
import { useBestEffort } from '../useBestEffort';
import { DoneMoment } from './DoneMoment';
import { useWatchNotes } from './useWatchNotes';

interface Props { log: SessionLog; templateName: string; onClose: () => void }

export function DoneLookBack({ log: shown, templateName, onClose }: Props) {
  const { sessionLogs } = useAppData();
  const log = sessionLogs.find((l) => l.id === shown.id);
  const gone = !log;
  // Deleted or undone while you look at it: the screen goes with it.
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  return log ? <Screen log={log} templateName={templateName} onClose={onClose} /> : null;
}

function Screen({ log, templateName, onClose }: Props) {
  const { templates, settings, setLogFeedback, undoLog } = useAppData();
  const notes = useWatchNotes();
  const [managing, setManaging] = useState(false);
  const [asking, setAsking] = useState(false);
  useBestEffort(log);
  const { show, open } = lookBackFeel(notes, log);
  const entry = open ? notes?.autoLogged.find((a) => a.logId === log.id && a.externalId === log.externalId) : undefined;
  const sheet = entry ? watchAnswers({ entry, log }, { setLogFeedback, undoLog }) : undefined;

  return (
    <>
      <DoneMoment
        event={{ id: `back-${log.id}`, kind: 'session', logIds: [log.id], meaningLogId: log.id, calm: true }}
        log={log}
        onDismiss={onClose}
        back={{
          manage: () => setManaging(true),
          ...(show ? {
            feel: {
              value: log.subjectiveFeel,
              ask: true,
              closed: !open,
              answer: (feel) => setLogFeedback(log.id, { subjectiveFeel: feel }),
              ...(entry ? { more: () => setAsking(true) } : {}),
            },
          } : {}),
        }}
      />
      {managing && <LogDetailSheet log={log} templateName={templateName} onClose={() => setManaging(false)} manage />}
      {asking && entry && sheet && (
        <WatchAskSheet
          over
          log={log}
          template={templates.find((t) => t.id === log.templateId)}
          mode={resolveAfterRunQuestions(settings.afterRunQuestions)}
          canReject={canRejectAutoLog(entry, log)}
          onAnswer={sheet.answer}
          onReject={sheet.reject}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
