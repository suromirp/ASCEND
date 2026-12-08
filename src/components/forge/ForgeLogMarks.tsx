// ASCEND: de tekens op een regel van het verloop en de legenda erachter (I-341). Alleen tonen; welke tekens een
// set heeft staat in engine/forgeLog.ts (`lineMarks`, `legendIds`). Eén onderdeel per teken, zodat de regel en
// de legenda nooit uit elkaar lopen. Ontwerp: docs/ontwerp/Forge verloop visueel 2026-12-08.md.

import { LEGEND_ORDER, legendIds, type ExerciseLines, type LegendId, type LineMark } from '../../engine/forgeLog';
import { Icon, type IconName } from '../icons';
import { Sheet } from '../settings/Sheet';
import { RirBubble } from './parts';

const SHAPE: Record<Exclude<LegendId, 'rir'>, { icon: IconName; color: string; legend: string }> = {
  zwaarste: { icon: 'vlag', color: 'var(--color-ink)', legend: 'Zwaarste set van deze oefening.' },
  'let-op': { icon: 'minrond', color: 'var(--color-warning)', legend: 'Let op: onder het bereik, of geen gewicht van het toestel past.' },
  forge: { icon: 'pijlrechts', color: 'var(--color-ink-dim)', legend: 'Forge stelde deze set bij.' },
  eigen: { icon: 'potlood', color: 'var(--color-ink-dim)', legend: 'Zelf aangepast.' },
  doorgevoerd: { icon: 'omlaag', color: 'var(--color-ink-dim)', legend: 'Doorgevoerd vanuit de set met het nummer erbij.' },
  toegevoegd: { icon: 'plus', color: 'var(--color-ink-dim)', legend: 'Zelf toegevoegd.' },
  weggehaald: { icon: 'wissen', color: 'var(--color-ink-dim)', legend: 'Zelf weggehaald.' },
  spotter: { icon: 'schild', color: 'var(--color-ink-dim)', legend: 'Zonder spotter minstens 1 over.' },
  'niet-gedaan': { icon: 'gepland', color: 'var(--color-ink-dim)', legend: 'Niet afgevinkt, of niet gedaan.' },
};

// Eén teken op een vlak van 24 px; bij doorgevoerd met het nummer van de bronset in 12 px.
export function SetMark({ mark }: { mark: LineMark }) {
  const s = SHAPE[mark.id];
  return (
    <span className="inline-flex h-6 shrink-0 items-center justify-center" style={{ color: s.color }} aria-hidden="true">
      <span className="flex h-6 w-6 items-center justify-center"><Icon name={s.icon} size={20} /></span>
      {mark.id === 'doorgevoerd' && mark.via && <span className="-ml-1 text-xs tabular-nums leading-none">{mark.via}</span>}
    </span>
  );
}

export function ForgeLogLegend({ groups, onClose }: { groups: ExerciseLines[]; onClose: () => void }) {
  const ids = legendIds(groups);
  return (
    <Sheet eyebrow="Verloop" title="De tekens" onClose={onClose} above>
      <ul className="flex flex-col">
        {LEGEND_ORDER.filter((id) => ids.includes(id)).map((id) => (
          <li key={id} className="flex min-h-12 items-center gap-3 border-t py-2 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
            <span className="flex w-10 shrink-0 justify-center">
              {id === 'rir' ? <RirBubble rir={2} label="2 over" /> : <SetMark mark={id === 'doorgevoerd' ? { id, via: '1' } : { id }} />}
            </span>
            <span className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
              {id === 'rir' ? 'Herhalingen die je overhoudt (RIR). Een omlijnd bolletje is het doel, niet zelf gekozen.' : SHAPE[id].legend}
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
