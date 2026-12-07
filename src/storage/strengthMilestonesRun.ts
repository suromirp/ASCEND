// ASCEND: na een afgeronde krachttraining de mijlpalen bijwerken en zeggen welke dit log haalde (Krachtblok-wizard
// fase 4, R36). Leest logs, instellingen en blokken vers uit de opslag (een kopie uit een sluiting kan achterlopen) en
// schrijft alleen rijen bij (storage/strengthMilestones.ts). De zinnen zijn alleen voor de afronding van dit log;
// mijlpalen uit oude logs komen zonder melding in de lijst (hook useStrengthMilestones).
import { afterTrainingLines, milestoneInputFrom } from '../engine/milestonesSheet';
import type { SessionLog } from '../models/training';
import { todayISO } from '../utils/dates';
import { timeLimit } from '../utils/withTimeout';
import { SessionLogsRepo, SettingsRepo, StrengthProgramStrategiesRepo } from './database';
import { recordStrengthMilestones } from './strengthMilestones';

export async function recordMilestonesAfter(log: Pick<SessionLog, 'id' | 'strengthData'>): Promise<string[]> {
  if (!log.strengthData) return [];
  const [logs, settings, strategies] = await Promise.all([SessionLogsRepo.getAll(), SettingsRepo.get(), StrengthProgramStrategiesRepo.getAll()]);
  const { added } = await recordStrengthMilestones(milestoneInputFrom({ logs, settings, strategies, today: todayISO() }));
  return afterTrainingLines(added, log.id);
}

// De tijd die Gedaan op de mijlpalen wacht (Warden fase 4). Daarna gaat het afronden verder zonder mijlpaalregels; het
// schrijven loopt op de achtergrond af en de lijst vult zich later aan (hook useStrengthMilestones).
export const MILESTONES_AFTER_MS = 1500;

// De regels voor de afronding, of geen als het langer duurt dan `ms` of faalt. Een fout gaat naar `onError`, ook een
// die pas na de grens komt; nooit een fout naar de aanroeper, zodat het afronden van een training nooit breekt.
export async function milestoneLinesWithin(work: Promise<string[]>, ms: number, onError: (err: unknown) => void): Promise<string[]> {
  const { result } = timeLimit(work, ms);
  try {
    const lines = await result;
    if (lines !== 'slow') return lines;
    work.catch(onError);
    return [];
  } catch (err) {
    onError(err);
    return [];
  }
}
