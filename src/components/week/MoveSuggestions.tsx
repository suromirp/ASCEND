// The one place a session is moved from, for the session sheet and the card on Vandaag alike.

import { useRef, useState } from 'react';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import { weekName } from '../../engine/week/weekName';
import { weekText } from '../../text/week';
import { addDays, formatDateNL, mondayOfWeek, todayISO, weekdayLongNL, weekdayShortNL } from '../../utils/dates';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { Eyebrow, SecondaryButton } from '../core/ui';

function dayName(iso: string): string {
  const today = todayISO();
  if (iso === today) return 'Vandaag';
  if (iso === addDays(today, 1)) return `Morgen, ${weekdayLongNL(iso)}`;
  const day = weekdayLongNL(iso);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} ${formatDateNL(iso)}`;
}

export function MoveSuggestions({
  sessionDate,
  originalDate,
  suggestions,
  onPick,
  onPickDate,
  onSkip,
  onSameDay,
  catchUp = false,
  staysBehind,
}: {
  sessionDate: string;
  // The day a moved session came from is offered first, as "Terug naar".
  originalDate?: string;
  suggestions: MoveSuggestion[];
  onPick: (suggestion: MoveSuggestion) => void;
  onPickDate: (date: string) => void;
  // The session sheet has its own row for "Overslaan" and leaves this out.
  onSkip?: () => void;
  // Called when the day it already stands on is picked. A skipped training comes back there; without this handler a
  // note says that there is nothing to move.
  onSameDay?: () => void;
  // Catching up a missed training: only today and later days.
  catchUp?: boolean;
  // What does not go along to another week, in one line.
  staysBehind?: string;
}) {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [sameDayNote, setSameDayNote] = useState(false);
  const [pastNote, setPastNote] = useState(false);
  const dateRef = useRef<HTMLInputElement>(null);
  const today = todayISO();
  const ownWeek = mondayOfWeek(sessionDate);
  // A missed training on a date that is not in this week, or an exercise that stays behind: first in words, then the move.
  const [otherWeek, setOtherWeek] = useState<string | null>(null);
  const pickDate = (date: string) => {
    setOtherWeek(null);
    if (catchUp && date < today) { setPastNote(true); setSameDayNote(false); return; }
    setPastNote(false);
    if (date !== sessionDate) {
      setSameDayNote(false);
      if ((catchUp && mondayOfWeek(date) !== mondayOfWeek(today)) || (staysBehind && mondayOfWeek(date) !== ownWeek)) setOtherWeek(date);
      else onPickDate(date);
      return;
    }
    if (onSameDay) onSameDay();
    else setSameDayNote(true);
  };
  const openPicker = () => {
    setShowDatePicker(true);
    // Not every browser can open the calendar, so the field stays as a fallback.
    requestAnimationFrame(() => { try { dateRef.current?.showPicker?.(); } catch { /* the field is there */ } });
  };
  const back = originalDate && originalDate !== sessionDate && originalDate >= today ? originalDate : undefined;
  const visible = back ? suggestions.filter((sug) => sug.date !== back) : suggestions;
  const backTitle = !back ? ''
    : back === today ? 'Terug naar vandaag'
      : back === addDays(today, 1) ? 'Terug naar morgen'
        : `Terug naar ${weekdayLongNL(back)} ${formatDateNL(back)}`;
  // The days per week. The heading is there as soon as one of them is not in this week.
  const weekStarts = [...new Set([...(back ? [back] : []), ...visible.map((sug) => sug.date)].map(mondayOfWeek))].sort();
  const named = weekStarts.some((w) => w !== mondayOfWeek(today));
  return (
    <div className="flex flex-col gap-3">
      {catchUp && (
        <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          Kies vandaag of een dag erna.
        </p>
      )}
      {originalDate && originalDate < today && originalDate !== sessionDate && (
        <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          Eerst gepland op {weekdayShortNL(originalDate)} {formatDateNL(originalDate)}, die dag is voorbij.
        </p>
      )}
      {(back || visible.length > 0) ? (
        weekStarts.map((w) => (
          <div key={w} className="flex flex-col gap-2">
            {named && <Eyebrow>{weekName(w, today, 'group')}</Eyebrow>}
            {staysBehind && w !== ownWeek && <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{staysBehind}</p>}
            <SheetRows label={named ? weekName(w, today, 'group') : 'Voorgestelde dagen'}>
              {back && mondayOfWeek(back) === w && <SheetRow title={backTitle} sub="Oorspronkelijke dag" onClick={() => onPickDate(back)} />}
              {visible.filter((sug) => mondayOfWeek(sug.date) === w).map((sug) => (
                <SheetRow key={sug.date} title={dayName(sug.date)} sub={sug.note} onClick={() => onPick(sug)} />
              ))}
            </SheetRows>
          </div>
        ))
      ) : (
        <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
          Deze en volgende week is er geen dag met genoeg tijd en rust. Kies zelf een dag{onSkip ? ', of sla hem over' : ''}.
        </p>
      )}
      <div className="flex gap-3">
        <SecondaryButton onClick={openPicker}>Andere dag kiezen</SecondaryButton>
        {onSkip && <SecondaryButton onClick={onSkip}>Overslaan</SecondaryButton>}
      </div>
      {showDatePicker && (
        <div>
          <label htmlFor="move-date" className="mb-2 block text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>Datum</label>
          <input
            id="move-date"
            ref={dateRef}
            type="date"
            min={today}
            className="h-11 w-full rounded-xl border px-3 font-sans text-[15px] tabular-nums"
            style={{ borderColor: 'var(--color-control-border)', background: 'var(--color-charcoal)', color: 'var(--color-ink)' }}
            onChange={(e) => e.target.value && pickDate(e.target.value)}
          />
          {otherWeek && (
            <div className="mt-3 flex flex-col gap-3">
              <p className="text-[13px] leading-snug" style={{ color: 'var(--color-ink)' }}>
                {weekText.moved.otherWeek(dayName(otherWeek), weekName(otherWeek, today, 'in'))} {staysBehind}
              </p>
              <SecondaryButton onClick={() => onPickDate(otherWeek)}>{weekText.moved.confirm(`${weekdayLongNL(otherWeek)} ${formatDateNL(otherWeek)}`)}</SecondaryButton>
            </div>
          )}
          {pastNote && (
            <p className="mt-2 text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              Die dag is al voorbij. Kies vandaag of een dag erna.
            </p>
          )}
          {sameDayNote && (
            <p className="mt-2 text-[13px] leading-snug" style={{ color: 'var(--color-ink-dim)' }}>
              Hij staat al op {weekdayLongNL(sessionDate)} {formatDateNL(sessionDate)}. Kies een andere dag.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
