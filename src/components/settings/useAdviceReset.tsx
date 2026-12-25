import { useState, type ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { RESET_NOW_NOTE, resetDeclinedNote, resetPatch } from '../../engine/settings/settingsDiff';
import { usePlanSettingChange } from './usePlanSettingChange';

// Puts settings back to the advice (engine/settings/settingsDiff.ts). What does not touch the planning goes at once.
// What does goes together in one proposal with Akkoord, always, also when you let small changes go through by
// themselves: this is no choice per setting, so you first see what changes (alwaysAsk).
export function useAdviceReset(): {
  reset: (ids: string[], label: string) => Promise<void>;
  impact: ReactNode;
  note: string | null;
  // A proposal is being worked out or is open: do not start another one yet.
  busy: boolean;
} {
  const { settings, updateSettings } = useAppData();
  const plan = usePlanSettingChange();
  const [note, setNote] = useState<string | null>(null);

  async function reset(ids: string[], label: string) {
    if (plan.busy) return;
    setNote(null);
    const { now, plan: planPatch, planTitles } = resetPatch(settings, ids);
    const nowCount = Object.keys(now).length;
    if (nowCount > 0) await updateSettings(now);
    if (planTitles.length === 0) {
      if (nowCount > 0) setNote(RESET_NOW_NOTE);
      return;
    }
    // With strength training back on, the strength trainings return in the same Akkoord
    // (engine/forge/program/strengthTraining.ts).
    const strengthBack = 'strengthTraining' in planPatch ? plan.strengthItems(true) : [];
    await plan.changeSetting(label, planPatch, 'Je zet dit terug naar het advies.', {
      alwaysAsk: true,
      ...(strengthBack.length > 0 ? { startItems: strengthBack } : {}),
      notes: planTitles,
      notesTitle: 'Gaat terug naar het advies',
      declined: resetDeclinedNote(nowCount > 0),
    });
  }

  return { reset, impact: plan.impact, note: plan.note ?? note, busy: plan.busy };
}
