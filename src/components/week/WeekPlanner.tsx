import { REST_ROW_QUIET, type WeekPlan } from '../../engine/week/dayPlan';
import { isPlainWalk, sessionKindLabel } from '../../engine/history/sports';
import { mergeNoteFor } from '../../engine/history/mergeProposal';
import { comesBackNote } from '../../engine/forge/session/leftOutFacts';
import { topUpNoteFor } from '../../engine/forge/program/topUpProposal';
import { useMergedGuests, useToppedUp } from '../history/useMergedGuests';
import { topUpLapsedFor } from '../../engine/history/sessionMerge';
import { restRowText } from '../../engine/forge/session/restRow';
import { useSessionRoutes } from '../../state/useSessionRoutes';
import { routeOfSession, sessionRouteLine } from '../../engine/route/sessionRoute';
import { routeShownFor } from '../../engine/route/trainingPlace';
import { peekTrainingPlaces } from '../../storage/route/trainingPlace';
import type { SessionRoute } from '../../models/sessionRoute';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import { leaveLabelOn, trekWalkOn } from '../../engine/week/leave';
import { groupDaysByBand, leaveWeek, quietWordOn } from '../../engine/week/leaveWeek';
import { deriveSessionStatus } from '../../engine/history/sessionStatus';
import { raceDatesOf } from '../../engine/goals/raceWindow';
import { makesHeavyLegDay } from '../../engine/planning/strengthStart';
import { REST_DAY_COPY } from '../../data/restDayCopy';
import { emptyDayText } from '../../engine/week/restDayBack';
import { emptyDays, emptyDayWords } from '../../engine/week/emptyDay';
import { useAppData } from '../../state/AppDataContext';
import { LeaveBand } from './LeaveBand';
import { LeaveWeekPanel } from './LeaveWeekBand';
import { WeekStatusIcon } from './WeekIcons';
import { useSkipReason } from '../history/useSkipReason';
import { shownStatus } from '../../engine/history/skipReason';
import { IconDisc, LogDisc, SportDisc } from '../history/SportDisc';
import { lookOfLog } from '../history/logbook/sportLook';
import { zoneOfTemplate } from '../today/yourDay/zone';
import { Icon } from '../core/icons';
import { useWatchStatuses } from '../integrations/useWatchStatus';
import type { WatchStatusKind } from '../../engine/integrations/watchStatus';
import { weekDates, weekdayInTextNL, weekdayLongNL, todayISO } from '../../utils/dates';
import { hideLooseSeparators, watchLooseSeparators } from '../../utils/looseSeparator';
import { Eyebrow, StatusPill } from '../core/ui';
import { EFFORT_COLOR } from '../core/effortColor';
import { HeartSign } from '../planning/influence/HeartSign';
import { useDeviations } from '../planning/influence/useInfluence';
import { entryForLog, signState, type SignState } from '../../engine/planning/influence';
import { Fragment, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Portal } from '../core/Portal';
import { dragEligibility } from '../../engine/week/weekDrag';
import { doneOnOtherDay, rowExtra, weekRowMinutes } from '../../engine/week/weekRow';
import { kindFromNote } from '../../engine/week/kindChoice';
import { catchUpEligibility, catchUpNoteFor, caughtUpMap, droppedCatchUps, movedOutOfWeek } from '../../engine/week/catchUp';
import { MovedAwayRow } from './MovedAwayRow';
import { WeekDragGhost } from './WeekDragGhost';
import { WeekDragNote } from './WeekDragNote';
import { useFlipList } from '../core/useFlipList';
import { DRAG_FAILED, type useWeekDrag, type WeekHandle } from './useWeekDrag';
import { weekText } from '../../text/week';
import { dayRules } from '../../engine/week/dayRules';

