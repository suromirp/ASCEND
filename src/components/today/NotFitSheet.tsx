// "Niet fit" on the mission card: one tap says why, and the sheet shows what moves before Akkoord. Illness and pain
// keep their own way and words.

import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import { bestMove, movePreview, NOT_FIT_REASONS, type NotFitReason } from '../../engine/today/notFit';
import type { IllnessKind } from '../../models/illness';
import { notFitText } from '../../text/notFit';
import { coachText } from '../../text/coach';
import { IllnessChoices } from '../body/IllnessCard';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from './yourDay/TodaySheet';
import { MoveDays } from '../week/MoveDays';

export function NotFitSheet({
  title,
  suggestions,
  onAccept,
  onOtherDay,
  onShorter,
  onWeek,
  start,
  onIll,
  onClose,
  ownDay,
}: {
  title: string;
  suggestions: MoveSuggestion[];
  onAccept: (suggestion: MoveSuggestion) => void;
  onOtherDay: () => void;
  // Absent where a shorter training is not offered (a test, a race, the setting off).
  onShorter?: () => void;
  // The proposal for your week, when no later day fits and the training can be skipped this week.
  onWeek?: () => void;
  // The reason that is already known this morning, so the sheet opens on it.
  start?: NotFitReason;
  onIll: (kind: IllnessKind) => void;
  onClose: () => void;
  // A test or a race: the app proposes no day for it by itself, the person picks one.
  ownDay?: boolean;
}) {
  const navigate = useNavigate();
  const { plannedSessions, templateById } = useAppData();
  const [reason, setReason] = useState<NotFitReason | null>(start ?? null);
  // What follows the choice runs when this sheet is gone, so that two sheets never stand over each other.
  const after = useRef<(() => void) | null>(null);
  const best = ownDay ? undefined : bestMove(suggestions);
  const days = best
    ? movePreview(best, plannedSessions.filter((s) => s.status !== 'skipped').map((s) => ({ id: s.id, date: s.scheduledDate, name: templateById.get(s.templateId)?.name ?? '' })))
    : [];
  return (
    <TodaySheet eyebrow={notFitText.sheet} title={title} onClose={() => { onClose(); after.current?.(); }}>
      {(close) => {
        const then = (action: () => void) => () => { after.current = action; close(); };
        return (
          <div className="flex min-h-[19rem] flex-col gap-4">
            <div className="grid grid-cols-4 gap-2">
              {NOT_FIT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={reason === r}
                  onClick={() => setReason(r)}
                  className="min-h-[48px] rounded-xl border px-1 text-sm font-medium active:opacity-70"
                  style={{ borderColor: reason === r ? 'var(--color-ink)' : 'var(--color-card-border)', background: reason === r ? 'var(--color-raised)' : 'transparent', color: 'var(--color-ink)' }}
                >
                  {notFitText.reasons[r]}
                </button>
              ))}
            </div>

            {(reason === 'tired' || reason === 'noTime') && (best && days.length > 0 ? (
              <>
                <MoveDays days={days} />
                <div className="flex items-center gap-2">
                  <PrimaryButton onClick={then(() => onAccept(best))}>Akkoord</PrimaryButton>
                  <TextButton tone="dim" className="shrink-0 whitespace-nowrap px-3" onClick={close}>Liever niet</TextButton>
                </div>
              </>
            ) : (
              <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{onWeek ? notFitText.noLater : notFitText.noDay}</p>
            ))}
            {(reason === 'tired' || reason === 'noTime') && (
              <div className="-mt-2 flex flex-col items-start">
                <TextButton tone="dim" icon="verder" onClick={then(onOtherDay)}>{notFitText.otherDay}</TextButton>
                {onShorter && <TextButton tone="dim" icon="verder" onClick={then(onShorter)}>{notFitText.shorter}</TextButton>}
                {onWeek && <TextButton tone="dim" icon="verder" onClick={then(onWeek)}>{notFitText.week}</TextButton>}
              </div>
            )}

            {reason === 'pain' && (
              <>
                <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{notFitText.painBody}</p>
                <div className="flex"><SecondaryButton tone="ink" onClick={then(() => navigate('/lichaam'))}>{notFitText.painButton}</SecondaryButton></div>
              </>
            )}

            {reason === 'ill' && (
              <>
                <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{coachText.illness.choose}</p>
                <IllnessChoices onPick={(kind) => then(() => onIll(kind))()} />
                <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{coachText.illness.doctor}</p>
              </>
            )}
          </div>
        );
      }}
    </TodaySheet>
  );
}
