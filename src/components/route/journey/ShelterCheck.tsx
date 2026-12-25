import { useEffect, useMemo, useRef } from 'react';
import { answerShelterCheck } from './shelterCheckAnswer';
import { Card, Eyebrow, SecondaryButton } from '../../core/ui';
import { useAppData } from '../../../state/AppDataContext';
import { useShelterChange } from '../../settings/useShelterChange';
import { SHELTER_CHECK, shelterCheckGoal, withShelterAsked, type TrekShelter } from '../../../engine/route/trekShelter';
import { todayISO } from '../../../utils/dates';

// Asks once about sleeping in huts when you never chose, on the screens where it matters.
// "Klopt" stores the answer at once; "Tent" and "Beide" go as a proposal with Akkoord and store
// only at Akkoord or "Liever niet". On failure the buttons stay and a line says what happened.
export function ShelterCheck() {
  const { trainingGoals, goalMilestones, settings, updateSettings } = useAppData();
  const change = useShelterChange();
  const latestAsked = useRef<unknown>(settings.shelterAsked);
  useEffect(() => { latestAsked.current = settings.shelterAsked; }, [settings.shelterAsked]);
  const today = todayISO();
  const goal = useMemo(
    () => shelterCheckGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today, settings.shelterAsked),
    [trainingGoals, goalMilestones, today, settings.shelterAsked],
  );

  const answer = (shelter: TrekShelter | 'klopt') => {
    if (!goal) return;
    const id = goal.id;
    answerShelterCheck(shelter, {
      // Reads the settings of this moment: after an Akkoord they have been refreshed.
      recordAsked: () => void updateSettings({ shelterAsked: withShelterAsked(latestAsked.current, id) }),
      choose: change.choose,
    });
  };

  return (
    <>
      {goal && (
        <Card className="flex flex-col gap-2">
          <Eyebrow>{SHELTER_CHECK.eyebrow}</Eyebrow>
          <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{SHELTER_CHECK.question}</p>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{SHELTER_CHECK.line}</p>
          <div className="flex gap-2">
            <SecondaryButton disabled={change.busy} onClick={() => answer('klopt')}>{SHELTER_CHECK.keep}</SecondaryButton>
            <SecondaryButton disabled={change.busy} onClick={() => answer('tent')}>{SHELTER_CHECK.tent}</SecondaryButton>
            <SecondaryButton disabled={change.busy} onClick={() => answer('both')}>{SHELTER_CHECK.both}</SecondaryButton>
          </div>
          {change.note && <p className="text-sm" role="status" style={{ color: 'var(--color-ink)' }}>{change.note}</p>}
        </Card>
      )}
      {!goal && change.note && <p className="text-sm" role="status" style={{ color: 'var(--color-ink)' }}>{change.note}</p>}
      {change.sheet}
    </>
  );
}
