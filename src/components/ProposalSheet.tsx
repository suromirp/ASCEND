import { useMemo, useState } from 'react';
import type { Program } from '../models/program';
import { withSportNames } from '../engine/sportTemplate';
import { useAppData } from '../state/AppDataContext';
import { previewProposal, sheetAnswer, type PreviewEntry, type PreviewMove, type ProposalPreviewData } from '../engine/proposalPreview';
import { resolveVariantDuration, withDurationScope, type DurationScope } from '../engine/substitutions';
import type { Advice } from '../engine/adviceEngine';
import type { PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionType } from '../models/training';
import type { LeavePeriod } from '../models/leave';
import { LeaveBand } from './LeaveBand';
import { formatDateNL, formatShortDayNL, todayISO, weekdayShortNL } from '../utils/dates';
import { useSheetClose } from '../utils/useSheetClose';
import { haptics } from '../utils/haptics';
import { Portal } from './Portal';
import { Card, Eyebrow, PrimaryButton, SecondaryButton, SheetGrip } from './ui';
import { applyPlanChangeItems } from '../engine/proposalEngine';
import { isLegHeavyTemplate } from '../engine/scheduler';
import { fatigueStatus, legFatigueOn } from '../engine/legFatigue';
import { useLegFatigueInputs } from './LegFatigueCard';
import { useLegMoveNotes } from './useLegMoveNote';
import { formatNumberNL } from '../utils/number';
import { Icon } from './icons';
import { TextButton } from './TextButton';
import { hasTestOrRaceThatDay, testOrRaceKind } from '../engine/testRaceUpcoming';
import { idIsTestOrRace } from '../engine/templateRoles';
import { REST_DAY_COPY } from '../data/restDayCopy';

// Het woord van Week voor de rustdag, met de stand van Op je rustdag (components/WeekPlanner.tsx).
function useRestCopy() {
  return REST_DAY_COPY[useAppData().settings.restDayMode ?? 'rest'];
}

// "Zo ziet je week eruit": a sheet from below, like a training in Week. On
// top what changes, one line each; below the week in the same style as the
// Week screen, the changed days marked; at the bottom Akkoord and Liever
// niet, so you see the proposal and decide in one place. Nothing is applied
// by looking at it.

// The year only when it is not this year, as everywhere (utils/dates.ts).
const short = formatShortDayNL;

const TYPE_COLOR: Record<SessionType, string> = {
  strength: 'var(--color-ink-dim)',
  cardio: 'var(--color-sage)',
  hiking: 'var(--color-status)',
  adventure: 'var(--color-status)',
  recovery: 'var(--color-ink-dim)',
};

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

// Unique ids for sessions a proposal would add, so two never look like one.
const previewIds = () => { let n = 0; return () => `preview-${n++}`; };

export interface ProposalSheetProps {
  advice: Advice;
  onClose: () => void;
  // Another proposal than a coach advice (a vrije periode): what Akkoord and
  // Liever niet do, the planning run the preview uses (with the periods as
  // they would be), those periods for the bands on the days, and plain notes
  // on what stays as it is.
  onRespond?: (response: 'accepted' | 'declined') => Promise<void>;
  previewPass?: (sessions: PlannedSession[]) => PlannedSession[];
  leave?: LeavePeriod[];
  notes?: string[];
  // The small heading above the notes. Default: what stays as it is.
  notesTitle?: string;
  eyebrow?: string;
  // Shown when the proposal changes nothing.
  emptyText?: string;
  // A change over many weeks (another rest day): only the lines up to this
  // date are listed, the rest is counted in one sentence.
  listUntil?: string;
  // Changes that are not a row of the plan, one plain line each (a training
  // that only gets another length, like with another ambition).
  extraLines?: string[];
  // The small heading above those lines. Default: another length over the coming two weeks.
  extraTitle?: string;
  // One sentence under the title: what the proposal does as a whole.
  summary?: string;
  // Een stille tekstknop onder Akkoord en Liever niet ("Toch allebei" bij twee doelen die botsen).
  alternative?: { label: string; onClick: () => void };
  // Niets om op te antwoorden (er verandert niets): alleen Begrepen, geen Akkoord.
  answerless?: boolean;
  // De lijst en de dagen uit een eigen bron (Week opnieuw plannen: engine/replanWeek.ts#replanPreview),
  // in plaats van uit de items van het voorstel.
  preview?: ProposalPreviewData;
  // De duurregisters van het voorstel (storage/horizonPlan.ts#HorizonPlan.registers): de minuten zoals Week ze na
  // Akkoord toont, ook met een nieuwe Tijd per training.
  scope?: DurationScope;
  // Het programma zoals het na Akkoord is (een rustweek doortrainen, een week herhalen): de minuten rekenen ermee,
  // zoals Week erna (I-294). Zonder dit geldt het programma van nu.
  programAfter?: Program;
}

