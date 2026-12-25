import type { ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { addLegDecision, changesPlanningFactor } from '../../engine/body/legIndexLearning';
import type { AppSettings } from '../../storage/core/database';
import { usePlanSettingChange } from './usePlanSettingChange';

// Your own leg index: 'uit' and 'standaard' add a row with factor 1, and existing rows stay. When that changes the
// factor the planning works with, the proposal with Akkoord comes first. Turning it on does not change the factor.
export function useLegLearningSwitch(): { note: string | null; impact: ReactNode; legLearningTo: (to: 'aan' | 'uit' | 'standaard') => Promise<void> } {
  const { updateSettings, settings } = useAppData();
  const plan = usePlanSettingChange();
  async function legLearningTo(to: 'aan' | 'uit' | 'standaard') {
    const patch: Partial<AppSettings> = to === 'aan'
      ? { legIndexLearning: undefined }
      : { legFactorLog: addLegDecision(settings.legFactorLog, to, 1, new Date().toISOString()), ...(to === 'uit' ? { legIndexLearning: 'uit' as const } : {}) };
    if (changesPlanningFactor(settings, { ...settings, ...patch })) {
      await plan.changeSetting(to === 'uit' ? 'Beenindex leert: uit' : 'Beenindex terug naar de standaard', patch, 'De index rekent weer zoals het model.');
    } else {
      await updateSettings(patch);
    }
  }
  return { note: plan.note, impact: plan.impact, legLearningTo };
}
