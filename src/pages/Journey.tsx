// The journey planner "Op weg naar 1 augustus": tasks on the way to the GR5 that are not training, on a timeline
// with a tick box each. Opened from Ascend.

import { plural } from '../text/plural';
import { useLayoutEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, Eyebrow, PrimaryButton, PageHeader } from '../components/core/ui';
import { CheckCircle } from '../components/route/journey/CheckCircle';
import { BootBreakInPanel } from '../components/route/journey/BootBreakInPanel';
import { JourneyTaskSheet } from '../components/route/journey/JourneyTaskSheet';
import { useJourney } from '../components/route/journey/useJourney';
import { usePackList } from '../components/route/journey/usePackList';
import { formatDayMonthNL, formatDateNL, formatMonthNL, todayISO } from '../utils/dates';
import { journeyTimeline, journeyWeeksLeft, type TimelineTask } from '../engine/goals/journey';
import { baseWeightGrams, formatKg, packProgress } from '../engine/goals/packList';
import { Icon } from '../components/core/icons';
import { MIN_BREAKIN_WEEKS, type BootBreakInStatus } from '../engine/body/bootBreakIn';
import { heatAcclimationLine } from '../engine/body/heatAcclimation';
import { signalOn } from '../engine/settings/signalSettings';
import { useAppData } from '../state/AppDataContext';
import { ShelterCheck } from '../components/route/journey/ShelterCheck';

function rowMeta(row: TimelineTask, boots?: BootBreakInStatus): string {
  if (row.task.id === 'schoenen' && boots && (boots.kind === 'busy' || boots.kind === 'late') && row.status !== 'done') return boots.kind === 'late' ? `te laat voor ${MIN_BREAKIN_WEEKS} weken` : boots.line;
  if (row.status === 'done' && row.derived) return row.derived.toLowerCase();
  if (row.status === 'done') return row.doneOn ? `gedaan op ${formatDayMonthNL(row.doneOn)}` : 'gedaan';
  if (row.status === 'later') return `vanaf ${formatDayMonthNL(row.opensOn)}`;
  if (row.status === 'lapsed') return `was aan de beurt tot ${formatDayMonthNL(row.closesOn)}`;
  return `tot en met ${formatDayMonthNL(row.closesOn)}`;
}

// Tasks whose time has passed (you started later): together on top, not under months behind you.
const CATCH_UP_TITLE = 'Nu regelen';
const CATCH_UP_LINE = 'Deze taken waren eerder aan de beurt. Ze staan in de volgorde waarin ze op elkaar bouwen.';

