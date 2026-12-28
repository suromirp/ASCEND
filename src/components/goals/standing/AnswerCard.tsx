import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import type { GoalStanding, AnswerRow, AnswerStep } from '../../../engine/goals/standing/answerTypes';
import { useIllnessProposal } from '../../body/useIllnessProposal';
import { Icon } from '../../core/icons';
import { Card, PrimaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { jumpRoute } from '../../settings/jump';
import { AdviceItem } from '../../today/CoachCard';
import { TodaySheet } from '../../today/yourDay/TodaySheet';
import { coachText } from '../../../text/coach';
import type { SettingsPageId } from '../../../data/settingsLayout';
import { LargePicture, SmallPicture } from './AnswerPictures';

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const LINE = { borderColor: 'var(--color-card-border)' };

/** The next step: the proposal itself with its Akkoord, or the screen where you decide. It never changes anything by itself. */
function Step({ step }: { step: AnswerStep }) {
  const navigate = useNavigate();
  const { advice } = useAppData();
  const illness = useIllnessProposal();
  const [open, setOpen] = useState(false);
  const shown = step.kind === 'advice' ? advice.find((a) => a.id === step.adviceId) : undefined;
  const go = () => {
    if (step.kind === 'recover') void illness.request({ action: 'recover' });
    else if (step.kind === 'advice') setOpen(true);
    else if (step.jumpTo) { const r = jumpRoute(step.to as SettingsPageId, { jumpTo: step.jumpTo, openSheet: true, from: 'stand' }); navigate(r.to, { state: r.state }); } else navigate(step.to);
  };
  return (
    <>
      <PrimaryButton className="mt-4" disabled={illness.busy} onClick={go}>{step.label}</PrimaryButton>
      {step.kind === 'recover' && step.worse && <TextButton className="mt-1 self-start text-left" onClick={() => void illness.request({ action: 'report', kind: 'below_neck' })}>{step.worse}</TextButton>}
      {illness.error && <p className="mt-2 text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{illness.error}</p>}
      {illness.sheet}
      {open && shown && (
        <TodaySheet eyebrow={coachText.planWaiting} onClose={() => setOpen(false)}>
          <AdviceItem advice={shown} primary onOutdated={() => setOpen(false)} />
        </TodaySheet>
      )}
    </>
  );
}

export function AnswerCard({ standing }: { standing: GoalStanding }) {
  return (
    <Card>
      <section data-standing-answer={standing.state}>
        <p className="flex items-baseline justify-between gap-3 text-sm" style={DIM}>
          <span className="min-w-0 font-medium" style={INK}>{standing.name}</span>
          {standing.when && <span className="shrink-0 tabular-nums">{standing.when}</span>}
        </p>
        <h2 className="mt-1 font-display text-[28px] leading-[34px] text-balance" style={INK}>
          {standing.warn && <span className="mr-2 inline-block h-3 w-3 rounded-full align-middle" style={{ background: 'var(--color-warning)' }} aria-hidden="true" />}
          {standing.answer}
        </h2>
        <p className="mt-1 text-sm text-pretty tabular-nums" style={DIM}>{standing.line}</p>
        {standing.picture && <LargePicture picture={standing.picture} />}
        {standing.step && <Step step={standing.step} />}
      </section>
    </Card>
  );
}

function RowBody({ row, opens }: { row: AnswerRow; opens: boolean }) {
  return (
    <>
      <span className="min-w-0 flex-1"><span className="block text-sm" style={DIM}>{row.question}</span><span className="block text-base font-semibold tabular-nums text-pretty" style={INK}>{row.answer}</span></span>
      {row.picture && <span className="shrink-0"><SmallPicture picture={row.picture} /></span>}
      {opens && <span className="shrink-0" style={DIM}><Icon name="verder" size={16} /></span>}
    </>
  );
}

export function AnswerRows({ rows, label }: { rows: AnswerRow[]; label: string }) {
  const navigate = useNavigate();
  if (rows.length === 0) return null;
  const look = 'flex min-h-[68px] w-full items-center gap-3 py-3 pr-4 text-left';
  return (
    <Card className="p-0!">
      <ul className="ml-4" aria-label={label}>
        {rows.map((r) => {
          const { target } = r;
          return (
            <li key={r.id} className="border-t first:border-t-0" style={LINE} data-standing-answer-row={r.id}>
              {target
                ? <button type="button" className={look} onClick={() => navigate(target.to, target.from ? { state: { from: 'stand' } } : undefined)}><RowBody row={r} opens /></button>
                : <div className={look}><RowBody row={r} opens={false} /></div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
