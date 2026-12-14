import { REST_ROW_QUIET, type WeekPlan } from '../engine/dayPlan';
import { mergeNoteFor } from '../engine/mergeProposal';
import { topUpNoteFor } from '../engine/topUpProposal';
import { useMergedGuests, useToppedUp } from './useMergedGuests';
import { topUpLapsedFor } from '../engine/sessionMerge';
import { restRowText } from '../engine/restRow';
import { useSessionRoutes } from '../state/useSessionRoutes';
import { routeOfSession, sessionRouteLine } from '../engine/sessionRoute';
import { routeShownFor } from '../engine/trainingPlace';
import { peekTrainingPlaces } from '../storage/trainingPlace';
import type { SessionRoute } from '../models/sessionRoute';
import type { PlannedSession, SessionTemplate, SessionLog } from '../models/training';
import type { Program } from '../models/program';
import type { LeavePeriod } from '../models/leave';
import { leaveLabelOn } from '../engine/leave';
import { groupDaysByBand, leaveWeek, quietWordOn } from '../engine/leaveWeek';
import { deriveSessionStatus } from '../engine/sessionStatus';
import { raceDatesOf } from '../engine/raceWindow';
import { isLegHeavyTemplate } from '../engine/scheduler';
import { REST_DAY_COPY } from '../data/restDayCopy';
import { emptyDayText } from '../engine/restDayBack';
import { useAppData } from '../state/AppDataContext';
import { LeaveBand } from './LeaveBand';
import { LeaveWeekPanel } from './LeaveWeekBand';
import { WeekStatusIcon } from './WeekIcons';
import { useSkipReason } from './useSkipReason';
import { shownStatus } from '../engine/skipReason';
import { IconDisc, LogDisc, SportDisc } from './SportDisc';
import { lookOfLog } from './logbook/sportLook';
import { zoneOfTemplate } from './vandaag/zone';
import { Icon } from './icons';
import { useWatchStatuses } from './useWatchStatus';
import type { WatchStatusKind } from '../engine/watchStatus';
import { weekDates, weekdayShortNL, weekdayLongNL, todayISO } from '../utils/dates';
import { hideLooseSeparators, watchLooseSeparators } from '../utils/looseSeparator';
import { Eyebrow, StatusPill } from './ui';
import { EFFORT_COLOR } from './effortColor';
import { HeartSign } from './influence/HeartSign';
import { useDeviations } from './influence/useInfluence';
import { entryForLog, signState, type SignState } from '../engine/influence';
import { Fragment, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Portal } from './Portal';
import { dragEligibility } from '../engine/weekDrag';
import { doneOnOtherDay, rowExtra, weekRowMinutes } from '../engine/weekRow';
import { kindFromNote } from '../engine/kindChoice';
import { catchUpEligibility, catchUpNoteFor, caughtUpMap, caughtUpNoteFor, droppedCatchUps } from '../engine/catchUp';
import { WeekDragGhost } from './WeekDragGhost';
import { WeekDragNote } from './WeekDragNote';
import { useFlipList } from './useFlipList';
import { DRAG_FAILED, type useWeekDrag, type WeekHandle } from './useWeekDrag';

// De week als compacte lijst op één scherm: per dag een regel met status,
// dag, sport, naam en duur. Een tik opent de actiesheet van die training
// (Week.tsx). Een dag zonder training is een dal; een vakantie of tocht
// staat als rustige band op zijn dagen.

const dayLabel = (date: string) => {
  const short = weekdayShortNL(date).toLowerCase();
  return `${short.charAt(0).toUpperCase()}${short.slice(1)} ${Number(date.slice(8, 10))}`;
};

// Vandaag heeft een streepje in ijs en een lichte gloed; een rustdag een lichte tint.
const todayStyle = {
  background: 'linear-gradient(90deg, color-mix(in srgb, var(--color-status) 12%, transparent), transparent 80%)',
  boxShadow: 'inset 3px 0 0 var(--color-status)',
};
const restStyle = { background: 'color-mix(in srgb, var(--color-status) 6%, transparent)' };
// De schijf van een dagrij: 36 px, zodat een rij 52 px hoog is en de hele week op 360 bij 640 boven de vouw past.
// Het tikdoel blijft de hele rij.
const DISC = 36;

