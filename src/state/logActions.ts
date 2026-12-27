// Making, removing and updating logs: the moment after "Gedaan", watch numbers, trim, source corrections,
// MacroFactor and a missed training.

import { activityFileText } from '../text/activityFile';
import { watchText } from '../text/watch';
import { recordPainComplaints, removePainComplaintsOf } from '../storage/body/painComplaints';
import { useCallback, useEffect } from 'react';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { GoalMilestoneProgress } from '../models/goals';
import type { CelebrationEvent } from '../components/history/CompletionMoment';
import { haptics } from '../utils/haptics';
import { playMilestoneChime, playSessionCompleteChime } from '../utils/sound';
import { pickCompletionQuote, pickVictoryQuote } from '../utils/quotes';
import {
  SessionTemplatesRepo,
  PlannedSessionsRepo,
  SessionLogsRepo,
  GoalMilestoneProgressRepo,
  type AppSettings,
} from '../storage/core/database';
import { linkLogNow, skipMissedNow } from '../storage/week/missedTraining';
import { askLine, autoSkipNotice, resolveMissedSettings } from '../engine/week/missedTraining';
import { syncWatchWorkoutsAfterPlanChange } from '../storage/integrations/watchWorkouts';
import { applyFeedback, type FeedbackPatch } from '../engine/core/autoTick';
import { dropLeftOutOf } from '../storage/forge/leftOutStore';
import { announcementFor, type SavedMoment } from '../engine/history/savedMoments';
import { applyAlignments, inTurn, restoreAlignments, type AlignRequest } from '../storage/integrations/watchAlign';
import { trimStoredLog, undoTrimStoredLog } from '../storage/history/trim';
import type { GroundAnswer } from '../models/runGround';
import { answerGroundStored } from '../storage/running/runGround';
import { changeLogDayStored } from '../storage/history/dayCorrection';
import { changeLogValuesStored } from '../storage/history/valueCorrection';
import type { LogValues } from '../engine/history/valueCorrection';
import { onSourceCorrected, restoreSourceUpdateStored, takeOverOfferedStored } from '../storage/integrations/sourceCorrection';
import type { StreamSet } from '../models/activityDetail';
import { applyStrengthTakeovers, restoreStrengthTakeovers, type TakeoverRequest } from '../storage/integrations/macrofactorLead';
import { snapshotWritten } from '../storage/history/undoPlanChange';
import type { RecentPlanChange } from '../models/planChange';
import { makeId } from '../utils/id';
import { quoteFirstLanguage } from '../engine/settings/quoteSettings';
import { showCompletionQuote } from '../engine/settings/overviewSettings';
import type { LogSessionInput } from './appDataTypes';
import { bumpPlanRevision, planSettled } from './planningSync';
import { runLogSession, type LogSessionOpts } from './logSession';
import type { Dispatch, SetStateAction, RefObject } from 'react';

