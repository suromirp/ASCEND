import type { RunDetail } from '../../../models/runDetail';
import { formatPace } from '../aerobicTrend';
import { type Halves, halvesOf, heartOf } from './halves';
import { sum, clock, nl } from './detailText';
import { type RunKind, verdictKms } from './runKind';
import type { RunTotals } from './detailLines';
import { testStretchKms } from './runVerdict';

// The three numbers.

interface HeadStat {
  key: 'pace' | 'best' | 'split' | 'heart' | 'climb' | 'distance';
  label: string;
  value: string;
  unit?: string;
  note: string;
}

function splitNote(h: Halves, inBest: boolean): string {
  const d = Math.round(h.diffSec);
  const where = inBest ? ' van je 5 km' : '';
  if (d === 0) return `helften${where} even snel`;
  return `tweede helft${where} per km ${d > 0 ? 'trager' : 'sneller'}`;
}

/** Total climb in whole metres from the km you see; nothing without elevation data. */
export function runGainTotal(rd: RunDetail): number | undefined {
  if (!rd.kms.some((k) => k.gainM !== undefined)) return undefined;
  return Math.round(sum(rd.kms.map((k) => k.gainM ?? 0)));
}

export function headlineStats(rd: RunDetail, kind: RunKind, totals?: RunTotals): HeadStat[] {
  const out: HeadStat[] = [];
  const t = totals ?? { km: rd.totalM / 1000, sec: rd.movingSec };
  const pace = t.km > 0 ? t.sec / t.km : undefined;
  const test = kind === 'test' && rd.bestFive;
  if (test && rd.bestFive) {
    out.push({ key: 'best', label: 'Beste 5 km', value: clock(rd.bestFive.sec), note: `${formatPace(rd.bestFive.sec / 5)} per km, aaneengesloten` });
  } else if (pace !== undefined) {
    out.push({ key: 'pace', label: 'Tempo', value: formatPace(pace), unit: '/km', note: 'gemiddeld, zonder stilstaan' });
  }
  const h = halvesOf(verdictKms(rd, kind));
  if (h) {
    const d = Math.round(h.diffSec);
    out.push({ key: 'split', label: 'Verdeling', value: `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}`, unit: 's', note: splitNote(h, !!test) });
  }
  const stretch = testStretchKms(rd, kind);
  const heart = heartOf(stretch ?? rd.kms);
  if (heart) {
    const d = Math.round(heart.diff);
    const over = stretch ? 'gemiddeld over je 5 km' : 'gemiddeld';
    out.push({
      key: 'heart',
      label: 'Hartslag',
      value: String(Math.round(heart.mean)),
      unit: 'bpm',
      note: d === 0 ? `${over}, helften gelijk` : `${over}, ${d > 0 ? '+' : '−'}${Math.abs(d)} in de tweede helft`,
    });
  }
  const gain = runGainTotal(rd);
  if (out.length < 3 && gain !== undefined) out.push({ key: 'climb', label: 'Stijging', value: String(gain), unit: 'm', note: 'omhoog over de hele loop' });
  if (out.length < 3) out.push({ key: 'distance', label: 'Afstand', value: nl(rd.totalM / 1000, 2), unit: 'km', note: rd.pauseSec > 0 ? `met ${clock(rd.pauseSec)} stilstaan` : 'gemeten onderweg' });
  if (out.length < 3 && pace !== undefined && !out.some((s) => s.key === 'pace')) out.push({ key: 'pace', label: 'Tempo', value: formatPace(pace), unit: '/km', note: 'gemiddeld over de hele loop' });
  return out.slice(0, 3);
}
