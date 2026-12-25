import { useAppData } from '../state/AppDataContext';
import { Eyebrow } from '../components/core/ui';
import { SkyBand } from '../components/core/SkyBand';
import { AerobicTrendCard } from '../components/running/AerobicTrendCard';
import { StandingSummary, type SummaryLine } from '../components/goals/standing/StandingSummary';
import { StandingList } from '../components/goals/standing/StandingList';
import { useStandingData } from '../components/goals/standing/useStandingData';
import { weekPositionLabel } from '../engine/week/weekLabel';
import { standingSentence } from '../engine/goals/standingRhythm';
import { legsFact, standingLayout, standingSentenceShown, standingWarnings, type StandingLineId } from '../engine/goals/standingPage';
import { waveHeader } from '../engine/planning/programLayout';
import { resolveCardOrder } from '../engine/today/cardOrder';
import { resolveProgramWeek } from '../utils/dates';

// "Je stand": how you are doing in legs, load and rhythm, and whether you improve. Three blocks: three lines on
// the sky (each opens its screen under /stand), one image (tempo at zone 2), and one list. Reads only; the one
// percentage "Klaar voor je doel" is on Ascend only. Decision: 2026-11-12-stand-minimal.md.

export function StandingPage() {
  const { settings } = useAppData();
  const d = useStandingData();
  const position = d.program ? resolveProgramWeek(d.program, d.today) : null;
  const restWeek = !!d.restWeek?.isRestWeek && !d.restWeek.skipped;

  // Without any training it says "nog niets" and when that comes.
  const { empty, leg, load, rhythm } = d;
  const sentence = !standingSentenceShown({ empty, restWeek })
    ? undefined
    : empty
      ? 'Na je eerste training zie je hier hoe je ervoor staat.'
      : standingSentence({ legLevel: leg.level, load, rhythm, restWeek });
  const warn = standingWarnings({ legsWord: leg.word, legsLevel: leg.level ?? 0, load: d.jump });
  const lineOf: Record<StandingLineId, SummaryLine> = {
    benen: { id: 'benen', label: 'Benen', word: empty ? 'Fris' : leg.word, fact: empty ? 'nog niets' : legsFact(d.legNow.contributions.length, d.legNow.index), to: '/stand/benen', warn: !empty && warn.benen },
    belasting: { id: 'belasting', label: 'Belasting', word: load?.word ?? 'Nog niets', fact: load?.fact ?? 'na enkele weken', to: '/stand/belasting', warn: warn.belasting },
    ritme: { id: 'ritme', label: 'Ritme', word: rhythm.enough && rhythm.status ? { on: 'Op schema', nearly: 'Bijna', behind: 'Achter' }[rhythm.status] : 'Nog niets', fact: rhythm.enough ? rhythm.fact : 'na twee weken', to: '/stand/ritme', warn: false },
  };

  // The stored order (engine/today/cardOrder.ts) decides lines and rows, without migration.
  const layout = standingLayout(resolveCardOrder('stand', settings.cardOrder));

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-6">
      <SkyBand>
        <div>
          {position && <Eyebrow>{waveHeader(position) ?? weekPositionLabel(position)}</Eyebrow>}
          <h1 className="font-display text-[28px] leading-[34px]" style={{ color: 'var(--color-ink)' }}>Je stand</h1>
          {sentence && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{sentence}</p>}
        </div>
        <StandingSummary lines={layout.lines.map((id) => lineOf[id])} />
      </SkyBand>

      <AerobicTrendCard />

      <StandingList order={layout.list} />
    </div>
  );
}
