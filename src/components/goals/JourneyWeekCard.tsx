import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useJourneyRow } from '../today/yourDay/yourDayRows';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { DayRow } from '../today/yourDay/DayRow';
import { TodaySheet } from '../today/yourDay/TodaySheet';
import { TextButton } from '../core/TextButton';
import { useAppData } from '../../state/AppDataContext';
import { goalRef } from '../../engine/goals/goalWording';

// The task of the journey as one line in "Je dag", only when the setting says so (by default in the last week in
// which it still fits). In that last week postponing is called "Niet nu", and the task stays open on Ascend. Never
// red and never "te laat".
export function JourneyWeekCard() {
  const navigate = useNavigate();
  const { trainingGoals, goalMilestones } = useAppData();
  const { shown, when, lastWeek, journey } = useJourneyRow();
  const { pick, derived, tick, untick, postpone } = journey;
  const [open, setOpen] = useState(false);
  if (!shown || !pick || pick.state === 'postponed') return null;
  const { task } = pick;
  const done = pick.state === 'done';

  return (
    <>
      <DayRow label="Reis" trailing={done ? undefined : when} state={done ? 'done' : 'todo'} onClick={() => setOpen(true)} sheetFrom>
        {task.title}
      </DayRow>
      {open && (
        <TodaySheet eyebrow={`Deze week voor ${goalRef(trainingGoals, goalMilestones)}`} title={task.title} onClose={() => setOpen(false)}>
          {(close) => (
            <div className="flex flex-col gap-4">
              <p className="text-[15px] leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{task.why}</p>
              {done ? (
                <>
                  <p className="text-sm" style={{ color: 'var(--color-success-text)' }}>{derived[task.id] ? `${derived[task.id]}.` : 'Gedaan.'} Volgende week komt er een nieuwe taak.</p>
                  {!derived[task.id] && (
                    <TextButton tone="dim" onClick={() => { untick(task.id); close(); }} className="self-start">
                      Toch nog niet gedaan
                    </TextButton>
                  )}
                </>
              ) : (
                <div className="flex gap-3">
                  <SecondaryButton onClick={() => { postpone(task.id); close(); }}>{lastWeek ? 'Niet nu' : 'Volgende week'}</SecondaryButton>
                  <PrimaryButton onClick={() => { tick(task.id, { keepForWeek: true }); close(); }} fullWidth={false}>Gedaan</PrimaryButton>
                </div>
              )}
              <div className="flex items-center justify-between">
                <TextButton onClick={() => navigate(`/reis?taak=${task.id}`)} icon="verder">
                  Meer over deze taak
                </TextButton>
                <TextButton onClick={() => navigate('/reis')} icon="verder">
                  Alle taken
                </TextButton>
              </div>
            </div>
          )}
        </TodaySheet>
      )}
    </>
  );
}
