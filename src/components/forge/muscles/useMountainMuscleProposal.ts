import { useEffect, useMemo, useRef, useState } from 'react';
import { canAddExercise, withAddedExercise } from '../../../engine/forge/session/addedExercises';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import { mountainMuscleProposal, muscleNoticeText, muscleProposalWeek, type MuscleProposal } from '../../../engine/forge/muscles/mountainMuscles';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { useAppData } from '../../../state/AppDataContext';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import { readMuscleDeclines, rememberMuscleDecline } from '../../../utils/muscleDeclines';

// Saving is local and fast; past this time the notice says that it did not work in time. If it succeeds after all,
// the notice still shows it as done.
const SAVE_LIMIT_MS = 8000;

export type MuscleNoticeState = 'open' | 'busy' | 'done' | 'declined' | 'failed';

/**
 * The proposal of mountainMuscles.ts with its Akkoord, apart from the view: Forge shows it as a notice in one
 * training (`onlyFor`), the week review as a row. With `active` false the hook calculates nothing, as in an old week
 * review.
 */
export function useMountainMuscleProposal({ onlyFor, active = true }: { onlyFor?: string; active?: boolean } = {}) {
  const weekStart = muscleProposalWeek(todayISO());
  const { sessionLogs, templates, program, trainingGoals, goalMilestones, settings, updateSettings, injuryNotes, leavePeriods, plannedSessions } = useAppData();
  const [declines] = useState(readMuscleDeclines);
  const [state, setState] = useState<MuscleNoticeState>('open');
  // After Akkoord the proposal stays as a confirmation, though the exercise is now in the training.
  const [accepted, setAccepted] = useState<MuscleProposal | null>(null);
  // The time limit of saving, cleared afterwards and when the sheet closes.
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  const live = useMemo(() => {
    if (!active) return null;
    const strength = resolveStrengthSettings(settings.strengthModel);
    const today = todayISO();
    const templateIds = templates.map((t) => t.id);
    const found = mountainMuscleProposal({
      on: strength.enabled && strength.mountainMuscles,
      weekStart,
      today,
      canAdd: (id) => canAddExercise(settings.strengthModel, id, templateIds),
      logs: sessionLogs,
      program,
      goals: trainingGoals,
      milestones: goalMilestones,
      templates,
      exercisesOf: (t) => forgeSlotsFor(t, settings.strengthModel, today),
      profile: strength.profile,
      declined: declines,
      balance: strength.mountainBalance,
      leave: leavePeriods,
      injuries: injuryNotes,
      planned: plannedSessions,
    });
    return found && onlyFor !== undefined && found.templateId !== onlyFor ? null : found;
  }, [active, weekStart, onlyFor, sessionLogs, templates, program, trainingGoals, goalMilestones, settings.strengthModel, declines, leavePeriods, injuryNotes, plannedSessions]);
  const shownProposal = accepted ?? live;
  const proposal = shownProposal && state !== 'declined' ? shownProposal : null;
  const text = proposal ? muscleNoticeText(proposal) : null;

  async function accept() {
    if (!proposal) return;
    setAccepted(proposal);
    setState('busy');
    const shown = proposal;
    const save = updateSettings({ strengthModel: withAddedExercise(settings.strengthModel, shown.templateId, shown.exerciseId, templates.map((t) => t.id)) });
    let saved = false;
    // Saving that succeeds late still counts as done.
    save.then(() => {
      saved = true;
      if (!mounted.current) return;
      setAccepted(shown);
      setState('done');
    }, () => undefined);
    const limit = new Promise<never>((_, reject) => {
      timer.current = setTimeout(() => reject(new Error('tijd')), SAVE_LIMIT_MS);
    });
    try {
      await Promise.race([save, limit]);
    } catch {
      if (!saved && mounted.current) {
        setAccepted(null);
        setState('failed');
      }
    } finally {
      clearTimeout(timer.current);
    }
  }

  function decline() {
    if (!proposal) return;
    // The silence counts from this week, also when you look at an old review.
    rememberMuscleDecline({ muscle: proposal.muscle, weekStart: mondayOfWeek(todayISO()) });
    setState('declined');
  }

  return { proposal, text, state, accept, decline };
}
