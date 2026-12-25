// On the moment after Gedaan: what happens with the exercises you left out.

import { useState } from 'react';
import type { LeftOutMoment, LeftOutPlan, LeftOutResult } from '../../engine/forge/session/leftOutExercise';
import { MUSCLE_LABEL } from '../../models/exercise';
import { useAppData } from '../../state/AppDataContext';
import { leftOutText } from '../../text/leftOut';
import { weekdayLongNL } from '../../utils/dates';
import { Card, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';

type State = 'open' | 'back' | 'gone' | 'failed';

export function LeftOutCard({ moment }: { moment: LeftOutMoment }) {
  const shown = moment.results.filter((r) => r.kind !== 'not_again');
  if (shown.length === 0) return null;
  return (
    <Card>
      <div className="flex flex-col gap-4">
        {shown.map((r) => <LeftOutLine key={r.slot} result={r} asked={moment.mode === 'ask'} />)}
      </div>
    </Card>
  );
}

function LeftOutLine({ result, asked }: { result: LeftOutResult; asked: boolean }) {
  const { leftOut } = useAppData();
  const [state, setState] = useState<State>(result.kind === 'back' && !asked ? 'back' : 'open');
  const [busy, setBusy] = useState(false);
  const plan = result.kind === 'back' || result.kind === 'enough' ? result.plan : undefined;

  async function change(to: 'back' | 'gone', write: () => Promise<boolean>) {
    if (busy) return;
    setBusy(true);
    const ok = await write().catch(() => false);
    setBusy(false);
    setState(ok ? to : 'failed');
  }
  const putBack = (p: LeftOutPlan) => void change('back', () => leftOut.putBack(p));
  const takeOff = (p: LeftOutPlan) => void change('gone', () => leftOut.takeOff(p.host.id, p.item));

  if (state === 'failed') return <Line text={leftOutText.failed} />;
  if (state === 'gone') return <Line text={leftOutText.undone(result.name)} />;
  if (!plan) {
    if (result.kind === 'enough') return <Line text={leftOutText.enough(result.name, MUSCLE_LABEL[result.muscle].toLowerCase())} />;
    return <Line text={result.kind === 'pain' ? leftOutText.pain(result.name) : leftOutText.noRoom(result.name)} />;
  }
  const day = weekdayLongNL(plan.host.scheduledDate);
  const cost = leftOutText.backLine(plan.sets, plan.hostTemplate.name, plan.minutes);
  if (state === 'back') {
    return (
      <div role="status">
        <Line text={leftOutText.back(result.name, day)} sub={cost} />
        <div className="-mb-3"><TextButton onClick={() => takeOff(plan)} disabled={busy}>{leftOutText.undo}</TextButton></div>
      </div>
    );
  }
  if (result.kind === 'enough') {
    return (
      <div>
        <Line text={leftOutText.enough(result.name, MUSCLE_LABEL[result.muscle].toLowerCase())} />
        <TextButton onClick={() => putBack(plan)} disabled={busy}>{leftOutText.anyway(day)}</TextButton>
      </div>
    );
  }
  return (
    <div>
      <Line text={leftOutText.ask(result.name, day)} sub={`${cost} ${leftOutText.askLine}`} />
      <div className="mt-3 flex gap-3">
        <SecondaryButton onClick={() => setState('gone')} disabled={busy}>{leftOutText.no}</SecondaryButton>
        <SecondaryButton onClick={() => putBack(plan)} disabled={busy}>{leftOutText.yes}</SecondaryButton>
      </div>
    </div>
  );
}

function Line({ text, sub }: { text: string; sub?: string }) {
  return (
    <>
      <p className="text-[15px] leading-snug" style={{ color: 'var(--color-ink)' }}>{text}</p>
      {sub && <p className="mt-1 text-[13px] leading-relaxed tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{sub}</p>}
    </>
  );
}
