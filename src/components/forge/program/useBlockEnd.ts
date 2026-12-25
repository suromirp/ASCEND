// Collects what the proposal at the end of a block needs (engine/planning/blockEnd.ts) and carries out the answers:
// Akkoord, or Liever niet, which lets the block run four weeks longer and leaves the planning alone. The separate
// proposals for a light week and for an easy restart after a break go the same way.
import { useMemo, useRef, useEffect, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import {
  BLOCK_END_SAVE_CHECK, BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_HALF, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND, blockEndLight, blockEndView, lightAccepted, lightDeclined,
} from '../../../engine/planning/blockEnd';
import { focusNow, nextBlock, nextDraft, type NextFocus } from '../../../engine/planning/blockNext';
import { currentTrainingSets, weekValue } from '../../../engine/forge/muscles/muscleBudget';
import { muscleVolumeByWeek } from '../../../engine/forge/muscles/muscleVolume';
import { rampEntryFor } from '../../../engine/forge/program/strengthRamp';
import { acceptLevelProposal } from '../../../engine/forge/program/strengthLevel';
import { useDraftContext } from '../strengthBlock/useDraftContext';
import { resolveFigure } from '../../../engine/settings/figureSettings';
import { levelProposalView } from '../../../engine/forge/program/levelSheet';
import { lightLevels } from '../../../engine/forge/program/lightWeek';
import { eventDaysAhead, varietyChanges, varietyProposal, type VarietyRow } from '../../../engine/forge/program/blockVariety';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import { restartAccepted, restartDeclined } from '../../../engine/forge/program/restartAfterBreak';
import { blockEffect, otherTrainings } from '../../../engine/forge/program/strengthBlockChange';
import { milestoneFigure } from '../../../engine/forge/program/strengthMilestones';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { planHoldsBlock, roomWithMemory } from '../../../engine/forge/program/strengthBlockWizard/blockRoom';
import { isLegHeavyTemplate } from '../../../engine/planning/scheduler';
import { computeStrengthPlacementPlan } from '../../../engine/forge/program/strengthScheduling';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { LIGHT_PLAN_OFF } from '../../../engine/forge/program/strengthSettings/forgePlan';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptStrengthBlock, strengthBlockStorageDeps } from '../../../storage/forge/strengthBlockAccept';
import { blockEndAcceptChange, blockEndDeclineChange, HalfWrittenError, writeBlockEndDecline, writeLightChange } from '../../../storage/planning/blockEndWrite';
import { writeStrengthPatch } from '../../../storage/forge/strengthPatchWrite';
import { conceptBase, hasConcept } from '../../../utils/strengthBlockConcept';
import { makeId } from '../../../utils/id';
import { todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { useStrengthMilestones } from './useStrengthMilestones';
import { planningAvailability } from '../../../engine/week/timeBudget';

const REFRESH_MS = 8000;
// Above the 15 s of the storage plus taking over the result.
const BLOCK_END_GUARD_MS = 25000;

/**
 * What acceptStrengthBlock says, in the words of this sheet. While putting back still runs it never says "Er is niets
 * veranderd".
 */
export function acceptNote(note: string): string {
  if (note === ACCEPT_FAILED_HALF) return BLOCK_END_SAVE_HALF;
  if (note === ACCEPT_FAILED_PENDING) return BLOCK_END_SAVE_CHECK;
  return BLOCK_END_SAVE_FAILED;
}

export type BlockEndOutcome = { done: true } | { done: false; note: string };

export function useBlockEnd() {
  const app = useAppData();
  const { settings, templates, plannedSessions, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, sessionLogs, injuryNotes, trainingGoals, activateStrengthProgram, updateSettings, refresh } = app;
  const today = todayISO();
  const model = useMemo(() => normalizeStrengthSettings(settings.strengthModel), [settings.strengthModel]);
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const { state } = useStrengthMilestones();
  // Without the milestones the story still opens, only without that page.
  const rows = useMemo(() => (state.phase === 'ready' ? state.rows : state.phase === 'failed' ? [] : undefined), [state]);
  const on = strengthTrainingOn(settings);
  // While the wizard has a draft for this block, the separate proposals wait. Read at every render.
  const conceptOpen = hasConcept(conceptBase(strategy?.id));

  const view = useMemo(() => {
    if (!on || !rows) return undefined;
    // The example of the easy restart uses the exercises Forge gives that day.
    const slotsFor = (templateId: string, date: string) => {
      const t = templates.find((x) => x.id === templateId);
      return t ? forgeSlotsFor(t, model, date) : [];
    };
    return blockEndView({
      strategies: strengthProgramStrategies, templates, model: settings.strengthModel, logs: sessionLogs, levels: lightLevels(model, sessionLogs, today),
      today, conceptOpen, ...(program ? { program } : {}), leave: settings.leavePeriods, planned: plannedSessions, slotsFor,
    });
  }, [on, rows, strengthProgramStrategies, templates, settings.strengthModel, settings.leavePeriods, model, sessionLogs, today, conceptOpen, program, plannedSessions]);

  // A higher level goes along with the same Akkoord at the end of a block.
  const level = useMemo(
    () => (view?.kind === 'blokeinde' && rows ? levelProposalView({ settings: model, logs: sessionLogs, rows, figure: milestoneFigure(resolveFigure(settings)), today }) : undefined),
    [view, rows, model, sessionLogs, settings, today],
  );

  const [newId, setNewId] = useState(() => makeId('strength'));
  // The emphasis of the next block; until you choose, the one you have. The new block counts with your new level.
  const nextModel = useMemo(() => (level ? acceptLevelProposal(model, level.proposal, today) : model), [model, level, today]);
  const ctx = useDraftContext(nextModel, today, { strategy, over: true });
  const now = focusNow(strategy ? model?.forgePlan?.[strategy.id] : undefined);
  const [picked, setPicked] = useState<{ blockId: string; choice: NextFocus } | undefined>(undefined);
  const choice = picked && picked.blockId === strategy?.id ? picked.choice : now;
  // You tapped a group since you came here, so it goes before the draft of the wizard.
  const chosen = picked?.blockId === strategy?.id && picked !== undefined;
  const chooseFocus = (to: NextFocus) => { if (strategy) setPicked({ blockId: strategy.id, choice: to }); };
  const atEnd = view?.kind === 'blokeinde';
  const availability = useMemo(() => planningAvailability(goalEngineConfig.availability, settings.restDay), [goalEngineConfig.availability, settings.restDay]);
  const hasRoom = useMemo(() => roomWithMemory({
    ctx, current: strategy, asNew: true, templates, planned: plannedSessions, availability, today, goalOverviews, program,
    sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference, leave: settings.leavePeriods,
  }), [ctx, strategy, templates, plannedSessions, availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference, settings.leavePeriods]);
  const draft = useMemo(() => (atEnd && strategy ? nextDraft({ old: strategy, templates, model, ctx, hasRoom }) : undefined), [atEnd, strategy, templates, model, ctx, hasRoom]);
  const block = useMemo(
    () => (draft && strategy ? nextBlock({ choice, now, old: strategy, draft, ctx, templates, id: newId, today, at: new Date().toISOString(), planned: plannedSessions, held: planHoldsBlock(strategy, plannedSessions, today, settings.leavePeriods) }) : undefined),
    [draft, strategy, choice, now, ctx, templates, newId, today, plannedSessions, settings.leavePeriods],
  );
  const next = block?.strategy;
  const allTemplates = useMemo(() => (block && block.templates.length > 0 ? [...templates, ...block.templates] : templates), [templates, block]);
  // New trainings can ask more sets than you do now, so they build up as in the wizard.
  const ramp = useMemo(() => {
    if (!block?.preview || !resolveStrengthSettings(model).rampOn) return undefined;
    const trainingStart = currentTrainingSets(sessionLogs, today);
    return rampEntryFor({ weeks: muscleVolumeByWeek(sessionLogs), today, start: block.strategy.startDate, full: weekValue(block.preview.week.days.map((d) => d.slots)), at: new Date().toISOString(), ...(trainingStart !== undefined ? { trainingStart } : {}) });
  }, [block, model, sessionLogs, today]);

  // What it means for your planning is the same decision Akkoord carries out (activateStrengthProgram).
  const effect = useMemo(() => {
    if (!next || !strategy) return undefined;
    const plan = computeStrengthPlacementPlan(next, plannedSessions, allTemplates, availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference, settings.leavePeriods);
    const before = (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek)));
    const ids = next.sessionTemplateIds.slice(0, next.sessionsPerWeek);
    const others = otherTrainings({ changes: plan.changes, sessions: plannedSessions, templates: allTemplates, blockIds: [...before, ...ids] });
    return { others, ...blockEffect({
      changes: plan.changes, sessions: plannedSessions, templates: allTemplates, pickedIds: ids,
      addedIds: ids.filter((x) => !before.includes(x)), removedIds: before.filter((x) => !ids.includes(x)), asOf: today, end: next.plannedEndDate,
      heavyLegIds: allTemplates.filter((t) => ids.includes(t.id) && isLegHeavyTemplate(t)).map((t) => t.id),
    }) };
  }, [next, strategy, plannedSessions, allTemplates, availability, settings.leavePeriods, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program]);

  // The light week is the first one of the new block, which can start later than today.
  const light = useMemo(
    () => (next ? blockEndLight({ start: next.startDate, model, program, today }) : undefined),
    [next, model, program, today],
  );

  // Other exercises where two trainings look alike, over the trainings the new block really uses.
  const variety = useMemo(() => {
    if (!next) return [];
    const strength = resolveStrengthSettings(model);
    const trainings = next.sessionTemplateIds.slice(0, next.sessionsPerWeek).flatMap((id) => allTemplates.find((t) => t.id === id) ?? []);
    return varietyProposal({ trainings, model, on: strength.blockVariety, logs: sessionLogs, profile: strength.profile, injuries: injuryNotes, eventDays: eventDaysAhead({ goals: trainingGoals, planned: plannedSessions, templates, leave: settings.leavePeriods, today }), today });
  }, [next, model, templates, allTemplates, sessionLogs, injuryNotes, trainingGoals, plannedSessions, settings.leavePeriods, today]);

  const [busy, setBusy] = useState(false);
  // After a half write the answers stay off until Forge opens again.
  const [locked, setLocked] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // The screen takes over the storage: the empty patch reads what is there now. When that fails the sheet says that
  // the screen is behind. Liever niet at the end of a block changes the block too, so then everything is loaded
  // again.
  async function takeOver(all: boolean): Promise<BlockEndOutcome> {
    try {
      await withTimeout<unknown>(all ? refresh() : updateSettings({}), REFRESH_MS);
      return { done: true };
    } catch {
      return { done: false, note: BLOCK_END_SCREEN_BEHIND };
    }
  }

  // A safety net above the limits of the storage, so the sheet never stays on Bezig. The work can still run after it,
  // so `running` is freed only when it really ends and a second tap starts nothing beside it.
  const running = useRef(false);
  async function run(work: () => Promise<BlockEndOutcome>): Promise<BlockEndOutcome> {
    if (running.current) return { done: false, note: BLOCK_END_SAVE_SLOW };
    running.current = true;
    setBusy(true);
    const job = work();
    job.then(() => { running.current = false; }, () => { running.current = false; });
    try {
      return await withTimeout(job, BLOCK_END_GUARD_MS);
    } catch (err) {
      // After the limit the write can still succeed, so the text does not say that nothing changed.
      if (err instanceof HalfWrittenError) return { done: false, note: BLOCK_END_SAVE_HALF };
      return { done: false, note: err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED };
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  // `lightOn` is the switch at the end of a block; the separate proposal always gives a light week. Everything runs on
  // what is freshly stored, never on the model from memory.
  function accept(lightOn: boolean, swaps: readonly VarietyRow[] = []): Promise<BlockEndOutcome> {
    return run(async () => {
      if (!view || !strategy) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const day = todayISO();
      const now = new Date().toISOString();
      if (view.kind === 'licht') {
        // With the plan it is a setting, so the weeks follow the plan when that moves.
        if (view.withPlanLine) await writeStrengthPatch({ lightWithPlan: view.lightWeekStart });
        else await writeLightChange((m) => lightAccepted(m, view.blockId, day, now));
        return takeOver(false);
      }
      if (view.kind === 'herstart') {
        const restart = view.restart;
        if (!restart) return { done: false, note: BLOCK_END_SAVE_FAILED };
        await writeLightChange((m) => restartAccepted(m, restart, now));
        return takeOver(false);
      }
      if (!next || !block) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const change = blockEndAcceptChange({ oldId: strategy.id, newId: next.id, light: lightOn && view.lightOffered, lightRefused: !lightOn && view.lightOffered, start: next.startDate, today: day, now, logs: sessionLogs, ...(block.kind === 'same' ? {} : { chosen: { draft: block.draft, made: block.kind === 'made', ...(block.preview ? { heavyRunDays: block.preview.week.r } : {}), ...(ramp ? { ramp } : {}) } }), swaps: varietyChanges(swaps, sessionLogs, next.startDate > day ? next.startDate : day), ...(level ? { level: level.proposal } : {}), ...(view.restart ? { restart: view.restart } : {}) });
      const result = await acceptStrengthBlock({ templates: block.templates, strategy: next, change }, strengthBlockStorageDeps({ updateSettings, activate: activateStrengthProgram }));
      // Also after a failure: a late step of this attempt is still cleaned up, and with the same id that would delete a
      // training of the next attempt.
      if (alive.current) setNewId(makeId('strength'));
      if (result.saved) return { done: true };
      if (result.note === ACCEPT_FAILED_HALF) {
        // The block can be stored after all. The screen reads what is there, and a second Akkoord would lose the way back.
        if (alive.current) setLocked(true);
        await takeOver(true);
      }
      return { done: false, note: acceptNote(result.note) };
    });
  }

  // Liever niet at the end of a block also declines a level proposal, or that would come back at once as a separate
  // row. The separate proposal is not asked again for four weeks.
  function decline(): Promise<BlockEndOutcome> {
    return run(async () => {
      if (!view || !strategy) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const day = todayISO();
      if (view.kind === 'licht') {
        // Also after the question about the plan, or the ordinary question for the same week would follow at once.
        await writeLightChange((m) => lightDeclined(m, view.blockId, day));
        // The question about the plan is asked once; the setting stays in Instellingen.
        if (view.withPlanLine) await writeStrengthPatch({ lightWithPlan: LIGHT_PLAN_OFF });
        return takeOver(false);
      }
      if (view.kind === 'herstart') {
        const restart = view.restart;
        if (!restart) return { done: false, note: BLOCK_END_SAVE_FAILED };
        await writeLightChange((m) => restartDeclined(m, restart));
        return takeOver(false);
      }
      await writeBlockEndDecline({ blockId: strategy.id, today: day, shownEnd: strategy.plannedEndDate, change: blockEndDeclineChange({ blockId: strategy.id, today: day, ...(level ? { level: level.proposal } : {}), ...(view.restart ? { restart: view.restart } : {}) }) });
      return takeOver(true);
    });
  }

  return { view, strategy, level, model, nextModel, ctx, draft, now, choice, chosen, chooseFocus, block, ramp, next, effect, light, variety, milestones: rows, planned: plannedSessions, logs: sessionLogs, busy, locked, accept, decline };
}

export type BlockEnd = ReturnType<typeof useBlockEnd>;
