// ASCEND — "Van je horloge": an activity from the watch (via intervals.icu)
// that is not stored yet, offered on Today as a voorstel. Nothing is saved
// until the user taps Opslaan (docs/visie/Data zonder handwerk.md, idee 1),
// with one exception: an activity that unmistakably belongs to the one planned
// training of that day is ticked off by itself (engine/autoTick.ts, switch
// "Vanzelf afvinken" on the link screen). How it went is then asked in a row at
// the top of Je dag (components/WatchAskSheet.tsx, engine/afterRun.ts), with
// "Klopt niet" to undo it; this card no longer asks it itself.
// In the Android app the trainings of Health Connect come in the same way
// (storage/healthConnect.ts), after those of intervals.icu, which goes first.

import { capList, moreLine } from '../utils/listCap';
import { useTrainingPlaces } from './useTrainingPlaces';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../state/AppDataContext';
import { autoTickLog, saveOnCard } from '../state/logSave';
import {
  dismissActivity,
  getWatchState,
  onWatchChange,
  recordAutoTicked,
  type WatchActivityState,
} from '../storage/externalActivities';
import { getHealthConnectState, onHealthConnectChange } from '../storage/healthConnect';
import { offeredActivities } from '../engine/sourcePrecedence';
import { planAutoTicks } from '../engine/autoTick';
import { attachActivityDetail } from '../storage/activityDetail';
import {
  activityToDraft,
  candidatePlanned,
  chosenWayOf,
  describeActivity,
  describeActivityDetails,
  pendingProposals,
  templatesForKind,
  type ExternalActivity,
  type ImportFit,
  type ImportProposal,
  type PlannedMatch,
} from '../engine/activityImport';
import type { SessionTemplate } from '../models/training';
import { judgmentOptions, pacesFromLogs } from '../engine/testJudgment';
import { resolveWatchKindCheck } from '../engine/activityFit';
import { formatDateNL, todayISO, weekdayLongNL } from '../utils/dates';
import { useSheetClose } from '../utils/useSheetClose';
import { Portal } from './Portal';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from './ui';

// De zin na Opslaan als er (nog) geen log staat: alleen mislukt is amber.
interface SaveNote { externalId: string; text: string; warn: boolean }

