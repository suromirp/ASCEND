// ASCEND: stap 3, hoeveel tijd een training duurt en hoe lang het blok loopt. De regel rekent met die minuten; houd je je
// eigen trainingen, dan houden die hun lengte.
import { useNavigate } from 'react-router-dom';
import { DRAFT_MINUTE_STEP, DRAFT_WEEKS, MAX_DRAFT_MINUTES, MIN_DRAFT_MINUTES } from '../../engine/krachtblokDraft';
import { stepAfter, stepPath } from '../../engine/krachtblokWizard';
import { addDays, formatDateNL, weekdayLongNL } from '../../utils/dates';
import { Segmented, Stepper } from '../ui';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const WEEKS = DRAFT_WEEKS.map((n) => ({ value: n as number, label: String(n) }));

// "5 tot 7 oefeningen" uit de week die de regel nu maakt.
function exercisesText(counts: number[], minutes: number): string {
  if (counts.length === 0) return '';
  const lo = Math.min(...counts);
  const hi = Math.max(...counts);
  return `In ${minutes} minuten doe je ${lo === hi ? lo : `${lo} tot ${hi}`} oefeningen.`;
}

export function TimeStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const draft = w.draft;
  if (!draft || !w.preview) return null;
  const keep = draft.layout === 'keep';
  // Een blok dat je aanpast houdt zijn begin; een nieuw blok begint vandaag.
  const start = w.running && !w.asNew && w.strategy ? w.strategy.startDate : w.today;
  const end = addDays(start, draft.weeks * 7);
  return (
    <StepFrame step="tijd" onNext={() => navigate(stepPath(stepAfter('tijd') ?? 'nadruk'))}>
      <div className="flex flex-col gap-2">
        <Stepper
          label="Minuten per training"
          display={<span className="font-sans tabular-nums">{draft.minutes} min</span>}
          decLabel="Minder minuten"
          incLabel="Meer minuten"
          decDisabled={keep || draft.minutes <= MIN_DRAFT_MINUTES}
          incDisabled={keep || draft.minutes >= MAX_DRAFT_MINUTES}
          onDec={() => w.set({ ...draft, minutes: Math.max(MIN_DRAFT_MINUTES, draft.minutes - DRAFT_MINUTE_STEP) })}
          onInc={() => w.set({ ...draft, minutes: Math.min(MAX_DRAFT_MINUTES, draft.minutes + DRAFT_MINUTE_STEP) })}
        />
        <p className="text-sm leading-snug" style={DIM}>
          {keep ? 'Je eigen trainingen houden hun lengte.' : `Met warming-up. ${exercisesText(w.preview.week.days.map((d) => d.slots.length), draft.minutes)}`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Segmented<number> tall label="Lengte van het blok in weken" value={draft.weeks} options={WEEKS} onChange={(weeks) => w.set({ ...draft, weeks })} />
        <p className="text-sm leading-snug" style={DIM}>{`${draft.weeks} weken, tot ${weekdayLongNL(end)} ${formatDateNL(end)}. Daarna kies je een nieuw blok.`}</p>
      </div>
    </StepFrame>
  );
}
