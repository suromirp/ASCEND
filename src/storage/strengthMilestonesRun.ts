// ASCEND: na een afgeronde krachttraining de mijlpalen bijwerken en zeggen welke dit log haalde (Krachtblok-wizard
// fase 4, R36). Leest logs, instellingen en blokken vers uit de opslag (een kopie uit een sluiting kan achterlopen) en
// schrijft alleen rijen bij (storage/strengthMilestones.ts). De zinnen zijn alleen voor de afronding van dit log;
// mijlpalen uit oude logs komen zonder melding in de lijst (hook useStrengthMilestones).
import { afterTrainingLines, milestoneInputFrom } from '../engine/milestonesSheet';
import type { SessionLog } from '../models/training';
import { todayISO } from '../utils/dates';
import { SessionLogsRepo, SettingsRepo, StrengthProgramStrategiesRepo } from './database';
import { recordStrengthMilestones } from './strengthMilestones';

export async function recordMilestonesAfter(log: Pick<SessionLog, 'id' | 'strengthData'>): Promise<string[]> {
  if (!log.strengthData) return [];
  const [logs, settings, strategies] = await Promise.all([SessionLogsRepo.getAll(), SettingsRepo.get(), StrengthProgramStrategiesRepo.getAll()]);
  const { added } = await recordStrengthMilestones(milestoneInputFrom({ logs, settings, strategies, today: todayISO() }));
  return afterTrainingLines(added, log.id);
}
