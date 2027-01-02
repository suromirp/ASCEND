// A training out of a file: choose, see what it is, and only then save. The reading is in integrations/activityFile/,
// what it means for the logbook in engine/integrations/activityFilePlan.ts. Every step has a time limit and a
// sentence as its outcome.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useEasyPace } from '../../state/useEasyPace';
import { saveOnCard } from '../../state/logSave';
import { heartRateByDay } from '../../engine/body/heartAnchors';
import { planActivityFile, type ActivityFilePlan } from '../../engine/integrations/activityFilePlan';
import { resolveWatchKindCheck } from '../../engine/integrations/activityFit';
import { describeActivity } from '../../engine/integrations/activityImport/activityDescription';
import { activityToDraft } from '../../engine/integrations/activityImport/activityDraft';
import { activityDate, type ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { chosenWayOf, type PlannedMatch } from '../../engine/integrations/activityImport/plannedMatch';
import type { ImportFit } from '../../engine/integrations/activityImport/proposeImport';
import { describeChanges } from '../../engine/integrations/watchAlign';
import type { ActivityFile, ActivityFileProblem } from '../../integrations/activityFile/fitActivity';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { attachActivityDetail } from '../../storage/history/activityDetail';
import { getHealthConnectState } from '../../storage/integrations/healthConnect';
import { getWatchState } from '../../storage/integrations/externalActivities';
import { activityFileText as text } from '../../text/activityFile';
import { dayOrTodayNL, daysBetween, todayISO } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { Card, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { ChooseSheet, ProposalFacts, SaveNoteLine } from './WatchActivityCard';

const READ_LIMIT_MS = 20_000;
const ALIGN_LIMIT_MS = 15_000;
// A test read from a file this recent counts at once, as one that comes from the watch.
const FRESH_DAYS = 7;

const PROBLEM_TEXT: Record<ActivityFileProblem, string> = {
  other: text.problem.other,
  damaged: text.problem.damaged,
  'no-activity': text.problem.noActivity,
  'many-sports': text.problem.manySports,
  'many-files': text.problem.manyFiles,
  'too-large': text.problem.tooLarge,
};

interface Note { text: string; warn: boolean }
interface Picked { file: ActivityFile; known: ExternalActivity[] }

// What the other sources gave last. Not readable is no reason to refuse the file.
async function knownActivities(): Promise<ExternalActivity[]> {
  const [watch, health] = await Promise.all([getWatchState().catch(() => undefined), getHealthConnectState().catch(() => undefined)]);
  return [...(watch?.activities ?? []), ...(watch?.history ?? []), ...(health?.enabled ? health.activities : [])];
}

async function readPicked(file: File): Promise<Picked | Note> {
  const { MAX_FILE_BYTES, readActivityFile } = await import('../../integrations/activityFile/fileAdapter');
  if (file.size > MAX_FILE_BYTES) return { text: text.problem.tooLarge, warn: true };
  const bytes = new Uint8Array(await file.arrayBuffer());
  try {
    return { file: await readActivityFile(bytes), known: await knownActivities() };
  } catch (err) {
    const kind = (err as { kind?: ActivityFileProblem }).kind;
    return { text: (kind && PROBLEM_TEXT[kind]) ?? text.problem.unreadable, warn: true };
  }
}

export function ActivityFileSheet({ onBack, onClose }: { onBack: () => void; onClose: () => void }) {
  const { plannedSessions, templates, sessionLogs, settings, program, logSession, alignWithWatch, reportStorageError, refresh } = useAppData();
  const places = useTrainingPlaces();
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked | undefined>();
  const [busy, setBusy] = useState<'reading' | 'saving' | undefined>();
  const [note, setNote] = useState<Note | undefined>();
  const [choosing, setChoosing] = useState(false);
  // The plan at the moment of saving: the new log would otherwise turn it into "already there" while the sheet closes.
  const [held, setHeld] = useState<ActivityFilePlan | undefined>();
  const outstanding = useRef(new Set<string>());
  // The numbers on their way to a log. A second Akkoord waits for the same work.
  const aligning = useRef<{ key: string; work: Promise<number> } | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const easyPace = useEasyPace();
  const { heartRate, heartRateHistory, zoneAnswers } = settings;
  const current = useMemo<ActivityFilePlan | undefined>(() => {
    if (!picked) return undefined;
    const fit: ImportFit = { hr: heartRateByDay({ heartRate, heartRateHistory, zoneAnswers }), easyPace, kindCheck: resolveWatchKindCheck(settings.watchKindCheck), program };
    return planActivityFile({ activity: picked.file.activity, known: picked.known, planned: plannedSessions, templates, logs: sessionLogs, today: todayISO(), places, fit });
  }, [picked, plannedSessions, templates, sessionLogs, places, heartRate, heartRateHistory, zoneAnswers, settings.watchKindCheck, easyPace, program]);
  const plan = held ?? current;
  const nameOf = (log: SessionLog) => templates.find((t) => t.id === log.templateId)?.name ?? text.training;

  // In the background, from the file in memory: a slow weather service never holds up the save.
  function addDetail(file: ActivityFile) {
    void import('../../integrations/activityFile/fileAdapter')
      .then(({ createActivityFileAdapter }) => attachActivityDetail(file.activity, {
        adapter: createActivityFileAdapter(file),
        fresh: daysBetween(activityDate(file.activity), todayISO()) <= FRESH_DAYS,
      }))
      .then((result) => (result === 'attached' ? refresh() : undefined))
      .catch(() => undefined);
  }

  async function pick(file: File | undefined) {
    if (input.current) input.current.value = '';
    if (!file || busy) return;
    setBusy('reading');
    setNote(undefined);
    setPicked(undefined);
    let result: Picked | Note;
    try {
      result = await withTimeout(readPicked(file), READ_LIMIT_MS);
    } catch (err) {
      result = { text: err instanceof TimeoutError ? text.problem.slow : text.problem.unreadable, warn: true };
    }
    if (!alive.current) return;
    setBusy(undefined);
    if (!('file' in result)) {
      setNote(result);
      return;
    }
    setPicked(result);
    // The same file again fills in what the first time did not manage.
    const { file: read } = result;
    if (sessionLogs.some((l) => l.externalId === read.activity.externalId)) addDetail(read);
  }

  async function save(activity: ExternalActivity, template: SessionTemplate, match?: PlannedMatch) {
    if (busy || !picked) return;
    const { file } = picked;
    const id = activity.externalId;
    setBusy('saving');
    setHeld(plan);
    if (!outstanding.current.has(id)) setNote(undefined);
    await saveOnCard(logSession, activityToDraft(activity, template, match?.session, chosenWayOf(activity, match, places)), id, {
      outstanding: outstanding.current,
      mounted: () => alive.current,
      showing: () => alive.current,
      report: reportStorageError,
      onStored: () => addDetail(file),
      apply: (next) => {
        if (next.refresh) void refresh().catch(() => undefined);
        setNote(next.note);
        if (next.closeSheet) setChoosing(false);
        if (next.closeSheet && !next.note) requestClose();
        else setHeld(undefined);
      },
    });
    if (alive.current) setBusy(undefined);
  }

  async function agree() {
    if (busy || !picked || plan?.kind !== 'align') return;
    const { file } = picked;
    const key = `${plan.item.log.id} ${file.activity.externalId}`;
    setBusy('saving');
    setHeld(plan);
    setNote(undefined);
    // Also after the limit, or when the sheet is gone: the numbers may land late and then want their series too.
    const started = aligning.current?.key === key ? aligning.current.work : undefined;
    const work = started ?? alignWithWatch([{ logId: plan.item.log.id, activity: file.activity }], 'file').then((n) => {
      if (n > 0) addDetail(file);
      return n;
    }).finally(() => {
      if (aligning.current?.key === key) aligning.current = undefined;
    });
    if (!started) aligning.current = { key, work };
    try {
      const changed = await withTimeout(work, ALIGN_LIMIT_MS);
      if (!alive.current) return;
      if (changed > 0) {
        requestClose();
        return;
      }
      setNote({ text: text.alignFailed, warn: true });
    } catch (err) {
      work.catch(() => undefined);
      if (!alive.current) return;
      setNote(err instanceof TimeoutError ? { text: text.alignSlow, warn: false } : { text: text.alignFailed, warn: true });
    }
    setHeld(undefined);
    setBusy(undefined);
  }

  const dim = { color: 'var(--color-ink-dim)' };
  const other = plan?.kind === 'new' ? plan.proposal : plan?.kind === 'align' || plan?.kind === 'already' ? plan.other : undefined;
  const saving = busy === 'saving';
  const canSave = plan?.kind === 'new' || plan?.kind === 'align' || !!other;
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),24px)]">
            {/* One heading: once a file is read, the training itself. */}
            <SheetHeader eyebrow={plan ? text.title : text.eyebrow} title={plan ? undefined : text.title} onBack={busy ? undefined : onBack} onClose={requestClose} />
            {/* No `accept`: Android does not know the type and would grey out the file. */}
            <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={text.pickLabel} onChange={(e) => void pick(e.target.files?.[0])} />
            <div role="status" aria-live="polite" className="flex flex-col gap-3">
              {!plan && !note && <p className="text-sm leading-snug" style={dim}>{busy === 'reading' ? text.reading : text.intro}</p>}
              {plan?.kind === 'new' && <ProposalFacts proposal={plan.proposal} />}
              {picked && plan && plan.kind !== 'new' && (
                <div>
                  <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>{describeActivity(picked.file.activity)}</p>
                  <p className="mt-0.5 text-xs" style={dim}>{dayOrTodayNL(activityDate(picked.file.activity))}</p>
                </div>
              )}
              {plan?.kind === 'align' && (
                <>
                  <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.align(nameOf(plan.item.log))}</p>
                  <ul className="flex flex-col gap-0.5">
                    {describeChanges(plan.item).map((line) => <li key={line} className="text-xs" style={dim}>{line}</li>)}
                  </ul>
                </>
              )}
              {plan?.kind === 'already' && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{plan.other ? text.perhaps(nameOf(plan.log)) : text.already(nameOf(plan.log))}</p>}
              {plan?.kind === 'equal' && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.equal(nameOf(plan.log))}</p>}
              {plan?.kind === 'no-place' && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.noPlace}</p>}
              {plan?.kind === 'future' && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{text.future}</p>}
              {/* Already there says more than a note about an attempt that landed late. */}
              {note && !choosing && plan?.kind !== 'already' && <SaveNoteLine note={note} />}
            </div>
            {plan?.kind === 'new' && (
              <PrimaryButton onClick={() => plan.proposal.template && void save(plan.proposal.activity, plan.proposal.template, plan.proposal.match)} disabled={!!busy || !plan.proposal.template}>
                {saving ? text.saving : text.save}
              </PrimaryButton>
            )}
            {plan?.kind === 'align' && <PrimaryButton onClick={() => void agree()} disabled={!!busy}>{saving ? text.saving : text.agree}</PrimaryButton>}
            {canSave ? (
              <div className="flex gap-3">
                {other && <SecondaryButton onClick={() => setChoosing(true)} disabled={!!busy}>{text.otherTraining}</SecondaryButton>}
                <SecondaryButton onClick={() => input.current?.click()} disabled={!!busy}>{text.pickOther}</SecondaryButton>
              </div>
            ) : (
              <PrimaryButton onClick={() => input.current?.click()} disabled={!!busy}>{picked || note ? text.pickOther : text.pick}</PrimaryButton>
            )}
          </Card>
        </div>
      </div>
      {choosing && other && (
        <ChooseSheet
          activity={other.activity}
          original={other.original}
          saving={saving}
          note={note}
          onPick={(activity, template, match) => void save(activity, template, match)}
          onClose={() => setChoosing(false)}
        />
      )}
    </Portal>
  );
}
