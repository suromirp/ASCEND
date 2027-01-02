// An activity from the watch that is not stored yet, offered on Vandaag. Nothing is saved until "Opslaan", with one
// exception: an activity that clearly belongs to the one planned training of that day ticks itself off
// (engine/core/autoTick.ts). How it went is asked by WatchAskSheet, not by this card.

import { capList, moreLine } from '../../utils/listCap';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useEasyPace } from '../../state/useEasyPace';
import { autoTickLog, saveOnCard } from '../../state/logSave';
import {
  dismissActivity,
  getWatchState,
  onWatchChange,
  recordAutoTicked,
  type WatchActivityState,
} from '../../storage/integrations/externalActivities';
import { getHealthConnectState, onHealthConnectChange } from '../../storage/integrations/healthConnect';
import { heartRateByDay } from '../../engine/body/heartAnchors';
import { offeredActivities } from '../../engine/integrations/sourcePrecedence';
import { planAutoTicks } from '../../engine/core/autoTick';
import { attachActivityDetail } from '../../storage/history/activityDetail';
import { activityToDraft } from '../../engine/integrations/activityImport/activityDraft';
import { candidatePlanned, chosenWayOf, templatesForKind, type PlannedMatch } from '../../engine/integrations/activityImport/plannedMatch';
import { describeActivity, describeActivityDetails } from '../../engine/integrations/activityImport/activityDescription';
import { pendingProposals, type ImportFit, type ImportProposal } from '../../engine/integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { SessionTemplate } from '../../models/training';
import { resolveWatchKindCheck } from '../../engine/integrations/activityFit';
import { dayOrTodayNL, todayISO } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { Portal } from '../core/Portal';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';

interface SaveNote { externalId: string; text: string; warn: boolean }

