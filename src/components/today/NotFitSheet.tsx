// "Niet fit" on the mission card: one tap says why, and the sheet shows what moves before Akkoord. Illness and pain
// keep their own way and words.

import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import { bestMove, movePreview, NOT_FIT_REASONS, type MoveDay, type NotFitReason } from '../../engine/today/notFit';
import type { IllnessKind } from '../../models/illness';
import { weekdayShortNL } from '../../utils/dates';
import { notFitText } from '../../text/notFit';
import { coachText } from '../../text/coach';
import { IllnessChoices } from '../body/IllnessCard';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { TodaySheet } from './yourDay/TodaySheet';

/** The same days twice: what stands there now, and what stands there after Akkoord. */
function MoveDays({ days }: { days: MoveDay[] }) {
  const cols = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` };
  const cell = (names: string[], key: string, lands: boolean, flat: boolean) => (
    <div
      key={key}
      className="flex min-h-[52px] flex-col justify-center rounded-xl border px-2 py-1.5 text-[13px] leading-tight"
      style={{ borderColor: lands ? 'var(--color-ink)' : 'transparent', background: flat ? 'transparent' : 'var(--color-charcoal)', color: names.length > 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)', fontWeight: names.length > 0 ? 600 : 400 }}
    >
      {names.length > 0 ? names.map((n) => <span key={n} className="break-words">{n}</span>) : notFitText.rest}
    </div>
  );
  // Only the day a training lands on is marked, and only in the row after Akkoord.
  const lands = (d: MoveDay) => d.later.some((n) => !d.now.includes(n));
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={`${notFitText.now}, ${notFitText.later}`}>
      <div className="grid gap-1.5 text-[13px]" style={{ ...cols, color: 'var(--color-ink-dim)' }}>
        <span />
        {days.map((d) => <span key={d.date}>{weekdayShortNL(d.date)} {Number(d.date.slice(8))}</span>)}
      </div>
      {(['now', 'later'] as const).map((side) => (
        <div key={side} className="grid items-center gap-1.5" style={cols}>
          <span className="text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{notFitText[side]}</span>
          {days.map((d) => cell(d[side], `${side}${d.date}`, side === 'later' && lands(d), side === 'now'))}
        </div>
      ))}
    </div>
  );
}

export function NotFitSheet({
  title,
  suggestions,
  onAccept,
  onOtherDay,
  onShorter,
  onFloor,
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
  // Absent when nothing would lapse this week.
  onFloor?: () => void;
  onIll: (kind: IllnessKind) => void;
  onClose: () => void;
  // A test or a race: the app proposes no day for it by itself, the person picks one.
  ownDay?: boolean;
}) {
  const navigate = useNavigate();
  const { plannedSessions, templateById } = useAppData();
  const [reason, setReason] = useState<NotFitReason | null>(null);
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
              <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{notFitText.noDay}</p>
            ))}
            {(reason === 'tired' || reason === 'noTime') && (
              <div className="-mt-2 flex flex-col items-start">
                <TextButton tone="dim" icon="verder" onClick={then(onOtherDay)}>{notFitText.otherDay}</TextButton>
                {onShorter && <TextButton tone="dim" icon="verder" onClick={then(onShorter)}>{notFitText.shorter}</TextButton>}
                {reason === 'noTime' && onFloor && <TextButton tone="dim" icon="verder" onClick={then(onFloor)}>{notFitText.floor}</TextButton>}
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