export function useLogActions(deps: {
  goalMilestoneProgress: GoalMilestoneProgress[];
  settings: AppSettings;
  setCelebration: Dispatch<SetStateAction<CelebrationEvent | null>>;
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  loggingInFlight: RefObject<Set<string>>;
  reportStorageError: (err: unknown) => void;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { goalMilestoneProgress, settings, setCelebration, setRecentChange, loggingInFlight, reportStorageError, refresh } = deps;
  // One moment after "Gedaan" per save by one caller: a single log gets its own, several (Alles opslaan) one
  // summary. For a ticked-off single log it also says what it means (counts, test, advice). A cleared milestone
  // gets the bigger quote and chime.
  const announceSaved = useCallback((batch: SavedMoment[]) => {
    const saved = batch.splice(0, batch.length);
    const announcement = announcementFor(saved);
    if (!announcement) return;
    haptics.success();
    if (settings.introSoundEnabled) {
      if (announcement.kind === 'milestone') playMilestoneChime();
      else playSessionCompleteChime();
    }
    // With "Citaten na een training" off the screen stays and only the quote drops (a milestone keeps it).
    const withQuote = showCompletionQuote(settings.overviews, announcement.kind === 'milestone');
    setCelebration({
      id: makeId('celebration'),
      kind: announcement.kind,
      title: announcement.title,
      quote: withQuote ? (announcement.kind === 'milestone' ? pickVictoryQuote(quoteFirstLanguage(settings)) : pickCompletionQuote(quoteFirstLanguage(settings))) : undefined,
      coachNote: announcement.coachNote,
      milestoneLines: announcement.milestoneLines,
      logIds: announcement.logIds,
      meaningLogId: announcement.meaningLogId,
      ...(announcement.leftOut ? { leftOut: announcement.leftOut } : {}),
    });
  }, [settings, setCelebration]);

  // The calm moment after "Hoe ging het?" for a watch-ticked training: no sound, buzz or quote, but what it means.
  // Writes nothing.
  const showCalmMoment = useCallback((logId: string, recovery: boolean) => {
    setCelebration({ id: makeId('celebration'), kind: recovery ? 'recovery' : 'session', logIds: [logId], meaningLogId: logId, calm: true });
  }, [setCelebration]);

  const { heartRate, tempoStablePieces } = settings;
  // The writing is in state/logSession.ts (no React, with tests).
  const logSession = useCallback(
    (input: LogSessionInput, opts?: LogSessionOpts): Promise<boolean> =>
      runLogSession(input, opts, { settings: { heartRate, tempoStablePieces }, loggingInFlight, reportStorageError, refresh, announceSaved }),
    [refresh, heartRate, tempoStablePieces, reportStorageError, announceSaved, loggingInFlight],
  );

  // Undoing a log also removes a milestone it cleared automatically (matched on sourceSessionLogId); manually
  // cleared milestones stay.
  const undoLog = useCallback(
    async (logId: string) => {
      await SessionLogsRepo.delete(logId);
      // A complaint this log made goes with it, else PAIN-SPOT keeps proposing rest without a log.
      await removePainComplaintsOf(logId);
      for (const p of goalMilestoneProgress) {
        if (p.sourceSessionLogId === logId) await GoalMilestoneProgressRepo.delete(p.id);
      }
      await refresh();
      // An exercise that came back through this log already lapsed with it; this only tidies the row, so it goes last.
      try {
        await planSettled();
        if (await dropLeftOutOf(logId)) await refresh();
      } catch (err) {
        reportStorageError(err);
      }
    },
    [goalMilestoneProgress, refresh, reportStorageError],
  );

  const setLogFeedback = useCallback(
    async (logId: string, patch: FeedbackPatch) => {
      // Same queue as trimming and aligning with the watch, so a stale copy never overwrites a trim made in between.
      const written = await inTurn(async () => {
        const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
        if (!log) return false;
        const next = applyFeedback(log, patch);
        await SessionLogsRepo.put(next);
        // Pain in the answer becomes an open complaint on Lichaam.
        await recordPainComplaints(next);
        return true;
      });
      if (written) await refresh();
    },
    [refresh],
  );

  // The notice is set before the refresh, so a repair the week check makes for the new numbers joins it and one
  // undo takes both back.
  const alignWithWatch = useCallback(
    async (requests: AlignRequest[], from: 'watch' | 'file' = 'watch'): Promise<number> => {
      const outcome = await applyAlignments(requests);
      if (outcome.logIds.length === 0) return 0;
      const n = outcome.logIds.length;
      const now = new Date().toISOString();
      setRecentChange({
        id: makeId('watchalign'),
        trigger: 'new_training_data',
        title: from === 'file' ? activityFileText.aligned.title : 'Bijgewerkt met je horloge',
        summary: n === 1 ? outcome.lines[0] : `${n} trainingen kregen de cijfers van je horloge`,
        lines: outcome.lines,
        why: from === 'file' ? activityFileText.aligned.why : `${watchText.leads}: voor een training die je zelf invulde komen de lengte, afstand, hartslag en hoogtemeters nu van je horloge. Wat jij zelf invulde, zoals gevoel, inspanning en pijn, bleef staan. Je eigen cijfers zijn bewaard; met Ongedaan maken, of later via Terugzetten bij ${watchText.link.pageTitle}, komen ze terug.`,
        before: [],
        addedIds: [],
        written: [],
        alignedLogIds: outcome.logIds,
        createdAt: now,
      });
      // Leg index and week load count with the new numbers: check the plan again, system-planned items may follow.
      bumpPlanRevision();
      await refresh();
      void syncWatchWorkoutsAfterPlanChange();
      return n;
    },
    [refresh, setRecentChange],
  );

  // "Niet gedaan" or "Zelf overslaan": only the status of the planned training changes, never a log.
  const skipMissed = useCallback(
    async (sessionIds: string[], how: 'answer' | 'auto'): Promise<number> => {
      await planSettled();
      const now = new Date().toISOString();
      // Your answer is yours; what ASCEND skipped itself carries no lock.
      const before = await skipMissedNow(sessionIds, how === 'answer' ? { by: 'user', at: now } : undefined);
      if (before.length === 0) return 0;
      const tpl = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
      const items = before.map((session) => ({ session, template: tpl.get(session.templateId) })).filter((m): m is { session: PlannedSession; template: SessionTemplate } => !!m.template);
      const days = resolveMissedSettings(settings).days;
      const notice = how === 'auto'
        ? autoSkipNotice(items, days)
        : { title: `${items[0]?.template.name ?? 'Training'} overgeslagen`, lines: items.map((m) => `${askLine(m.session, m.template)} overgeslagen`), why: 'Je zei dat hij niet doorging. Hij staat nu op overgeslagen; er is geen training verzonnen en je historie blijft zoals hij was.' };
      setRecentChange({
        id: makeId('missed'),
        trigger: 'session_skipped',
        title: notice.title,
        summary: notice.lines.length === 1 ? notice.lines[0] : undefined,
        lines: notice.lines,
        why: notice.why,
        before,
        addedIds: [],
        written: await snapshotWritten(before, []),
        createdAt: now,
      });
      bumpPlanRevision();
      await refresh();
      return before.length;
    },
    [refresh, settings, setRecentChange],
  );

  return { announceSaved, showCalmMoment, logSession, undoLog, setLogFeedback, alignWithWatch, skipMissed };
}

// Linking a loose log, and taking over or restoring the numbers of watch, intervals.icu and MacroFactor.
export function useWatchAndSourceActions(deps: {
  setRecentChange: Dispatch<SetStateAction<RecentPlanChange | null>>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
}) {
  const { setRecentChange, refresh } = deps;
  // "Hoort die bij elkaar?" Akkoord: the loose log gets the reference to its planned training.
  const linkMissedLog = useCallback(
    async (logId: string, sessionId: string): Promise<boolean> => {
      await planSettled();
      const now = new Date().toISOString();
      const ok = await linkLogNow(logId, sessionId, now);
      if (!ok) return false;
      const session = (await PlannedSessionsRepo.getAll()).find((s) => s.id === sessionId);
      const template = session ? (await SessionTemplatesRepo.getAll()).find((t) => t.id === session.templateId) : undefined;
      const line = session && template ? `${askLine(session, template)} gekoppeld` : 'Gekoppeld';
      setRecentChange({
        id: makeId('missedlink'),
        trigger: 'session_completed',
        title: template ? `${template.name} gekoppeld` : 'Training gekoppeld',
        summary: line,
        lines: [line],
        why: 'Je gaf Akkoord: de training van je horloge of MacroFactor hoort bij deze geplande training. Alleen de koppeling is nieuw; de cijfers van de log blijven zoals ze waren. Met Ongedaan maken staat hij weer los.',
        before: [],
        addedIds: [],
        written: [],
        linkedLogIds: [logId],
        createdAt: now,
      });
      bumpPlanRevision();
      await refresh();
      return true;
    },
    [refresh, setRecentChange],
  );

  const restoreFromWatch = useCallback(
    async (logIds: string[]): Promise<number> => {
      const n = await restoreAlignments(logIds);
      if (n > 0) {
        setRecentChange((prev) => (prev?.alignedLogIds ? null : prev));
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return n;
    },
    [refresh, setRecentChange],
  );

  // A cut changes length, distance and climb: leg index, week load and Ascent meters use the new numbers, so the
  // plan is checked again, as after a restore.
  const trimWatchActivity = useCallback(
    async (logId: string, streams: StreamSet, startSec: number, endSec: number): Promise<boolean> => {
      const written = await trimStoredLog(logId, streams, startSec, endSec);
      if (written) {
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return written;
    },
    [refresh],
  );

  const undoTrimWatchActivity = useCallback(
    async (logId: string): Promise<boolean> => {
      const written = await undoTrimStoredLog(logId);
      if (written) {
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return written;
    },
    [refresh],
  );

  // The day counts in the load, the leg index and the rest between trainings, so the plan is checked again.
  const answerGround = useCallback(
    async (logId: string, answer: GroundAnswer) => {
      const written = await answerGroundStored(logId, answer);
      if (written) await refresh();
      return written;
    },
    [refresh],
  );

  const changeLogDay = useCallback(
    async (logId: string, from: string, to: string): Promise<boolean> => {
      const written = await changeLogDayStored(logId, from, to);
      if (written) {
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return written;
    },
    [refresh],
  );

  // Duration and rating count in the load and the leg index, so the plan is checked again.
  const changeLogValues = useCallback(
    async (logId: string, from: LogValues, to?: LogValues): Promise<boolean> => {
      const written = await changeLogValuesStored(logId, from, to);
      if (written) {
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return written;
    },
    [refresh],
  );

  const restoreSourceUpdate = useCallback(
    async (logId: string): Promise<boolean> => {
      const written = await restoreSourceUpdateStored(logId);
      if (written) {
        bumpPlanRevision();
        await refresh();
      }
      return written;
    },
    [refresh],
  );

  const takeOverSourceNumbers = useCallback(
    async (logId: string): Promise<boolean> => {
      const written = await takeOverOfferedStored(logId);
      if (written) {
        bumpPlanRevision();
        await refresh();
      }
      return written;
    },
    [refresh],
  );

  // A fetch from intervals.icu rewrote logs (a correction at the source): read them again.
  useEffect(
    () =>
      onSourceCorrected(() => {
        bumpPlanRevision();
        void refresh();
      }),
    [refresh],
  );

  // Leg index and week load count with the new numbers: check the plan again.
  const takeOverFromMacroFactor = useCallback(
    async (requests: TakeoverRequest[], batch: SavedMoment[]): Promise<number> => {
      const outcome = await applyStrengthTakeovers(requests);
      if (outcome.moments.length === 0) return 0;
      // Nothing the user just did, so no debrief afterwards.
      for (const m of outcome.moments) batch.push({ logId: m.logId, recovery: false, clearedTitle: m.clearedTitle, auto: true });
      bumpPlanRevision();
      await refresh();
      void syncWatchWorkoutsAfterPlanChange();
      return outcome.moments.length;
    },
    [refresh],
  );

  const restoreFromMacroFactor = useCallback(
    async (logIds: string[]): Promise<number> => {
      const n = await restoreStrengthTakeovers(logIds);
      if (n > 0) {
        bumpPlanRevision();
        await refresh();
        void syncWatchWorkoutsAfterPlanChange();
      }
      return n;
    },
    [refresh],
  );

  const setLogWorkout = useCallback(
    async (logId: string, workout: SessionLog['workout']) => {
      // The stored log, not the one on screen: the run profile may have arrived since. In the queue of trimming and
      // aligning.
      const written = await inTurn(async () => {
        const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
        if (!log) return false;
        await SessionLogsRepo.put({ ...log, workout });
        return true;
      });
      if (written) await refresh();
    },
    [refresh],
  );

  return { linkMissedLog, restoreFromWatch, trimWatchActivity, undoTrimWatchActivity, changeLogDay, changeLogValues, answerGround, restoreSourceUpdate, takeOverSourceNumbers, takeOverFromMacroFactor, restoreFromMacroFactor, setLogWorkout };
}
