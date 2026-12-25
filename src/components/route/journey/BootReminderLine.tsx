import type { SessionTemplate } from '../../../models/training';
import { useAppData } from '../../../state/AppDataContext';
import { bootReminderLine } from '../../../engine/body/bootBreakIn';
import { useJourney } from './useJourney';

// One line on a long walk or mountain hike with a rucksack while the new boots are not broken
// in. Changes nothing in the plan.
export function BootReminderLine({ template, className = '' }: { template: SessionTemplate; className?: string }) {
  const { settings } = useAppData();
  const { boots } = useJourney();
  const line = bootReminderLine(template, boots, settings.bootBreakInReminder !== false);
  if (!line) return null;
  return <p className={`text-sm leading-snug ${className}`} style={{ color: 'var(--color-ink-dim)' }}>{line}</p>;
}
