// The tiles of "Run in detail": a picture, a word and a number, and behind a tap the sentences, patterns and advice
// that belong to it. The numbers on the screen come from `shown`, every verdict from `rules` (runClimb.ts).

import type { RunDetail, RunKm } from '../../../models/runDetail';
import { runDetailText } from '../../../text/runDetail';
import { formatNumberNL } from '../../../utils/number';
import { isNum } from '../../../utils/guards';
import { climbLimitFor } from '../../route/elevation';
import { formatPace } from '../aerobicTrend';
import { isUnavailable } from '../runMetrics';
import { HILLY_M_PER_KM, MIN_REPEAT_M, PACING, cadenceRange, driftFromKms, formFacts } from '../runDetailRules';
import { clock, pct, sum } from './detailText';
import { runGainTotal } from './headline';
import { halvesOf, heartOf, medianOf } from './halves';
import { FORM_INFO, formSeries, type FormKey } from './runFormFacts';
import { easyOrLong, verdictKms, type RunKind } from './runKind';
import { DRIFT_ADVICE, heartRose, pacedAlike, type RunAdvice, type RunPattern } from './runPatterns';
import { heartDrops, runRepeats } from './runRepeats';
import { runVerdict, testFocusLine } from './runVerdict';

export interface TileFact {
  value: string;
  unit?: string;
  label: string;
}

export type TilePicture =
  /** Heights from 0 to 1; `on` stands out. */
  | { kind: 'bars'; heights: number[]; on: number[] }
  /** Both in percent from their own middle, on one scale, so they part when one changes without the other. */
  | { kind: 'pair'; pace: number[]; heart: number[] }
  | { kind: 'line'; values: number[] }
  | { kind: 'height' }
  /** From the top of each repeat down to a minute later, in beats. */
  | { kind: 'drops'; drops: number[] };

export type TileKey = 'noticed' | 'split' | 'heart' | 'steps' | 'climb' | 'reps' | 'rest';

export interface RunTile {
  key: TileKey;
  title: string;
  word: string;
  note?: string;
  /** Worth a look: the word is amber. */
  warn?: boolean;
  picture: TilePicture;
  lines: string[];
  facts: TileFact[];
  patterns: RunPattern[];
  advice: string[];
}

type Bare = Omit<RunTile, 'patterns' | 'advice'>;

const text = runDetailText;

// Below this climb per kilometre a road is as good as flat.
const FLAT_M_PER_KM = 5;
// Steps per minute within which a cadence stayed the same.
const SAME_STEPS = 4;
const STEP_CHANGE = 2;

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
const speedHeights = (paces: number[]): number[] => {
  const top = Math.max(...paces.map((p) => 1 / p));
  const low = Math.min(...paces.map((p) => 1 / p));
  // At least ten percent apart, so a second or two never looks like a cliff.
  const span = Math.max(top - low, top * 0.1);
  return paces.map((p) => 1 - ((top - 1 / p) / span) * 0.6);
};

function splitTile(rules: RunDetail, kind: RunKind): Bare | undefined {
  const v = runVerdict(rules, kind, 'pace');
  if (v.tone === 'short' || v.tone === 'measure') return undefined;
  const test = kind === 'test' && !!rules.bestFive;
  const kms = verdictKms(rules, kind);
  const h = halvesOf(kms);
  if (!h) return undefined;
  const d = Math.round(h.diffSec);
  const full = kms.filter((k) => k.distanceM >= PACING.fullKmM).map((k) => k.paceSecKm);
  const focus = testFocusLine(rules, kind);
  return {
    key: 'split',
    title: test ? text.split.testTitle : text.split.title,
    word: v.word,
    note: d === 0 ? text.split.even : d > 0 ? text.split.slower(d) : text.split.faster(-d),
    warn: v.tone === 'fast-start' || v.tone === 'sag',
    picture: { kind: 'bars', heights: speedHeights(test ? full : [h.firstPace, h.secondPace]), on: [] },
    lines: [v.sentence, ...(focus ? [focus] : [])],
    facts: [
      ...(test ? [{ value: clock((rules.bestFive as NonNullable<RunDetail['bestFive']>).sec), label: text.split.bestTime }] : []),
      { value: formatPace(h.firstPace), unit: '/km', label: text.split.first },
      { value: formatPace(h.secondPace), unit: '/km', label: text.split.second },
      { value: signed(d), unit: 's', label: text.split.difference },
    ],
  };
}

