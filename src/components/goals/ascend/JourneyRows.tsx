import { baseWeightGrams, formatKg, packProgress } from '../../../engine/goals/packList';
import { Icon, type IconName } from '../../core/icons';
import { Eyebrow } from '../../core/ui';
import { useStagesTrek } from '../../route/journey/useStagesTrek';
import { trekLink } from '../../../engine/route/trekStages';
import { trekDaysText } from '../../../text/trekDays';
import { useJourney } from '../../route/journey/useJourney';
import { usePackList } from '../../route/journey/usePackList';
import { useWeeklyLesson } from '../../week/useWeeklyLesson';
import { journeyWeeksLeft, taskDates } from '../../../engine/goals/journey';
import { journeyNowLine } from '../../../engine/today/yourDay';
import { formatDateNL, todayISO, weekdayLongNL } from '../../../utils/dates';

// Only a goal of the kind Trektocht has these rows (isTrekGoal).
interface Row {
  icon: IconName;
  title: string;
  line: string;
  to: string;
}

function useRows(goalId: string): Row[] {
  const { route } = useStagesTrek(goalId);
  const { progress, pick, goalDate } = useJourney();
  // The task of now is here, next to your goal. The count is on the screen Reisplanner itself.
  const weeksLeft = goalDate ? journeyWeeksLeft(todayISO(), goalDate) : 0;
  const closesOn = pick && goalDate ? taskDates(pick.task, goalDate).closesOn : undefined;
  const plannerLine = journeyNowLine(pick, weeksLeft, closesOn, progress, weekdayLongNL, formatDateNL);
  const { items } = usePackList();
  const packs = packProgress(items);
  const { topic: lesson } = useWeeklyLesson();
  return [
    { icon: 'locatie', title: 'Reisplanner', line: plannerLine, to: '/reis' },
    { icon: 'rugzak', title: 'Paklijst', line: `Basisgewicht ${formatKg(baseWeightGrams(items))}, ${packs.have} van ${packs.total} onderdelen in huis`, to: '/reis/paklijst' },
    { icon: 'wandelen', title: 'Etappes', line: route === 'gr5' ? 'De etappes, je zwaarste dagen en waar je slaapt' : trekDaysText.row, to: trekLink('/etappes', goalId) },
    { icon: 'info', title: 'Alleen onderweg', line: 'Alarmnummer, afspraak met thuis, vertrekbrief', to: trekLink('/onderweg', goalId) },
    { icon: 'notitie', title: 'Kennisbank', line: lesson ? `Deze week: ${lesson.title}` : 'Alles voor onderweg', to: '/kennis' },
  ];
}

export function JourneyRows({ goalId, compact = false, onNavigate }: { goalId: string; compact?: boolean; onNavigate: (to: string) => void }) {
  const rows = useRows(goalId);
  if (compact) {
    const [planner, ...rest] = rows;
    return (
      <div className="-mx-1 flex flex-col overflow-hidden rounded-xl border" style={{ borderColor: 'var(--color-card-border)' }}>
        <button type="button" onClick={() => onNavigate(planner.to)} className="flex min-h-[56px] items-center gap-3 px-3 py-2 text-left">
          <span style={{ color: 'var(--color-ink-dim)' }}><Icon name={planner.icon} size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm" style={{ color: 'var(--color-ink)' }}>{planner.title}</span>
            <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{planner.line}</span>
          </span>
          <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
        </button>
        <div className="grid grid-cols-2 border-t" style={{ borderColor: 'var(--color-card-border)' }}>
          {rest.map((r, i) => (
            <button
              key={r.to}
              type="button"
              onClick={() => onNavigate(r.to)}
              className={`flex min-h-[48px] items-center justify-center gap-1.5 px-1 text-sm ${i % 2 === 1 ? 'border-l' : ''} ${i >= 2 ? 'border-t' : ''}`}
              style={{ color: 'var(--color-ink)', borderColor: 'var(--color-card-border)' }}
            >
              {r.title === 'Alleen onderweg' ? 'Onderweg' : r.title}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <Eyebrow>Je tocht</Eyebrow>
      <div className="st-list">
        {rows.map((r) => (
          <button key={r.to} type="button" onClick={() => onNavigate(r.to)} className="flex min-h-[56px] w-full items-center gap-3 border-b px-4 py-3 text-left last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
            <span style={{ color: 'var(--color-ink-dim)' }}><Icon name={r.icon} size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-base" style={{ color: 'var(--color-ink)' }}>{r.title}</span>
              <span className="block text-sm leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{r.line}</span>
            </span>
            <span style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
          </button>
        ))}
      </div>
    </section>
  );
}