const dayLabel = (date: string) => {
  const short = weekdayInTextNL(date);
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} ${Number(date.slice(8, 10))}`;
};

const todayStyle = {
  background: 'linear-gradient(90deg, color-mix(in srgb, var(--color-status) 12%, transparent), transparent 80%)',
  boxShadow: 'inset 3px 0 0 var(--color-status)',
};
const restStyle = { background: 'color-mix(in srgb, var(--color-status) 6%, transparent)' };
// A disc of 36 px keeps a row at 52 px, so the whole week fits above the fold at 360 by 640. The whole row stays the
// tap target.
const DISC = 36;
const EMPTY_ICON = { rest: 'maan', free: 'vrij', ill: 'ziek' } as const;

// The route line follows the same rule as Route voorstellen: on the treadmill the route is kept but not shown.
function routeLineOf(s: PlannedSession, template: SessionTemplate, routes: readonly SessionRoute[], all: readonly PlannedSession[]): string | undefined {
  const route = routeOfSession(s, routes, all);
  if (route && !routeShownFor(template, peekTrainingPlaces()?.[s.id])) return undefined;
  return route ? sessionRouteLine(route) : undefined;
}

// `hideLooseSeparators` hides this separator when it ends up at the start of a line.
function Sep({ bare = false }: { bare?: boolean }) {
  return <span aria-hidden="true" data-sep="">{bare ? '·' : '· '}</span>;
}

function SessionRow({
  session, template, date, logs, program, templates, onTap, adjusted, isToday, watch, sign, concern, pairNote, handle, placeholder, ghost, catchNote, catchDropped, leave, races, routeLine, restLine,
}: {
  routeLine?: string;
  // A past training inside a reported holiday or trek is never missed.
  leave?: LeavePeriod[];
  // A training from the taper that was not done lapses after the race.
  races?: readonly string[];
  session: PlannedSession;
  template: SessionTemplate;
  date: string;
  logs: SessionLog[];
  program?: Program | null;
  templates: SessionTemplate[];
  onTap: () => void;
  adjusted: boolean;
  isToday: boolean;
  // Only 'sent' and 'failed' get a mark; everything else stays quiet.
  watch?: WatchStatusKind;
  sign?: SignState;
  // What the week check finds for this training, with an amber dot.
  concern?: string;
  // An allowed pair is information, not a warning.
  pairNote?: string;
  // The handle exists only when dragging is allowed. The placeholder keeps the place of the row that is held, and the
  // ghost is its floating copy.
  handle?: WeekHandle;
  placeholder?: boolean;
  ghost?: boolean;
  // "verplaatst van wo 28" on the new row of a training that is caught up.
  catchNote?: string;
  // The catch-up row of this missed training lapsed.
  catchDropped?: boolean;
  // The second line of a rest day: "bewust herstel", or the training you did that day.
  restLine?: string;
}) {
  const { settings: { restDayMode, illnessEpisodes }, openDraftId } = useAppData();
  const merged = useMergedGuests();
  // When the second line wraps, the next line must not start with a loose "·".
  const subRef = useRef<HTMLSpanElement>(null);
  // One observer per row covers a change of width. Measuring again after every render covers a change of text.
  useLayoutEffect(() => watchLooseSeparators(subRef.current), []);
  useLayoutEffect(() => hideLooseSeparators(subRef.current));
  const restMode = restDayMode ?? 'rest';
  const isRest = template.type === 'recovery';
  const walk = isPlainWalk(template);
  const rowName = isRest && !walk ? REST_DAY_COPY[restMode].title : template.name;
  const { status, wasMoved, log } = deriveSessionStatus(session, logs, isRest, { leave, templates, illness: illnessEpisodes, races, openDraft: openDraftId, programStart: program?.startDate, merged });
  // The icon and word follow the sheet: a skipped row that lapsed through illness is called Vervallen. This is display
  // only; the count reads `status`.
  const reasonOf = useSkipReason();
  const reason = status === 'skipped' ? reasonOf(session, template) : undefined;
  const shown = status === 'skipped' ? shownStatus(status, reason) : status;
  const duration = weekRowMinutes(session, template, program, log);
  const dim = status === 'skipped' || status === 'missed' || status === 'away' || status === 'before';
  const legs = !isRest && makesHeavyLegDay(template, log, peekTrainingPlaces()?.[session.id]);
  // At most one thing after the day and the duration. "aangepast" stands on exactly the rows that have a line in
  // "Aangepast door ASCEND", also when done. A rest day only adds a point of Let op and "aangepast".
  const extra = isRest ? rowExtra({ concern, adjusted }) : rowExtra({
    concern, missed: status === 'missed', lapsed: shown === 'away', ill: reason?.kind === 'ill' || (shown === 'away' && dayRules({ today: todayISO(), illness: illnessEpisodes }).ill(session.scheduledDate)), before: status === 'before', open: status === 'open', skipped: shown === 'skipped', catchNote, catchDropped, adjusted, moved: wasMoved, movedFrom: session.movedFromDate, kindNote: kindFromNote(session, (id) => templates.find((t) => t.id === id)?.name), fixed: !!session.fixed, legs, pairNote, done: status === 'completed',
    doneOn: status === 'completed' ? doneOnOtherDay(session, log) : undefined,
  });
  const note = extra && [extra.text, extra.also].filter(Boolean).join(', ');
  // A heart rate zone only makes sense on foot or on the bike, not for strength.
  const zone = isRest || template.type === 'strength' ? undefined : zoneOfTemplate(template, session.scheduledDate, program, templates);
  const doneNow = status === 'completed';
  const showToday = isToday && !doneNow && status !== 'skipped';
  const rowStyle = { borderColor: 'var(--color-card-border)', opacity: dim ? 0.55 : 1, ...(isToday ? todayStyle : isRest ? restStyle : {}) };
  const body = (
    <>
      <SportDisc template={template} size={DISC} />
      <span className="min-w-0 flex-1">
        {/* The name breaks only between words. When the label Vandaag does not fit beside it, the label moves below
            the name. */}
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 break-words text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>
              {rowName}
            </span>
            {sign && <HeartSign state={sign} />}
          </span>
        </span>
        {/* Nothing is cut off: what does not fit goes to a next line, and the row grows. */}
        <span ref={subRef} className="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          {/* Vandaag stands in the second line and not in a pill beside the name, so the name does not wrap and the
              row stays 52 px. */}
          {showToday ? <span className="font-semibold" style={{ color: 'var(--color-status)' }}>Vandaag</span> : <span>{dayLabel(date)}</span>}
          {isRest ? (
            <span data-part=""><Sep />{walk ? `${duration} min` : restLine ?? REST_ROW_QUIET}</span>
          ) : (
            <>
              {(zone || duration !== undefined) && <span aria-hidden="true">·</span>}
              {zone && (
                <>
                  <span className="inline-block h-[3px] w-3 shrink-0 rounded-full" style={{ background: EFFORT_COLOR[zone] }} aria-hidden="true" />
                  <span className="sr-only">Zone {zone}</span>
                </>
              )}
              {duration !== undefined && <span>{duration} min</span>}
              {/* The mark of the watch follows the same setting, and a failure keeps its amber. */}
              {watch === 'sent' && <span className="flex" style={{ color: 'var(--color-ink-dim)' }}><Icon name="horloge" size={12} label="Verstuurd naar je horloge" /></span>}
              {watch === 'failed' && <span className="flex" style={{ color: 'var(--color-warning)' }}><Icon name="horloge" size={12} label="Versturen naar je horloge is niet gelukt" /></span>}
            </>
          )}
          {extra && (
            <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1" data-part="">
              {/* Only a point of Let op is a warning: an amber dot. The separator and the text share one span, so the
                  row reads "· aangepast". */}
              {extra.warn ? (
                <>
                  <Sep bare />
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />
                  <span>{' '}{extra.text}</span>
                </>
              ) : (
                <span><Sep />{extra.text}</span>
              )}
              {extra.also && <span data-part=""><Sep />{extra.also}</span>}
            </span>
          )}
        </span>
        {routeLine && status !== 'completed' && (
          <span className="mt-0.5 block text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }} data-route-line="">{routeLine}</span>
        )}
      </span>
      {/* Exactly one thing on the right: the tick, the handle, or the empty circle or status icon. */}
      <span className="flex shrink-0 items-center gap-2">
        {doneNow ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--color-progress)', color: 'var(--color-progress)' }}>
            <Icon name="vinkje" size={14} />
            <span className="sr-only">Gedaan</span>
          </span>
        ) : isRest ? (
          <StatusPill tone="status">{status === 'skipped' ? 'Overgeslagen' : walk ? sessionKindLabel(template) : 'Herstel'}</StatusPill>
        ) : handle || ghost ? null : status === 'planned' || status === 'moved' ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--color-control-border)' }}>
            <span className="sr-only">Gepland</span>
          </span>
        ) : (
          <WeekStatusIcon status={shown} />
        )}
      </span>
    </>
  );
  if (ghost) {
    return (
      <div className="flex min-h-[52px] w-full items-center gap-3 px-3 py-1.5">
        {body}
        <span className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-action)' }}><Icon name="greep" size={22} /></span>
      </div>
    );
  }
  // While the row is held, it keeps its place as a quiet placeholder. Only the opacity changes, so the height stays and
  // the list does not jump.
  const hidden = placeholder ? { opacity: 0 } : undefined;
  return (
    <div
      data-session-row={session.id}
      className="relative flex min-h-[52px] w-full items-center gap-3 border-t px-3 first:border-t-0"
      style={rowStyle}
    >
      <button
        type="button"
        onClick={onTap}
        data-sheet-from
        className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-1.5 text-left transition-colors active:opacity-75"
        style={hidden}
        tabIndex={placeholder ? -1 : undefined}
      >
        {body}
      </button>
      {handle && (
        <button
          type="button"
          data-drag-handle={session.id}
          aria-label={`Verplaats of ruil ${rowName}, nu op ${weekdayLongNL(date)}${note ? `, ${note}` : ''}. Spatie pakt op, pijltjes kiezen een dag, spatie laat los, Escape annuleert.`}
          aria-pressed={handle.active}
          onPointerDown={handle.onPointerDown}
          onKeyDown={handle.onKeyDown}
          onClick={handle.onClick}
          onBlur={handle.onBlur}
          className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"
          style={{ touchAction: 'none', color: handle.active ? 'var(--color-action)' : 'var(--color-ink-dim)', cursor: 'grab', ...hidden }}
        >
          <Icon name="greep" size={22} />
        </button>
      )}
      {placeholder && (
        <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full" style={{ border: '1.5px dashed var(--color-control-border)' }} />
      )}
    </div>
  );
}

// A training you did without a planned session, such as a loose training or an imported activity.
function LooseRow({ log, template, isToday, onTap, sign }: { log: SessionLog; template?: SessionTemplate; isToday: boolean; onTap: () => void; sign?: SignState }) {
  const name = template?.name ?? lookOfLog(log).label;
  return (
    <button
      type="button"
      onClick={onTap}
      data-sheet-from
      className="flex min-h-[52px] w-full items-center gap-3 border-t px-3 py-1.5 text-left transition-colors active:opacity-75 first:border-t-0"
      style={{ borderColor: 'var(--color-card-border)', ...(isToday ? todayStyle : {}) }}
    >
      <LogDisc log={log} size={DISC} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="min-w-0 break-words text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{name}</span>
          {sign && <HeartSign state={sign} />}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          <span>{dayLabel(log.completedDate)}</span>
          {log.durationMinutes > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>{log.durationMinutes} min</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>zonder plan</span>
        </span>
      </span>
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--color-progress)', color: 'var(--color-progress)' }}>
        <Icon name="vinkje" size={14} />
        <span className="sr-only">Gedaan</span>
      </span>
    </button>
  );
}

export function WeekPlanner({
  weekStartDate,
  sessions,
  plan,
  templateById,
  logs,
  program,
  onSelectSession,
  adjustedIds,
  leave,
  onAddFree,
  looseLogs = [],
  onSelectLog,
  concernNotes,
  pairNotes,
  weekDrag,
  dragEnabled = false,
  onOpenPeriod,
  onOpenWeekOf,
  holidayNames,
}: {
  weekStartDate: string;
  sessions: PlannedSession[];
  plan: WeekPlan;
  templateById: Map<string, SessionTemplate>;
  logs: SessionLog[];
  program?: Program | null;
  onSelectSession: (session: PlannedSession) => void;
  adjustedIds?: Set<string>;
  leave?: LeavePeriod[];
  // The plus on a free day, only for today.
  onAddFree?: () => void;
  // Logs of this week without a planned training, shown on their day as a done row.
  looseLogs?: SessionLog[];
  onSelectLog?: (log: SessionLog) => void;
  // The short text of a warning, per training id.
  concernNotes?: Map<string, string>;
  // The quiet text of an allowed pair, per training id.
  pairNotes?: Map<string, string>;
  // `dragEnabled` is true when the setting is on and no sheet is open.
  weekDrag?: ReturnType<typeof useWeekDrag>;
  dragEnabled?: boolean;
  onOpenPeriod?: (periodId: string) => void;
  // The week of this day, for a training that was moved to it.
  onOpenWeekOf: (date: string) => void;
  // The name of a holiday shows only on an empty day without a period. A day with a training keeps its 52 px and leaves
  // it out.
  holidayNames?: ReadonlyMap<string, string>;
}) {
  useFlipList();
  const days = weekDates(weekStartDate);
  const periodWeek = useMemo(() => leaveWeek(weekDates(weekStartDate), leave), [weekStartDate, leave]);
  const today = todayISO();
  const loggedIds = new Set(logs.map((l) => l.plannedSessionId));
  const { statusOf } = useWatchStatuses();
  const { settings, plannedSessions, openDraftId } = useAppData();
  const merged = useMergedGuests();
  const toppedUp = useToppedUp();
  // The same lapse check as the engine, for the line on the training that received the sets.
  const topUpLapsed = topUpLapsedFor(plannedSessions, loggedIds, today);
  const caughtUp = useMemo(() => caughtUpMap(plannedSessions), [plannedSessions]);
  const dropped = useMemo(() => droppedCatchUps(plannedSessions), [plannedSessions]);
  const movedAway = useMemo(() => movedOutOfWeek(plannedSessions, weekStartDate), [plannedSessions, weekStartDate]);
  const sessionRoutes = useSessionRoutes();
  const races = useMemo(() => raceDatesOf(plannedSessions, templateById), [plannedSessions, templateById]);
  const showWatch = settings.showWatchStatusOnWeek !== false;
  const weekLogs = useMemo(() => {
    const dates = weekDates(weekStartDate);
    return logs.filter((l) => l.completedDate >= dates[0] && l.completedDate <= dates[dates.length - 1]);
  }, [logs, weekStartDate]);
  const deviations = useDeviations(weekLogs);
  const signOf = (log: SessionLog | undefined): SignState | undefined => (log ? signState(deviations.get(log.id), entryForLog(settings.influences, log.id), settings.influenceSign) : undefined);
  const templates = Array.from(templateById.values());

  if (days.length === 0) return <Eyebrow>Geen gegevens</Eyebrow>;

  const dragging = weekDrag?.drag ?? null;
  const view = weekDrag?.view ?? null;
  const pickedUp = dragging?.mode === 'pointer' ? dragging.id : null;
  // `dragEligibility` decides which row gets a handle. A walk that a trek placed on a day of that trek gets none
  // either: it belongs to that trek and does not trade days.
  const rowFor = (s: PlannedSession, template: SessionTemplate, date: string, extra: { ghost?: boolean } = {}): ReactNode => {
    const onTrek = trekWalkOn(s, leave);
    const eligibility = dragEnabled && weekDrag && !onTrek ? dragEligibility(s, template, { logged: loggedIds.has(s.id), today, periods: leave }) : undefined;
    // A missed training gets a handle when this week still has a day from today on, because dropping it catches it up.
    // Another week goes through the sheet. A lapsed training cannot be caught up, and neither can one that still runs
    // in Forge: that one is finished or removed first.
    const pastStatus = deriveSessionStatus(s, logs, false, { leave, templates, illness: settings.illnessEpisodes, races, openDraft: openDraftId, programStart: program?.startDate, merged }).status;
    const lapsedDay = pastStatus === 'away' || pastStatus === 'open' || pastStatus === 'before' || pastStatus === 'merged';
    const catchable = eligibility && !eligibility.ok && eligibility.reason === 'history' && !lapsedDay && days.some((d) => d >= today)
      && catchUpEligibility(s, template, { logged: loggedIds.has(s.id), today, caughtUp: caughtUp.has(s.id), pause: { leave, templates, illness: settings.illnessEpisodes, races, programStart: program?.startDate, merged, toppedUp } }).ok;
    // For a merge, the guest names its host and the host names the lifts it took over.
    const catchNote = catchUpNoteFor(s) ?? mergeNoteFor(s, plannedSessions, merged, (id) => templateById.get(id)?.name)
      // For a top-up, the receiving training says how many sets it gained.
      ?? topUpNoteFor(s, topUpLapsed)
      ?? (loggedIds.has(s.id) || s.status === 'skipped' ? undefined : comesBackNote(s, { sessions: plannedSessions, logs, templates, model: settings.strengthModel }));
    return (
      <SessionRow
        key={s.id}
        session={s}
        template={template}
        date={date}
        templates={templates}
        logs={logs}
        program={program}
        onTap={() => onSelectSession(s)}
        adjusted={!!adjustedIds?.has(s.id)}
        isToday={date === today}
        watch={showWatch ? statusOf(s, template).kind : undefined}
        sign={signOf(logs.find((l) => l.plannedSessionId === s.id))}
        concern={concernNotes?.get(s.id)}
        pairNote={pairNotes?.get(s.id)}
        handle={eligibility?.ok ? weekDrag!.handleFor(s, eligibility.askAlways) : catchable ? weekDrag!.handleFor(s, false) : undefined}
        catchNote={catchNote}
        catchDropped={dropped.olds.has(s.id)}
        restLine={template.type === 'recovery' ? restRowText(plan.day(date), logs, templateById) : undefined}
        routeLine={routeLineOf(s, template, sessionRoutes, plannedSessions)}
        leave={leave}
        races={races}
        placeholder={pickedUp === s.id}
        ghost={extra.ghost}
      />
    );
  };
  const emptyKind = emptyDays({ today, leave, illness: settings.illnessEpisodes, holidays: holidayNames });
  const ghostSession = dragging?.ghost ? sessions.find((x) => x.id === dragging.id) : undefined;
  const ghostTemplate = ghostSession ? templateById.get(ghostSession.templateId) : undefined;

  return (
    <>
    <div className="mx-stagger overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {groupDaysByBand(days, periodWeek.bands).map((g) => {
        const nodes = g.dates.map((date) => {
        // The rows come from the shared picture of the day, so the order is the same as on Vandaag and in the week
        // strip.
        const { order: advice, sessions: daySessions } = plan.day(date);
        const isToday = date === today;
        // A day inside a period is a plain row in the panel of that period. Only the light days around a trek keep a
        // label of their own.
        const inPeriod = periodWeek.inBand.has(date);
        const leaveLabel = inPeriod ? undefined : leaveLabelOn(date, leave, { races });
        const rows = daySessions.flatMap((s) => {
          // A missed training that you moved to later has one row, on its new day. The old row is kept as skipped, so the
          // history does not change. When the new day lies in another week, `MovedAwayRow` stands here instead.
          if (s.status === 'skipped' && caughtUp.has(s.id)) return [];
          // One missed training is one row, so the lapsed catch-up row is hidden.
          if (dropped.hidden.has(s.id)) return [];
          const template = templateById.get(s.templateId);
          return template ? [{ s, template }] : [];
        });
        // A day with a band already shows its date there, so it gets no second row.
        const loose = looseLogs.filter((l) => l.completedDate === date);
        const gone = movedAway.get(date) ?? [];
        const showEmpty = rows.length === 0 && gone.length === 0 && !leaveLabel && !inPeriod && loose.length === 0;
        const quietWord = quietWordOn(periodWeek, date, rows.length + loose.length + gone.length);
        // An empty day is rest, a day off or a day you are ill, each with its own picture.
        const kind = emptyKind(date);
        const empty = emptyDayWords(date, kind, emptyDayText(date, settings.restDay ?? (program ? 1 : undefined), sessions, templateById, { logs, today, leave }), { today, logged: loggedIds, sessions: plannedSessions, templateById, holidays: holidayNames });
        return (
          <Fragment key={date}>
          <div
            data-week-day={date}
            className="relative border-t first:border-t-0"
            style={{ borderColor: 'var(--color-card-border)', opacity: dragging && dragging.verdicts.some((v) => v.date === date && !v.droppable) ? 0.45 : 1 }}
          >
            {dragging && view?.target === date && <DropTarget tone={view.tone} chip={view.chip} />}
            {leaveLabel && (
              <div className="flex items-center gap-3 px-3 py-2" style={isToday ? todayStyle : undefined}>
                <WeekStatusIcon status="rest" />
                <span className="w-12 shrink-0 text-[13px] font-semibold tabular-nums" style={{ color: isToday ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>{dayLabel(date)}</span>
                <div className="min-w-0 flex-1"><LeaveBand label={leaveLabel} /></div>
              </div>
            )}
            {quietWord && (
              <div className="flex min-h-[40px] items-center gap-3 px-3 py-2" style={isToday ? todayStyle : undefined}>
                <span className="min-w-0 flex-1 pl-12 text-[13px] leading-4 tabular-nums" style={{ color: isToday ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>{dayLabel(date)} · {quietWord}</span>
                {isToday && onAddFree && (
                  <button type="button" onClick={onAddFree} aria-label={weekText.trainAnyway.title} className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--color-ink-dim)' }}>
                    <Icon name="plus" size={20} />
                  </button>
                )}
              </div>
            )}
            {rows.map(({ s, template }) => rowFor(s, template, date))}
            {gone.map((m) => {
              const template = templateById.get(m.from.templateId);
              return template && <MovedAwayRow key={m.from.id} moved={m} template={template} day={dayLabel(date)} size={DISC} onOpen={onOpenWeekOf} />;
            })}
            {loose.map((l) => (
              <LooseRow key={l.id} log={l} template={templateById.get(l.templateId)} isToday={isToday} onTap={() => onSelectLog?.(l)} sign={signOf(l)} />
            ))}
            {showEmpty && (
              <div className="flex min-h-[52px] items-center gap-3 px-3 py-1.5" style={isToday ? todayStyle : undefined}>
                <IconDisc icon={EMPTY_ICON[kind]} size={DISC} tone={kind === 'rest' ? 'neutral' : 'status'} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{empty.title}</span>
                  <span className="block text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{dayLabel(date)} · {empty.line}</span>
                </span>
                {isToday && onAddFree && (
                  <button type="button" onClick={onAddFree} aria-label={weekText.trainAnyway.title} className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--color-ink-dim)' }}>
                    <Icon name="plus" size={20} />
                  </button>
                )}
              </div>
            )}
            {advice && (
              <p className="flex flex-wrap items-center gap-x-1.5 px-3 pb-2 pl-[60px] text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-day-order={advice.avoid ? 'avoid' : 'order'}>
                {/* The order is a dimmed line. Only "Beter niet op één dag" is a warning. */}
                {advice.avoid && <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
                <span style={advice.avoid ? { color: 'var(--color-ink)' } : undefined}>{advice.avoid ? 'Beter niet op één dag' : advice.headline}</span>
                {advice.gapHours && <span>· liefst {advice.gapHours} uur ertussen</span>}
              </p>
            )}
          </div>
          </Fragment>
        );
        });
        return g.band ? <LeaveWeekPanel key={g.band.key} band={g.band} onOpen={(id) => onOpenPeriod?.(id)}>{nodes}</LeaveWeekPanel> : <Fragment key={g.dates[0]}>{nodes}</Fragment>;
      })}
    </div>
    {dragging?.ghost && ghostSession && ghostTemplate && (
      <WeekDragGhost left={dragging.ghost.left} width={dragging.ghost.width} top={dragging.ghost.top} settled={dragging.ghost.settled} tone={view?.tone}>
        {rowFor(ghostSession, ghostTemplate, ghostSession.scheduledDate, { ghost: true })}
      </WeekDragGhost>
    )}
    {weekDrag && (
      <WeekDragNote
        text={view?.text ?? (weekDrag.failed ? DRAG_FAILED : undefined)}
        tone={view ? view.tone : weekDrag.failed ? 'warn' : undefined}
        position={view?.position}
        live={weekDrag.announce}
      />
    )}
    </>
  );
}

// The day under your finger, never more than one. Mint means the day fits, amber that something is off but the choice
// is yours or a proposal follows, dimmed that the day is not possible. The label says the same, so colour is never the
// only signal. The chip hangs in a Portal, or the floating row (z-60) would cover it.
function DropTarget({ tone, chip }: { tone: 'ok' | 'warn' | 'none'; chip?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const r = ref.current?.getBoundingClientRect();
      if (r) setBox((b) => (b && b.top === r.top && b.right === r.right ? b : { top: r.top, right: r.right }));
    };
    measure();
    // The page can scroll during a drag, so the chip measures again.
    window.addEventListener('scroll', measure, { capture: true, passive: true });
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('scroll', measure, { capture: true }); window.removeEventListener('resize', measure); };
  }, []);
  const color = tone === 'ok' ? 'var(--color-action)' : tone === 'warn' ? 'var(--color-warning)' : 'var(--color-control-border)';
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10"
      style={tone === 'none'
        ? { border: `2px dashed ${color}` }
        : {
          boxShadow: `inset 0 0 0 2px ${color}`,
          background: tone === 'ok' ? 'color-mix(in srgb, var(--color-action-muted) 45%, transparent)' : 'color-mix(in srgb, var(--color-warning) 12%, transparent)',
        }}
    >
      {chip && box && (
        <Portal>
          <span
            aria-hidden="true"
            className="pointer-events-none fixed z-[70] rounded-full border px-2 text-xs leading-5"
            style={{ top: box.top - 10, right: window.innerWidth - box.right + 8, background: 'var(--color-raised)', color: 'var(--color-ink)', borderColor: color }}
          >
            {chip}
          </span>
        </Portal>
      )}
    </div>
  );
}
