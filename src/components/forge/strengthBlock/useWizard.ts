// The state of the Krachtblok page. The draft lives in memory and sessionStorage and nothing goes to the database
// before Akkoord. The calculation is in strengthBlockWizard/ and strengthBlockDraft.ts; this only connects.
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { activeStrengthStrategy, newBlockStart } from '../../../engine/forge/program/strengthProgram';
import { StrengthProgramStrategiesRepo } from '../../../storage/core/database';
import { strengthBlockView } from '../../../engine/forge/program/strengthBlock';
import { blockEffect } from '../../../engine/forge/program/strengthBlockChange';
import { computeStrengthPlacementPlan } from '../../../engine/forge/program/strengthScheduling';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import {
  draftPreview, draftStrategy, draftStrengthModel, draftTemplates, legsComeBack, otherWeek, resolveLayout, settledWeeks, type StrengthBlockDraft,
} from '../../../engine/forge/program/strengthBlockDraft';
import { acceptOn, conceptDiffers, conceptStore, initialConcept, sameDraft, startNotes, type HeldConcept, type WizardConcept } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { layoutRows, MAX_DAYS, settleLayout, strengthAttendance } from '../../../engine/forge/program/strengthBlockWizard/wizardTrainings';
import { fittedConcept, planHoldsBlock, roomForMore, roomLine, roomWithMemory, type RoomLine } from '../../../engine/forge/program/strengthBlockWizard/blockRoom';
import { shownWeek } from '../../../engine/forge/program/strengthBlockWizard/wizardContext';
import { settleLevels } from '../../../engine/forge/program/strengthBlockWizard/wizardFocus';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, acceptStrengthBlock, strengthBlockStorageDeps } from '../../../storage/forge/strengthBlockAccept';
import { clearConcept, conceptBase, loadConcept, saveConcept } from '../../../utils/strengthBlockConcept';
import { isLegHeavyTemplate } from '../../../engine/planning/scheduler';
import { isStrengthTemplate } from '../../../engine/forge/program/strengthTraining';
import { makeId } from '../../../utils/id';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import { runChanges, weekBars, weekWithBlock } from '../../../engine/forge/program/strengthBlockWizard/weekBars';
import { applyPlanChangeItems } from '../../../engine/planning/proposalEngine';
import { currentTrainingSets, weekValue } from '../../../engine/forge/muscles/muscleBudget';
import { setsOf } from '../../../engine/forge/program/prescribedSets';
import { muscleVolumeByWeek } from '../../../engine/forge/muscles/muscleVolume';
import { fixedSetsStay, rampEntryFor, rampPreview, withRampKept } from '../../../engine/forge/program/strengthRamp';
import { planningAvailability } from '../../../engine/week/timeBudget';
import { useDraftContext } from './useDraftContext';
import type { StrengthAim } from '../../../engine/forge/program/strengthSettings/strengthChoices';

/**
 * `silent`: a second tap while the first Akkoord still runs; the screen says nothing about it, because the button is
 * already on Bezig. `merged`: the proposal updated the block of a moment ago instead of making a new one.
 */
export type AcceptOutcome = { saved: true; newBlock: boolean; weeksChanged: number; blockId: string; merged: boolean; stamp?: string } | { saved: false; note: string; silent?: boolean };

/**
 * `aim`: the proposal opens on this aim, whatever the settings say (the goal Sterker worden). `apart`: the draft is
 * not the one of the page Krachtblok, so it is neither read from nor kept in sessionStorage.
 */
export interface WizardStart { aim?: StrengthAim; apart?: boolean }