function heartTile(rules: RunDetail, kind: RunKind): Bare | undefined {
  const test = kind === 'test' && !!rules.bestFive;
  const kms = verdictKms(rules, kind);
  const h = heartOf(kms);
  if (!h) return undefined;
  const drift = driftFromKms(rules, { easyOrLong: easyOrLong(kind) });
  const known = !isUnavailable(drift);
  const rose = known && heartRose(drift);
  const slowed = known && !rose && drift.beyondNoise && drift.percent > 0;
  const mean = Math.round(h.mean);
  const d = Math.round(h.diff);
  // One kilometre has no halves.
  const split = kms.filter((k) => isNum(k.hrAvg)).length >= 2;
  const full = kms.filter((k): k is RunKm & { hrAvg: number } => k.distanceM >= PACING.fullKmM && isNum(k.hrAvg));
  const midHr = medianOf(full.map((k) => k.hrAvg));
  const midSpeed = medianOf(full.map((k) => 1 / k.paceSecKm));
  const tops = kms.map((k) => k.hrMax).filter(isNum);
  const beatsUp = known ? Math.round(drift.secondHeartRate - drift.firstHeartRate) : 0;
  const words = rose
    ? { word: text.heart.rose, note: pacedAlike(drift) ? text.heart.roseNote(beatsUp) : text.heart.higher(beatsUp) }
    : known && !slowed
      ? { word: text.heart.steady, note: text.heart.meanNote(mean) }
      : { word: text.heart.mean(mean), note: !split ? undefined : d === 0 ? text.heart.same : d > 0 ? text.heart.higher(d) : text.heart.lower(-d) };
  return {
    key: 'heart',
    title: test ? text.heart.testTitle : known ? text.heart.title : text.heart.plainTitle,
    ...words,
    warn: rose,
    picture: { kind: 'pair', heart: full.map((k) => pct(k.hrAvg, midHr)), pace: full.map((k) => pct(1 / k.paceSecKm, midSpeed)) },
    lines: [],
    facts: [
      ...(split
        ? [
            { value: String(Math.round(h.first)), unit: 'bpm', label: text.heart.first },
            { value: String(Math.round(h.second)), unit: 'bpm', label: text.heart.second },
          ]
        : []),
      ...(tops.length > 0 ? [{ value: String(Math.round(Math.max(...tops))), unit: 'bpm', label: text.heart.max }] : []),
      ...(known ? [{ value: `${drift.percent > 0 ? '+' : ''}${formatNumberNL(drift.percent, 1)}`, unit: '%', label: text.heart.drift }] : []),
    ],
  };
}

function stepsTile(rules: RunDetail, keys: FormKey[], repeats: boolean): Bare | undefined {
  const first = keys[0];
  if (!first) return undefined;
  const meanOf = (key: FormKey) => {
    const s = formSeries(rules, key);
    return sum(s.map((p) => p.value)) / s.length;
  };
  const shown = (key: FormKey) => formatNumberNL(meanOf(key), FORM_INFO[key].decimals);
  let words: Pick<Bare, 'word' | 'note'> = { word: `${shown(first)} ${FORM_INFO[first].unit}`, note: FORM_INFO[first].label.toLowerCase() };
  if (first === 'cadence') {
    const perMinute = text.steps.perMinute(Math.round(meanOf('cadence')));
    const change = formFacts(rules).find((f) => f.metric === 'cadence')?.change ?? 0;
    const range = cadenceRange(rules);
    if (repeats || range === undefined) words = { word: perMinute, note: text.steps.mean };
    else if (Math.abs(change) >= STEP_CHANGE) words = { word: change > 0 ? text.steps.more : text.steps.fewer, note: perMinute };
    else words = { word: range <= SAME_STEPS ? text.steps.same : text.steps.apart, note: perMinute };
  }
  return {
    key: 'steps',
    title: text.steps.title,
    ...words,
    picture: { kind: 'line', values: formSeries(rules, first).map((p) => p.value) },
    lines: [],
    facts: keys.map((key) => ({ value: shown(key), unit: key === 'cadence' ? '/min' : FORM_INFO[key].unit, label: FORM_INFO[key].label.toLowerCase() })),
  };
}

function climbTile(shown: RunDetail, rules: RunDetail): Bare | undefined {
  const gain = runGainTotal(shown);
  if (!gain || rules.totalM <= 0) return undefined;
  const wordOf = (rd: RunDetail) => {
    const perKm = sum(rd.kms.map((k) => k.gainM ?? 0)) / (rules.totalM / 1000);
    return perKm < FLAT_M_PER_KM ? text.climb.flat : perKm > climbLimitFor(rules.counter, HILLY_M_PER_KM) ? text.climb.hilly : text.climb.rolling;
  };
  // An old count can be far too low: a word that does not fit the number beside it is left out.
  const word = wordOf(rules);
  const fits = word === wordOf(shown);
  const loss = Math.round(sum(shown.kms.map((k) => k.lossM ?? 0)));
  const most = shown.kms.reduce((a, b) => ((b.gainM ?? 0) > (a.gainM ?? 0) ? b : a));
  const top = Math.round(most.gainM ?? 0);
  const heights = shown.line.altitudeM.filter(isNum);
  return {
    key: 'climb',
    title: text.climb.title,
    word: fits ? word : text.climb.up(gain),
    ...(fits ? { note: text.climb.up(gain) } : {}),
    picture: { kind: 'height' },
    lines: [],
    facts: [
      { value: String(gain), unit: 'm', label: text.climb.factUp },
      { value: String(loss), unit: 'm', label: text.climb.factDown },
      ...(heights.length > 0 ? [
        { value: String(Math.round(Math.min(...heights))), unit: 'm', label: text.climb.lowest },
        { value: String(Math.round(Math.max(...heights))), unit: 'm', label: text.climb.highest },
      ] : []),
      ...(top > 0 && shown.kms.length > 1 ? [{ value: String(top), unit: 'm', label: text.climb.most(most.index) }] : []),
    ],
  };
}

