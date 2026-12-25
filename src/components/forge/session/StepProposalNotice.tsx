// The proposal for a step up or down on a calisthenics ladder. Only "Akkoord" changes something: the slot in your
// strength training becomes the new step from the next time you open it, because a session that already started keeps
// its steps. "Liever niet" leaves only this step alone.

import { useEffect, useMemo, useRef, useState } from 'react';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import { stepProposals, stepProposalText, withStepAcceptedIfRoom, withStepUndone, type StepProposal } from '../../../engine/goals/skillStepProposal';
import { MAX_STEP_SLOTS, MAX_STEP_TEMPLATES, type StepSwaps } from '../../../engine/goals/stepSwaps';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { useAppData } from '../../../state/AppDataContext';
import { readStepDeclines, rememberStepDecline } from '../../../utils/stepDeclines';
import { TextButton } from '../../core/TextButton';
import { Eyebrow, SecondaryButton } from '../../core/ui';

// Saving is local and fast; after this time the card says that it did not work in time.
const SAVE_LIMIT_MS = 8000;

// `full`: the step no longer fits (the maximum of trainings or slots), and nothing was stored.
type State = 'open' | 'busy' | 'done' | 'failed' | 'full' | 'undoing' | 'undone' | 'undoFailed';

/** `date` is the day of the training in Forge; your logs count up to and including that day. */
export function StepProposalNotice({ templateId, date, className = 'mb-2' }: { templateId: string; date: string; className?: string }) {
  const { sessionLogs, templates, settings, updateSettings } = useAppData();
  const [declines, setDeclines] = useState(readStepDeclines);
  const [rawState, setState] = useState<State>('open');
  const [fullAt, setFullAt] = useState('');
  // After "Akkoord" the proposal stays as a confirmation, with what was there before for the undo.
  const [accepted, setAccepted] = useState<{ proposal: StepProposal; before: { stepSwaps?: StepSwaps } } | null>(null);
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
    const strength = resolveStrengthSettings(settings.strengthModel);
    return stepProposals({
      on: strength.stepProposal,
      logs: sessionLogs,
      today: date,
      templates,
      exercisesOf: (t) => forgeSlotsFor(t, settings.strengthModel, date),
      declined: declines,
    }).find((p) => p.targets.some((t) => t.templateId === templateId)) ?? null;
  }, [templateId, date, sessionLogs, templates, settings.strengthModel, declines]);
  const proposal = accepted?.proposal ?? live;
  // `full` belongs to the steps at the moment of "Akkoord". When the proposal changes or you put a step back
  // elsewhere, that is out of date and `open` holds again.
  const stepsKey = `${live ? JSON.stringify(live.targets) : ''}|${JSON.stringify(settings.strengthModel?.stepSwaps ?? null)}`;
  const state: State = rawState === 'full' && fullAt !== stepsKey ? 'open' : rawState;
  if (!proposal) return null;
  const text = stepProposalText(proposal);

  // One save with a time limit. A late save that worked still counts.
  async function save(next: typeof settings.strengthModel, ok: () => void, failed: () => void) {
    const write = updateSettings({ strengthModel: next });
    let saved = false;
    write.then(() => {
      saved = true;
      if (mounted.current) ok();
    }, () => undefined);
    const limit = new Promise<never>((_, reject) => {
      timer.current = setTimeout(() => reject(new Error('tijd')), SAVE_LIMIT_MS);
    });
    try {
      await Promise.race([write, limit]);
    } catch {
      if (!saved && mounted.current) failed();
    } finally {
      clearTimeout(timer.current);
    }
  }

  function accept() {
    if (!proposal || accepted) return;
    const shown = proposal;
    const before = { stepSwaps: settings.strengthModel?.stepSwaps };
    // When one slot does not fit, the card stores nothing and says so.
    const next = withStepAcceptedIfRoom(settings.strengthModel, shown);
    if (!next) {
      setFullAt(stepsKey);
      setState('full');
      return;
    }
    setAccepted({ proposal: shown, before });
    setState('busy');
    void save(next, () => {
      setAccepted({ proposal: shown, before });
      setState('done');
    }, () => {
      setAccepted(null);
      setState('failed');
    });
  }

  function undo() {
    if (!accepted) return;
    setState('undoing');
    void save(withStepUndone(settings.strengthModel, accepted.proposal, accepted.before), () => setState('undone'), () => setState('undoFailed'));
  }

  function decline() {
    if (!proposal) return;
    // Only this proposal; one for another step does come back.
    setDeclines(rememberStepDecline(proposal.id));
    setState('open');
  }

  const ink = { color: 'var(--color-ink)' };
  const decided = state === 'done' || state === 'undoing' || state === 'undoFailed';
  return (
    <div className={`mx-row-in ${className}`} role="group" aria-label="Stap op de ladder" data-testid="forge-stapvoorstel">
      <Eyebrow>{proposal.kind === 'harder' ? 'Volgende stap' : 'Lichtere stap'}</Eyebrow>
      <div className="mt-2 flex flex-col gap-1.5">
        <p className="text-sm leading-relaxed" style={ink}>{text.fact}</p>
        {state === 'undone' ? (
          <p role="status" className="text-sm leading-relaxed" style={ink}>Je plan staat weer op {proposal.fromName}.</p>
        ) : decided ? (
          <>
            <p role="status" className="text-sm leading-relaxed" style={ink}>
              Je plan staat op {proposal.toName}. Je ziet het de volgende keer dat je deze training opent.
            </p>
            {state === 'undoFailed' && <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }}>Ongedaan maken lukte niet op tijd. Probeer het nog eens.</p>}
            <div className="-mb-1">
              <TextButton tone="dim" disabled={state === 'undoing'} onClick={undo}>Ongedaan maken</TextButton>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed" style={ink}>{text.question}</p>
            <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.where} {text.keeps}</p>
            {state === 'failed' && <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }}>Opslaan lukte niet op tijd. Je plan is niet veranderd. Probeer het nog eens.</p>}
            {state === 'full' && <p role="status" className="text-xs" style={{ color: 'var(--color-warning)' }} data-testid="forge-stapvoorstel-vol">Je plan is niet veranderd. ASCEND houdt stappen bij in hoogstens {MAX_STEP_TEMPLATES} trainingen en {MAX_STEP_SLOTS} plekken per training, en die zijn vol. Zet eerst ergens een stap terug naar je plan.</p>}
            <div className="mt-1 flex gap-3">
              <SecondaryButton disabled={state === 'busy'} onClick={decline}>Liever niet</SecondaryButton>
              <SecondaryButton disabled={state === 'busy' || state === 'full'} onClick={accept} className="bg-action-soft">Akkoord</SecondaryButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
