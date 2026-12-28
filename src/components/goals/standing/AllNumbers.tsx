import { useAppData } from '../../../state/AppDataContext';
import { standingSentence } from '../../../engine/goals/standingRhythm';
import { legsFact, standingLayout, standingSentenceShown, standingWarnings, type StandingLineId } from '../../../engine/goals/standingPage';
import { resolveCardOrder } from '../../../engine/today/cardOrder';
import { AerobicTrendCard } from '../../running/AerobicTrendCard';
import { StandingSummary, type SummaryLine } from './StandingSummary';
import { StandingList } from './StandingList';
import { useStandingData } from './useStandingData';
import { standingText } from '../../../text/standing';

const text = standingText.all;

// Behind "Al je cijfers": legs, load and rhythm in three lines, your pace at zone 2 and one list. Reads only.

export function AllNumbers() {
  const { settings } = useAppData();
  const d = useStandingData();
  const restWeek = !!d.restWeek?.isRestWeek && !d.restWeek.skipped;

  // Without any training it says "nog niets" and when that comes.
  const { empty, leg, load, rhythm } = d;
  const sentence = !standingSentenceShown({ empty, restWeek })
    ? undefined
    : empty
      ? text.empty
      : standingSentence({ legLevel: leg.level, load, rhythm, restWeek });
  const warn = standingWarnings({ legsWord: leg.word, legsLevel: leg.level ?? 0, load: d.jump });
  const lineOf: Record<StandingLineId, SummaryLine> = {
    benen: { id: 'benen', label: text.legs, word: empty ? text.fresh : leg.word, fact: empty ? text.nothing : legsFact(d.legNow.contributions.length, d.legNow.index), to: '/stand/benen', warn: !empty && warn.benen },
    belasting: { id: 'belasting', label: text.load, word: load?.word ?? text.none, fact: load?.fact ?? text.afterWeeks, to: '/stand/belasting', warn: warn.belasting },
    ritme: { id: 'ritme', label: text.rhythm, word: rhythm.enough && rhythm.status ? text.status[rhythm.status] : text.none, fact: rhythm.enough ? rhythm.fact : text.afterTwo, to: '/stand/ritme', warn: false },
  };

  // The stored order (engine/today/cardOrder.ts) decides lines and rows, without migration.
  const layout = standingLayout(resolveCardOrder('stand', settings.cardOrder));

  return (
    <>
      {sentence && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{sentence}</p>}
      <StandingSummary lines={layout.lines.map((id) => lineOf[id])} />
      <AerobicTrendCard />
      <StandingList order={layout.list} />
    </>
  );
}
