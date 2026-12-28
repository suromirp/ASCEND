import type { ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { DirectionId } from '../../../data/directions';
import { parseDirection, parseDirectionStart } from '../../../engine/goals/direction';
import type { AppSettings } from '../../../storage/core/database';
import { directionChangeLines, directionChangeTitle } from '../../../engine/goals/directionChange';
import { beginnerStartLine, beginnerWeekOneLine, buildConsentPatch, isBeginnerStart, resolveBeginnerBuild, resolveStartBuild, WALK_JOG_LINE } from '../../../engine/planning/beginnerStart';
import { resolveWaveSettings } from '../../../engine/planning/waves';
import { mountainStillPlanned, noGoalWavesLines, wavesHeld } from '../../../engine/goals/noGoalWaves';
import { hasIdleWish, steeringGoals } from '../../../engine/goals/wishGoal';
import { waveReviewPatch, type WaveReviewCard, type WaveReviewChoice } from '../../../engine/planning/waveReviewCard';
import { firstMondayFor, todayISO } from '../../../utils/dates';
import { reshapeStrength, strengthNotes, strengthPlanItems, strengthTargetFor } from '../../../engine/goals/directionStrength';
import { resolveWeekBudget } from '../../../engine/week/weekBudget';
import { listedGoals } from '../../../engine/goals/goalList';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { readPointer } from '../../../utils/forgeSessionStore';
import { ownRunUnknown, readOwnRun } from '../../../engine/running/ownRunStart';
import { inDutch } from '../../../text/language';
import { ladderText } from '../../../text/ladder';
import { useHorizonChange } from '../useHorizonChange';
import { effectiveTimeBudget } from '../../../engine/week/timeBudget';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

const KEEP = 'Alles blijft zoals het was.';

// With a plan, choosing a direction is always a proposal with Akkoord. Akkoord stores the direction, its first Monday
// and the planning together, and undo puts all three back. Without a plan there is nothing to plan, so only the
// choice is stored.
export function useDirectionChange(): {
  choose: (id: DirectionId) => Promise<void>;
  /** Another week budget while your plan follows a direction is a proposal too. */
  proposeBudget: (weekBudget: AppSettings['weekBudget']) => Promise<void>;
  /** A choice after a wave (waveReviewCard.ts). What changes the planning is a proposal. */
  reviewChoice: (card: WaveReviewCard, choice: WaveReviewChoice) => Promise<void>;
  note: string | null;
  clearNote: () => void;
  sheet: ReactNode;
  busy: boolean;
} {
  const { settings, updateSettings, planHorizonChange, program, sessionLogs, templates, plannedSessions, goalEngineConfig, trainingGoals, goalMilestones, strengthProgramStrategies } = useAppData();
  const horizon = useHorizonChange();

  const goalSteers = () => steeringGoals(listedGoals(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO()).map((l) => l.goal), settings).length > 0;

  // When the direction changes how often you do strength, the new week shape goes into the same proposal, with the
  // lines that say what is added, what goes and what did not work out. With a steering goal this does nothing,
  // because the goal then decides your week.
  function strengthChange(id: DirectionId, weekBudget: unknown) {
    const none = { settings: {}, block: {}, lines: [] as string[] };
    if (goalSteers()) return none;
    const reshape = reshapeStrength({
      templates, weekShape: settings.weekShape, restDay: settings.restDay,
      target: strengthTargetFor(id, resolveWeekBudget(weekBudget)),
    });
    if (!reshape) return none;
    const planned = strengthPlanItems(reshape, {
      templates, plannedSessions, logs: sessionLogs, program, today: todayISO(), restDay: settings.restDay,
      leave: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes, openPlannedId: readPointer()?.plannedSessionId,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), pairing: goalEngineConfig.strategy.sameDayPairingPreference,
    });
    const blockFollows = !!activeStrengthStrategy(strengthProgramStrategies);
    return {
      settings: { weekShape: reshape.shape },
      block: { ...(blockFollows ? { strengthBlock: reshape.strategy } : {}), ...(planned.items.length > 0 ? { startItems: planned.items } : {}) },
      lines: strengthNotes(reshape, planned, blockFollows),
    };
  }

  async function choose(id: DirectionId) {
    // The same direction again keeps its wave; another one starts this week, or with a plan still to begin.
    const start = (settings.direction === id && parseDirectionStart(settings.directionStart)) || firstMondayFor(program, todayISO());
    const patch = { direction: id, directionStart: start, ...buildConsentPatch(settings) };
    if (!program) {
      await updateSettings(patch);
      return;
    }
    const strength = strengthChange(id, settings.weekBudget);
    const beginner = isBeginnerStart(settings.beginnerStart, sessionLogs, start);
    // Without a run in the log the first one starts short, as at the first start.
    const ownRun = id !== 'easy' && !goalSteers() && settings.direction !== id && !beginner && !readOwnRun(program) ? ownRunUnknown(sessionLogs, todayISO(), start) : undefined;
    await horizon.propose(
      () => planHorizonChange({
        title: directionChangeTitle(id),
        why: 'Volgt je richting.',
        explanation: `Zonder doel bepaalt je richting hoe je weken eruitzien. ${PROPOSAL_LINE} Wat je al deed en wat je zelf vastzette blijft staan.`,
        trigger: 'direction_changed',
        settings: { ...patch, ...strength.settings },
        ...(ownRun ? { program: { ...program, ownRun } } : {}),
        ...strength.block,
        notes: [
          ...directionChangeLines(id, settings),
          ...strength.lines,
          ...(ownRun ? inDutch(() => [ladderText.running.unknownNow]) : []),
          ...(wavesHeld(settings, program) ? noGoalWavesLines({ mountain: mountainStillPlanned(plannedSessions, templates, todayISO()), wish: hasIdleWish(trainingGoals, settings) }) : []),
          ...(id !== 'easy' && beginner ? [beginnerStartLine(start, todayISO(), resolveWaveSettings(settings.waves).length) ?? ''].filter(Boolean) : []),
          ...(beginner && resolveBeginnerBuild(patch.beginnerBuild ?? settings.beginnerBuild) === 'licht' ? [WALK_JOG_LINE] : []),
          ...(beginner && resolveStartBuild({ ...settings, ...patch }) === 'ladder' ? [beginnerWeekOneLine(Object.keys(((strength.settings as Partial<AppSettings>).weekShape ?? settings.weekShape)?.days ?? {})) ?? ''].filter(Boolean) : []),
        ],
      }),
      { eyebrow: 'Je richting', ask: 'always', alwaysAsk: true, notesTitle: 'Je richting', declined: KEEP },
    );
  }

  async function proposeBudget(weekBudget: AppSettings['weekBudget']) {
    const id = parseDirection(settings.direction);
    if (!id || !program) {
      await updateSettings({ weekBudget });
      return;
    }
    const strength = strengthChange(id, weekBudget);
    await horizon.propose(
      () => planHorizonChange({
        title: 'Je weekbudget',
        why: 'Volgt je weekbudget.',
        explanation: `Je plan volgt je richting, dus je weekbudget bepaalt hoe lang je trainingen zijn. ${PROPOSAL_LINE}`,
        trigger: 'direction_changed',
        settings: { weekBudget, ...strength.settings },
        ...strength.block,
        notes: [...directionChangeLines(id, { weekBudget, strengthTraining: settings.strengthTraining }).slice(1, 2), ...strength.lines, ...(wavesHeld(settings, program) ? noGoalWavesLines({ mountain: mountainStillPlanned(plannedSessions, templates, todayISO()), wish: hasIdleWish(trainingGoals, settings) }) : [])],
      }),
      { eyebrow: 'Je richting', ask: 'always', alwaysAsk: true, notesTitle: 'Je week', declined: 'Je weekbudget en je planning blijven zoals ze waren.' },
    );
  }

  async function reviewChoice(card: WaveReviewCard, choice: WaveReviewChoice) {
    const { plan, patch } = waveReviewPatch(card, choice, settings);
    if (!plan || !program) {
      await updateSettings(patch);
      return;
    }
    const id = patch.direction ?? card.directionId;
    const strength = strengthChange(id, patch.weekBudget ?? settings.weekBudget);
    await horizon.propose(
      () => planHorizonChange({
        title: choice === 'easier' ? 'Rustiger aan na je golf' : 'Nog een golf, een stap hoger',
        why: 'Volgt je keuze na je golf.',
        explanation: `Je koos wat er na je golf komt. ${PROPOSAL_LINE}`,
        trigger: 'wave_review',
        settings: { ...patch, ...strength.settings },
        ...strength.block,
        notes: [...directionChangeLines(id, { weekBudget: patch.weekBudget, strengthTraining: settings.strengthTraining }).slice(0, 2), ...strength.lines],
      }),
      { eyebrow: 'Na je golf', ask: 'always', alwaysAsk: true, notesTitle: 'Je volgende golf', declined: 'Alles blijft zoals het was. De kaart blijft nog even staan.' },
    );
  }

  return { choose, proposeBudget, reviewChoice, note: horizon.note, clearNote: horizon.clearNote, sheet: horizon.sheet, busy: horizon.busy };
}