function repsTile(rules: RunDetail, hills: boolean): Bare | undefined {
  const r = runRepeats(rules);
  if (!r) return undefined;
  const { spread, fade } = r;
  const n = r.work.length;
  const words = fade
    ? { word: text.reps.fade, note: text.reps.fadeNote(Math.round(fade.slowerSec)), warn: true }
    : spread
      ? { word: spread.even ? text.reps.even(n) : text.reps.varied, note: text.reps.spreadNote(Math.round(spread.diffSec)) }
      : { word: text.reps.count(n, hills), note: text.reps.timeNote(clock(r.meanSec)) };
  const longest = Math.max(...r.work.map((l) => l.sec));
  return {
    key: 'reps',
    title: hills ? text.reps.hills : text.reps.blocks,
    ...words,
    picture: { kind: 'bars', heights: spread ? speedHeights(r.work.map((l) => l.paceSecKm as number)) : r.work.map((l) => l.sec / longest), on: fade ? [n - 1] : [] },
    lines: spread ? [] : [r.work.every((l) => l.distanceM < MIN_REPEAT_M) ? text.reps.short : text.reps.someShort],
    facts: r.work.map((l, i) => (spread ? { value: formatPace(l.paceSecKm as number), unit: '/km', label: text.reps.one(i + 1, hills) } : { value: clock(l.sec), label: text.reps.one(i + 1, hills) })),
  };
}

function restTile(rules: RunDetail, hills: boolean): Bare | undefined {
  const list = heartDrops(rules);
  if (list.length === 0) return undefined;
  const drops = list.map((d) => d.beats);
  return {
    key: 'rest',
    title: text.rest.title,
    word: text.rest.word(Math.round(sum(drops) / drops.length)),
    note: text.rest.note,
    picture: { kind: 'drops', drops },
    lines: [],
    facts: list.map((d) => ({ value: String(Math.round(d.beats)), label: text.rest.after(d.after, hills) })),
  };
}

// A run too short or too oddly measured for any tile can still have something to say.
function noticedTile(rules: RunDetail): Bare {
  return { key: 'noticed', title: text.noticed.title, word: text.noticed.word, picture: { kind: 'bars', heights: speedHeights(rules.kms.map((k) => k.paceSecKm)), on: [] }, lines: [], facts: [] };
}

const TILE_OF: Record<RunPattern['topic'], TileKey> = { Tempo: 'split', Hartslag: 'heart', Loopvorm: 'steps', Terrein: 'climb', Wind: 'climb', Gewoonte: 'split', Omstandigheden: 'split' };

export interface TileInput {
  kind: RunKind;
  hills: boolean;
  indoor: boolean;
  /** The figures that are measured and switched on. */
  formKeys: FormKey[];
  /** Absent when switched off. */
  patterns?: RunPattern[];
  advice?: RunAdvice;
}

/** Four at most. A pattern or advice whose own tile is absent goes to the first one, so nothing is lost. */
export function runTiles(shown: RunDetail, rules: RunDetail, o: TileInput): RunTile[] {
  const repeats = (o.kind === 'blocks' || o.hills) && !!runRepeats(rules);
  const wrong = runVerdict(rules, o.kind).tone === 'measure';
  const list = [
    repeats ? repsTile(rules, o.hills) : o.hills ? undefined : splitTile(rules, o.kind),
    repeats ? restTile(rules, o.hills) : wrong ? undefined : heartTile(rules, o.kind),
    stepsTile(rules, o.formKeys, repeats),
    o.indoor ? undefined : climbTile(shown, rules),
  ].filter((t): t is Bare => !!t);
  if (list.length === 0) {
    if (rules.kms.length === 0 || (!o.patterns?.length && !o.advice)) return [];
    list.push(noticedTile(rules));
  }
  const has = (key: TileKey) => (list.some((t) => t.key === key) ? key : list[0].key);
  const patterns = (o.patterns ?? []).map((p) => ({ p, at: has(TILE_OF[p.topic]) }));
  const advice = (o.advice?.lines ?? []).map((line) => ({ line, at: has(line === DRIFT_ADVICE ? 'heart' : 'split') }));
  return list.map((t) => {
    const mine = patterns.filter((x) => x.at === t.key).map((x) => x.p);
    // The pattern says the same as the sentence of the verdict, with its reason.
    const said = t.key === 'split' && mine.some((p) => p.topic === 'Tempo');
    return { ...t, lines: said ? t.lines.slice(1) : t.lines, patterns: mine, advice: advice.filter((x) => x.at === t.key).map((x) => x.line) };
  });
}
