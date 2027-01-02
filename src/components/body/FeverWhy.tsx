import { useState } from 'react';
import { formatDateNL, todayISO, weekdayLongNL } from '../../utils/dates';
import { afterReport, type FeverTraining } from '../../engine/body/feverMove';
import type { IllnessPlan } from '../../engine/body/illness';
import { weekPlan } from '../../engine/week/dayPlan';
import { useAppData } from '../../state/AppDataContext';
import { useEmptyDays } from '../../state/usePublicHolidays';
import { coachText } from '../../text/coach';
import { Icon, type IconName } from '../core/icons';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { WeekStrip } from '../today/yourDay/WeekStrip';

const SOURCE_URL = 'https://pubmed.ncbi.nlm.nih.gov/35863871/';
const REASONS: { icon: IconName; key: 'heart' | 'worse' }[] = [{ icon: 'hartslag', key: 'heart' }, { icon: 'gedaald', key: 'worse' }];

const dayOf = (iso: string) => `${weekdayLongNL(iso)} ${formatDateNL(iso)}`;

/** The seven days from today as they are after Akkoord. */
function DaysAfter({ plan }: { plan: IllnessPlan }) {
  const { plannedSessions, sessionLogs, templateById, settings } = useAppData();
  const today = todayISO();
  const emptyKind = useEmptyDays({ ...settings, illnessEpisodes: plan.episodesAfter }, today);
  return <WeekStrip plain plan={weekPlan({ weekStart: today, sessions: afterReport(plannedSessions, plan.proposal.changes), logs: sessionLogs, templateById, today, illness: plan.episodesAfter })} today={today} emptyKind={emptyKind} />;
}

/** Why you do not train with a fever, and where your training goes. */
export function FeverWhy({ training, plan }: { training?: FeverTraining; plan?: IllnessPlan }) {
  const text = coachText.illness.fever;
  return (
    <div className="mt-4 flex flex-col gap-4">
      {REASONS.map(({ icon, key }) => (
        <div key={key} className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'color-mix(in srgb, var(--color-status) 16%, transparent)', color: 'var(--color-status)' }}>
            <Icon name={icon} size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-medium leading-snug" style={{ color: 'var(--color-ink)' }}>{text[key].title}</span>
            <span className="mt-0.5 block text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text[key].body}</span>
          </span>
        </div>
      ))}
      {plan && <DaysAfter plan={plan} />}
      {plan && (
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          {!training ? text.lapses : training.kind === 'move' ? text.moves(dayOf(training.to)) : text.again(training.name, dayOf(training.to))}
        </p>
      )}
      <div>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{coachText.illness.doctor}</p>
        <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-2" style={{ color: 'var(--color-ink-dim)' }}>
          {text.source}<Icon name="buiten" size={14} />
        </a>
      </div>
    </div>
  );
}

/** The same reasons later on, from the card that says you are ill. */
export function FeverWhyButton() {
  const [open, setOpen] = useState(false);
  const text = coachText.illness.fever;
  return (
    <>
      <TextButton onClick={() => setOpen(true)} className="self-start text-left">{text.ask}</TextButton>
      {open && <TodaySheet eyebrow={text.eyebrow} title={text.title} onClose={() => setOpen(false)}><FeverWhy /></TodaySheet>}
    </>
  );
}
