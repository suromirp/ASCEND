import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../state/AppDataContext';
import { BODY_VIEWS, breakableSpotName, noteTitle, openComplaints, openComplaintsBySpot, openSoreness, openSorenessBySpot, resolvedComplaints, spotById } from '../engine/body/bodyMap';
import type { BodyView } from '../data/bodySpots';
import { recurrenceRange, recurringSpots, RECURRENCE_WEEKS, type RecurringSpot } from '../engine/body/bodyRecurrence';
import type { InjuryNote } from '../models/injury';
import { kindOf } from '../engine/body/injuryKind';
import { todayISO } from '../utils/dates';
import { scrollMainToTop } from '../utils/scrollMain';
import { resolveFigure } from '../engine/settings/figureSettings';
import { Card, Eyebrow, PageHeader, PrimaryButton, Segmented } from '../components/core/ui';
import { TextButton } from '../components/core/TextButton';
import { BodyFigure, type GlowLevel } from '../components/body/complaints/BodyFigure';
import { RecurringCard } from '../components/body/complaints/RecurringCard';
import { OpenComplaint, ResolvedComplaint } from '../components/body/complaints/Complaints';
import { ReportSheet } from '../components/body/complaints/ReportSheet';
import { usePageState } from '../components/core/usePageState';

// Lichaam as a figure: tap a muscle or joint, which lights up mint with its name, then open the detail with what
// to do, stretch, strengthen and report. Complaints sit under the figure, resolved ones folded away.
export function BodyPage() {
  const { injuryNotes, sessionLogs, settings, resolveInjury, deleteInjury } = useAppData();
  const navigate = useNavigate();
  const [view, setView] = usePageState<BodyView>('kant', 'front', (v) => v === 'front' || v === 'back');
  const [selectedId, setSelectedId] = usePageState<string | null>('plek', null, (v) => v === null || typeof v === 'string');
  const [showResolved, setShowResolved] = usePageState('opgelost', false, (v) => typeof v === 'boolean');
  const [reporting, setReporting] = useState(false);

  const { figure } = resolveFigure(settings);
  const today = todayISO();
  const bySpot = useMemo(() => openComplaintsBySpot(injuryNotes, today), [injuryNotes, today]);
  const flagged = useMemo(() => new Set(Object.keys(bySpot)), [bySpot]);
  const open = useMemo(() => openComplaints(injuryNotes, today), [injuryNotes, today]);
  const resolved = useMemo(() => resolvedComplaints(injuryNotes, today), [injuryNotes, today]);
  const soreness = useMemo(() => openSoreness(injuryNotes, today), [injuryNotes, today]);

  // What keeps returning: derived at read time from reports, training pain and old weekly answers, never stored.
  // Those spots get a soft sage glow, like open soreness and stiffness.
  const recurring = useMemo(() => recurringSpots({ notes: injuryNotes, logs: sessionLogs, checks: settings.weeklyHealthChecks, today }), [injuryNotes, sessionLogs, settings.weeklyHealthChecks, today]);
  const glow = useMemo(() => {
    const out: Record<string, GlowLevel> = {};
    const put = (id: string, level: GlowLevel) => { out[id] = Math.max(out[id] ?? 0, level) as GlowLevel; };
    for (const r of recurring) for (const id of r.spotIds) put(id, r.weeks >= 5 ? 3 : r.weeks >= 3 ? 2 : 1);
    for (const id of Object.keys(openSorenessBySpot(injuryNotes, today))) put(id, 1);
    return out;
  }, [recurring, injuryNotes, today]);
  const range = recurrenceRange(today);
  const pickRecurring = (item: RecurringSpot) => {
    const spot = spotById(item.spotId);
    if (!spot) return;
    setView(spot.view);
    setSelectedId(spot.id);
    scrollMainToTop();
  };

  const selected = spotById(selectedId ?? undefined);
  // A chosen spot belongs to the side you see.
  const shown = selected && selected.view === view ? selected : undefined;

  // The bar with the chosen spot covers the bottom of the screen; if the spot is under it, the page scrolls up.
  const barRef = useRef<HTMLDivElement>(null);
  const shownId = shown?.id;
  useEffect(() => {
    const scroller = document.getElementById('app-scroll');
    const bar = barRef.current;
    const spot = shownId ? document.querySelector<HTMLElement>(`[data-spot="${shownId}"]`) : null;
    if (!scroller || !bar || !spot) return;
    const overlap = spot.getBoundingClientRect().bottom - (bar.getBoundingClientRect().top - 8);
    if (overlap > 0) scroller.scrollBy({ top: overlap, behavior: 'auto' });
  }, [shownId]);

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-10 pt-6">
      <PageHeader eyebrow="Lichaam" title="Waar zit het?" line="Tik op de spier of het gewricht." fallback="/" />

      <div className="mx-auto w-full max-w-[260px]">
        <Segmented
          label="Kant van het lichaam"
          tall
          value={view}
          options={BODY_VIEWS.map((v) => ({ value: v.value, label: v.label }))}
          onChange={(v) => {
            setView(v);
            setSelectedId(null);
          }}
        />
      </div>

      <div>
        <BodyFigure view={view} figure={figure} selectedId={shown?.id} flagged={flagged} glow={glow} onPick={(s) => setSelectedId(s.id)} />
        {(Object.keys(glow).length > 0 || flagged.size > 0) && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
            {Object.keys(glow).length > 0 && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-3 w-3 rounded-[4px]" style={{ background: 'var(--color-sage)', opacity: 0.7 }} />kwam terug of speelt nu</span>}
            {flagged.size > 0 && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: 'var(--color-warning)' }} />open klacht</span>}
          </div>
        )}
        {shown && (
          <div ref={barRef} className="sticky bottom-3 z-10 mt-3">
            <Card className="flex items-center gap-3 !p-3">
              <div className="min-w-0 flex-1" aria-live="polite">
                <p className="break-words font-display text-xl leading-tight" style={{ color: 'var(--color-ink)' }}>{breakableSpotName(shown.name)}</p>
                <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{shown.muscle}</p>
                {flagged.has(shown.id) && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-warning)' }}>
                    <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full" style={{ background: 'var(--color-warning)' }} />
                    Open klacht
                  </p>
                )}
              </div>
              <div className="shrink-0">
                <PrimaryButton onClick={() => navigate(`/lichaam/${shown.id}`)}>Bekijk wat helpt</PrimaryButton>
              </div>
            </Card>
          </div>
        )}
      </div>

      <section className="flex flex-col gap-3" aria-label="Klachten">
        <Eyebrow>{open.length > 0 ? `Open klachten (${open.length})` : 'Open klachten'}</Eyebrow>
        {open.length === 0 && (
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Geen open klachten. Last van iets? Tik de plek aan en meld het.</p>
        )}
        {open.map((n) => (
          <OpenComplaint key={n.id} note={n} onResolve={(id) => void resolveInjury(id)} onDelete={(id) => void deleteInjury(id)} />
        ))}
        {soreness.length > 0 && (
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>
            Deze week: {sorenessPhrases(soreness)}. Na 7 dagen sluit dit vanzelf.
          </p>
        )}
        <div>
          <TextButton onClick={() => setReporting(true)}>Een klacht melden</TextButton>
        </div>
      </section>
      <RecurringCard items={recurring} from={range.from} weeks={RECURRENCE_WEEKS} onPick={pickRecurring} />
      {reporting && <ReportSheet onClose={() => setReporting(false)} />}

      {resolved.length > 0 && (
        <section className="flex flex-col" aria-label="Opgeloste klachten">
          <TextButton tone="dim" icon="omlaag" flipped={showResolved} onClick={() => setShowResolved((o) => !o)} aria-expanded={showResolved}>
            Opgelost ({resolved.length})
          </TextButton>
          {showResolved && resolved.map((n) => <ResolvedComplaint key={n.id} note={n} onDelete={(id) => void deleteInjury(id)} />)}
        </section>
      )}

      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Algemene uitleg, geen diagnose. Twijfel je, vraag het een fysio of je huisarts.</p>
    </div>
  );
}

// "spierpijn in je bovenbenen, stijfheid in je knie": each kind and place once.
function sorenessPhrases(notes: InjuryNote[]): string {
  const phrases = notes.map((n) => `${kindOf(n) === 'stijf' ? 'stijfheid' : kindOf(n)} in je ${noteTitle(n).toLowerCase()}`);
  return phrases.filter((p, i) => phrases.indexOf(p) === i).join(', ');
}