export function SaveNoteLine({ note }: { note: Pick<SaveNote, 'text' | 'warn'> }) {
  return <p role="status" className="text-xs leading-snug" style={{ color: note.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{note.text}</p>;
}

// Waits for the plan to settle at boot before it ticks anything off.
const AUTO_TICK_DELAY_MS = 1200;

/**
 * `quiet` outlines "Opslaan" instead of filling it: on Vandaag the button of the mission already has the one mint
 * accent.
 */
export function WatchActivityCard({ quiet = false }: { quiet?: boolean } = {}) {
  const { plannedSessions, templates, sessionLogs, logSession, reportStorageError, refresh, settings, program } = useAppData();
  // Undefined until the choice of "Waar train je?" per training is read.
  const places = useTrainingPlaces();
  const [state, setState] = useState<WatchActivityState | null>(null);
  // intervals.icu goes first: what is there already, or has a log, is not offered again
  // (engine/integrations/sourcePrecedence.ts).
  const [fromHealth, setFromHealth] = useState<ExternalActivity[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null);
  // Activities whose save is still running after the time limit.
  const lateOutstanding = useRef(new Set<string>());
  const aliveRef = useRef(true);
  const ticking = useRef(false);
  const attempted = useRef(new Set<string>());

  useEffect(() => {
    let alive = true;
    aliveRef.current = true;
    const load = () => void getWatchState().then((s) => alive && setState(s)).catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    const loadHealth = () => void getHealthConnectState().then((s) => alive && setFromHealth(s.enabled ? s.activities : [])).catch(() => undefined);
    loadHealth();
    const stopHealth = onHealthConnectChange(loadHealth);
    // The round on returning to the app belongs to state/boot.ts#useResumeSync, because this card is not on every tab.
    // The signals above tell the card when to read again.
    return () => {
      alive = false;
      aliveRef.current = false;
      stop();
      stopHealth();
    };
  }, []);

  // Fetched in the background after the save, so that a slow source never holds up the save.
  const addDetail = useCallback(
    (activity: ExternalActivity) => {
      void attachActivityDetail(activity, { fresh: true }).then((result) => (result === 'attached' ? refresh() : undefined));
    },
    [refresh],
  );

  const easyPace = useEasyPace();
  const { heartRate, heartRateHistory, zoneAnswers } = settings;
  const fit = useMemo<ImportFit>(() => ({ hr: heartRateByDay({ heartRate, heartRateHistory, zoneAnswers }), easyPace, kindCheck: resolveWatchKindCheck(settings.watchKindCheck), program }), [heartRate, heartRateHistory, zoneAnswers, settings.watchKindCheck, easyPace, program]);

  const activities = useMemo(() => (state ? offeredActivities(state.activities, fromHealth, sessionLogs, state.history) : []), [state, fromHealth, sessionLogs]);

  // Only what leaves nothing to choose ticks itself off.
  useEffect(() => {
    if (!state || !state.autoTick || !state.use.activities || ticking.current) return;
    // Without these choices a walk on the StairMaster would not be matched with the planned run.
    if (places === undefined) return;
    const ticks = planAutoTicks(activities, state.dismissed, state.autoLogged, plannedSessions, templates, sessionLogs, undefined, places, fit)
      .filter((t) => !attempted.current.has(t.activity.externalId));
    if (ticks.length === 0) return;
    const timer = setTimeout(() => {
      ticking.current = true;
      void (async () => {
        try {
          for (const { activity, match } of ticks) {
            attempted.current.add(activity.externalId);
            // Only a log that is written now counts as ticked off. After a failure or the time limit the activity stays
            // an ordinary proposal and the loop goes on.
            const ticked = await autoTickLog(logSession, { ...activityToDraft(activity, match.template, match.session, chosenWayOf(activity, match, places)), quiet: true }, async () => {
              await recordAutoTicked(activity.externalId);
              addDetail(activity);
              // The late answer, yes or no, ends this attempt. A late no stays silent, because the activity is still a
              // proposal.
            }, { onLate: () => lateOutstanding.current.delete(activity.externalId) });
            // A tap on "Opslaan" during a slow tick-off then shows the line of the time limit instead of a failure.
            if (ticked === 'slow') lateOutstanding.current.add(activity.externalId);
          }
        } finally {
          ticking.current = false;
        }
      })();
    }, AUTO_TICK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, activities, plannedSessions, templates, sessionLogs, logSession, addDetail, places, fit]);

  const proposals = useMemo(
    () => (state?.use.activities ? pendingProposals(activities, state.dismissed, plannedSessions, templates, sessionLogs, places, fit) : []),
    [state, activities, plannedSessions, templates, sessionLogs, places, fit],
  );
  const proposal = proposals[0];
  // Empty while the card shows nothing.
  const shownRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    shownRef.current = proposal?.activity.externalId;
  });

  if (!proposal) return null;

  const note = saveNote?.externalId === proposal.activity.externalId ? saveNote : undefined;

  // `detailOf` is the activity as the watch gave it: a run at walking pace is saved as a walk but keeps its own
  // details.
  async function save(activity: ExternalActivity, template: SessionTemplate, match?: PlannedMatch, detailOf: ExternalActivity = activity) {
    if (saving) return;
    const id = activity.externalId;
    setSaving(true);
    // An earlier attempt for this activity is still running after the time limit, so its line stays.
    if (!lateOutstanding.current.has(id)) setSaveNote(null);
    // Without a log the proposal and the sheet stay open with one line of what happened. When the card already shows
    // another proposal, a write error goes to the notice at the top.
    await saveOnCard(logSession, activityToDraft(activity, template, match?.session, chosenWayOf(activity, match, places)), id, {
      outstanding: lateOutstanding.current,
      mounted: () => aliveRef.current,
      showing: () => shownRef.current === id,
      report: reportStorageError,
      onStored: () => addDetail(detailOf),
      apply: (next) => {
        if (next.closeSheet) setChoosing(false);
        if (next.refresh) void refresh().catch(() => undefined);
        setSaveNote((current) => (next.note ? { externalId: id, ...next.note } : current?.externalId === id ? null : current));
      },
    });
    if (aliveRef.current) setSaving(false);
  }

  return (
    <>
      <ProposalCard
        quiet={quiet}
        proposal={proposal}
        more={proposals.length - 1}
        saving={saving}
        note={choosing ? undefined : note}
        onSave={() => proposal.template && void save(proposal.activity, proposal.template, proposal.match, proposal.original)}
        onChoose={() => setChoosing(true)}
        onDismiss={() => void dismissActivity(proposal.activity.externalId)}
      />
      {choosing && (
        <ChooseSheet
          activity={proposal.activity}
          original={proposal.original}
          saving={saving}
          note={note}
          onPick={(activity, template, match) => void save(activity, template, match, proposal.original)}
          onClose={() => setChoosing(false)}
        />
      )}
    </>
  );
}

/** What was measured, which training it belongs to, and what does not fit. */
export function ProposalFacts({ proposal }: { proposal: ImportProposal }) {
  const { activity, match, template, similarLog } = proposal;
  const details = describeActivityDetails(activity);
  return (
    <>
      <div>
        <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>{describeActivity(activity)}</p>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {dayOrTodayNL(activity.start.slice(0, 10))}
        </p>
      </div>
      {details.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {details.map((line) => (
            <li key={line} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{line}</li>
          ))}
        </ul>
      )}
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>
        {match
          ? <>Hoort bij <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{match.template.name}</span>, gepland voor {dayOrTodayNL(match.session.scheduledDate)}.</>
          : template
            ? <>Er stond niets passends gepland. Met Opslaan komt hij los in je logboek, als <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{template.name}</span>.</>
            : 'Er stond niets passends gepland. Kies bij Andere training wat het was.'}
      </p>
      {proposal.fitNote && (
        <p className="text-xs" style={{ color: 'var(--color-warning)' }}>{proposal.fitNote}</p>
      )}
      {similarLog && (
        <p className="text-xs" style={{ color: 'var(--color-warning)' }}>
          Je legde die dag al een training vast van {similarLog.durationMinutes} min. Sla dit alleen op als het een andere training was.
        </p>
      )}
    </>
  );
}