export function JourneyPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { goalDate, state, derived, pick, tasks, progress, tick, untick, boots, setBoots } = useJourney();
  const { items } = usePackList();
  const { settings } = useAppData();
  const today = todayISO();
  // In the last weeks before a summer departure.
  const heatLine = heatAcclimationLine(goalDate, today, signalOn(settings, 'heatAcclimation'));

  const timeline = goalDate ? journeyTimeline(tasks, state, today, goalDate, pick?.task.id, derived) : [];
  // The open task lives in state, not in the address: the sheet takes one history step, and an address rewritten
  // under it would leave a copy of this page behind. A link with ?taak= (from Vandaag) opens the sheet once and the
  // address is cleaned.
  const taskParam = params.get('taak');
  const [selectedId, setSelectedId] = useState<string | null>(taskParam);
  useLayoutEffect(() => {
    if (!taskParam) return;
    setSelectedId(taskParam);
    setParams({}, { replace: true });
    // setParams only sets the address.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [taskParam]);
  const selected = timeline.flatMap((g) => g.tasks).find((r) => r.task.id === selectedId);
  const closeSheet = () => setSelectedId(null);

  const packs = packProgress(items);

  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-24 pt-6">
      <PageHeader eyebrow="Reis" title="Reisplanner" line={goalDate ? `Op weg naar ${formatDateNL(goalDate)}` : 'Op weg naar de start'} fallback="/ascend" />

      {!goalDate ? (
        <Card className="flex flex-col gap-3">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
            De taken staan op een tijdlijn tot je hoofddoel. Stel eerst een hoofddoel met een datum in, dan zie je hier wat wanneer aan de beurt is.
          </p>
          <PrimaryButton onClick={() => navigate('/ascend/doelen')}>Doel toevoegen</PrimaryButton>
        </Card>
      ) : (
        <>
          <ShelterCheck />
          <Card className="flex flex-col gap-2" texture>
            <div className="flex items-baseline justify-between">
              <Eyebrow>Je voorbereiding</Eyebrow>
              <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>nog {journeyWeeksLeft(today, goalDate)} {plural(journeyWeeksLeft(today, goalDate), 'week', 'weken')}</span>
            </div>
            <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{progress.done} van {progress.total} taken gedaan</p>
            <div className="h-1.5 w-full rounded-full" style={{ background: 'var(--color-card-border)' }} role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label="Taken gedaan">
              <div className="h-full rounded-full" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, background: 'var(--color-progress)' }} />
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
              Elke week komt er één taak naar voren op Vandaag. De rest staat hier op volgorde van wanneer het uiterlijk moet. Wat je niet haalt, blijft gewoon open.
            </p>
            {heatLine && <p className="border-t pt-2 text-sm leading-relaxed" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>{heatLine}</p>}
          </Card>

          <button onClick={() => navigate('/reis/paklijst')} className="text-left">
            <Card className="flex items-center justify-between gap-3">
              <div>
                <Eyebrow>Paklijst</Eyebrow>
                <p className="mt-1 text-sm" style={{ color: 'var(--color-ink)' }}>Basisgewicht {formatKg(baseWeightGrams(items))}</p>
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{packs.have} van {packs.total} onderdelen heb je al</p>
              </div>
              <span className="text-xl" style={{ color: 'var(--color-ink-dim)' }} aria-hidden="true"><Icon name="verder" size={16} /></span>
            </Card>
          </button>

          {timeline.map((group) => (
            <section key={group.catchUp ? 'nu' : group.month} className="flex flex-col gap-1" aria-label={group.catchUp ? CATCH_UP_TITLE : formatMonthNL(group.month)}>
              <Eyebrow>{group.catchUp ? CATCH_UP_TITLE : formatMonthNL(group.month)}</Eyebrow>
              {group.catchUp && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{CATCH_UP_LINE}</p>}
              <Card className="flex flex-col !p-2">
                {group.tasks.map((row) => (
                  <div
                    key={row.task.id}
                    className="flex items-center gap-1 rounded-xl border-b last:border-b-0"
                    style={{
                      borderColor: 'var(--color-card-border)',
                      background: row.isThisWeek && row.status !== 'done' ? 'var(--color-surface)' : undefined,
                    }}
                  >
                    <CheckCircle checked={row.status === 'done'} onToggle={() => (row.derived ? setSelectedId(row.task.id) : row.status === 'done' ? untick(row.task.id) : tick(row.task.id))} label={`${row.task.title}: ${row.derived ? 'af door je gegevens' : row.status === 'done' ? 'haal vinkje weg' : 'vink af'}`} />
                    <button onClick={() => setSelectedId(row.task.id)} className="flex min-h-[52px] min-w-0 flex-1 flex-col justify-center py-1.5 pr-2 text-left">
                      <span
                        className="text-sm leading-snug"
                        style={{ color: row.status === 'done' ? 'var(--color-ink-dim)' : 'var(--color-ink)', textDecoration: row.status === 'done' ? 'line-through' : undefined }}
                      >
                        {row.task.title}
                      </span>
                      <span className="text-xs" style={{ color: row.isThisWeek && row.status !== 'done' ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>
                        {row.isThisWeek && row.status !== 'done' ? `deze week, ${rowMeta(row, boots)}` : rowMeta(row, boots)}
                      </span>
                    </button>
                  </div>
                ))}
              </Card>
            </section>
          ))}
        </>
      )}

      {selected && (
        <JourneyTaskSheet
          row={selected}
          onTick={() => tick(selected.task.id)}
          onUntick={() => untick(selected.task.id)}
          onClose={closeSheet}
          extra={selected.task.id === 'schoenen' ? <BootBreakInPanel status={boots} boots={state?.boots} onSave={setBoots} /> : undefined}
        />
      )}
    </div>
  );
}