// De stille regel van een gekozen route, alleen bij een training die er een heeft en die buiten is (dezelfde regel als
// Route voorstellen, engine/trainingPlace.ts#routeShownFor): op de loopband blijft de route ongezien staan.
function routeLineOf(s: PlannedSession, template: SessionTemplate, routes: readonly SessionRoute[], all: readonly PlannedSession[]): string | undefined {
  const route = routeOfSession(s, routes, all);
  if (route && !routeShownFor(template, peekTrainingPlaces()?.[s.id])) return undefined;
  return route ? sessionRouteLine(route) : undefined;
}

// Het scheidingsteken voor een deel van de tweede regel; `hideLooseSeparators` haalt het weg als het vooraan een regel staat.
function Sep({ bare = false }: { bare?: boolean }) {
  return <span aria-hidden="true" data-sep="">{bare ? '·' : '· '}</span>;
}

function SessionRow({
  session, template, date, logs, program, templates, onTap, adjusted, isToday, watch, sign, concern, pairNote, handle, placeholder, ghost, catchNote, catchDropped, leave, races, routeLine, restLine,
}: {
  // De route die je bij deze training koos (engine/sessionRoute.ts#sessionRouteLine): een stille derde regel.
  routeLine?: string;
  // Vakanties en tochten die je meldde: een voorbije training daar is nooit gemist (engine/sessionStatus.ts, 'away').
  leave?: LeavePeriod[];
  // De dagen van de races: een training uit de afbouw die na de race niet gedaan is, vervalt (engine/raceWindow.ts).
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
  // Het hartslagteken van "Wat speelde er", naast de naam van een gedane training.
  sign?: SignState;
  // Wat de weekcontrole bij deze training vindt, kort (engine/weekConcerns.ts), met een amber stip.
  concern?: string;
  // Een toegestaan paar (engine/allowedPair.ts): stil, zoals "zware benen".
  pairNote?: string;
  // De greep om de training naar een andere dag te slepen (alleen als dat mag), de plaatshouder
  // terwijl hij wordt vastgehouden, de zwevende kopie en het kort verschijnen na het verplaatsen.
  handle?: WeekHandle;
  placeholder?: boolean;
  ghost?: boolean;
  // Een gemiste training die je naar later sleepte: "verplaatst van wo 28" op de nieuwe rij.
  catchNote?: string;
  // De inhaalrij van deze gemiste training is vervallen: "inhalen vervallen" in de regel (I-311).
  catchDropped?: boolean;
  // De tweede regel van een rustdag (engine/restRow.ts#restRowText): "bewust herstel", of de training die je die dag deed (I-150).
  restLine?: string;
}) {
  const { settings: { restDayMode, illnessEpisodes }, openDraftId } = useAppData();
  const merged = useMergedGuests();
  // Breekt de tweede regel af, dan begint de volgende regel niet met een losse "·" (I-164).
  const subRef = useRef<HTMLSpanElement>(null);
  // Eén waarnemer per rij voor een andere breedte; na elke render opnieuw meten, want de tekst kan veranderen (I-165).
  useLayoutEffect(() => watchLooseSeparators(subRef.current), []);
  useLayoutEffect(() => hideLooseSeparators(subRef.current));
  const restMode = restDayMode ?? 'rest';
  const isRest = template.type === 'recovery';
  const { status, wasMoved, log } = deriveSessionStatus(session, logs, isRest, { leave, templates, illness: illnessEpisodes, races, openDraft: openDraftId, programStart: program?.startDate, merged });
  // Teken en woord van de rij volgen het blad (engine/skipReason.ts): een overgeslagen rij die door ziekte verviel heet
  // Vervallen. Alleen weergave; de telling leest `status`.
  const reasonOf = useSkipReason();
  const shown = status === 'skipped' ? shownStatus(status, reasonOf(session, template)) : status;
  // Gedaan de duur van het log, anders de vaste lengte van de rij (ook overgeslagen, I-198), anders de opbouw.
  const duration = weekRowMinutes(session, template, program, log);
  const dim = status === 'skipped' || status === 'missed' || status === 'away' || status === 'before';
  const legs = !isRest && isLegHeavyTemplate(template);
  // Na de dag en de duur hoogstens één ding (engine/weekRow.ts#rowExtra). "aangepast" staat op precies de rijen
  // met een regel in Aangepast door ASCEND, ook als hij gedaan is (engine/changeLog.ts#weekAdjustments).
  // Een rustdag houdt "bewust herstel", of zegt de training die je die dag deed (I-150); alleen een punt uit Let op en
  // "aangepast" komen erbij.
  const extra = isRest ? rowExtra({ concern, adjusted }) : rowExtra({
    concern, missed: status === 'missed', lapsed: shown === 'away', before: status === 'before', open: status === 'open', skipped: shown === 'skipped', catchNote, catchDropped, adjusted, moved: wasMoved, movedFrom: session.movedFromDate, kindNote: kindFromNote(session, (id) => templates.find((t) => t.id === id)?.name), fixed: !!session.fixed, legs, pairNote, done: status === 'completed',
    doneOn: status === 'completed' ? doneOnOtherDay(session, log) : undefined,
  });
  const note = extra && [extra.text, extra.also].filter(Boolean).join(', ');
  // Het streepje met de kleur van de zone alleen bij een training te voet of op de fiets, niet bij kracht.
  const zone = isRest || template.type === 'strength' ? undefined : zoneOfTemplate(template, session.scheduledDate, program, templates);
  const doneNow = status === 'completed';
  const showToday = isToday && !doneNow && status !== 'skipped';
  const rowStyle = { borderColor: 'var(--color-card-border)', opacity: dim ? 0.55 : 1, ...(isToday ? todayStyle : isRest ? restStyle : {}) };
  const body = (
    <>
      <SportDisc template={template} size={DISC} />
      <span className="min-w-0 flex-1">
        {/* De naam breekt alleen tussen woorden. Past hij met het label Vandaag niet op één regel, dan
            schuift het label onder de naam (flex-wrap; alleen op zijn regel staat het links), in plaats van de
            naam midden in een woord te breken. */}
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0 break-words text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>
              {isRest ? REST_DAY_COPY[restMode].title : template.name}
            </span>
            {sign && <HeartSign state={sign} />}
          </span>
        </span>
        {/* Met een routeregel eronder mag "verplaatst van do 26" naar een tweede regel in plaats van af te kappen (I-163). */}
        <span ref={subRef} className={`mt-0.5 flex items-center gap-x-1 text-xs leading-4 tabular-nums ${extra?.warn || isRest || (extra?.tail && (routeLine || ghost)) ? 'flex-wrap' : 'flex-nowrap whitespace-nowrap'}`} style={{ color: 'var(--color-ink-dim)' }}>
          {/* Vandaag is status: het woord in ijs, met het streepje en de gloed van de rij. Geen pil naast de naam,
              zodat de naam niet onder de pil hoeft te breken en de rij 52 px blijft. */}
          {showToday ? <span className="font-semibold" style={{ color: 'var(--color-status)' }}>Vandaag</span> : <span>{dayLabel(date)}</span>}
          {isRest ? (
            <span className="truncate" data-part=""><Sep />{restLine ?? REST_ROW_QUIET}</span>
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
              {/* Het horloge staat in de tweede regel, onder dezelfde instelling; mislukt houdt zijn amber. */}
              {watch === 'sent' && <span className="flex" style={{ color: 'var(--color-ink-dim)' }}><Icon name="horloge" size={12} label="Verstuurd naar je horloge" /></span>}
              {watch === 'failed' && <span className="flex" style={{ color: 'var(--color-warning)' }}><Icon name="horloge" size={12} label="Versturen naar je horloge is niet gelukt" /></span>}
            </>
          )}
          {extra && (
            <span className="inline-flex min-w-0 items-center gap-1" data-part="">
              {/* Alleen een punt uit Let op is een waarschuwing: een amber stip na de punt, de tekst gedempt. Een
                  stille tekst blijft op één regel en wordt zo nodig afgekapt; een waarschuwing mag breken. De punt
                  en de tekst staan in één span, zodat de tekst van de rij "· aangepast" leest. */}
              {extra.warn ? (
                <>
                  <Sep bare />
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />
                  <span>{' '}{extra.text}</span>
                </>
              ) : extra.tail ? (
                <>
                  {/* De schermlezer leest één zin, "· gedaan di 27"; de twee zichtbare delen zijn er alleen voor het
                      afkappen en lazen samen "gedaandi 27" (I-59). */}
                  <span className="sr-only">· {extra.text}</span>
                  <span aria-hidden="true" className="truncate"><Sep />{extra.text.slice(0, -extra.tail.length).trimEnd()}</span>
                  <span aria-hidden="true" className="shrink-0">{extra.tail}</span>
                </>
              ) : extra.also ? (
                // Het woord van de stand ("gemist") blijft altijd staan; is de regel te lang, dan wijkt "aangepast".
                <span className="shrink-0"><Sep />{extra.text}</span>
              ) : (
                <span className="truncate"><Sep />{extra.text}</span>
              )}
              {extra.also && <span className={extra.warn ? undefined : 'min-w-0 truncate'}><Sep />{extra.also}</span>}
            </span>
          )}
        </span>
        {routeLine && status !== 'completed' && (
          <span className="mt-0.5 block truncate text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }} data-route-line="">{routeLine}</span>
        )}
      </span>
      {/* Rechts precies één ding: het vinkje, de greep, of de lege cirkel of het statusicoon. */}
      <span className="flex shrink-0 items-center gap-2">
        {doneNow ? (
          <span className="flex h-6 w-6 items-center justify-center rounded-full" style={{ boxShadow: 'inset 0 0 0 1.5px var(--color-progress)', color: 'var(--color-progress)' }}>
            <Icon name="vinkje" size={14} />
            <span className="sr-only">Gedaan</span>
          </span>
        ) : isRest ? (
          <StatusPill tone="status">{status === 'skipped' ? 'Overgeslagen' : 'Herstel'}</StatusPill>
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
  // Terwijl de rij wordt vastgehouden blijft hij op zijn plek staan als stille plaatshouder: de inhoud
  // is onzichtbaar (de hoogte en de greep blijven, zodat de lijst niet verspringt) en een gestippelde
  // cirkel zegt waar hij vandaan komt.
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
          aria-label={`Verplaats of ruil ${isRest ? REST_DAY_COPY[restMode].title : template.name}, nu op ${weekdayLongNL(date)}${note ? `, ${note}` : ''}. Spatie pakt op, pijltjes kiezen een dag, spatie laat los, Escape annuleert.`}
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

// Een training die je deed zonder dat hij gepland stond (een losse training, een
// Garmin-activiteit die je als zodanig bewaarde): een gedane rij zoals een gedane
// geplande training, met "zonder plan" erbij. Een tik opent het logblad.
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
  holidayNames,
}: {
  weekStartDate: string;
  sessions: PlannedSession[];
  // Het dagbeeld van de week: per dag de rijen in de volgorde van de dag (engine/dayPlan.ts#weekPlan).
  plan: WeekPlan;
  templateById: Map<string, SessionTemplate>;
  logs: SessionLog[];
  program?: Program | null;
  onSelectSession: (session: PlannedSession) => void;
  adjustedIds?: Set<string>;
  // Free days, holidays and treks: shown as a quiet band on their days.
  leave?: LeavePeriod[];
  // De plus op een vrije dag van vandaag: de bestaande "Losse training".
  onAddFree?: () => void;
  // Logs of this week without a planned training (engine/weekLogs.ts#looseLogsOfWeek),
  // shown on their day as a done row; a tap opens the log (onSelectLog).
  looseLogs?: SessionLog[];
  onSelectLog?: (log: SessionLog) => void;
  // Per training de korte tekst van een melding (engine/weekConcerns.ts#rowNotes).
  concernNotes?: Map<string, string>;
  // Per training de stille tekst van een toegestaan paar (engine/allowedPair.ts).
  pairNotes?: Map<string, string>;
  // Slepen naar een andere dag (components/useWeekDrag.ts). `dragEnabled`: de instelling staat aan en er is geen blad open.
  weekDrag?: ReturnType<typeof useWeekDrag>;
  dragEnabled?: boolean;
  // Een tik op de band van een periode opent het blad om hem bij te werken (LeavePeriods.tsx).
  onOpenPeriod?: (periodId: string) => void;
  // De naam van een feestdag op een dag zonder periode (engine/publicHolidays.ts#quietHolidays): stil, alleen op een
  // lege dag in plaats van "niets gepland". Een dag met een training houdt zijn 52 px en toont hem niet.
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
  // Bijvullen (I-387): de ene vervaltoets (engine/sessionMerge.ts#topUpLapsedFor) voor de regel op de ontvanger.
  const topUpLapsed = topUpLapsedFor(plannedSessions, loggedIds, today);
  const caughtUp = useMemo(() => caughtUpMap(plannedSessions), [plannedSessions]);
  const dropped = useMemo(() => droppedCatchUps(plannedSessions), [plannedSessions]);
  const sessionRoutes = useSessionRoutes();
  const races = useMemo(() => raceDatesOf(plannedSessions, templateById), [plannedSessions, templateById]);
  const showWatch = settings.showWatchStatusOnWeek !== false;
  // "Wat speelde er": the sign by a done run with a heart rate that stands out.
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
  // Alleen wat gelogd of voorbij is, een overgeslagen training, een rustdag en een wedstrijd heeft geen greep
  // (engine/weekDrag.ts#dragEligibility), en ook een wandeling die een tocht op een tochtdag neerzette niet:
  // die dag blijft voor andere trainingen dicht, dus je kon hem er niet meer terug zetten.
  const rowFor = (s: PlannedSession, template: SessionTemplate, date: string, extra: { ghost?: boolean } = {}): ReactNode => {
    const onTrek = s.leave?.role === 'placed' && (leave ?? []).some((p) => p.kind === 'trek' && p.startDate <= s.scheduledDate && p.endDate >= s.scheduledDate);
    const eligibility = dragEnabled && weekDrag && !onTrek ? dragEligibility(s, template, { logged: loggedIds.has(s.id), today, periods: leave }) : undefined;
    // Een gemiste training heeft ook een greep, als er in deze week nog een dag is om naartoe te slepen
    // (vandaag of later): loslaten haalt hem in (engine/catchUp.ts). Een andere week gaat via het blad.
    // Vervallen (een gemelde vakantie of ziekte, of de afbouw voor een race die er al was) haal je niet in: geen greep.
    // Een training die nog loopt (een concept in Forge) haal je ook niet in: rond hem af of verwijder hem eerst.
    const pastStatus = deriveSessionStatus(s, logs, false, { leave, templates, illness: settings.illnessEpisodes, races, openDraft: openDraftId, programStart: program?.startDate, merged }).status;
    const lapsedDay = pastStatus === 'away' || pastStatus === 'open' || pastStatus === 'before' || pastStatus === 'merged';
    const catchable = eligibility && !eligibility.ok && eligibility.reason === 'history' && !lapsedDay && days.some((d) => d >= today)
      && catchUpEligibility(s, template, { logged: loggedIds.has(s.id), today, caughtUp: caughtUp.has(s.id), pause: { leave, templates, illness: settings.illnessEpisodes, races, programStart: program?.startDate, merged, toppedUp } }).ok;
    const ingehaald = caughtUp.get(s.id);
    // Samenvoegen (I-382): op de gast waar hij in opging, op de gastheer welke lifts hij meeneemt.
    const catchNote = catchUpNoteFor(s) ?? (ingehaald && s.status === 'skipped' ? caughtUpNoteFor(ingehaald) : undefined) ?? mergeNoteFor(s, plannedSessions, merged, (id) => templateById.get(id)?.name)
      // Bijvullen (I-387): hoeveel sets de ontvangende training erbij kreeg.
      ?? topUpNoteFor(s, topUpLapsed);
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
  const ghostSession = dragging?.ghost ? sessions.find((x) => x.id === dragging.id) : undefined;
  const ghostTemplate = ghostSession ? templateById.get(ghostSession.templateId) : undefined;

  return (
    <>
    <div className="mx-stagger overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {groupDaysByBand(days, periodWeek.bands).map((g) => {
        const nodes = g.dates.map((date) => {
        // De rijen van de dag uit het dagbeeld (engine/dayPlan.ts), dezelfde volgorde als Vandaag en de weekbalk. Zonder
        // advies houdt een dag zijn eigen volgorde (order), ook als een rij overgeslagen of ingehaald is.
        const { order: advice, sessions: daySessions } = plan.day(date);
        const isToday = date === today;
        // Een dag in een periode krijgt geen eigen kaart: hij staat als gewone rij in het paneel van de periode. Alleen de lichte dagen bij een tocht houden hun label per dag.
        const inPeriod = periodWeek.inBand.has(date);
        const leaveLabel = inPeriod ? undefined : leaveLabelOn(date, leave, { races });
        const rows = daySessions.flatMap((s) => {
          // De oude rij van een gemiste training die je naar later sleepte: weg uit de week, zoals bij
          // gewoon verplaatsen. Hij blijft als overgeslagen bewaard, de historie verandert niet.
          if (s.status === 'skipped' && caughtUp.has(s.id)) return [];
          // De vervallen inhaalrij zelf (I-311): één gemiste training is één rij.
          if (dropped.hidden.has(s.id)) return [];
          const template = templateById.get(s.templateId);
          return template ? [{ s, template }] : [];
        });
        // A day with a band (holiday, tocht, a light day around it) already shows its date there: no second row.
        const loose = looseLogs.filter((l) => l.completedDate === date);
        const showEmpty = rows.length === 0 && !leaveLabel && !inPeriod && loose.length === 0;
        const quietWord = quietWordOn(periodWeek, date, rows.length + loose.length);
        // Op je vaste rustdag heet een lege dag Rustdag, met de hangmat; een andere lege dag is Vrij, net als
        // de vaste rustdag als de rust van deze week al op een andere dag staat. Is je vaste rustdag bezet, dan
        // heet de vrije dag die deze week je rust is "Rustdag deze week" (engine/restDayThisWeek.ts).
        const empty = emptyDayText(date, settings.restDay ?? 1, sessions, templateById, { logs, today, leave });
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
                  <button type="button" onClick={onAddFree} aria-label="Training loggen" className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--color-ink-dim)' }}>
                    <Icon name="plus" size={20} />
                  </button>
                )}
              </div>
            )}
            {rows.map(({ s, template }) => rowFor(s, template, date))}
            {loose.map((l) => (
              <LooseRow key={l.id} log={l} template={templateById.get(l.templateId)} isToday={isToday} onTap={() => onSelectLog?.(l)} sign={signOf(l)} />
            ))}
            {showEmpty && (
              <div className="flex min-h-[52px] items-center gap-3 px-3 py-1.5" style={isToday ? todayStyle : empty.rest ? restStyle : undefined}>
                {empty.rest ? (
                  <IconDisc icon="maan" size={DISC} tone="status" />
                ) : (
                  <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 rounded-full" style={{ border: '1.5px dashed var(--color-control-border)' }} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug" style={{ color: empty.rest ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{empty.title}</span>
                  <span className="block truncate text-xs leading-4 tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{dayLabel(date)} · {holidayNames?.get(date) ?? empty.line}</span>
                </span>
                {isToday && onAddFree && (
                  <button type="button" onClick={onAddFree} aria-label="Training loggen" className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ color: 'var(--color-ink-dim)' }}>
                    <Icon name="plus" size={20} />
                  </button>
                )}
              </div>
            )}
            {advice && (
              <p className="flex flex-wrap items-center gap-x-1.5 px-3 pb-2 pl-[60px] text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-day-order={advice.avoid ? 'avoid' : 'order'}>
                {/* De volgorde is een gedempte regel zonder kleur; alleen "Beter niet op één dag" is een waarschuwing. */}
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

// Het doelvak: de dag onder je vinger, nooit meer dan een. Mint als de dag past, amber als er iets
// niet klopt maar het jouw keuze is of er een voorstel volgt, gedempt gestippeld als de dag niet kan.
// Het label legt niets over de rij heen en verschuift niets; kleur is nooit het enige signaal.
// De chip hangt in een Portal boven de zwevende rij (die staat vast op z-60): anders ligt hij bij slepen eronder.
function DropTarget({ tone, chip }: { tone: 'ok' | 'warn' | 'none'; chip?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const r = ref.current?.getBoundingClientRect();
      if (r) setBox((b) => (b && b.top === r.top && b.right === r.right ? b : { top: r.top, right: r.right }));
    };
    measure();
    // Scrollt de pagina tijdens het slepen, dan meet de chip opnieuw.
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