function SaveNoteLine({ note }: { note: Pick<SaveNote, 'text' | 'warn'> }) {
  return <p role="status" className="text-xs leading-snug" style={{ color: note.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{note.text}</p>;
}

function dayLabel(iso: string): string {
  return iso === todayISO() ? 'vandaag' : `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;
}

// Waits for the plan to settle at boot before it ticks anything off.
const AUTO_TICK_DELAY_MS = 1200;

// `quiet`: Opslaan omlijnd in plaats van gevuld, op Vandaag naast de hoofdknop van de missie (regel 5: één mint per
// scherm; besluit 2026-11-12-missiekaart.md).
export function WatchActivityCard({ quiet = false }: { quiet?: boolean } = {}) {
  const { plannedSessions, templates, sessionLogs, logSession, reportStorageError, refresh, settings, program } = useAppData();
  // De keuze Waar train je? per geplande training; undefined zolang hij nog niet gelezen is.
  const places = useTrainingPlaces();
  const [state, setState] = useState<WatchActivityState | null>(null);
  // De trainingen uit Health Connect (Android-app, als dat aan staat). intervals.icu gaat voor: wat
  // daar al is of al een log werd, komt hier niet nog eens (engine/sourcePrecedence.ts).
  const [fromHealth, setFromHealth] = useState<ExternalActivity[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [saving, setSaving] = useState(false);
  // De uitkomst van Opslaan als er (nog) geen log staat, per activiteit.
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null);
  // Activiteiten waarvan het opslaan na de grens nog loopt.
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
    // Terug in de app kijkt state/boot.ts#useResumeSync opnieuw bij intervals.icu en Health Connect,
    // op elk tabblad; deze kaart leest daarna via de signalen hierboven.
    return () => {
      alive = false;
      aliveRef.current = false;
      stop();
      stopHealth();
    };
  }, []);

  // The compact profile of a run or tocht (storage/activityDetail.ts): fetched in
  // the background after the save, never in its way.
  const addDetail = useCallback(
    (activity: ExternalActivity) => {
      void attachActivityDetail(activity, { fresh: true }).then((result) => (result === 'attached' ? refresh() : undefined));
    },
    [refresh],
  );

  // Toetsen aan duur en intensiteit (engine/activityFit.ts): hartslagzones, je rustige tempo en de keuze Soort
  // van een loop toetsen.
  const easyPace = useMemo(() => pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces?.easy, [sessionLogs, settings, templates]);
  const fit = useMemo<ImportFit>(() => ({ hr: settings.heartRate, easyPace, kindCheck: resolveWatchKindCheck(settings.watchKindCheck), program }), [settings.heartRate, settings.watchKindCheck, easyPace, program]);

  const activities = useMemo(() => (state ? offeredActivities(state.activities, fromHealth, sessionLogs, state.history) : []), [state, fromHealth, sessionLogs]);

  // Vanzelf afvinken: only what nothing is left to choose about.
  useEffect(() => {
    if (!state || !state.autoTick || !state.use.activities || ticking.current) return;
    // Eerst de keuzes Waar train je?: een wandeling op de StairMaster hoort bij de geplande looptraining.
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
            // Alleen een log dat nu geschreven werd telt als vanzelf afgevinkt (state/logSave.ts#autoTickLog). Lukt
            // het niet of duurt het te lang, dan gaat de rij verder en blijft de activiteit een gewoon voorstel.
            const ticked = await autoTickLog(logSession, { ...activityToDraft(activity, match.template, match.session, chosenWayOf(activity, match, places)), quiet: true }, async () => {
              await recordAutoTicked(activity.externalId);
              addDetail(activity);
              // Het late antwoord, ja of nee: deze poging loopt niet meer. Een laat nee blijft stil (het blijft een voorstel).
            }, { onLate: () => lateOutstanding.current.delete(activity.externalId) });
            // Een vanzelf afvinken dat nog loopt: een tik op Opslaan toont dan de zin van de grens, niet "lukte niet".
            if (ticked === 'slow') lateOutstanding.current.add(activity.externalId);
          }
        } finally {
          ticking.current = false;
        }
      })();
    }, AUTO_TICK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state, activities, plannedSessions, templates, sessionLogs, logSession, addDetail, places, fit]);

  // Trainings switched off ("Wat ASCEND van je horloge gebruikt"): nothing of
  // the watch is offered here.
  const proposals = useMemo(
    () => (state?.use.activities ? pendingProposals(activities, state.dismissed, plannedSessions, templates, sessionLogs, places, fit) : []),
    [state, activities, plannedSessions, templates, sessionLogs, places, fit],
  );
  const proposal = proposals[0];
  // Het voorstel dat nu op de kaart staat; leeg als de kaart niets toont (de vraag na een training staat in Je dag).
  const shownRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    shownRef.current = proposal?.activity.externalId;
  });

  if (!proposal) return null;

  // De zin hoort bij de activiteit waarvoor hij kwam; bij de volgende activiteit is hij weg.
  const note = saveNote?.externalId === proposal.activity.externalId ? saveNote : undefined;

  // `detailOf`: de activiteit zoals het horloge hem gaf, voor de details (een loop in wandeltempo die een wandeling werd).
  async function save(activity: ExternalActivity, template: SessionTemplate, match?: PlannedMatch, detailOf: ExternalActivity = activity) {
    if (saving) return;
    const id = activity.externalId;
    setSaving(true);
    // Een eerdere poging voor deze activiteit die na de grens nog loopt: haar zin blijft staan.
    if (!lateOutstanding.current.has(id)) setSaveNote(null);
    // Het antwoord van logSession via state/logSave.ts#saveOnCard. Staat er geen log, dan blijft het voorstel
    // staan, blijft het blad Andere training open en zegt een zin wat er gebeurde. Toont de kaart intussen een
    // ander voorstel of een vraag, dan gaat een schrijffout naar de melding bovenin.
    await saveOnCard(logSession, activityToDraft(activity, template, match?.session, chosenWayOf(activity, match, places)), id, {
      outstanding: lateOutstanding.current,
      mounted: () => aliveRef.current,
      showing: () => shownRef.current === id,
      report: reportStorageError,
      onStored: () => addDetail(detailOf),
      apply: (next) => {
        if (next.closeSheet) setChoosing(false);
        if (next.refresh) void refresh().catch(() => undefined);
        // Alleen de zin van deze activiteit: een zin bij een ander voorstel blijft staan.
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
  const { activity, match, template, similarLog } = proposal;
  const details = describeActivityDetails(activity);
  return (
    <Card className="flex flex-col gap-3">
      <Eyebrow>Van je horloge</Eyebrow>
      <div>
        <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>{describeActivity(activity)}</p>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {dayLabel(activity.start.slice(0, 10))}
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
          ? <>Hoort bij <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{match.template.name}</span>, gepland voor {dayLabel(match.session.scheduledDate)}.</>
          : template
            ? <>Er stond niets passends gepland. Met Opslaan komt hij los in je logboek, als <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{template.name}</span>.</>
            : 'Er stond niets passends gepland. Kies bij Andere training wat het was.'}
      </p>
      {/* Kort, hard of in wandeltempo (engine/activityFit.ts): een regel, de keuze blijft bij jou. */}
      {proposal.fitNote && (
        <p className="text-xs" style={{ color: 'var(--color-warning)' }}>{proposal.fitNote}</p>
      )}
      {similarLog && (
        <p className="text-xs" style={{ color: 'var(--color-warning)' }}>
          Je legde die dag al een training vast van {similarLog.durationMinutes} min. Sla dit alleen op als het een andere training was.
        </p>
      )}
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

// "Andere training": a planned session of that week, or save it on its own.
function ChooseSheet({
  activity,
  original,
  saving,
  note,
  onPick,
  onClose,
}: {
  activity: ExternalActivity;
  // De loop zoals het horloge hem gaf, als hij een wandeling werd: die kun je hier nog als loop opslaan.
  original?: ExternalActivity;
  saving: boolean;
  note?: SaveNote;
  onPick: (activity: ExternalActivity, template: SessionTemplate, match?: PlannedMatch) => void;
  onClose: () => void;
}) {
  const { plannedSessions, templates, sessionLogs } = useAppData();
  const places = useTrainingPlaces();
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const { shown: planned, more: plannedMore } = capList(candidatePlanned(activity, plannedSessions, templates, sessionLogs, { anyKind: true, notAfter: todayISO(), places }), 8);
  const loose = [...new Map([...templatesForKind(activity.kind, templates), ...(original ? templatesForKind(original.kind, templates) : [])].map((t) => [t.id, t])).values()];
  // Een training van de soort van het horloge krijgt de activiteit zoals het horloge hem gaf.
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
                  <OptionButton key={m.session.id} title={m.template.name} note={dayLabel(m.session.scheduledDate)} disabled={saving} onClick={() => onPick(activityFor(m.template), m.template, m)} />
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
            {/* Vast onderin het blad, ook als de lijst langer is dan het scherm: na een tik zie je meteen wat er gebeurt. */}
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
