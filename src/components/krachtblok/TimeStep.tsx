// ASCEND: stap 3, hoeveel tijd een training duurt en hoe lang het blok loopt. De regel rekent met die minuten; houd je je
// eigen trainingen, dan houden die hun lengte.
import { useNavigate } from 'react-router-dom';
import { DRAFT_MINUTES, DRAFT_MINUTES_STEP, DRAFT_WEEKS } from '../../engine/krachtblokDraft';
import { minutesLine, stepAfter, stepPath } from '../../engine/krachtblokWizard';
import { addDays, formatDateNL, weekdayLongNL } from '../../utils/dates';
import { Segmented, Stepper } from '../ui';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const MIN = DRAFT_MINUTES[0];
const MAX = DRAFT_MINUTES[DRAFT_MINUTES.length - 1];
const WEEKS = DRAFT_WEEKS.map((n) => ({ value: n as number, label: String(n) }));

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
          decDisabled={keep || draft.minutes <= MIN}
          incDisabled={keep || draft.minutes >= MAX}
          onDec={() => w.set({ ...draft, minutes: Math.max(MIN, draft.minutes - DRAFT_MINUTES_STEP) })}
          onInc={() => w.set({ ...draft, minutes: Math.min(MAX, draft.minutes + DRAFT_MINUTES_STEP) })}
        />
        <p className="text-sm leading-snug" style={DIM}>
          {keep ? 'Je eigen trainingen houden hun lengte.' : `Met warming-up. ${minutesLine(w.preview.week.days, draft.minutes)}`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Segmented<number> tall label="Lengte van het blok in weken" value={draft.weeks} options={WEEKS} onChange={(weeks) => w.set({ ...draft, weeks })} />
        <p className="text-sm leading-snug" style={DIM}>{`${draft.weeks} weken, tot ${weekdayLongNL(end)} ${formatDateNL(end)}. Daarna kies je een nieuw blok.`}</p>
      </div>
    </StepFrame>
  );
}