function ProposalCard({
  quiet,
  proposal,
  more,
  saving,
  note,
  onSave,
  onChoose,
  onDismiss,
}: {
  quiet?: boolean;
  proposal: ImportProposal;
  more: number;
  saving: boolean;
  note?: SaveNote;
  onSave: () => void;
  onChoose: () => void;
  onDismiss: () => void;
}) {
  const { template } = proposal;
  return (
    <Card className="flex flex-col gap-3">
      <Eyebrow>Van je horloge</Eyebrow>
      <ProposalFacts proposal={proposal} />
      {note && <SaveNoteLine note={note} />}
      {quiet
        ? <SecondaryButton onClick={onSave} disabled={saving || !template}>{saving ? 'Opslaan…' : 'Opslaan'}</SecondaryButton>
        : <PrimaryButton onClick={onSave} disabled={saving || !template}>{saving ? 'Opslaan…' : 'Opslaan'}</PrimaryButton>}
      <div className="flex gap-3">
        <SecondaryButton onClick={onChoose} disabled={saving}>Andere training</SecondaryButton>
        <SecondaryButton onClick={onDismiss} disabled={saving}>Niet opslaan</SecondaryButton>
      </div>
      {more > 0 && (
        <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {more === 1 ? 'Er wacht nog 1 oudere activiteit.' : `Er wachten nog ${more} oudere activiteiten.`} Die volgen als je deze hebt afgehandeld.
        </p>
      )}
    </Card>
  );
}

export function ChooseSheet({
  activity,
  original,
  saving,
  note,
  onPick,
  onClose,
}: {
  activity: ExternalActivity;
  // The run as the watch gave it when it is offered as a walk, so that it can still be saved as a run.
  original?: ExternalActivity;
  saving: boolean;
  note?: Pick<SaveNote, 'text' | 'warn'>;
  onPick: (activity: ExternalActivity, template: SessionTemplate, match?: PlannedMatch) => void;
  onClose: () => void;
}) {
  const { plannedSessions, templates, sessionLogs } = useAppData();
  const places = useTrainingPlaces();
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const { shown: planned, more: plannedMore } = capList(candidatePlanned(activity, plannedSessions, templates, sessionLogs, { anyKind: true, notAfter: todayISO(), places }), 8);
  const loose = [...new Map([...templatesForKind(activity.kind, templates), ...(original ? templatesForKind(original.kind, templates) : [])].map((t) => [t.id, t])).values()];
  // A template of the kind the watch named gets the activity as the watch gave it.
  const activityFor = (t: SessionTemplate) => (original && templatesForKind(activity.kind, [t]).length === 0 ? original : activity);
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-6">
            <Eyebrow>Wat was dit?</Eyebrow>
            <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{describeActivity(activity)}</p>
            {planned.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Hoort bij een geplande training:</p>
                {planned.map((m) => (
                  <OptionButton key={m.session.id} title={m.template.name} note={dayOrTodayNL(m.session.scheduledDate)} disabled={saving} onClick={() => onPick(activityFor(m.template), m.template, m)} />
                ))}
                {plannedMore > 0 && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{moreLine(plannedMore, 'geplande trainingen')}. Die passen minder. Kies Los opslaan als het er niet bij staat.</p>}
              </div>
            )}
            {loose.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Of los opslaan, zonder geplande training af te vinken:</p>
                {loose.map((t) => (
                  <OptionButton key={t.id} title={t.name} note="los" disabled={saving} onClick={() => onPick(activityFor(t), t)} />
                ))}
              </div>
            )}
            {/* Sticks to the bottom of the sheet, so that the outcome of a tap is visible in a long list too. */}
            <div className="sticky bottom-0 -mx-4 -mb-2 flex flex-col gap-2 border-t px-4 pb-2 pt-3" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
              {saving ? <SaveNoteLine note={{ text: 'Opslaan…', warn: false }} /> : note ? <SaveNoteLine note={note} /> : null}
              <div className="flex"><SecondaryButton onClick={requestClose}>Annuleren</SecondaryButton></div>
            </div>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function OptionButton({ title, note, disabled, onClick }: { title: string; note: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all active:scale-[0.98] disabled:opacity-40"
      style={{ borderColor: 'var(--color-card-border)' }}
    >
      <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{title}</span>
      <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{note}</span>
    </button>
  );
}
