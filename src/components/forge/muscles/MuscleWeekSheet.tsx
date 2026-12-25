// The sheet Week per spier, read only. It answers two questions: how is my week per muscle (the judgement) and what
// does my next training do (the line and the mint part of every bar). There is no proposal and no choice here, so no
// button for one either. All sentences come from muscleWeek.ts.
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eyebrow, InfoButton, Segmented } from '../../core/ui';
import { Icon } from '../../core/icons';
import { TextButton } from '../../core/TextButton';
import { usePageState } from '../../core/usePageState';
import type { MuscleGroup } from '../../../models/exercise';
import { NOT_IN_PROGRAM_LINE, unknownLine, type MuscleWeekRow, type MuscleWeekView } from '../../../engine/forge/muscles/muscleWeek';
import { HARD_SET_MAX_RIR } from '../../../engine/forge/muscles/muscleVolume';
import { ForgeSheet } from '../session/parts';
import { MuscleBar } from './MuscleBar';
import { SameWidth } from './SameWidth';
import { longestText } from '../../../utils/longestText';
import { MuscleWeekStrip } from './MuscleWeekStrip';
import { useMuscleWeek, type MuscleWeekChoice } from './useMuscleWeek';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const CHOICES: { value: MuscleWeekChoice; label: string }[] = [
  { value: 'week', label: 'Deze week' },
  { value: 'next', label: 'Volgende' },
  { value: 'month', label: '4 weken' },
];
const isChoice = (v: unknown): v is MuscleWeekChoice => v === 'week' || v === 'next' || v === 'month';

// Behind the i: one sentence and at most three points.
const INFO_LEAD = 'Sets per spier per week.';
const INFO_POINTS = [`Een set telt als hij zwaar was: hoogstens ${HARD_SET_MAX_RIR} herhalingen over.`, 'Een helper telt half.', 'Lopen en andere sport tellen niet als sets.'];

const numberOf = (row: MuscleWeekRow) => (row.off ? 'Train je niet' : row.numberText);

function RowView({ row, widest, open, planned, scale, onToggle }: { row: MuscleWeekRow; widest: { label: string; number: string }; open: boolean; planned: boolean; scale: number; onToggle: () => void }) {
  return (
    <div data-muscle={row.muscle}>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-label={row.ariaLabel} className="flex min-h-[44px] w-full items-center gap-3 text-left">
        <SameWidth widest={widest.label} className="min-w-24 text-sm" style={row.off ? DIM : INK}>
          {row.belowMin && <span aria-hidden="true" className="absolute -left-3 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full" style={{ background: 'var(--color-warning)' }} />}
          {row.label}
        </SameWidth>
        <span className="min-w-0 flex-1">
          <MuscleBar segments={row.segments} target={row.off ? 0 : row.target} scale={scale} muted={row.off} />
        </span>
        <SameWidth widest={widest.number} className="min-w-16 text-right text-sm tabular-nums" style={planned || row.off ? DIM : INK}>
          {numberOf(row)}
        </SameWidth>
      </button>
      {open && (
        <div className="flex flex-col gap-1 pb-2 text-sm leading-snug" style={DIM}>
          {row.days.map((d) => (
            <p key={d.date} style={{ opacity: d.done ? 1 : 0.7 }}>{d.line}</p>
          ))}
          <p className="tabular-nums">{row.totalsLine}</p>
          {row.softLine && <p>{row.softLine}</p>}
        </div>
      )}
    </div>
  );
}

