import type { RunDetail } from '../../../models/runDetail';
import { NOISE } from '../runMetrics';
import { PACING, cadenceRange, formFacts } from '../runDetailRules';
import { isNum } from '../../../utils/guards';
import { nl } from './detailText';

// Form.

export type FormKey = 'cadence' | 'stanceTimeMs' | 'stepLengthM' | 'oscillationMm' | 'stanceBalanceLeftPct';

const FORM_KEYS: FormKey[] = ['cadence', 'stanceTimeMs', 'stepLengthM', 'oscillationMm', 'stanceBalanceLeftPct'];

export const FORM_INFO: Record<FormKey, { label: string; noun: string; unit: string; decimals: number; scale: number; meaning: string }> = {
  cadence: { label: 'Cadans', noun: 'cadans', unit: 'stappen/min', decimals: 0, scale: 1, meaning: 'Hoeveel stappen je per minuut zet. Hij verandert weinig met je tempo. Wat bij jou past hangt af van je eigen gemiddelde, niet van een vaste norm als 180.' },
  stanceTimeMs: { label: 'Grondcontact', noun: 'grondcontact', unit: 'ms', decimals: 0, scale: 1, meaning: 'Hoe lang je voet bij elke stap op de grond is. Binnen één loop kan een langer grondcontact bij hetzelfde tempo op vermoeidheid wijzen. Dat verschilt per persoon.' },
  stepLengthM: { label: 'Staplengte', noun: 'pas', unit: 'cm', decimals: 0, scale: 100, meaning: 'De afstand van één stap. Als je trager gaat, zit het verlies meestal in je pas en niet in je cadans.' },
  oscillationMm: { label: 'Op en neer', noun: 'verticale oscillatie', unit: 'mm', decimals: 0, scale: 1, meaning: 'Hoeveel je bij elke stap op en neer gaat (verticale oscillatie). Na één loop zegt het weinig. Het is vooral een getal om je eigen lijn te volgen.' },
  stanceBalanceLeftPct: { label: 'Balans', noun: 'balans', unit: '% links', decimals: 1, scale: 1, meaning: 'Hoe je grondcontact over links en rechts verdeeld is. Alleen een verdeling die over meerdere lopen buiten ongeveer 52 tegen 48 blijft is het bekijken waard.' },
};

/** The measured figures that are switched on, in a fixed order. */
export function formKeysOf(rd: RunDetail, enabled: Record<FormKey, boolean>): FormKey[] {
  const full = rd.kms.filter((k) => k.distanceM >= PACING.fullKmM);
  if (full.length === 0) return [];
  return FORM_KEYS.filter((key) => enabled[key] && full.filter((k) => isNum(k[key])).length >= Math.max(1, full.length / 2));
}

interface FormPoint {
  km: number;
  value: number;
}

/** One point per km, in the unit of the screen. */
export function formSeries(rd: RunDetail, key: FormKey): FormPoint[] {
  const scale = FORM_INFO[key].scale;
  return rd.kms.filter((k) => k.distanceM >= PACING.fullKmM && isNum(k[key])).map((k) => ({ km: k.index, value: (k[key] as number) * scale }));
}

// The change that counts in one run: cadence 2 steps, contact NOISE.stancePct, step 3 cm. Oscillation and
// balance have no spread figure, only a range.
const FORM_MIN_CHANGE: Partial<Record<FormKey, (first: number) => number>> = {
  cadence: () => 2,
  stanceTimeMs: (first) => (first * NOISE.stancePct) / 100,
  stepLengthM: () => 0.03,
};

/** One fact, never a verdict. */
export function formFactLine(rd: RunDetail, key: FormKey): string | undefined {
  const info = FORM_INFO[key];
  const fmt = (v: number) => `${nl(v * info.scale, info.decimals)} ${info.unit}`;
  const fact = formFacts(rd).find((f) => f.metric === key);
  const min = FORM_MIN_CHANGE[key];
  if (fact && min && Math.abs(fact.change) >= min(fact.first)) {
    const more = fact.change > 0;
    const word =
      key === 'cadence' ? (more ? 'hoger' : 'lager') : key === 'stanceTimeMs' ? (more ? 'langer' : 'korter') : more ? 'langer' : 'korter';
    const amount = key === 'stepLengthM' ? `${Math.round(Math.abs(fact.change) * 100)} cm` : `${nl(Math.abs(fact.change), info.decimals)} ${key === 'cadence' ? 'stappen per minuut' : info.unit}`;
    const subject = key === 'stepLengthM' ? 'Je pas' : `Je ${info.noun}`;
    return `${subject} werd in het laatste derde ${amount} ${word} dan in het eerste.`;
  }
  if (key === 'cadence') {
    const r = cadenceRange(rd);
    if (r !== undefined) return r < 1.5 ? 'Je cadans bleef vrijwel gelijk.' : r <= 4 ? `Je cadans bleef binnen ${Math.round(r)} stappen per minuut.` : `Je cadans liep ${Math.round(r)} stappen per minuut uiteen over de kilometers.`;
  }
  const pts = formSeries(rd, key);
  if (pts.length < 2) return undefined;
  const vals = pts.map((p) => p.value);
  if (key === 'stanceBalanceLeftPct') {
    // A split over two sides: say left and right.
    const lo = Math.min(...vals) / info.scale;
    const hi = Math.max(...vals) / info.scale;
    const left = lo === hi ? `${nl(lo, info.decimals)} %` : `${nl(lo, info.decimals)} tot ${nl(hi, info.decimals)} %`;
    const right = lo === hi ? `${nl(100 - lo, info.decimals)} %` : `${nl(100 - hi, info.decimals)} tot ${nl(100 - lo, info.decimals)} %`;
    const even = lo >= 48 && hi <= 52;
    return `Links ${left}, rechts ${right}.${even ? ' Dat is mooi in evenwicht.' : ''}`;
  }
  return `Je ${key === 'stepLengthM' ? 'pas' : info.noun} lag tussen ${fmt(Math.min(...vals) / info.scale)} en ${fmt(Math.max(...vals) / info.scale)}.`;
}