export function ProposalSheet({ advice, onClose, onRespond, previewPass, leave, notes, notesTitle = 'Blijft staan', eyebrow = 'Voorstel', emptyText, listUntil, extraLines, extraTitle = 'Andere lengte, de komende twee weken', summary, alternative, answerless, preview, scope, programAfter }: ProposalSheetProps) {
  const { plannedSessions, templates: ctxTemplates, program: programNow, respondToAdvice, planPreviewPass: contextPass } = useAppData();
  // A fixed appointment of a sport that does not count yet is new in this proposal: show it by its name.
  const templates = useMemo(() => withSportNames(ctxTemplates), [ctxTemplates]);
  const program = programAfter ?? programNow;
  const planPreviewPass = previewPass ?? contextPass;
  const [busy, setBusy] = useState(false);
  // While Akkoord runs, the back button and a tap beside the sheet wait for it
  // (Warden Planning punt 11); the wait itself has a limit (applyHorizonPlan).
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, () => !busy);
  // With more than one option: the chosen one drives the week shown and Akkoord.
  const [choice, setChoice] = useState(0);
  const chosen = advice.options?.[choice]?.proposal ?? advice.proposal;
  const data = useMemo(() => preview ?? (chosen ? withDurationScope(scope, () => previewProposal(chosen.changes, plannedSessions, templates, planPreviewPass, leave, program)) : { moves: [], weeks: [] }), [preview, chosen, plannedSessions, templates, planPreviewPass, leave, scope, program]);
  // Nooit Akkoord naast een lege lijst, nooit "er verandert niets" naast Akkoord als het voorstel iets doet.
  const answer = sheetAnswer({ answerless, items: chosen?.changes ?? [], data, extraLines: extraLines?.length ?? 0 });
  const byId = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const listed = listUntil ? data.moves.filter((m) => (m.from ?? m.to ?? '') <= listUntil) : data.moves;
  // Counted from the proposal's own items, so the total is the real number of changes.
  const later = listUntil && chosen ? chosen.changes.filter((c) => c.action !== 'keep' && (c.fromDate ?? c.toDate ?? '') > listUntil).length : 0;
  const today = todayISO();
  const fatigueInputs = useLegFatigueInputs();
  // A test or race this proposal moves: how fresh the legs are there, now and after.
  const freshness = useMemo(() => {
    if (!chosen) return undefined;
    const item = chosen.changes.find((c) => c.action === 'move' && c.plannedSessionId && idIsTestOrRace(plannedSessions.find((s) => s.id === c.plannedSessionId)?.templateId ?? '', templates));
    if (!item?.toDate) return undefined;
    const kind = testOrRaceKind(plannedSessions.find((s) => s.id === item.plannedSessionId)!.templateId, templates);
    const after = planPreviewPass(applyPlanChangeItems(chosen.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions);
    const at = legFatigueOn(item.toDate, { ...fatigueInputs, plannedSessions: after });
    return { kind, date: item.toDate, index: at.index, status: fatigueStatus(at, kind) } as const;
  }, [chosen, plannedSessions, templates, fatigueInputs, planPreviewPass]);

  // Stil, zonder knop: hoe vermoeid je benen ongeveer zijn op de dag waar een zware beendag of harde training heen gaat.
  // Gerekend op de eindstand van het voorstel (alle items toegepast), niet op de planning van nu.
  const endState = useMemo(() => (chosen ? planPreviewPass(applyPlanChangeItems(chosen.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions) : undefined), [chosen, plannedSessions, planPreviewPass]);
  const legNotes = useLegMoveNotes((chosen?.changes ?? []).filter((c) => c.action === 'move').map((c) => ({ sessionId: c.plannedSessionId, toDate: c.toDate })), endState);

  const minutes = (e: PreviewEntry, date: string) => {
    if (e.type === 'recovery') return undefined;
    if (e.plannedMinutes) return e.plannedMinutes;
    const t = byId.get(e.templateId);
    return t ? withDurationScope(scope, () => resolveVariantDuration(t, 'full', date, program)) : undefined;
  };

  // Per option: how fresh the legs are on the test or race day it gives.
  const optionFreshness = useMemo(() => (advice.options ?? []).map((o) => {
    const item = o.proposal.changes.find((c) => c.action === 'move' && idIsTestOrRace(plannedSessions.find((x) => x.id === c.plannedSessionId)?.templateId ?? '', templates));
    if (!item?.toDate) return undefined;
    const kind = testOrRaceKind(plannedSessions.find((x) => x.id === item.plannedSessionId)!.templateId, templates);
    const after = planPreviewPass(applyPlanChangeItems(o.proposal.changes.filter((c) => c.action !== 'replace'), plannedSessions, previewIds(), { by: 'proposal', at: 'preview' }).sessions);
    const at = legFatigueOn(item.toDate, { ...fatigueInputs, plannedSessions: after });
    return { index: at.index, status: fatigueStatus(at, kind) };
  }), [advice, plannedSessions, templates, fatigueInputs, planPreviewPass]);

  async function respond(response: 'accepted' | 'declined') {
    setBusy(true);
    const option = advice.options?.[choice];
    try {
      if (onRespond) await onRespond(response === 'accepted' ? 'accepted' : 'declined');
      else await respondToAdvice(option ? { ...advice, proposal: option.proposal, effect: option.effect } : advice, response);
    } catch (err) {
      console.error('Voorstel beantwoorden mislukt:', err);
    } finally {
      setBusy(false);
      requestClose();
    }
  }

  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={busy ? undefined : requestClose}>
        <div ref={sheetRef} className={`relative flex max-h-[88vh] w-full max-w-md flex-col ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <Card className="flex min-h-0 flex-col rounded-b-none border-b-0 p-0!">
            <SheetGrip />

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-6">
              <Eyebrow>{eyebrow}</Eyebrow>
              <h3 className="mt-1 font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{advice.title}</h3>
              {summary && <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{summary}</p>}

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

              {data.moves.length > 0 && (
                <div className="mt-4 flex flex-col gap-2.5 rounded-xl border p-3.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
                  {listed.map((m, i) => <MoveLine key={i} move={m} />)}
                  {later > 0 && (
                    <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
                      {listed.length > 0 ? 'En nog' : 'In de weken daarna'} <span className="tabular-nums">{later}</span> {later === 1 ? 'wijziging' : 'wijzigingen'}{listed.length > 0 ? ' in de weken daarna' : ''}, steeds op dezelfde manier.
                    </p>
                  )}
                </div>
              )}

              {legNotes.map((n) => (
                <p key={n.line} className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
                  {n.line} {n.explain}
                </p>
              ))}

              {extraLines && extraLines.length > 0 && (
                <div className="mt-3 flex flex-col gap-1.5 rounded-xl border px-3.5 py-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
                  <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{extraTitle}</p>
                  {extraLines.slice(0, 8).map((l) => <p key={l} className="text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{l}</p>)}
                  {extraLines.length > 8 && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>En nog <span className="tabular-nums">{extraLines.length - 8}</span> andere.</p>}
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

              {data.weeks.map((w) => (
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

function MoveLine({ move }: { move: PreviewMove }) {
  const restCopy = useRestCopy();
  const removed = move.action === 'remove';
  const name = move.rest ? restCopy.title : move.name;
  return (
    <div className="flex items-start gap-3 text-sm">
      <Glyph kind={move.action} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="font-medium" style={{ color: removed ? 'var(--color-ink-dim)' : 'var(--color-ink)', textDecoration: removed ? 'line-through' : undefined }}>{name}</span>
        <span className="mt-0.5 block text-xs tabular-nums">
          {removed ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.from!)} · vervalt</span>
          ) : move.action === 'reset' ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · weer zoals het plan</span>
          ) : move.action === 'length' ? (
            <>
              <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · </span>
              <span style={{ color: 'var(--color-ink)' }}>{move.minutes !== undefined ? `${move.minutes} minuten` : 'de gewone lengte'}</span>
            </>
          ) : move.action === 'mark' ? (
            <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · {move.leaveOn ? 'hoort nu bij je vakantie of tocht' : 'hoort niet meer bij je vakantie of tocht'}</span>
          ) : move.action === 'change' ? (
            <>
              <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.to!)} · wordt </span>
              <span style={{ color: 'var(--color-ink)' }}>{move.newName}</span>
            </>
          ) : (
            <>
              {move.from && <span style={{ color: 'var(--color-ink-dim)' }}>{short(move.from)}</span>}
              {move.from && <span className="mx-1.5 inline-block align-[-2px]" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={14} /></span>}
              <span style={{ color: 'var(--color-ink)' }}>{short(move.to!)}</span>
              {move.isNew && move.minutes !== undefined && <span style={{ color: 'var(--color-ink-dim)' }}> · {move.minutes} min</span>}
              {move.rest && move.action === 'add' && restCopy === REST_DAY_COPY.rest && <span style={{ color: 'var(--color-ink-dim)' }}> · wandelen mag</span>}
            </>
          )}
        </span>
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

// A training as a card, like in Week: a coloured dot for the kind of
// training, the name, the minutes; what changes gets its own state.
function EntryCard({ entry, minutes, afterTest }: { entry: PreviewEntry; minutes?: number; afterTest?: boolean }) {
  const restCopy = useRestCopy();
  const rest = entry.type === 'recovery';
  const struck = entry.change === 'weg' || entry.change === 'vervalt';
  const highlighted = entry.change === 'hierheen' || entry.change === 'nieuw' || entry.change === 'anders';
  const note = entry.change === 'hierheen' && entry.otherDate ? `van ${short(entry.otherDate)}`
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

// De wijzigingen van een voorstel als lijst, zonder het blad met de week: een regel per wijziging
// (pictogram, naam, "do 29 okt > zo 1 nov", "wordt Testloop 5 km", "vervalt"). Dezelfde regels als
// bovenaan "Zo ziet je week eruit", zodat het advies en het voorstel hetzelfde laten zien.
export function ProposalChangeList({ proposal }: { proposal: PlanChangeProposal }) {
  const { plannedSessions, templates: ctxTemplates, planPreviewPass, program } = useAppData();
  const templates = useMemo(() => withSportNames(ctxTemplates), [ctxTemplates]);
  const data = useMemo(() => previewProposal(proposal.changes, plannedSessions, templates, planPreviewPass, undefined, program), [proposal, plannedSessions, templates, planPreviewPass, program]);
  if (data.moves.length === 0) return null;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border p-3.5" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}>
      {data.moves.map((m, i) => <MoveLine key={i} move={m} />)}
    </div>
  );
}
