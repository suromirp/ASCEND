// Opens the screen after a training by itself on Vandaag, for what the watch ticked off: once per training, oldest
// first, and never over something else. What waits and when it may open comes from engine/history/done/doneAuto.ts.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { canRejectAutoLog, type AutoQuestion } from '../../../engine/core/autoTick';
import { asksFeel, doneQueue, mayOpenDoneScreen, waitingDoneScreens } from '../../../engine/history/done/doneAuto';
import { resolveAfterRunQuestions } from '../../../engine/running/afterRun';
import { useAppData } from '../../../state/AppDataContext';
import { useGuidedLoop, runningLine } from '../../../state/guidedRun';
import { useSheetRow } from '../../../state/sheetRow';
import { getWatchState, markAutoLogged, onWatchChange, type WatchActivityState } from '../../../storage/integrations/externalActivities';
import { todayISO } from '../../../utils/dates';
import { forgeOpenSnapshot, subscribeForgeOpen } from '../../../utils/forgeSessionStore';
import { openLayerCount, subscribeOpenLayers } from '../../../utils/openLayers';
import { useOpenRequest, useSessionPill } from '../../forge/session/useForgeSession';
import { WatchAskSheet } from '../../integrations/WatchAskSheet';
import { watchAnswers } from '../../today/yourDay/useWatchQuestion';
import { DoneMoment } from './DoneMoment';

// Long enough for a second training of the same fetch to be ticked off, and for the sheet with advice to go first.
const SETTLE_MS = 2000;

function useWatchNotes(): WatchActivityState | null {
  const [state, setState] = useState<WatchActivityState | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void getWatchState().then((s) => alive && setState(s)).catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return state;
}

function subscribeVisible(listener: () => void) {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

export function DoneAutoHost({ ready }: { ready: boolean }) {
  const { sessionLogs, templates, settings, celebration, openDraftId, setLogFeedback, undoLog } = useAppData();
  const notes = useWatchNotes();
  const { pathname } = useLocation();
  const visible = useSyncExternalStore(subscribeVisible, () => document.visibilityState === 'visible');
  const layers = useSyncExternalStore(subscribeOpenLayers, openLayerCount);
  const sheets = useSheetRow().length;
  const pill = useSessionPill();
  const forgeOpen = useSyncExternalStore(subscribeForgeOpen, forgeOpenSnapshot);
  const request = useOpenRequest();
  const guided = useGuidedLoop();
  // The trainings on screen, the first one in front. Empty while the screen is closed.
  const [lined, setLined] = useState<string[]>([]);
  const [passed, setPassed] = useState(0);
  // The other questions, with the note as it stood when the sheet opened, so that saving does not pull it away.
  const [asking, setAsking] = useState<AutoQuestion>();
  // Had their turn, or were closed before it: not again until the app starts anew.
  const [held, setHeld] = useState<string[]>([]);

  const today = todayISO();
  const waiting = waitingDoneScreens({ state: notes, logs: sessionLogs, templates, today, on: settings.doneScreenOpens !== false })
    .filter((id) => !held.includes(id));
  const open = lined.length > 0;
  const queue = open ? doneQueue(lined, waiting, sessionLogs) : [];
  const calm = mayOpenDoneScreen({
    ready,
    onToday: pathname === '/',
    visible,
    layers,
    sheets,
    moment: !!celebration,
    training: !!pill || forgeOpen || request || !!openDraftId || !!guided || !!runningLine(),
  });
  const next = !open && calm ? waiting.join(' ') : '';

  useEffect(() => {
    if (!next) return;
    const t = window.setTimeout(() => {
      // What opened in the meantime counts too.
      if (openLayerCount() === 0) setLined(next.split(' '));
    }, SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [next]);

  const log = open ? sessionLogs.find((l) => l.id === queue[0]) : undefined;
  const entry = log ? notes?.autoLogged.find((a) => a.logId === log.id && a.externalId === log.externalId) : undefined;
  const shownId = log && visible && entry && !entry.shown ? entry.externalId : undefined;
  useEffect(() => {
    // A failed note only means that it can come once more after a restart.
    if (shownId) void markAutoLogged(shownId, { shown: true }).catch(() => undefined);
  }, [shownId]);

  // The last log was taken away from under the screen.
  if (open && queue.length === 0) {
    setLined([]);
    setPassed(0);
    setAsking(undefined);
  }
  if (!log) return null;

  const close = () => {
    setHeld((h) => [...h, ...queue]);
    setLined([]);
    setPassed(0);
    setAsking(undefined);
  };
  const following = sessionLogs.find((l) => l.id === queue[1]);
  const followingName = following ? templates.find((t) => t.id === following.templateId)?.name : undefined;
  const template = templates.find((t) => t.id === log.templateId);
  const question = entry?.status === 'asking' ? { entry, log } : undefined;
  const sheet = asking?.log.id === log.id ? watchAnswers(asking, { setLogFeedback, undoLog }) : undefined;
  const of = passed + queue.length;

  return (
    <>
      <DoneMoment
        key={log.id}
        event={{ id: `auto-${log.id}`, kind: 'session', logIds: [log.id], meaningLogId: log.id, calm: true }}
        log={log}
        onDismiss={close}
        auto={{
          feel: {
            value: log.subjectiveFeel,
            ask: asksFeel(entry, log),
            answer: async (feel) => {
              if (!entry) return;
              await setLogFeedback(log.id, { subjectiveFeel: feel });
              await markAutoLogged(entry.externalId, { felt: true });
            },
            ...(question ? { more: () => setAsking(question) } : {}),
          },
          ...(of > 1 ? { place: { at: passed + 1, of } } : {}),
          ...(queue.length > 1 ? {
            next: {
              name: followingName ?? 'Training',
              open: () => {
                setHeld((h) => [...h, log.id]);
                setLined(queue.slice(1));
                setPassed((n) => n + 1);
                setAsking(undefined);
              },
            },
          } : {}),
        }}
      />
      {asking && sheet && (
        <WatchAskSheet
          over
          log={log}
          template={template}
          mode={resolveAfterRunQuestions(settings.afterRunQuestions)}
          canReject={canRejectAutoLog(asking.entry, log)}
          onAnswer={async (patch) => {
            await sheet.answer(patch);
            if (patch.subjectiveFeel) await markAutoLogged(asking.entry.externalId, { felt: true });
          }}
          onReject={sheet.reject}
          onClose={() => setAsking(undefined)}
        />
      )}
    </>
  );
}
