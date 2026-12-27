import { markOf } from '../../../data/scheduleRules';
import { runKindsOfWeek, type RunKind } from '../../../engine/today/why/whyMore';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { whyText as text } from '../../../text/why';
import { Card } from '../../core/ui';
import { PeakMark } from './PeakMark';
import { RuleNote } from './RuleNote';
import { Pieces } from './WhyPictures';

const alternate = (times: number, hard: number, easy: number, intensity: number) =>
  Array.from({ length: times }, () => [{ seconds: hard, intensity }, { seconds: easy, intensity: 1 }]).flat();
const calm = (seconds: number) => ({ seconds, intensity: 1 });

// A drawing of each kind, not somebody's training.
const SHAPE: Record<RunKind, { seconds: number; intensity: number }[]> = {
  easy: [calm(10)],
  long: [calm(20)],
  tempo: [calm(4), { seconds: 5, intensity: 3 }, calm(1), { seconds: 5, intensity: 3 }, calm(3)],
  intervals: [calm(4), ...alternate(4, 2, 1.5, 4), calm(2)],
  hills: [calm(4), ...alternate(6, 1, 1, 4), calm(2)],
  strides: [calm(10), ...alternate(4, 0.4, 0.8, 4)],
  progression: [calm(6), { seconds: 5, intensity: 2 }, { seconds: 4, intensity: 3 }],
  fartlek: [calm(3), { seconds: 2, intensity: 3 }, calm(2), { seconds: 1, intensity: 4 }, calm(3), { seconds: 3, intensity: 3 }, calm(2)],
  walkJog: alternate(6, 1, 1, 2),
  test: [calm(4), { seconds: 7, intensity: 4 }, calm(2)],
  race: [{ seconds: 14, intensity: 4 }],
};
const FULL = 20;

export function WhyKinds({ date, sessions, templates }: { date: string; sessions: readonly PlannedSession[]; templates: readonly SessionTemplate[] }) {
  const { rows, runs } = runKindsOfWeek(date, sessions, templates);
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {rows.map((r) => (
          <div key={r.kind} className="flex flex-col rounded-2xl border p-3" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-card)' }}>
            <span className="wrap-anywhere text-base font-semibold">{text.kinds.name[r.kind]}</span>
            <div className="my-2" style={{ width: `${Math.max(45, (SHAPE[r.kind].reduce((n, p) => n + p.seconds, 0) / FULL) * 100)}%` }}><Pieces pieces={SHAPE[r.kind]} height={40} /></div>
            <span className="mt-auto flex items-center justify-between gap-1 text-xs" style={{ color: r.times > 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
              <span className={r.times > 0 ? 'font-semibold' : ''}>{text.kinds.times(r.times)}</span>
              <PeakMark mark={r.mark} size={16} named />
            </span>
          </div>
        ))}
      </div>
      <Card>
        <p className="flex items-center gap-2 text-base font-semibold"><PeakMark mark={markOf('runsPerWeek')} named />{text.kinds.runs(runs)}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{text.kinds.howMany}</p>
      </Card>
      <RuleNote rule="mostlyEasy" />
    </>
  );
}
