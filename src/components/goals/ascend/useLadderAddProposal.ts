// The proposal to add a ladder of "Calisthenics algemeen" to a strength session. One proposal at a time, because the
// screen has one mint accent. Akkoord and "Ongedaan maken" are one write each, with a time limit
// (stepUndo.ts#saveWithLimit).

import { useEffect, useMemo, useRef, useState } from 'react';
import { canAddExercise } from '../../../engine/forge/session/addedExercises';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import { ladderAddProposals, ladderAddText, withLadderAdded, withLadderAddUndone, type LadderAddProposal } from '../../../engine/forge/program/ladderAddProposal';
import type { AddedExercises } from '../../../engine/forge/session/addedExercises';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { useAppData } from '../../../state/AppDataContext';
import { readLadderAddDeclines, rememberLadderAddDecline } from '../../../utils/ladderAddDeclines';
import { saveWithLimit } from '../../forge/session/stepUndo';

export type LadderAddState = 'open' | 'busy' | 'done' | 'failed' | 'undoing' | 'undone' | 'undoFailed';

export function useLadderAddProposal(ladderIds: readonly string[] | undefined, today: string) {
  const { sessionLogs, templates, plannedSessions, settings, updateSettings } = useAppData();
  const [declines, setDeclines] = useState(readLadderAddDeclines);
  const [state, setState] = useState<LadderAddState>('open');
  // After Akkoord the proposal stays as the confirmation. `before` only tells whether the step was there already.
  // Undo removes only the added step from the model of now, never a snapshot, so that a change made in the meantime
  // stays.
  const [accepted, setAccepted] = useState<{ proposal: LadderAddProposal; before: { addedExercises?: AddedExercises } } | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const live = useMemo(() => {
    if (!ladderIds) return null;
    const model = settings.strengthModel;
    const templateIds = templates.map((t) => t.id);
    const scheduled = new Set(plannedSessions.filter((s) => s.scheduledDate >= today && s.status !== 'skipped').map((s) => s.templateId));
    return ladderAddProposals({
      on: resolveStrengthSettings(model).stepProposal,
      ladderIds,
      logs: sessionLogs,
      today,
      templates,
      exercisesOf: (t) => forgeSlotsFor(t, model, today),
      canAdd: (id) => canAddExercise(model, id, templateIds),
      scheduled,
      declined: declines,
    })[0] ?? null;
  }, [ladderIds, today, sessionLogs, templates, plannedSessions, settings.strengthModel, declines]);
  const proposal = accepted?.proposal ?? live;
  const text = proposal ? ladderAddText(proposal) : null;

  async function accept() {
    if (!proposal || accepted || state === 'busy') return;
    const shown = proposal;
    const before = { addedExercises: settings.strengthModel?.addedExercises };
    setAccepted({ proposal: shown, before });
    setState('busy');
    const next = withLadderAdded(settings.strengthModel, shown, templates.map((t) => t.id));
    // A write that succeeds late still counts.
    const outcome = await saveWithLimit(() => updateSettings({ strengthModel: next }), undefined, () => {
      if (!mounted.current) return;
      setAccepted({ proposal: shown, before });
      setState('done');
    });
    if (!mounted.current) return;
    if (outcome === 'done') setState('done');
    else {
      setAccepted(null);
      setState('failed');
    }
  }

  async function undo() {
    if (!accepted || state === 'undoing') return;
    setState('undoing');
    const next = withLadderAddUndone(settings.strengthModel, accepted.proposal, accepted.before);
    const outcome = await saveWithLimit(() => updateSettings({ strengthModel: next }), undefined, () => {
      if (mounted.current) setState('undone');
    });
    if (mounted.current) setState(outcome === 'done' ? 'undone' : 'undoFailed');
  }

  function decline() {
    if (!proposal || accepted) return;
    // Only this ladder. The proposal for the other one comes after it.
    setDeclines(rememberLadderAddDecline(proposal.ladderId));
    setState('open');
  }

  return { proposal, text, state, accept, decline, undo };
}
