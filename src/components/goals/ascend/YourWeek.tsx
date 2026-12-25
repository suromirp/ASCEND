import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { DIRECTIONS, type DirectionId } from '../../../data/directions';
import { directionChoices } from '../../../engine/goals/direction';
import type { YourWeek } from '../../../engine/week/yourWeek';
import { formatDateNL } from '../../../utils/dates';
import { Card, Eyebrow, Meter, PrimaryButton, Ring } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { ChoiceList, Sheet, type ChoiceOption } from '../../settings/Sheet';
import { jumpRoute } from '../../settings/jump';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';

// "Je week" without a goal: the card, its sheet and the sheet to choose a direction. Choosing one is a proposal with
// Akkoord (useDirectionChange.tsx).

// A sheet closes first (200 ms) before the next page opens, so that the back button never mixes up two layers.
const AFTER_SHEET_MS = 280;

export function YourWeekCard({ week, onOpen }: { week: YourWeek; onOpen: () => void }) {
  return (
    <Card className="p-0!">
      <button type="button" onClick={onOpen} data-sheet-from className="flex w-full items-center gap-4 rounded-2xl p-4 text-left" aria-label="Je week bekijken">
        <Ring value={week.progress.fraction} label={week.minutesLine} size={88} stroke={8}>
          <span className="font-sans text-xl font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{week.progress.minutes}</span>
          <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>min</span>
        </Ring>
        <div className="min-w-0">
          <Eyebrow>Je week</Eyebrow>
          <p className="text-base font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{week.minutesLine}</p>
          {week.strengthLine && <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{week.strengthLine}</p>}
          {week.waveLine && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.waveLine}</p>}
          {week.remainingLine && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.remainingLine}</p>}
        </div>
      </button>
    </Card>
  );
}

export function YourWeekSheet({ week, onClose }: { week: YourWeek; onClose: () => void }) {
  const navigate = useNavigate();
  const { templates } = useAppData();
  const names = new Map(templates.map((t) => [t.id, t.name]));
  const p = week.progress;
  return (
    <Sheet eyebrow="Je week" title="Zo staat je week ervoor" onClose={onClose}>
      {(close) => (
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Ring value={p.fraction} label={week.minutesLine} size={96} stroke={9}>
            <span className="font-sans text-2xl font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{p.minutes}</span>
            <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>min</span>
          </Ring>
          <div className="min-w-0">
            <p className="text-base font-semibold tabular-nums" style={{ color: 'var(--color-ink)' }}>{week.minutesLine}</p>
            {week.strengthLine && <p className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{week.strengthLine}</p>}
            {week.remainingLine && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.remainingLine}</p>}
          </div>
        </div>

        <section aria-label="Wat telde deze week" className="flex flex-col">
          {p.items.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Nog geen training deze week.</p>
          ) : (
            p.items.map((item) => (
              <div key={item.log.id} className="flex min-h-[52px] items-center justify-between gap-3 border-b py-2 last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <span className="min-w-0">
                  <span className="block text-base" style={{ color: 'var(--color-ink)' }}>{names.get(item.log.templateId) ?? 'Training'}</span>
                  <span className="block text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{formatDateNL(item.log.completedDate)}</span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>
                  {item.kind === 'strength'
                    ? 'telt als 1 keer'
                    : `${Math.round(item.detail.duration)} min${item.detail.hard > 0 ? `, ${Math.round(item.detail.hard)} pittig` : ''}, telt ${Math.round(item.detail.counted)}`}
                </span>
              </div>
            ))
          )}
        </section>

        <div>
          <Eyebrow>Wat telt mee</Eyebrow>
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.strengthExplain ? `${week.explain} ${week.strengthExplain}` : week.explain}</p>
          {week.belowLine && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.belowLine}</p>}
        </div>

        {week.wave && week.bars.length > 0 && (
          <div>
            <Eyebrow>Deze golf</Eyebrow>
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{week.waveLine}</p>
            <div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${week.bars.length}, minmax(0, 1fr))` }}>
              {week.bars.map((bar) => (
                <div key={bar.week} className="flex flex-col gap-1">
                  <Meter value={bar.budget > 0 ? bar.done / bar.budget : 0} label={`Week ${bar.week} van de golf`} tone={bar.current ? 'status' : 'progress'} />
                  {/* Two lines, so that "Week 1" and "0 van 120" do not break in the middle at 360 px. */}
                  <span className="text-xs tabular-nums" style={{ color: bar.current ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
                    Week {bar.week}
                    <br />
                    {bar.future ? `${bar.budget} min` : `${bar.done} van ${bar.budget}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <TextButton onClick={() => { close(); window.setTimeout(() => { const r = jumpRoute('doel', { jumpTo: 'weekbudget', openSheet: true }); navigate(r.to, { state: r.state }); }, AFTER_SHEET_MS); }} icon="verder">Weekbudget aanpassen</TextButton>
        </div>
      </div>
      )}
    </Sheet>
  );
}

// Choosing stores nothing yet. With a plan "Bekijk wat er verandert" opens the proposal; without one "Opslaan" only
// stores the choice.
const GOAL_ROW = 'goal';
export function DirectionSheet({
  current,
  line,
  hasPlan,
  onChoose,
  onGoal,
  onClose,
}: {
  current: DirectionId | undefined;
  /** The sentence at the top: what your direction means now. Without a direction it is the advice. */
  line?: string;
  hasPlan: boolean;
  onChoose: (id: DirectionId) => void;
  onGoal?: () => void;
  onClose: () => void;
}) {
  const { settings } = useAppData();
  const strengthOn = strengthTrainingOn(settings);
  const [picked, setPicked] = useState<DirectionId | undefined>(current);
  const options: ChoiceOption<string>[] = [
    ...directionChoices(strengthOn, current).map((id) => ({ value: id, label: DIRECTIONS[id].label, note: id === current && line ? (!strengthOn && DIRECTIONS[id].effectNoStrength) || DIRECTIONS[id].effect : `${(!strengthOn && DIRECTIONS[id].lineNoStrength) || DIRECTIONS[id].line} ${(!strengthOn && DIRECTIONS[id].effectNoStrength) || DIRECTIONS[id].effect}` })),
    ...(onGoal ? [{ value: GOAL_ROW, label: 'Naar een doel', note: 'Kies een tocht of wedstrijd.' }] : []),
  ];
  return (
    <Sheet eyebrow="Je richting" title="Wat past nu bij jou?" line={line ?? 'Zolang je geen doel hebt, bepaalt je richting hoe je weken eruitzien.'} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <ChoiceList<string>
            label="Je richting"
            options={options}
            value={picked ?? 'none'}
            onPick={(v) => {
              if (v === GOAL_ROW) { close(); window.setTimeout(() => onGoal?.(), AFTER_SHEET_MS); return; }
              setPicked(v as DirectionId);
            }}
          />
          {!strengthOn && current !== 'stronger' && (
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Sterker worden staat er weer bij zodra krachttraining aan staat.</p>
          )}
          <PrimaryButton
            disabled={!picked || (picked === current && !hasPlan)}
            onClick={() => {
              if (!picked) return;
              const id = picked;
              close();
              window.setTimeout(() => onChoose(id), AFTER_SHEET_MS);
            }}
          >
            {hasPlan ? 'Bekijk wat er verandert' : 'Opslaan'}
          </PrimaryButton>
        </div>
      )}
    </Sheet>
  );
}
