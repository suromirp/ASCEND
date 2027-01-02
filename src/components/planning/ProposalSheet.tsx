import { useMemo, useState, type ReactNode } from 'react';
import type { Program } from '../../models/program';
import { withSportNames } from '../../engine/history/sportTemplate';
import { useAppData } from '../../state/AppDataContext';
import { withOldLengths, entryMinutes, previewProposal, sheetAnswer, type PreviewEntry, type PreviewMove, type ProposalPreviewData } from '../../engine/planning/proposalPreview';
import { laterChanges, type LaterChange } from '../../engine/planning/laterChanges';
import { withDurationScope, type DurationScope } from '../../engine/planning/substitutions';
import type { Advice } from '../../engine/today/adviceEngine';
import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionType } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { LeaveBand } from '../week/LeaveBand';
import { formatDateNL, formatShortDayNL, todayISO, weekdayShortNL } from '../../utils/dates';
import { useSheetClose } from '../../utils/useSheetClose';
import { capList, moreLine } from '../../utils/listCap';
import { haptics } from '../../utils/haptics';
import { AdviceSource } from './AdviceSource';
import { ProposalPoints } from './ProposalPoints';
import type { ProposalPoint } from '../../engine/running/steadyRuns';
import { Portal } from '../core/Portal';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from '../core/ui';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { templatesAfter } from '../../engine/forge/program/strengthStartNow';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { fatigueStatus, legFatigueOn } from '../../engine/body/legFatigue';
import { useLegFatigueInputs } from '../body/useLegFatigueInputs';
import { useLegMoveNotes } from '../body/useLegMoveNote';
import { formatNumberNL } from '../../utils/number';
import { Icon } from '../core/icons';
import { TextButton } from '../core/TextButton';
import { isPlanChangedMeanwhile, proposalFailureLine } from '../core/scheduleOrTell';
import { weekText } from '../../text/week';
import { inDutch } from '../../text/language';
import { hasTestOrRaceThatDay, movedTestOrRace } from '../../engine/running/testRaceUpcoming';
import { REST_DAY_COPY } from '../../data/restDayCopy';

// The word Week uses for the rest day, which depends on the setting "Op je rustdag".
function useRestCopy() {
  return REST_DAY_COPY[useAppData().settings.restDayMode ?? 'rest'];
}

// Shows what a proposal changes, the weeks as they become, and "Akkoord" or "Liever niet", so that you see and
// decide in one place. Looking at it applies nothing.

const short = formatShortDayNL;

const TYPE_COLOR: Record<SessionType, string> = {
  strength: 'var(--color-ink-dim)',
  cardio: 'var(--color-sage)',
  hiking: 'var(--color-status)',
  adventure: 'var(--color-status)',
  recovery: 'var(--color-ink-dim)',
};

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

// Unique ids for the sessions a proposal would add, so that two never look like one.
const previewIds = () => { let n = 0; return () => `preview-${n++}`; };

export interface ProposalSheetProps {
  advice: Advice;
  onClose: () => void;
  // The plan changed since the proposal was made: a sheet below this one closes, or it would cover the notice.
  onOutdated?: () => void;
  // For a proposal that is not coach advice, such as a free period: what the two answers do, the planning run for
  // the preview (with the periods as they would be) and those periods for the bands on the days.
  onRespond?: (response: 'accepted' | 'declined') => Promise<void>;
  previewPass?: (sessions: PlannedSession[]) => PlannedSession[];
  leave?: LeavePeriod[];
  notes?: string[];
  notesTitle?: string;
  eyebrow?: string;
  emptyText?: string;
  // For a change over many weeks: the lines up to this date are listed one by one, the rest by kind (laterChanges.ts).
  listUntil?: string;
  // For the first plan: the list of trainings alone. No rest rows, no days below it and no count of what comes after,
  // because the sentence above already counts.
  trainingsOnly?: boolean;
  // A rest row that leaves the plan is no training that lapses: it is named with these words instead, not struck out.
  restGoes?: string;
  // Changes that are not a row of the plan, one plain line each, such as a training that only gets another length.
  extraLines?: string[];
  extraTitle?: string;
  summary?: string;
  // What changes with where it comes from, above the list.
  points?: ProposalPoint[];
  // One picture of what changes, above the list.
  picture?: ReactNode;
  // A quiet text button below the answers, such as "Toch allebei" when two goals clash.
  alternative?: { label: string; onClick: () => void };
  // Nothing changes, so there is nothing to answer: only "Begrepen".
  answerless?: boolean;
  // The list and the days from a source of their own (`replanPreview`), instead of from the items of the proposal.
  preview?: ProposalPreviewData;
  // The duration registers of the proposal, so that the minutes are the ones Week shows after "Akkoord", also with
  // another time per training.
  scope?: DurationScope;
  // The program as it is after "Akkoord", because the minutes depend on it. Without it the program of now counts.
  programAfter?: Program;
  // The settings as they are after "Akkoord": the light start with strength gives a training another name and length.
  settingsAfter?: { strengthStart?: unknown };
  // Above another sheet.
  above?: boolean;
}

