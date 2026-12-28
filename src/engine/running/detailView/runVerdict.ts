// Every sentence of "Run in detail" is a fact, with "kan" for meaning, never a cause or promise. It
// reads only: the stored run detail is derived and append-only.

import { heartRose, pacedAlike } from './runPatterns';
import type { RunDetail, RunKm } from '../../../models/runDetail';
import { formatPace } from '../aerobicTrend';
import { isUnavailable } from '../runMetrics';
import { PACING, blockFadeSentence, driftFromKms, explainedSentence, pacingOf, type Pacing } from '../runDetailRules';
import { type RunKind, verdictKms, easyOrLong } from './runKind';
import { medianOf, halvesOf } from './halves';
import { secs, pct, kmList } from './detailText';
import { runRepeats } from './runRepeats';
import { testLayout } from './testCompare';

// The verdict in one word and one sentence.

type VerdictTone = 'measure' | 'short' | 'fast-start' | 'sag' | 'strong' | 'explained' | 'blocks-fade' | 'blocks-even' | 'heart' | 'even' | 'near-even' | 'mixed';

interface RunVerdict {
  word: string;
  sentence: string;
  tone: VerdictTone;
}

// A full km this much faster than the median one does not fit the run: GPS.
const MEASURE_FAST_FACTOR = 0.6;

/** First rule that fits: something the measurement cannot be, a pace pattern, a heart rate pattern, else
 * even or mixed. With `pace` the heart rate stays out, because it has its own place on the screen. */
export function runVerdict(rd: RunDetail, kind: RunKind, about: 'run' | 'pace' = 'run'): RunVerdict {
  const full = rd.kms.filter((k) => k.distanceM >= PACING.fullKmM);
  if (full.length >= 3) {
    const mid = medianOf(full.map((k) => k.paceSecKm));
    const odd = full.find((k) => k.paceSecKm < mid * MEASURE_FAST_FACTOR);
    if (odd) {
      return {
        word: 'Niet goed gemeten',
        tone: 'measure',
        sentence: `Km ${odd.index} in ${formatPace(odd.paceSecKm)} per km past niet bij de rest van je loop. De gps zat er waarschijnlijk naast.`,
      };
    }
  }

  if (kind === 'blocks') {
    const r = runRepeats(rd);
    if (r?.fade) return { word: 'Laatste blok trager', tone: 'blocks-fade', sentence: blockFadeSentence(r.fade) as string };
    if (r?.spread?.even) return { word: 'Blokken gelijk', tone: 'blocks-even', sentence: `Je ${r.work.length} blokken liepen binnen 4 procent van elkaar.` };
    if (r?.spread) return { word: 'Blokken wisselend', tone: 'mixed', sentence: `Tussen je snelste en je traagste blok zat ${secs(r.spread.diffSec)} per km.` };
  }

  const p = pacingOf(verdictKms(rd, kind));
  if (!p) return { word: 'Te kort voor een verdeling', tone: 'short', sentence: 'Met minder dan drie hele kilometers zegt de verdeling van je tempo nog niets.' };
  const firstSec = Math.round(p.meanPace - p.firstPace);
  if (p.word === 'te snel begonnen') {
    return {
      word: 'Te snel begonnen',
      tone: 'fast-start',
      sentence: `Je begon ${secs(firstSec)} per kilometer sneller dan je gemiddelde en de tweede helft ging ${Math.round(p.halfSlowPct)} procent trager dan de eerste.`,
    };
  }
  if (p.word === 'ingezakt' && p.sag) {
    const ofTest = kind === 'test' && rd.bestFive ? ' van je test' : '';
    return { word: 'Ingezakt', tone: 'sag', sentence: `Vanaf km ${p.sag.km}${ofTest} werd je ${Math.round(p.sag.pct)} procent trager dan je gemiddelde.` };
  }
  if (p.word === 'sterker geëindigd') {
    return { word: 'Sterk afgesloten', tone: 'strong', sentence: `Je tweede helft ging ${Math.round(Math.abs(p.halfSlowPct))} procent sneller dan je eerste.` };
  }
  if (p.explained) {
    return { word: p.explained.by === 'wind' ? 'Tegenwind' : 'Heuvelachtig', tone: 'explained', sentence: explainedSentence(p) as string };
  }
  if (about === 'run' && easyOrLong(kind)) {
    const drift = driftFromKms(rd, { easyOrLong: true });
    if (!isUnavailable(drift) && heartRose(drift) && pacedAlike(drift)) {
      return {
        word: 'Hartslag liep op',
        tone: 'heart',
        sentence: `Je hartslag ging van ${Math.round(drift.firstHeartRate)} naar ${Math.round(drift.secondHeartRate)} terwijl je tempo ongeveer gelijk bleef.`,
      };
    }
  }
  if (p.word === 'gelijkmatig') {
    return { word: 'Gelijkmatig', tone: 'even', sentence: 'Je tempo bleef gelijk. De tweede helft wijkt minder dan 2 procent af van de eerste.' };
  }
  // A test just outside "gelijkmatig" without an outlier km is not "op en neer": say how the halves differ.
  if (kind === 'test' && rd.bestFive) {
    const near = nearEvenTest(rd.bestFive.kms, p);
    if (near) return near;
  }
  return {
    word: 'Wisselend',
    tone: 'mixed',
    sentence: easyOrLong(kind)
      ? 'Je tempo ging op en neer zonder duidelijke lijn. Bij een rustige loop op gevoel of hartslag is dat gewoon.'
      : 'Je tempo ging op en neer zonder duidelijke lijn.',
  };
}

function nearEvenTest(kms: RunKm[], p: Pacing): RunVerdict | undefined {
  const full = kms.filter((k) => k.distanceM >= PACING.fullKmM);
  const off = full.map((k) => ({ k, pct: Math.abs(pct(k.paceSecKm, p.meanPace)) }));
  const worst = Math.max(...off.map((x) => x.pct));
  const h = halvesOf(kms);
  // Halves over the distance, not the first two km against the last two, which leaves out the middle one.
  if (!h || worst >= PACING.sagPct || Math.abs(pct(h.secondPace, h.firstPace)) >= PACING.nearEvenPct) return undefined;
  const d = Math.round(h.diffSec);
  const halves = d === 0
    ? 'Je helften waren even snel'
    : `Je tweede helft ging ${secs(Math.abs(d))} per km ${d > 0 ? 'trager' : 'sneller'} dan je eerste`;
  if (worst <= PACING.evenKmPct) return { word: 'Vrij gelijkmatig', tone: 'near-even', sentence: `${halves}, zonder kilometer die eruit sprong.` };
  const odd = off.filter((x) => x.pct > PACING.evenKmPct).map((x) => x.k.index);
  return { word: 'Vrij gelijkmatig', tone: 'near-even', sentence: `${halves}. ${odd.length === 1 ? `Alleen km ${odd[0]} van je test week` : `Alleen ${kmList(odd)} van je test weken`} iets meer af.` };
}

// With a warm-up or cooling down around the best 5 km, verdict, spread and heart rate are about the test.
function testStretchKms(rd: RunDetail, kind: RunKind): RunKm[] | undefined {
  return kind === 'test' && rd.bestFive ? rd.bestFive.kms : undefined;
}

/** The quiet line under the three numbers of such a test. */
export function testFocusLine(rd: RunDetail, kind: RunKind): string | undefined {
  if (!testStretchKms(rd, kind) || !testLayout(rd)) return undefined;
  return 'Oordeel, verdeling en hartslag gaan over je 5 km. Inlopen en uitlopen tellen hier niet mee.';
}
