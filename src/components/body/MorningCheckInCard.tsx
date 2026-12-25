import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { checkInFor, recentPainSpot } from '../../engine/body/wellbeing';
import { MAX_MORNING_CHECK_INS } from '../../models/checkIn';
import { todayISO } from '../../utils/dates';
import { useCheckInRow } from '../today/yourDay/yourDayRows';
import { DayRow } from '../today/yourDay/DayRow';
import { ENERGY, legsAnswerText, SLEEP } from '../../engine/body/morningCard';
import { MorningCheckInSheet } from './MorningCheckInSheet';

// The question first stands as its own card above the mission (MorningCard.tsx). Until then this line waits
// (`hideTodo`).

/** `painOnly`: the morning check is off, but there is a recent pain spot. Then only that question is asked. */
export function MorningCheckInCard({ painOnly = false, hideTodo = false }: { painOnly?: boolean; hideTodo?: boolean } = {}) {
  const { settings, updateSettings, sessionLogs } = useAppData();
  const today = todayISO();
  const existing = checkInFor(today, settings.morningCheckIns);
  const [open, setOpen] = useState(false);
  const spot = recentPainSpot(today, sessionLogs, settings.morningCheckIns);
  // Before the start of the morning nothing is asked, except about a pain spot. While the morning card is there, it
  // holds the question or the answer, so this line stays away.
  const { shown } = useCheckInRow({ painOnly, hideTodo });
  if (!shown) return null;

  function allNormal() {
    const others = (settings.morningCheckIns ?? []).filter((c) => c.date !== today);
    void updateSettings({ morningCheckIns: [...others, { date: today, allNormal: true }].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_MORNING_CHECK_INS) });
  }

  const summary = existing
    ? (existing.allNormal ? ['gaat goed'] : [
        legsAnswerText(existing), ENERGY.find(([k]) => k === existing.energy)?.[1], SLEEP.find(([k]) => k === existing.sleep)?.[1] && `slaap ${SLEEP.find(([k]) => k === existing.sleep)![1].toLowerCase()}`,
        existing.spot && `${existing.spot.area.toLowerCase()} ${existing.spot.score}`,
      ].filter(Boolean).map((s) => String(s).toLowerCase())).join(', ')
    : '';

  return (
    <>
      <DayRow
        label="Gevoel"
        state={existing ? 'done' : 'todo'}
        onClick={() => setOpen(true)}
        chevron={!!existing}
        action={existing || painOnly ? undefined : (
          <button onClick={allNormal} className="ml-2 min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold" style={{ boxShadow: 'inset 0 0 0 1px var(--color-control-border)', color: 'var(--color-ink)' }}>
            Gaat goed
          </button>
        )}
      >
        {existing ? `Vanochtend: ${summary}` : painOnly && spot ? `Hoe is je ${spot.area.toLowerCase()}?` : 'Benen, energie en slaap'}
      </DayRow>
      {open && <MorningCheckInSheet painOnly={painOnly} onClose={() => setOpen(false)} />}
    </>
  );
}
