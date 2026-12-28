import { useMemo } from 'react';
import { useKeyFocus } from '../core/useKeyFocus';
import { useAppData } from '../../state/AppDataContext';
import { assessOnCourse } from '../../engine/route/onCourse';
import { todayISO } from '../../utils/dates';
import { Card, Eyebrow } from '../core/ui';

/** What the coach adds to Ritme, where the word and the count already stand. */
export function OnCourseCard({ goalName, goalDate }: { goalName: string; goalDate: string }) {
  const { program, plannedSessions, sessionLogs, templates, planChangeLog, settings, openDraftId } = useAppData();
  const keyFocus = useKeyFocus();
  const course = useMemo(
    () => assessOnCourse({ today: todayISO(), goalName, goalDate, program, plannedSessions, logs: sessionLogs, templates, planChangeLog, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, openDraft: openDraftId, keyFocus }),
    [goalName, goalDate, program, plannedSessions, sessionLogs, templates, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, openDraftId, keyFocus],
  );
  return (
    <Card className="flex flex-col gap-2">
      <Eyebrow>De coach</Eyebrow>
      <div className="mt-1 flex flex-col gap-1.5">
        {course.lines.map((line) => (
          <p key={line} className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{line}</p>
        ))}
      </div>
    </Card>
  );
}
