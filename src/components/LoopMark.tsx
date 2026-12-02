import type { RouteProposal, RouteTarget } from '../models/route';
import { loopMark } from '../engine/routeSheet';
import { bailMark, bailPoint } from '../engine/routeInfo';
import { Icon } from './icons';

// Het ene getal bij een Rondje, naast de afstand: "6% dubbel" of "+0,8 km". Amber, geen zin (besluit 2026-12-01-echte-lus.md).
export function LoopMark({ proposal, target }: { proposal: RouteProposal; target: RouteTarget }) {
  const mark = loopMark(proposal, target);
  if (!mark) return null;
  return (
    <>
      {' · '}
      <span className="tabular-nums" style={{ color: 'var(--color-warning)' }}>{mark.text}</span>
    </>
  );
}

// Op de kaart in de Briefing hooguit één pictogram naast de afstand: Zonder kaart (ijsblauw, een tik opent het blad
// Route met de uitleg en Opnieuw), anders het afhaakgetal: een kleine ring zoals het afhaakpunt op de kaart (witte ring
// halverwege de lus) met "1,2 km" hemelsbreed terug. De ring is de legenda; een tik is niet nodig. Geen zinnen (besluit 2026-12-01-echte-lus.md).
export function BriefingMark({ proposal, noMap, onNoMap }: { proposal: RouteProposal; noMap: boolean; onNoMap: () => void }) {
  if (noMap) {
    return (
      <button type="button" onClick={onNoMap} aria-label="Zonder kaart" data-sheet-from="" className="-my-3 ml-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center align-middle" style={{ color: 'var(--color-status)' }}>
        <Icon name="zonderKaart" size={18} />
      </button>
    );
  }
  const bail = bailMark(bailPoint(proposal));
  if (!bail) return null;
  return (
    <>
      {' · '}
      <span className="inline-flex items-center whitespace-nowrap align-middle tabular-nums" aria-label={`Afhaken: ${bail} hemelsbreed terug`} title={`Afhaken: ${bail} hemelsbreed terug`}>
        <span aria-hidden="true" className="mr-1 inline-block h-2 w-2 rounded-full" style={{ border: '2px solid var(--color-ink)', background: 'var(--color-bg)' }} />
        {bail}
      </span>
    </>
  );
}
