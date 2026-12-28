// Every kilometre or lap behind one row. A tap opens the numbers of one in place and marks it in the graph.

import { useState } from 'react';
import type { RunDetail, RunKm, RunLap } from '../../../models/runDetail';
import type { HeartRateSettings } from '../../../engine/body/heartRateZones';
import { formatPace } from '../../../engine/running/aerobicTrend';
import { clock } from '../../../engine/running/detailView/detailText';
import { hrZoneOf } from '../../../engine/running/detailView/detailLines';
import { kmBetween, kmWord } from '../../../engine/running/detailView/paceBars';
import { pieceFacts } from '../../../engine/running/detailView/pieceFacts';
import { runDetailText } from '../../../text/runDetail';
import { EFFORT_COLOR } from '../../core/effortColor';
import { DisclosureRow } from '../../core/DisclosureRow';
import { TextButton } from '../../core/TextButton';
import { Segmented } from '../../core/ui';
import { RunFacts } from './RunFacts';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const text = runDetailText.list;
// A long run shows its first kilometres and the rest on a tap.
const LIST_FIRST = 12;
const LIST_LONG_KM = 30;

export type PieceKind = 'km' | 'lap';

export function RunPieceList({ rd, laps, first, hr, open, onToggle, selected, onSelect }: {
  rd: RunDetail;
  laps: RunLap[];
  // What the graph shows, so the list starts with the same.
  first: PieceKind;
  hr: HeartRateSettings | undefined;
  open: boolean;
  onToggle: () => void;
  selected?: { kind: PieceKind; index: number };
  onSelect: (kind: PieceKind, index: number) => void;
}) {
  const [mode, setMode] = useState<PieceKind>(first);
  const [all, setAll] = useState(false);
  const pieces: (RunKm | RunLap)[] = mode === 'lap' ? laps : rd.kms;
  const long = mode === 'km' && pieces.length > LIST_LONG_KM && !all;
  const paces = pieces.map((p) => p.paceSecKm).filter((p): p is number => p !== undefined);
  const fastest = Math.min(...paces);
  const meanPace = rd.totalM > 0 ? (rd.movingSec / rd.totalM) * 1000 : 0;
  return (
    <section className="rounded-2xl border px-4" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <DisclosureRow title={first === 'lap' ? text.lap : text.km} value={open ? undefined : text.hint} open={open} onToggle={onToggle}>
        {laps.length > 0 && (
          <div className="mb-2">
            <Segmented tall label={text.per} value={mode} onChange={setMode} options={[{ value: 'km', label: text.perKm }, { value: 'lap', label: text.perLap }]} />
          </div>
        )}
        {(long ? pieces.slice(0, LIST_FIRST) : pieces).map((p) => {
          const on = selected?.kind === mode && selected.index === p.index;
          return (
            <PieceRow key={p.index} piece={p} fastest={fastest} hr={hr} on={on} onClick={() => onSelect(mode, p.index)}>
              {'label' in p && p.label && <p className="mb-2 text-sm font-medium" style={ink}>{p.label}</p>}
              <RunFacts facts={pieceFacts(p)} />
              {mode === 'km' && <Between lines={[kmWord(p as RunKm, meanPace), ...kmBetween(rd, p as RunKm)]} />}
            </PieceRow>
          );
        })}
        {long && <TextButton onClick={() => setAll(true)}>{text.all(rd.kms.length)}</TextButton>}
      </DisclosureRow>
    </section>
  );
}

function Between({ lines }: { lines: (string | undefined)[] }) {
  return lines.map((l) => (l ? <p key={l} className="mt-2.5 text-sm leading-snug" style={dim}>{l}</p> : null));
}

function PieceRow({ piece, fastest, hr, on, onClick, children }: { piece: RunKm | RunLap; fastest: number; hr: HeartRateSettings | undefined; on: boolean; onClick: () => void; children: React.ReactNode }) {
  const zone = hrZoneOf(piece.hrAvg, hr);
  const kind = 'kind' in piece ? piece.kind : undefined;
  const gain = piece.gainM === undefined ? undefined : Math.round(piece.gainM);
  // Speed as a share of the fastest, stretched so the differences show.
  const width = piece.paceSecKm ? Math.max(38, 100 - (1 - fastest / piece.paceSecKm) * 260) : 38;
  return (
    <div>
      <button type="button" aria-expanded={on} onClick={onClick} className="flex min-h-[44px] w-full items-center gap-2.5 text-left font-sans text-sm tabular-nums active:opacity-80">
        <span className="w-6 shrink-0" style={{ color: on ? 'var(--color-action)' : 'var(--color-ink-dim)', fontWeight: on ? 700 : 400 }}>{piece.index}</span>
        <span className="relative h-6 min-w-0 flex-1">
          <span className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${width}%`, background: zone ? EFFORT_COLOR[zone] : 'var(--color-sage)', opacity: kind === 'recovery' ? 0.55 : 1 }} aria-hidden="true" />
          <span className="absolute inset-y-0 left-2.5 flex items-center font-semibold" style={{ color: 'var(--color-on-status)' }}>{piece.paceSecKm ? formatPace(piece.paceSecKm) : clock(piece.sec)}</span>
        </span>
        {piece.hrAvg !== undefined && <span className="w-8 shrink-0 text-right" style={ink}>{Math.round(piece.hrAvg)}</span>}
        {(kind || gain !== undefined) && <span className="w-12 shrink-0 text-right text-xs" style={dim}>{kind ? (kind === 'work' ? text.work : text.recovery) : gain ? `+${gain} m` : text.flat}</span>}
      </button>
      {on && <div className="pb-4 pl-8 pt-1.5">{children}</div>}
    </div>
  );
}
