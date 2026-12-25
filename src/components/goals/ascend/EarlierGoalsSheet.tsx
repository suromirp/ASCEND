import type { TrainingGoal } from '../../../models/goals';
import { formatDateNL } from '../../../utils/dates';
import { GOAL_CLOSING_TEXT } from '../../../engine/goals/goalClosing';
import { TextButton } from '../../core/TextButton';
import { Sheet } from '../../settings/Sheet';

// Goals that are archived, completed or past. An archived goal can come back, without a date. A past goal is archived
// through a proposal, because it can still touch your planning. A closed goal shows its result, and can still take
// over the time from a log that arrived later.
export interface EarlierClosing {
  result: string;
  recovery?: string;
  fromLog: boolean;
}

export function EarlierGoalsSheet({
  goals, note, closings, onUnarchive, onArchive, onChangeResult, onTakeFromLog, onClose,
}: {
  /** A short line, for example after bringing a goal back. */
  note?: string | null;
  goals: TrainingGoal[];
  closings?: ReadonlyMap<string, EarlierClosing>;
  onChangeResult?: (goalId: string) => void;
  onTakeFromLog?: (goalId: string) => void;
  onUnarchive: (goalId: string) => void;
  onArchive: (goal: TrainingGoal) => void;
  onClose: () => void;
}) {
  return (
    <Sheet eyebrow="Ascend" title="Eerdere doelen" line={goals.length === 0 ? 'Nog niets hier. Een afgerond of weggelegd doel komt hier terecht.' : undefined} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-3 pb-2">
          {goals.length > 0 && (
            <div className="st-list">
              {goals.map((g) => {
                const closed = closings?.get(g.id);
                return (
                  <div key={g.id} className="flex min-h-[64px] items-center justify-between gap-3 border-b px-4 py-2 last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
                    <span className="min-w-0">
                      <span className="block break-words text-base" style={{ color: 'var(--color-ink)' }}>{g.name || 'Naamloos doel'}</span>
                      <span className="block text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                        {closed ? closed.result : g.status === 'archived' ? 'Weggelegd' : g.status === 'completed' ? 'Afgerond' : `Voorbij${g.targetDate ? `, ${formatDateNL(g.targetDate)}` : ''}`}
                      </span>
                      {closed?.recovery && <span className="block text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{closed.recovery}</span>}
                      {closed && (
                        <span className="flex flex-wrap gap-x-4">
                          {onChangeResult && <TextButton tone="dim" size="xs" onClick={() => onChangeResult(g.id)}>{GOAL_CLOSING_TEXT.changeResult}</TextButton>}
                          {closed.fromLog && onTakeFromLog && <TextButton tone="dim" size="xs" onClick={() => onTakeFromLog(g.id)}>{GOAL_CLOSING_TEXT.takeFromLog}</TextButton>}
                        </span>
                      )}
                    </span>
                    {g.status === 'archived'
                      ? <TextButton onClick={() => onUnarchive(g.id)} className="shrink-0">Terughalen</TextButton>
                      : g.status === 'completed'
                        ? null
                        : <TextButton tone="dim" onClick={() => onArchive(g)} className="shrink-0">Archiveren</TextButton>}
                  </div>
                );
              })}
            </div>
          )}
          {note && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }} role="status">{note}</p>}
          <TextButton tone="dim" onClick={close} className="self-center">Sluiten</TextButton>
        </div>
      )}
    </Sheet>
  );
}
