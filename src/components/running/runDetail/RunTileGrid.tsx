// Four tiles with a picture, a word and a number. A tap opens one in place with everything behind it.

import { useState } from 'react';
import type { RunDetail, RunLine } from '../../../models/runDetail';
import type { FormKey } from '../../../engine/running/detailView/runFormFacts';
import type { RunAdvice, RunPattern } from '../../../engine/running/detailView/runPatterns';
import type { RunTile } from '../../../engine/running/detailView/runTiles';
import { PROPOSAL_LINE } from '../../../data/proposalLine';
import { runDetailText } from '../../../text/runDetail';
import { Icon } from '../../core/icons';
import { InfoButton } from '../../core/ui';
import { FormFigures } from './FormFigures';
import { RunFacts } from './RunFacts';
import { ExplainSheet } from './ExplainSheet';
import { TilePicture } from './TilePicture';
import type { Values } from './graphPaths';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const { explain } = runDetailText;

export function RunTileGrid({ tiles, isOpen, onToggle, rd, line, formKeys, mapLine, advice }: {
  tiles: RunTile[];
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
  // For verdicts and form; `line` is the one on the screen.
  rd: RunDetail;
  line: RunLine;
  formKeys: FormKey[];
  mapLine?: Values;
  advice?: Pick<RunAdvice, 'title' | 'why'>;
}) {
  const closed = tiles.filter((t) => !isOpen(t.key));
  return (
    <div className="grid grid-flow-dense grid-cols-2 gap-2.5">
      {tiles.map((tile) => {
        const open = isOpen(tile.key);
        // The last closed tile of an odd number fills its row, so there is never a hole.
        const wide = open || (closed.length % 2 === 1 && closed[closed.length - 1] === tile);
        return (
          <section key={tile.key} className={`min-w-0 rounded-2xl border ${wide ? 'col-span-2' : ''}`} style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
            <button type="button" aria-expanded={open} onClick={() => onToggle(tile.key)} className="flex w-full flex-col px-3.5 pb-3 pt-2.5 text-left active:opacity-80">
              <span className="flex w-full items-center justify-between gap-1 text-xs font-medium" style={dim}>
                {tile.title}
                <span className="shrink-0 transition-transform" style={{ transform: open ? 'rotate(180deg)' : undefined }}><Icon name="omlaag" size={16} /></span>
              </span>
              <TilePicture picture={tile.picture} tile={tile.key} line={line} mapLine={mapLine} open={open} />
              <span className="text-base font-semibold leading-tight" style={{ color: tile.warn ? 'var(--color-warning)' : 'var(--color-ink)' }}>{tile.word}</span>
              {tile.note && <span className="mt-0.5 font-sans text-sm leading-snug tabular-nums" style={dim}>{tile.note}</span>}
            </button>
            {open && <TileMore tile={tile} rd={rd} formKeys={formKeys} mapped={!!mapLine} advice={advice} />}
          </section>
        );
      })}
    </div>
  );
}

function TileMore({ tile, rd, formKeys, mapped, advice }: { tile: RunTile; rd: RunDetail; formKeys: FormKey[]; mapped: boolean; advice?: Pick<RunAdvice, 'title' | 'why'> }) {
  const [why, setWhy] = useState<RunPattern | 'advice' | null>(null);
  return (
    <div className="mx-3.5 flex flex-col gap-3 border-t pb-4 pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
      {tile.lines.map((l) => <p key={l} className="text-sm leading-snug" style={dim}>{l}</p>)}
      {tile.patterns.map((p) => (
        <div key={p.text} className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-sm leading-snug" style={ink}>{p.text}</p>
          <InfoButton onClick={() => setWhy(p)} label={`${runDetailText.why}: ${p.topic}`} />
        </div>
      ))}
      {tile.key === 'climb' && mapped && <p className="text-xs" style={dim}>{runDetailText.climb.map}</p>}
      {tile.key === 'steps' ? <FormFigures rd={rd} keys={formKeys} facts={tile.facts} /> : <RunFacts facts={tile.facts} />}
      {advice && tile.advice.length > 0 && (
        <div className="flex items-start gap-2 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium" style={dim}>{advice.title}</p>
            {tile.advice.map((l) => <p key={l} className="mt-1 text-sm leading-snug" style={ink}>{l}</p>)}
          </div>
          <InfoButton onClick={() => setWhy('advice')} label={runDetailText.why} />
        </div>
      )}
      {why === 'advice' && advice && (
        <ExplainSheet eyebrow={advice.title} title={runDetailText.why} onClose={() => setWhy(null)} points={[{ head: explain.ground, text: advice.why }, { head: explain.plan, text: explain.planText(PROPOSAL_LINE) }]} />
      )}
      {why && why !== 'advice' && (
        <ExplainSheet
          eyebrow={why.topic}
          title={runDetailText.why}
          onClose={() => setWhy(null)}
          points={[{ head: explain.compared, text: why.why.compared }, { head: explain.strength, text: why.why.strength }, { head: explain.meaning, text: why.why.meaning }]}
        />
      )}
    </div>
  );
}