export function ProposalSheet({ advice, onClose, onOutdated, onRespond, previewPass, leave, notes, notesTitle = 'Blijft staan', eyebrow = 'Voorstel', emptyText, listUntil, extraLines, extraTitle = 'Andere lengte', summary, points, picture, alternative, answerless, preview, scope, programAfter, settingsAfter, trainingsOnly, restGoes, above = false }: ProposalSheetProps) {
  const { plannedSessions, templates: ctxTemplates, program: programNow, respondToAdvice, planPreviewPass: contextPass, sessionLogs, settings, showFailure } = useAppData();
  // A fixed appointment of a sport that does not count yet is new in this proposal, so it needs its name here.
  const templates = useMemo(() => withSportNames(templatesAfter(ctxTemplates, settingsAfter, sessionLogs, settings.strengthModel)), [ctxTemplates, settingsAfter, sessionLogs, settings.strengthModel]);
  const program = programAfter ?? programNow;
  const planPreviewPass = previewPass ?? contextPass;
  const [busy, setBusy] = useState(false);
  // While "Akkoord" runs, the back button and a tap beside the sheet wait for it.
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, () => !busy);
  // With more than one option, the chosen one drives the week shown and what "Akkoord" applies.
  const [choice, setChoice] = useState(0);
  const chosen = advice.options?.[choice]?.proposal ?? advice.proposal;
  const data = useMemo(() => preview ?? (chosen ? withDurationScope(scope, () => previewProposal(chosen.changes, plannedSessions, templates, planPreviewPass, leave, program)) : { moves: [], weeks: [] }), [preview, chosen, plannedSessions, templates, planPreviewPass, leave, scope, program]);
  // Never "Akkoord" beside an empty list, and never "er verandert niets" beside a proposal that does something.
  const answer = sheetAnswer({ answerless, items: chosen?.changes ?? [], data, extraLines: extraLines?.length ?? 0 });
  const byId = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const isNear = (m: PreviewMove) => !listUntil || (m.from ?? m.to ?? '') <= listUntil;
  // When nothing else is left, a length that stays the same is still named: the list is never empty beside "Akkoord".
  const seen = withOldLengths(data.moves, plannedSessions, ctxTemplates, programNow);
  const moves = seen.length > 0 || extraLines?.length ? seen : data.moves;
  const listed = moves.filter((m) => isNear(m) && !(trainingsOnly && m.rest && !(restGoes && m.action === 'remove') && (m.action !== 'change' || m.newRest)));
  // The first plan only counts what it adds, in the sentence above.
  const rest = moves.filter((m) => !isNear(m));
  const later = laterChanges(trainingsOnly && listed.length > 0 ? rest.filter((m) => m.action !== 'add') : rest, useRestCopy().title, extraLines !== undefined);
  const today = todayISO();
  const fatigueInputs = useLegFatigueInputs();
  // Only for a test or race this proposal moves: how fresh the legs are on the new day.
  const freshness = useMemo(() => {
    if (!chosen) return undefined;
    const item = movedTestOrRace(chosen.changes, plannedSessions, templates);
    if (!item) return undefined;
    const after = planPreviewPass(applyPlanChangeItems(chosen.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions);
    const at = legFatigueOn(item.toDate, { ...fatigueInputs, plannedSessions: after });
    return { kind: item.kind, date: item.toDate, index: at.index, status: fatigueStatus(at, item.kind) } as const;
  }, [chosen, plannedSessions, templates, fatigueInputs, planPreviewPass]);

  // Calculated on the end state of the proposal, with all items applied, and not on the plan of now.
  const endState = useMemo(() => (chosen ? planPreviewPass(applyPlanChangeItems(chosen.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions) : undefined), [chosen, plannedSessions, planPreviewPass]);
  const legNotes = useLegMoveNotes((chosen?.changes ?? []).filter((c) => c.action === 'move').map((c) => ({ sessionId: c.plannedSessionId, toDate: c.toDate })), endState);

  const minutes = (e: PreviewEntry, date: string) => entryMinutes(data, e, date, { templates, program, programNow, scope });

  const optionFreshness = useMemo(() => (advice.options ?? []).map((o) => {
    const item = movedTestOrRace(o.proposal.changes, plannedSessions, templates);
    if (!item) return undefined;
    const after = planPreviewPass(applyPlanChangeItems(o.proposal.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions);
    const at = legFatigueOn(item.toDate, { ...fatigueInputs, plannedSessions: after });
    return { index: at.index, status: fatigueStatus(at, item.kind) };
  }), [advice, plannedSessions, templates, fatigueInputs, planPreviewPass]);

  async function respond(response: 'accepted' | 'declined') {
    setBusy(true);
    const option = advice.options?.[choice];
    try {
      if (onRespond) await onRespond(response === 'accepted' ? 'accepted' : 'declined');
      else await respondToAdvice(option ? { ...advice, proposal: option.proposal, effect: option.effect } : advice, response);
    } catch (err) {
      // The sheet closes either way, so the notice says that it did not work.
      console.error('Voorstel beantwoorden mislukt:', err);
      showFailure(weekText.failed, response === 'declined' ? weekText.answerNotSaved : proposalFailureLine(err));
      if (isPlanChangedMeanwhile(err)) onOutdated?.();
    } finally {
      setBusy(false);
      requestClose();
    }
  }

  return (
    <Portal>
      <div className={`fixed inset-0 ${above ? 'z-[70]' : 'z-50'} flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={busy ? undefined : requestClose}>
        <div ref={sheetRef} className={`relative flex max-h-[88vh] w-full max-w-md flex-col ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <Card className="flex min-h-0 flex-col rounded-b-none border-b-0 p-0!">
            <SheetGrip />

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-6">
              <Eyebrow>{eyebrow}</Eyebrow>
              <h3 className="mt-1 font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{advice.title}</h3>
              {summary && <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{summary}</p>}
              {picture}
              {points && <ProposalPoints points={points} />}
              {advice.rule && <AdviceSource rule={advice.rule} className="mt-4" />}

              {advice.options && advice.options.length > 1 && (
                <div className="mt-4 flex flex-col gap-2" role="radiogroup" aria-label="Kies een optie">
                  <Eyebrow>{advice.options.length} opties · kies er een</Eyebrow>
                  {advice.options.map((o, i) => {
                    const on = i === choice;
                    return (
                      <button
                        key={o.label}
                        role="radio"
                        aria-checked={on}
                        onClick={() => setChoice(i)}
                        className="flex min-h-[48px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left"
                        style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-card-border)', background: on ? tint('var(--color-action)', 8) : 'transparent' }}
                      >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: on ? 'var(--color-action)' : 'var(--color-ink-dim)' }} aria-hidden>
                          {on && <span className="h-2 w-2 rounded-full" style={{ background: 'var(--color-action)' }} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm" style={{ color: 'var(--color-ink)' }}>{o.label}</span>
                          {i === 0 && <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{advice.firstOptionNote ?? 'de kleinste verandering'}</span>}
                        </span>
                        {optionFreshness[i] && (
                          <span className="shrink-0 text-right text-xs leading-tight tabular-nums" style={{ color: optionFreshness[i]!.status === 'fris' ? 'var(--color-sage)' : 'var(--color-warning)' }}>
                            benen {formatNumberNL(optionFreshness[i]!.index, 1)}<br />{optionFreshness[i]!.status}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {listed.length + later.named.length + later.counts.length > 0 && (
                <div className="mt-4 flex flex-col gap-2.5 rounded-xl border p-3.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
                  {listed.map((m, i) => <MoveLine key={i} move={m} restGoes={restGoes} />)}
                  {(later.named.length > 0 || later.counts) && <div className="mt-1"><Eyebrow>{inDutch(() => weekText.later.title)}</Eyebrow></div>}
                  {later.named.map((c) => <LaterLine key={c.name} change={c} />)}
                  {later.counts && <p className="text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{later.counts}</p>}
                </div>
              )}

              {/* With points the proposal is about weeks of runs, and a line per day about tired legs is no help there. */}
              {!points && legNotes.map((n) => (
                <p key={n.line} className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
                  {n.line} {n.explain}
                </p>
              ))}

              {extraLines && extraLines.length > 0 && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-xl border px-3.5 py-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
                  <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{extraTitle}</p>
                  {extraLines.map((l) => <p key={l} className="text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{l}</p>)}
                </div>
              )}

              {answer.unshown && (
                <p className="mt-4 rounded-xl border p-3.5 text-sm leading-relaxed" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}>Dit voorstel is nu niet goed te tonen. Er verandert niets; probeer het straks nog eens.</p>
              )}

              {answer.showEmpty && emptyText && (
                <p className="mt-4 rounded-xl border p-3.5 text-sm leading-relaxed" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}>{emptyText}</p>
              )}

              {notes && notes.length > 0 && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-xl border px-3.5 py-3" style={{ borderColor: 'var(--color-card-border)' }}>
                  <Eyebrow>{notesTitle}</Eyebrow>
                  {notes.map((n) => <p key={n} className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{n}</p>)}
                </div>
              )}

              {freshness && (
                <p className="mt-3 flex items-baseline justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs" style={{ borderColor: 'var(--color-card-border)' }}>
                  <span style={{ color: 'var(--color-ink-dim)' }}>Benen op de {freshness.kind === 'race' ? 'wedstrijd' : 'testdag'}, {short(freshness.date)}</span>
                  <span className="shrink-0 tabular-nums" style={{ color: freshness.status === 'fris' ? 'var(--color-sage)' : 'var(--color-warning)' }}>{formatNumberNL(freshness.index, 1)} · {freshness.status}</span>
                </p>
              )}

              {!trainingsOnly && data.weeks.map((w) => (
                <section key={w.weekStart} className="mt-6">
                  <div className="mb-3"><Eyebrow>Week van {formatDateNL(w.weekStart)}</Eyebrow></div>
                  <div className="flex flex-col gap-4">
                    {w.days.map((d) => {
                      const isToday = d.date === today;
                      return (
                        <div key={d.date}>
                          <div className="mb-2 flex items-baseline gap-2">
                            <span className="text-xs font-semibold" style={{ color: isToday ? 'var(--color-status)' : d.changed ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{weekdayShortNL(d.date)}</span>
                            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{formatDateNL(d.date)}</span>
                            {isToday && <span className="text-xs" style={{ color: 'var(--color-status)' }}>vandaag</span>}
                          </div>
                          {d.leave && <div className="mb-2"><LeaveBand label={d.leave} /></div>}
                          {d.entries.length === 0 ? (
                            d.leave && (d.leave.kind === 'off' || d.leave.kind === 'trek') ? null : <p className="pl-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Geen training gepland</p>
                          ) : (
                            <div className="flex flex-col gap-2">
                              {d.entries.map((e, i) => {
                                const testThatDay = hasTestOrRaceThatDay(d.entries, templates);
                                const afterTest = testThatDay && e.type === 'strength' && !!byId.get(e.templateId) && isLegHeavyTemplate(byId.get(e.templateId)!);
                                return <EntryCard key={i} entry={e} minutes={minutes(e, d.date)} afterTest={afterTest} />;
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <div className="flex gap-3 border-t px-5 pt-3" style={{ borderColor: 'var(--color-card-border)', paddingBottom: '14px' }}>
              {answerless ? (
                <SecondaryButton onClick={requestClose} className="min-h-[46px]">Begrepen</SecondaryButton>
              ) : !answer.canAccept ? (
                <SecondaryButton onClick={requestClose} className="min-h-[46px]">Annuleren</SecondaryButton>
              ) : (
                <>
                  <SecondaryButton onClick={() => void respond('declined')} disabled={busy} className="min-h-[46px]">Liever niet</SecondaryButton>
                  <PrimaryButton onClick={() => { haptics.tap(); void respond('accepted'); }} disabled={busy} fullWidth={false}>Akkoord</PrimaryButton>
                </>
              )}
            </div>
            {alternative && (
              <div className="flex justify-center px-5" style={{ paddingBottom: '8px' }}>
                <TextButton tone="dim" onClick={alternative.onClick} disabled={busy}>{alternative.label}</TextButton>
              </div>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function MoveLine({ move, restGoes }: { move: PreviewMove; restGoes?: string }) {
  const restCopy = useRestCopy();
  const removed = move.action === 'remove';
  const quiet = removed && move.rest ? restGoes : undefined;
  const name = move.rest ? restCopy.title : move.name;
  const becomes = move.newRest ? restCopy.title : move.newName;
  return (
    <div className="flex items-start gap-3 text-sm">
      <Glyph kind={move.action} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="font-medium" style={{ color: removed ? 'var(--color-ink-dim)' : 'var(--color-ink)', textDecoration: removed && !quiet ? 'line-through' : undefined }}>{name}</span>
        <span className="mt-0.5 block text-xs tabular-nums">
          {removed ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.from!)} · {quiet ?? 'vervalt'}</span>
          ) : move.action === 'reset' ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · weer zoals het plan</span>
          ) : move.action === 'length' ? (
            <>
              <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · {move.wasMinutes !== undefined && inDutch(() => weekText.later.wasLength(move.wasMinutes ?? 0))}</span>
              <span style={{ color: 'var(--color-ink)' }}>{move.minutes !== undefined ? `${move.minutes} minuten` : 'de gewone lengte'}</span>
            </>
          ) : move.action === 'mark' ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · {move.leaveOn ? 'hoort nu bij je vakantie of tocht' : 'hoort niet meer bij je vakantie of tocht'}</span>
          ) : move.action === 'change' ? (
            <>
              {/* With the old length known, before and after each get a line of their own, so no length breaks off. */}
              <span className={move.wasMinutes !== undefined ? 'block' : undefined} style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · {move.wasMinutes !== undefined ? `${move.wasMinutes} min` : 'wordt '}</span>
              {move.wasMinutes !== undefined && <span style={{ color: 'var(--color-ink-dim)' }}>wordt </span>}
              <span style={{ color: 'var(--color-ink)' }}>{becomes}</span>
              {move.minutes !== undefined && <span style={{ color: 'var(--color-ink-dim)' }}> · {move.minutes} min</span>}
            </>
          ) : (
            <>
              {move.from && <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.from)}</span>}
              {move.from && <span className="mx-1.5 inline-block align-[-2px]" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={14} /></span>}
              <span style={{ color: 'var(--color-ink)' }}>{short(move.to!)}</span>
              {becomes && <><span style={{ color: 'var(--color-ink-dim)' }}> · wordt </span><span style={{ color: 'var(--color-ink)' }}>{becomes}</span></>}
              {move.usualLength && <span style={{ color: 'var(--color-ink-dim)' }}> · {inDutch(() => weekText.later.usualLength)}</span>}
              {(move.isNew || move.action === 'move') && move.minutes !== undefined && <span style={{ color: 'var(--color-ink-dim)' }}> · {move.minutes} min</span>}
              {move.rest && move.action === 'add' && restCopy === REST_DAY_COPY.rest && <span style={{ color: 'var(--color-ink-dim)' }}> · wandelen mag</span>}
            </>
          )}
        </span>
      </span>
    </div>
  );
}

// What happens to one training past the listed days, a line per change.
function LaterLine({ change }: { change: LaterChange }) {
  const removed = change.action === 'remove';
  return (
    <div className="flex items-start gap-3 text-sm">
      <Glyph kind={change.action} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="font-medium" style={{ color: removed ? 'var(--color-ink-dim)' : 'var(--color-ink)', textDecoration: removed ? 'line-through' : undefined }}>{change.name}</span>
        {change.lines.map((l) => <span key={l} className="mt-0.5 block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{l}</span>)}
      </span>
    </div>
  );
}

function Glyph({ kind }: { kind: PreviewMove['action'] }) {
  const color = kind === 'remove' ? 'var(--color-ink-dim)' : 'var(--color-action)';
  return (
    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: tint(color, 14) }} aria-hidden>
      <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'move' && <path d="M3 8h9M9 4.5 12.5 8 9 11.5" />}
        {(kind === 'change' || kind === 'reset' || kind === 'length' || kind === 'mark') && <path d="M3.5 6h9M10 3.5 12.5 6 10 8.5M12.5 10h-9M6 7.5 3.5 10 6 12.5" />}
        {kind === 'add' && <path d="M8 3.5v9M3.5 8h9" />}
        {kind === 'remove' && <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />}
      </svg>
    </span>
  );
}

function EntryCard({ entry, minutes, afterTest }: { entry: PreviewEntry; minutes?: number; afterTest?: boolean }) {
  const restCopy = useRestCopy();
  const rest = entry.type === 'recovery';
  const struck = entry.change === 'weg' || entry.change === 'vervalt';
  const highlighted = entry.change === 'hierheen' || entry.change === 'nieuw' || entry.change === 'anders';
  const note = entry.change === 'hierheen' && entry.otherDate ? `van ${short(entry.otherDate)}${entry.otherName ? `, was ${entry.otherName}` : ''}`
    : entry.change === 'anders' && entry.otherName ? `was ${entry.otherName}`
    : entry.change === 'weg' && entry.otherDate ? `naar ${short(entry.otherDate)}`
    : entry.change === 'vervalt' ? 'vervalt'
    : rest ? restCopy.line
    : afterTest ? 'Na de test, liefst 6 uur later' : undefined;
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border px-4 py-3"
      style={{
        borderColor: highlighted ? 'var(--color-action)' : 'var(--color-card-border)',
        background: highlighted ? tint('var(--color-action)', 9) : struck ? 'transparent' : 'var(--color-card)',
        opacity: struck ? 0.6 : 1,
      }}
    >
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: struck ? 'var(--color-ink-dim)' : TYPE_COLOR[entry.type] }} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium" style={{ color: struck ? 'var(--color-ink-dim)' : 'var(--color-ink)', textDecoration: struck ? 'line-through' : undefined }}>
          {rest ? restCopy.title : entry.name}
        </p>
        {note && <p className="mt-0.5 break-words text-xs" style={{ color: highlighted ? 'var(--color-action)' : 'var(--color-ink-dim)' }}>{note}</p>}
      </div>
      {highlighted && <span className="shrink-0"><Eyebrow as="span" tone="var(--color-action)">{entry.change === 'nieuw' ? 'Nieuw' : entry.change === 'anders' ? 'Anders' : 'Hierheen'}</Eyebrow></span>}
      {!highlighted && minutes !== undefined && !struck && <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{minutes} min</span>}
    </div>
  );
}

/**
 * The changes of a proposal without the week below it. The same lines as in the sheet, so that advice and proposal
 * never differ.
 */
export function ProposalChangeList({ proposal, max = Infinity }: { proposal: PlanChangeProposal; max?: number }) {
  const { plannedSessions, templates: ctxTemplates, planPreviewPass, program } = useAppData();
  const templates = useMemo(() => withSportNames(ctxTemplates), [ctxTemplates]);
  const data = useMemo(() => previewProposal(proposal.changes, plannedSessions, templates, planPreviewPass, undefined, program), [proposal, plannedSessions, templates, planPreviewPass, program]);
  return <ChangeRows moves={data.moves} max={max} />;
}

/** Changes that are known already, as the same rows. */
export function ChangeRows({ moves, max = Infinity }: { moves: PreviewMove[]; max?: number }) {
  if (moves.length === 0) return null;
  const { shown, more } = capList(moves, max);
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border p-3.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      {shown.map((m, i) => <MoveLine key={i} move={m} />)}
      {more > 0 && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{moreLine(more)}</p>}
    </div>
  );
}
