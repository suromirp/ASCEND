// ASCEND: stap 2, hoe vaak en wat je dan doet. Eén aantal en één rij Je trainingen; de week als voorbeeld eronder komt uit
// dezelfde rekenregel als wat Akkoord opslaat. De app kiest de dagen, je schuift ze in Week.
import { useNavigate } from 'react-router-dom';
import { attendanceAdvice, layoutNotes, layoutRows, fiveDaysAdvice, runLoadLine, stepAfter, stepPath, MAX_DAYS, MIN_DAYS } from '../../engine/krachtblokWizard';
import type { DraftLayout } from '../../engine/krachtblokDraft';
import { oneLegDayLine } from '../../engine/beendagReden';
import { isDayPlacementNote } from '../../engine/weekFromRules';
import { Eyebrow, Segmented } from '../ui';
import { ChoiceRow, ChoiceRows } from './ChoiceRow';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const DAY_OPTIONS = Array.from({ length: MAX_DAYS - MIN_DAYS + 1 }, (_, i) => ({ value: MIN_DAYS + i, label: String(MIN_DAYS + i) }));

export function DaysStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const draft = w.draft;
  if (!draft || !w.preview || !w.concept) return null;
  const rows = layoutRows({ draft, ctx: w.ctx, current: w.strategy, over: w.over, names: w.names });
  const runs = w.ctx.runs ?? [];
  const five = fiveDaysAdvice(draft.days, runs);
  // Alleen advies (I-385): het aantal blijft wat je kiest.
  const attended = attendanceAdvice(draft.days, w.attendance);
  const load = runLoadLine(runs, draft.days);
  const notes = layoutNotes(w.concept.notes);
  // Waarom een dag licht wordt of niet in de planning komt (I-362): onder de dagen, zoals de rest van het voorbeeld.
  const dayNotes = w.preview.week.notes.filter(isDayPlacementNote);
  const legDayLine = oneLegDayLine({ layout: draft.layout, days: draft.days, aim: draft.aim, runs });
  const pick = (layout: DraftLayout) => w.set({ ...draft, layout });
  return (
    <StepFrame step="trainingen" onNext={() => navigate(stepPath(stepAfter('trainingen') ?? 'tijd'))}>
      <div className="flex flex-col gap-2">
        <Segmented<number> tall label="Keer per week" value={draft.days} options={DAY_OPTIONS} onChange={(days) => w.set({ ...draft, days })} />
        <p className="text-sm leading-snug" style={DIM}>{`${draft.days} keer per week. De app kiest de dagen, je schuift ze in Week.`}</p>
        {five && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{five}</p>}
        {attended && <p className="text-sm leading-snug" style={DIM} data-testid="krachtblok-opkomst">{attended}</p>}
        {notes.map((n) => <p key={n} className="text-sm leading-snug" style={DIM}>{n}</p>)}
      </div>
      <div className="flex flex-col gap-2">
        <Eyebrow>Je trainingen</Eyebrow>
        <ChoiceRows label="Je trainingen">
          {rows.map((r) => (
            <ChoiceRow key={r.value} title={r.title} sub={r.sub || undefined} selected={draft.layout === r.value} disabled={r.disabled} onClick={() => pick(r.value)} />
          ))}
        </ChoiceRows>
        {legDayLine && <p className="text-sm leading-snug" style={DIM} data-testid="krachtblok-een-beendag">{legDayLine}</p>}
      </div>
      {draft.layout !== 'keep' && (
        <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
          {w.preview.week.days.map((d, i) => <p key={i}>{d.label}</p>)}
          {dayNotes.map((n) => <p key={n} className="mt-1">{n}</p>)}
        </div>
      )}
      {load && <p className="text-sm leading-snug" style={{ color: 'var(--color-status)' }}>{load}</p>}
    </StepFrame>
  );
}
