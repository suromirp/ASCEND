import { useEffect, useState } from 'react';
import type { SessionTemplate } from '../models/training';
import { resolveStrengthSettings } from '../engine/strengthSettings';
import { planWarmup, warmupFor } from '../engine/warmupPlan';
import { isGymStrengthTemplate } from '../engine/templateRoles';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';
import { onWarmupChange, readWarmupDay } from '../utils/warmupStore';
import { WarmupSheet } from './WarmupSheet';
import { Icon } from './icons';

// Eén rustige rij op een krachtdag: de warming-up die past, een tik weg, met hoe ver je bent.
// `quiet`: vlammetje en vinkje in gedempte inkt, op de missiekaart waar de knop het enige mint is (regel 5).
export function WarmupRow({ template, quiet = false }: { template: SessionTemplate; quiet?: boolean }) {
  const [open, setOpen] = useState(false);
  const { settings } = useAppData();
  const date = todayISO();
  // De dag staat in localStorage; een verandering (ook uit het blad) telt de versie op en de rij leest opnieuw.
  const [, setRev] = useState(0);
  useEffect(() => onWarmupChange(() => setRev((n) => n + 1)), []);
  const day = readWarmupDay(template.id, date);
  if (template.type !== 'strength') return null;
  const warmup = warmupFor(template);
  const profile = resolveStrengthSettings(settings?.strengthModel).profile;
  const plan = planWarmup(warmup, { gear: profile.warmupGear, gym: isGymStrengthTemplate(template), picks: profile.warmupPicks, today: day.today });
  const doneCount = plan.counted.filter((id) => day.done.includes(id)).length;
  const allDone = plan.counted.length > 0 && doneCount === plan.counted.length;
  const tone = quiet ? 'var(--color-ink-dim)' : 'var(--color-action)';
  const sub = doneCount > 0 ? `${doneCount} van ${plan.counted.length} gedaan` : warmup.id === 'benen' ? 'Enkels en heupen los, dan opwarmsets' : 'Schouders klaar, dan opwarmsets';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-sheet-from
        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-3 text-left"
        style={{ borderColor: 'var(--color-card-border)' }}
      >
        {allDone ? (
          <span style={{ color: tone }} aria-hidden><Icon name="vinkje" size={16} /></span>
        ) : (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke={tone} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.5 2 3 0-3 0-5 1-7.5z" />
          </svg>
        )}
        <span className="flex-1">
          {allDone ? (
            <span className="block text-sm" style={{ color: 'var(--color-ink-dim)' }}>Opgewarmd</span>
          ) : (
            <>
              <span className="block text-sm" style={{ color: 'var(--color-ink)' }}>Opwarmen · {plan.minutes} min</span>
              <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{sub}</span>
            </>
          )}
        </span>
        <span style={{ color: 'var(--color-ink-dim)' }} aria-hidden><Icon name="verder" size={16} /></span>
      </button>
      {open && <WarmupSheet template={template} date={date} onClose={() => setOpen(false)} />}
    </>
  );
}