function MonthWeeks({ weeks }: { weeks: NonNullable<MuscleWeekView['monthWeeks']> }) {
  return (
    <div role="group" aria-label="De laatste vier weken" className="grid grid-cols-4 gap-2">
      {weeks.map((w) => (
        <div key={w.weekStart} role="img" aria-label={`${w.label}, ${w.trainings} ${w.trainings === 1 ? 'krachttraining' : 'krachttrainingen'}`} className="flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl">
          <span className="text-xs leading-4" style={DIM}>{w.label}</span>
          <span className="flex items-center gap-1" aria-hidden="true">
            {w.trainings === 0 ? <span className="h-1 w-1 rounded-full" style={{ background: 'var(--color-control-border)' }} /> : Array.from({ length: Math.min(w.trainings, 6) }, (_, i) => <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--color-ink-dim)' }} />)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={DIM} aria-label="Legenda" role="group">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-2 w-4 rounded-full" style={{ background: 'var(--color-ink-dim)' }} />Gedaan</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="box-border h-2 w-4 rounded-full" style={{ border: '1px dashed var(--color-control-border)' }} />Gepland</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-4 w-0.5" style={{ background: 'var(--color-ink)' }} />Doel</span>
    </div>
  );
}

export function MuscleWeekSheet({ onClose, initialView = 'week', initialSelectedId }: { onClose: () => void; initialView?: MuscleWeekChoice; initialSelectedId?: string }) {
  const navigate = useNavigate();
  const [choice, setChoice] = usePageState<MuscleWeekChoice>('weekperspier-weergave', initialView, isChoice);
  const [openMuscle, setOpenMuscle] = usePageState<string | null>('weekperspier-rij', null);
  const [selectedId, setSelectedId] = useState<string | undefined>(initialSelectedId);
  const [otherDate, setOtherDate] = useState<string | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);
  const [info, setInfo] = useState(false);
  const goWeek = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const view = useMuscleWeek(choice, choice === 'month' ? undefined : selectedId);
  const month = choice === 'month';
  const planned = choice === 'next';
  const otherLine = otherDate ? view.strip.find((c) => c.date === otherDate)?.other?.line : undefined;
  const hasRows = view.groups.length > 0;
  const shownRows = [...view.groups.flatMap((g) => g.rows), ...(othersOpen ? view.others : [])];
  const widest = { label: longestText(shownRows.map((r) => r.label)), number: longestText(shownRows.map(numberOf)) };
  // A missed training is not "the next one", so it gets no mint.
  const stripSelected = view.next && !view.next.missed ? view.next.id : undefined;

  const pick = (next: MuscleWeekChoice) => {
    setChoice(next);
    setSelectedId(undefined);
    setOtherDate(null);
  };
  const toggle = (muscle: MuscleGroup) => setOpenMuscle((cur) => (cur === muscle ? null : muscle));
  const jump = (muscle: MuscleGroup) => {
    const el = body.current?.querySelector<HTMLElement>(`[data-muscle="${muscle}"]`);
    el?.scrollIntoView({ block: 'center' });
  };

  return (
    <ForgeSheet title="Week per spier" onClose={() => { onClose(); if (goWeek.current) navigate('/week'); }}>
      {(close) => (
        <div ref={body} className="flex flex-col">
          <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-2 px-4 pb-2" style={{ background: 'var(--color-surface)' }}>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Segmented<MuscleWeekChoice> tall label="Welke weken" value={choice} onChange={pick} options={CHOICES} />
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center">
                <InfoButton onClick={() => setInfo((v) => !v)} label={info ? 'Uitleg sluiten' : 'Uitleg over de sets'} />
              </div>
            </div>
            {!month && <MuscleWeekStrip strip={view.strip} selectedId={stripSelected} onSelect={(id) => { setSelectedId(id); setOtherDate(null); }} onOther={setOtherDate} />}
            {month && view.monthWeeks && <MonthWeeks weeks={view.monthWeeks} />}
          </div>

          {info && (
            <div className="mb-2 flex flex-col gap-1 text-sm leading-snug" style={DIM}>
              <p style={INK}>{INFO_LEAD}</p>
              <ul className="flex list-disc flex-col gap-0.5 pl-5">
                {INFO_POINTS.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </div>
          )}

          <div className="flex flex-col pt-1" aria-live="polite">
            <div className="flex items-center gap-2">
              {view.verdict.warn && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
              <p className="font-display text-xl leading-snug" style={INK}>{view.verdict.word}</p>
            </div>
            {view.verdict.firstMuscle && hasRows ? (
              <button type="button" onClick={() => jump(view.verdict.firstMuscle!)} className="flex min-h-[44px] items-center text-left text-sm leading-snug" style={DIM}>{view.verdict.line}</button>
            ) : (
              <p className="py-2 text-sm leading-snug" style={DIM}>{view.verdict.line}</p>
            )}
            {view.monthNote && <p className="text-sm leading-snug" style={DIM}>{view.monthNote}</p>}
            {view.lightNote && <p className="text-sm leading-snug" style={{ color: 'var(--color-status)' }} data-testid="spierweek-lichte-week">{view.lightNote}</p>}
          </div>

          {!hasRows && !month && view.verdict.word === 'Nog leeg' && (
            <div>
              <TextButton onClick={() => { goWeek.current = true; close(); }}>Naar Week</TextButton>
            </div>
          )}

          {!month && (otherLine || view.next || view.noNext) && (
            <div className="mt-1 flex min-h-[44px] items-center gap-3 border-t py-2" style={{ borderColor: 'var(--color-card-border)' }}>
              {otherLine ? (
                <p className="text-sm leading-snug" style={DIM}>{otherLine}</p>
              ) : view.next ? (
                <>
                  <span className="w-8 shrink-0 text-xs font-semibold tabular-nums" style={DIM}>{view.next.dayLabel}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-base leading-snug" style={INK}>{view.next.name}</span>
                    <span className="block text-sm leading-snug" style={DIM}>{view.next.line}</span>
                  </span>
                </>
              ) : (
                <p className="text-sm leading-snug" style={DIM}>{view.noNext}</p>
              )}
            </div>
          )}

          {hasRows && (
            <div className="mt-2 flex flex-col gap-3">
              {view.groups.map((g) => (
                <section key={g.key} aria-label={g.title}>
                  <div className="flex items-baseline justify-between gap-2">
                    <Eyebrow>{g.title}</Eyebrow>
                    {g.note && <span className="text-xs" style={{ color: g.note === NOT_IN_PROGRAM_LINE ? 'var(--color-ink-dim)' : 'var(--color-sage)' }}>{g.note}</span>}
                  </div>
                  <div className="flex flex-col">
                    {g.rows.map((r) => <RowView widest={widest} key={r.muscle} row={r} open={openMuscle === r.muscle} planned={planned} scale={view.scale} onToggle={() => toggle(r.muscle)} />)}
                  </div>
                </section>
              ))}

              {view.others.length > 0 && (
                <section aria-label="Overig">
                  <button type="button" onClick={() => setOthersOpen((v) => !v)} aria-expanded={othersOpen} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm" style={DIM}>
                    <span>{`Overig, ${view.others.length} spieren`}</span>
                    <span className="transition-transform" style={{ transform: othersOpen ? 'rotate(180deg)' : undefined }}><Icon name="omlaag" size={16} /></span>
                  </button>
                  {othersOpen && (
                    <div className="flex flex-col">
                      {view.others.map((r) => <RowView widest={widest} key={r.muscle} row={r} open={openMuscle === r.muscle} planned={planned} scale={view.scale} onToggle={() => toggle(r.muscle)} />)}
                    </div>
                  )}
                </section>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <Legend />
                {view.unknownSets > 0 && <p className="text-xs leading-snug" style={DIM}>{unknownLine(view.unknownSets, view.unknownName)}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </ForgeSheet>
  );
}