export function useWizard(start: WizardStart = {}) {
  const app = useAppData();
  const { settings, templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, activateStrengthProgram, updateSettings, loading, bootError } = app;
  const today = todayISO();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const model = settings.strengthModel;
  const view = useMemo(
    () => strengthBlockView({ strategies: strengthProgramStrategies, templates, strengthModel: model, caps: settings, today }),
    [strengthProgramStrategies, templates, model, settings, today],
  );
  const over = Boolean(view.overSince);
  const running = Boolean(strategy) && !over;
  const base = conceptBase(strategy?.id);
  const ready = !loading && !bootError;

  // The draft starts only when the data is there: a kept draft of this block, else the present block. Only a choice
  // makes it a draft of your own. It remembers which block it belongs to, so after Akkoord it no longer counts.
  const [held, setHeld] = useState<HeldConcept | undefined>(undefined);
  const edited = held && held.base === base ? held.concept : undefined;
  const [reset, setReset] = useState(0);
  const stored = useMemo(() => {
    // Read again after Weggooien.
    void reset;
    return ready && !start.apart ? loadConcept(base) : undefined;
  }, [ready, base, reset, start.apart]);
  const adjusts = running && (edited ?? stored)?.blockChoice !== 'new' ? strategy : undefined;
  const ctx = useDraftContext(model, today, { strategy, over, adjusts });
  const names = useMemo(() => new Map(templates.map((t) => [t.id, t.name])), [templates]);

  const aim = resolveStrengthSettings(model).strengthAim;
  const availability = useMemo(() => planningAvailability(goalEngineConfig.availability, settings.restDay), [goalEngineConfig.availability, settings.restDay]);
  const hasRoom = useMemo(() => roomWithMemory({
    ctx, current: strategy, asNew: !adjusts, templates, planned: plannedSessions, availability, today, goalOverviews, program,
    sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference, leave: settings.leavePeriods,
  }), [ctx, strategy, adjusts, templates, plannedSessions, availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference, settings.leavePeriods]);
  const initial = useMemo(() => initialConcept({ strategy, over, aim, templates, model, ctx, hasRoom }), [strategy, over, aim, templates, model, ctx, hasRoom]);
  // The block of now stays `initial`, so another aim counts as a change that Akkoord stores.
  const opens = useMemo((): WizardConcept => {
    if (!start.aim || start.aim === initial.draft.aim) return initial;
    const draft = { ...initial.draft, aim: start.aim };
    const s = settleLevels(draft, ctx);
    return { ...initial, draft: { ...draft, levels: s.levels }, notes: [...new Set([...initial.notes, ...s.notes])] };
  }, [initial, start.aim, ctx]);

  const planHolds = useMemo(() => !!adjusts && planHoldsBlock(adjusts, plannedSessions, today, settings.leavePeriods, adjusts.plannedEndDate), [adjusts, plannedSessions, today, settings.leavePeriods]);

  const concept = useMemo((): WizardConcept | undefined => {
    const c = ready ? edited ?? stored ?? opens : undefined;
    if (!c) return c;
    const weeks = settledWeeks(c.draft.weeks, running && c.blockChoice !== 'new' ? strategy : undefined, today);
    const settled = weeks === c.draft.weeks ? c : { ...c, draft: { ...c.draft, weeks } };
    // Never a number the planner has no day for. The block of now stays as long as the plan really
    // holds it and Akkoord would keep its trainings.
    if (planHolds && !initial.adjusted && sameDraft(settled.draft, initial.draft, ctx) && !otherWeek(settled.draft, ctx)) return settled;
    return fittedConcept(settled, hasRoom, ctx);
  }, [ready, edited, stored, initial, opens, running, strategy, today, ctx, planHolds, hasRoom]);

  // Only what differs from the present block is kept. Automatisch equals the layout it resolves to (sameDraft with
  // ctx).
  const differs = concept ? conceptDiffers({ concept, initial, ctx }) : false;
  useEffect(() => {
    if (start.apart) return;
    const action = conceptStore(held, base, differs);
    if (action === 'save' && held) saveConcept(held.concept, base);
    else if (action === 'clear') clearConcept();
  }, [held, differs, base, start.apart]);

  const set = useCallback((next: StrengthBlockDraft, blockChoice?: 'adjust' | 'new', askedLayout?: boolean) => {
    setHeld((prev) => {
      const c = (prev && prev.base === base ? prev.concept : undefined) ?? stored ?? opens;
      const rows = layoutRows({ draft: next, ctx, current: strategy, over, names });
      // Own trainings that did not fit come back with the number, unless you chose a layout since, or asked for
      // Automatisch with a button.
      const wanted = !askedLayout && c.keepLost && next.layout === c.draft.layout ? 'keep' : next.layout;
      const l = settleLayout({ ...next, layout: wanted }, rows.filter((r) => !r.disabled).map((r) => r.value));
      // The step hands back the weeks it shows. Only another number is a choice, or the 8 of a new block would become
      // the length of the running one.
      const weeks = next.weeks === concept?.draft.weeks ? c.draft.weeks : next.weeks;
      let draft: StrengthBlockDraft = { ...next, weeks, layout: l.layout };
      const s = settleLevels(draft, ctx);
      draft = { ...draft, levels: s.levels };
      // The first line ("Je traint nu 6 keer") stays until number and layout are really chosen.
      const notes = [...new Set([...startNotes(initial, draft), ...(l.note ? [l.note] : []), ...s.notes])];
      const choice = blockChoice ?? c.blockChoice;
      return { base, concept: { draft, notes, ...(choice ? { blockChoice: choice } : {}), ...(wanted === 'keep' && l.layout !== 'keep' ? { keepLost: true as const } : {}) } };
    });
  }, [ctx, strategy, over, names, stored, initial, opens, base, concept?.draft.weeks]);

  const setBlockChoice = useCallback(
    (choice: 'adjust' | 'new') => setHeld((prev) => ({ base, concept: { ...((prev && prev.base === base ? prev.concept : undefined) ?? stored ?? opens), blockChoice: choice } })),
    [stored, opens, base],
  );

  const discard = useCallback(() => {
    if (!start.apart) clearConcept();
    setHeld(undefined);
    setReset((n) => n + 1);
  }, [start.apart]);

  // The id of a new block. A fresh one after every Akkoord, or a second Nieuw blok overwrites the block just made.
  const [newId, setNewId] = useState(() => makeId('strength'));
  const asNew = !running || concept?.blockChoice === 'new';
  const draft = concept?.draft;
  const preview = useMemo(() => (draft ? draftPreview(draft, ctx) : undefined), [draft, ctx]);

  // The build-up lets the block begin at your real volume and is part of the Akkoord. There is none with the setting
  // off or when you already are at the full volume.
  const settingsNow = resolveStrengthSettings(model);
  const [rampChoice, setRampChoice] = useState<'opbouw' | 'vol'>('opbouw');
  const weeks = useMemo(() => muscleVolumeByWeek(sessionLogs), [sessionLogs]);
  const attendance = useMemo(() => strengthAttendance(sessionLogs, today), [sessionLogs, today]);
  // With a number of sets you fixed there is no other build-up to choose.
  const keepFixed = Boolean(draft && strategy && fixedSetsStay(model?.forgePlan?.[strategy.id], { asNew, sameTrainings: !otherWeek(draft, ctx) }));
  const ramp = useMemo(() => {
    if (!draft || !preview || !settingsNow.rampOn || keepFixed) return undefined;
    const byId = new Map(templates.map((t) => [t.id, t]));
    const slots = draft.layout === 'keep' && strategy
      ? strategy.sessionTemplateIds.slice(0, Math.round(strategy.sessionsPerWeek)).map((id) => byId.get(id)?.exercises ?? [])
      : preview.week.days.map((d) => d.slots);
    // Limited per training as well, from the median of your work sets per training.
    const trainingStart = currentTrainingSets(sessionLogs, today);
    const entry = rampEntryFor({ weeks, today, full: weekValue(slots), at: new Date().toISOString(), ...(trainingStart !== undefined ? { trainingStart } : {}) });
    return entry ? { entry, ...rampPreview(entry, settingsNow.rampStep, slots.map(setsOf)), step: settingsNow.rampStep } : undefined;
  }, [draft, preview, keepFixed, settingsNow.rampOn, settingsNow.rampStep, templates, strategy, weeks, today, sessionLogs]);

  // The block as Akkoord stores it: the generated trainings, the block with the resolved layout and the settings.
  const proposal = useMemo(() => {
    if (!draft || !preview) return undefined;
    const id = asNew ? newId : (strategy?.id ?? newId);
    const made = draftTemplates({ draft, week: preview.week, blockId: id, existingIds: templates.map((t) => t.id) });
    const layout = resolveLayout(draft, ctx);
    const start = newBlockStart({ templateIds: draft.layout === 'keep' ? strategy?.sessionTemplateIds ?? [] : made.map((t) => t.id), planned: plannedSessions, today });
    const block = draftStrategy({
      draft, current: strategy, over: asNew, templateIds: made.map((t) => t.id), today, id: newId, now: new Date().toISOString(),
      ...(layout ? { layout } : {}),
      weekdays: preview.week.days.map((d) => d.weekday),
      start,
    });
    const now = new Date().toISOString();
    const chosen = draftStrengthModel(model, draft, block.id, today, keepFixed ? undefined : ramp && rampChoice === 'opbouw' ? { ...ramp.entry, from: mondayOfWeek(start) } : null, ctx.blockLevel, keepFixed ? undefined : now, preview.week.r);
    // The row and the build-up stay as they are, so nothing is kept beside them: Hervatten would not reach that.
    const strengthModel = keepFixed ? chosen : withRampKept({ model: chosen, before: model, from: strategy?.id, to: block.id, same: false, start, weeks, today, now });
    return { templates: made, strategy: block, strengthModel };
  }, [draft, preview, asNew, newId, strategy, templates, ctx, today, model, ramp, keepFixed, rampChoice, plannedSessions, weeks]);

  // Without a block, or with one that is over, it is always a new block. When putting back after a failed Akkoord did
  // not fully work, Akkoord stays off until the page opens again.
  const [halfFailed, setHalfFailed] = useState(false);
  const changed = acceptOn({ concept, initial, ctx, running });
  const canAccept = changed && !halfFailed;
  // Other trainings while you changed nothing: the overview says why.
  const why = changed && running && draft && !differs ? (legsComeBack(draft, ctx) ? 'runs' as const : 'around' as const) : undefined;

  // What it means for your planning is the same decision Akkoord carries out (activateStrengthProgram).
  const planned = useMemo(() => {
    if (!proposal || !changed) return undefined;
    const allTemplates = [...templates, ...proposal.templates];
    const plan = computeStrengthPlacementPlan(proposal.strategy, plannedSessions, allTemplates, availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference, settings.leavePeriods);
    return { allTemplates, changes: plan.changes };
  }, [proposal, changed, templates, plannedSessions, availability, settings.leavePeriods, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program]);
  const runs = useMemo(
    () => (planned ? runChanges(planned.changes, plannedSessions, planned.allTemplates) : { gone: 0, moved: 0 }),
    [planned, plannedSessions],
  );
  const effect = useMemo(() => {
    if (!proposal || !planned) return undefined;
    const { allTemplates } = planned;
    const before = running && strategy ? (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))) : [];
    const picked = proposal.strategy.sessionTemplateIds.slice(0, proposal.strategy.sessionsPerWeek);
    // Without a running block the strength trainings that still stand in the plan go: the plan takes them off.
    const offThePlan = [...new Set(planned.changes.flatMap((c) => {
      const id = c.action === 'remove' ? plannedSessions.find((s) => s.id === c.plannedSessionId)?.templateId : undefined;
      const t = id === undefined ? undefined : allTemplates.find((x) => x.id === id);
      return t && isStrengthTemplate(t) ? [t.id] : [];
    }))];
    return blockEffect({
      changes: planned.changes, sessions: plannedSessions, templates: allTemplates, pickedIds: picked,
      addedIds: picked.filter((x) => !before.includes(x)), removedIds: (before.length > 0 ? before : offThePlan).filter((x) => !picked.includes(x)), asOf: today, end: proposal.strategy.plannedEndDate,
      heavyLegIds: allTemplates.filter((t) => picked.includes(t.id) && isLegHeavyTemplate(t)).map((t) => t.id),
    });
  }, [proposal, planned, plannedSessions, today, running, strategy]);

  // The first week the block reaches, with strength and the other trainings as the planner lays them out.
  const week = useMemo(() => {
    if (!proposal || !preview) return undefined;
    // The ids are only for this picture; nothing is stored.
    let n = 0;
    const sessions = planned ? applyPlanChangeItems(planned.changes, plannedSessions, () => `preview-${(n += 1)}`).sessions : plannedSessions;
    // Unchanged, the calendar holds the trainings of the running block, not the ones this proposal would make.
    const ids = running && !changed && strategy ? strategy.sessionTemplateIds ?? [] : proposal.strategy.sessionTemplateIds;
    const monday = weekWithBlock({ sessions, monday: shownWeek(sessions, today, program), ids: new Set(ids) });
    return { monday, days: weekBars({ sessions, templates: planned?.allTemplates ?? [...templates, ...proposal.templates], monday, program }) };
  }, [proposal, preview, planned, plannedSessions, templates, today, program, running, changed, strategy]);

  // The number the plus goes to, and why not one more. The planner answers it, so the tap is drawn first.
  const drawn = useDeferredValue(draft);
  const room = useMemo((): ({ more: number | undefined } & Partial<RoomLine>) | undefined => {
    if (!drawn || !week) return undefined;
    const fits = changed ? hasRoom(drawn) : planHolds || hasRoom(drawn);
    if (fits && (drawn.days >= MAX_DAYS || roomForMore(drawn, hasRoom, ctx))) return { more: drawn.days < MAX_DAYS ? drawn.days + 1 : undefined };
    // Back to the block of now is always open, also when the planner could not make it again.
    const now = initial.draft.days;
    const back = drawn.days < now && (concept?.keepLost === true || (planHolds && sameDraft({ ...drawn, days: now }, initial.draft, ctx)));
    return { more: back ? now : undefined, ...roomLine({ days: drawn.days, fits, week: week.days, allowedDays: availability.allowedDays }) };
  }, [drawn, week, hasRoom, ctx, changed, availability, planHolds, initial, concept?.keepLost]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const accepting = useRef(false);
  useEffect(() => () => { alive.current = false; }, []);

  /** `joins`: the change of a goal stored a moment ago in the same Akkoord; the notices become one. */
  async function accept(joins?: string): Promise<AcceptOutcome> {
    // A ref and not only `busy`: two taps before the next render would both still see "not busy".
    if (busy || accepting.current) return { saved: false, note: '', silent: true };
    if (!proposal || !canAccept) return { saved: false, note: ACCEPT_FAILED };
    accepting.current = true;
    setBusy(true);
    try {
      const result = await acceptStrengthBlock(
        { templates: proposal.templates, strategy: proposal.strategy, strengthModel: proposal.strengthModel, previousModel: model },
        strengthBlockStorageDeps({ updateSettings, activate: activateStrengthProgram, ...(joins ? { joins } : {}) }),
      );
      if (!result.saved) {
        if (result.note === ACCEPT_FAILED_HALF && alive.current) setHalfFailed(true);
        // A late step of this attempt is still cleaned up; with the same id that would delete a training of the next one.
        if (alive.current) setNewId(makeId('strength'));
        return { saved: false, note: result.note };
      }
      // Everything of the old block goes: sessionStorage, memory, the copy that was read and the id. The page stays
      // mounted, or the effect above would keep the draft again, the back button would show it, or a second Nieuw
      // blok would overwrite this block.
      if (!start.apart) clearConcept();
      if (alive.current) {
        setHeld(undefined);
        setReset((n) => n + 1);
        setNewId(makeId('strength'));
      }
      const stored = activeStrengthStrategy(await StrengthProgramStrategiesRepo.getAll().catch(() => []));
      const merged = Boolean(stored) && stored!.id !== proposal.strategy.id;
      return { saved: true, newBlock: asNew && !merged, weeksChanged: effect?.weeksChanged ?? 0, blockId: stored?.id ?? proposal.strategy.id, merged, ...(stored ? { stamp: stored.updatedAt } : {}) };
    } catch {
      return { saved: false, note: ACCEPT_FAILED };
    } finally {
      accepting.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return {
    ready, bootError, loading, concept, draft, set, setBlockChoice, discard, ctx, names, view, strategy, over, running, asNew, changed, why, preview, proposal, effect, runs, canAccept,
    busy, accept, today, refresh: app.refresh, ramp, rampChoice, setRampChoice, attendance, week, room,
  };
}

export type Wizard = ReturnType<typeof useWizard>;
