import type { RunDetail } from '../../../models/runDetail';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import { formatPace } from '../aerobicTrend';
import { NOISE, isUnavailable } from '../runMetrics';
import { climbLimitFor } from '../../route/elevation';
import {
  ADVICE_MIN_SEC,
  HILLY_M_PER_KM,
  PACING,
  WARMUP_MIN,
  blockFade,
  blockFadeSentence,
  driftFromKms,
  formFacts,
  nextTimeAdvice,
  pacingOf,
  testConditions,
  type KmDrift,
  type Pacing,
  type PlayedContext,
} from '../runDetailRules';
import { isNum } from '../../../utils/guards';
import { type RunKind, verdictKms, easyOrLong, runKindOf } from './runKind';
import { secs, beats, nl, pct, kmList, sum } from './detailText';

// Patterns.

export interface RunPattern {
  topic: 'Tempo' | 'Hartslag' | 'Loopvorm' | 'Terrein' | 'Wind' | 'Gewoonte' | 'Omstandigheden';
  text: string;
  /** How far past its threshold, 1 is just past; the card shows the three strongest. */
  strength: number;
  /** The sheet "Waarom". */
  why: { compared: string; strength: string; meaning: string };
}

// Drift is pace against heart rate, so it also grows when you slow down. Under this many beats the heart rate itself
// did not rise.
const ROSE_BEATS = 3;

/** The heart rate went up by itself while the pace stayed about the same. */
export const heartRose = (d: KmDrift): boolean =>
  d.beyondNoise && d.percent > 0 && Math.round(d.secondHeartRate - d.firstHeartRate) >= ROSE_BEATS;

/** Both halves went at about the same speed, from the drift and the heart rate of each. */
export const pacedAlike = (d: KmDrift): boolean =>
  Math.abs((1 - d.percent / 100) * (d.secondHeartRate / d.firstHeartRate) - 1) * 100 < PACING.halfPct;

interface PatternContext {
  kind: RunKind;
  indoor?: boolean;
  /** The climbs were the training, so a slow kilometre with one is no news. */
  hills?: boolean;
  played?: PlayedContext;
  /** A fast start in several of the latest hard runs. */
  recurring?: RecurringStart;
}

const GPS_NOTE = 'Eén kilometer schommelt door de gps zo\'n 3 procent.';

function pacePattern(p: Pacing | undefined, inBest: boolean): RunPattern | undefined {
  if (!p) return undefined;
  const where = inBest ? ' van je test' : '';
  if (p.word === 'te snel begonnen') {
    const s = Math.round(p.meanPace - p.firstPace);
    return {
      topic: 'Tempo',
      text: `Je begon ${secs(s)} per kilometer te snel. De eerste kilometer${where} was ${Math.round(p.firstFastPct)} procent sneller dan je gemiddelde en de tweede helft trager dan de eerste.`,
      strength: p.firstFastPct / PACING.fastStartPct,
      why: {
        compared: 'Je eerste kilometer tegen het gemiddelde van de hele loop, en de twee helften tegen elkaar.',
        strength: `${GPS_NOTE} Dit verschil is ${Math.round(p.firstFastPct)} procent. Vanaf ${PACING.fastStartPct} procent heet het een snelle start.`,
        meaning: 'Een start die te snel is kost meestal meer dan hij oplevert. Gelijkmatig lopen is meestal het snelst. De grens is te ijken op jouw gegevens.',
      },
    };
  }
  if (p.word === 'ingezakt' && p.sag) {
    return {
      topic: 'Tempo',
      text: `Vanaf km ${p.sag.km}${where} werd je ${Math.round(p.sag.pct)} procent trager dan je gemiddelde, zonder dat wind of een helling dat verklaart.`,
      strength: p.sag.pct / PACING.sagPct,
      why: {
        compared: 'Elke kilometer vanaf de derde tegen het gemiddelde van de loop.',
        strength: `${GPS_NOTE} Dit verschil is ${Math.round(p.sag.pct)} procent. Vanaf ${PACING.sagPct} procent heet het inzakken.`,
        meaning: 'Inzakken kan van een te snelle start komen, maar ook van vermoeidheid van die dag.',
      },
    };
  }
  if (p.word === 'sterker geëindigd') {
    return {
      topic: 'Tempo',
      text: `Je tweede helft ging ${Math.round(Math.abs(p.halfSlowPct))} procent sneller dan je eerste.`,
      strength: Math.abs(p.halfSlowPct) / PACING.halfPct,
      why: {
        compared: 'De eerste helft van de afstand tegen de tweede.',
        strength: `Vanaf ${PACING.halfPct} procent heet het een sterkere tweede helft. Dit verschil is ${Math.round(Math.abs(p.halfSlowPct))} procent.`,
        meaning: 'Je had aan het eind nog over. Bij een test kan dat betekenen dat je iets sneller kunt beginnen.',
      },
    };
  }
  return undefined;
}

/** Strongest first, at most three. */
export function runPatterns(rd: RunDetail, ctx: PatternContext): RunPattern[] {
  const out: RunPattern[] = [];
  const kms = verdictKms(rd, ctx.kind);
  const p = pacingOf(kms);
  const pace = ctx.kind === 'blocks' ? undefined : pacePattern(p, ctx.kind === 'test' && !!rd.bestFive);
  if (pace) out.push(pace);

  if (ctx.kind === 'blocks') {
    const fade = blockFade(rd.laps);
    if (fade) {
      out.push({
        topic: 'Tempo',
        text: blockFadeSentence(fade) as string,
        strength: fade.slowerPct / 4,
        why: {
          compared: `Je laatste werkblok tegen je eerste, van ${fade.blocks} blokken.`,
          strength: `${GPS_NOTE} Dit verschil is ${Math.round(fade.slowerPct)} procent. Vanaf 4 procent staat het hier.`,
          meaning: 'Het laatste blok even snel als het eerste is het doel van een tempoloop.',
        },
      });
    }
  }

  if (easyOrLong(ctx.kind)) {
    const drift = driftFromKms(rd, { easyOrLong: true });
    if (!isUnavailable(drift) && heartRose(drift)) {
      out.push({
        topic: 'Hartslag',
        text: `Je hartslag liep ${beats(drift.secondHeartRate - drift.firstHeartRate)} op${pacedAlike(drift) ? ' terwijl je tempo ongeveer gelijk bleef' : ''}. Dat kan passen bij vermoeidheid of warmte.`,
        strength: drift.percent / NOISE.driftPoints,
        why: {
          compared: `Je tempo per hartslag in de tweede helft tegen de eerste, over ${drift.blockMinutes} minuten zonder de eerste tien.`,
          strength: `De drift is ${nl(drift.percent)} procent. Vanaf ${NOISE.driftPoints} procent staat het hier.`,
          meaning: 'Een hartslag die oploopt bij gelijk tempo kan van warmte, te weinig drinken of vermoeidheid komen. De grens is een richtlijn van coaches, geen meting.',
        },
      });
    }
  }

  // A shorter step or longer ground contact in the last third at the same pace.
  for (const f of formFacts(rd)) {
    if (f.metric === 'stanceTimeMs' && f.change > 0 && (f.change / f.first) * 100 >= NOISE.stancePct) {
      const pc = (f.change / f.first) * 100;
      out.push({
        topic: 'Loopvorm',
        text: `In het laatste derde werd je grondcontact ${Math.round(f.change)} ms langer bij ongeveer hetzelfde tempo.`,
        strength: pc / NOISE.stancePct,
        why: {
          compared: 'Je grondcontact in het eerste derde van de kilometers tegen het laatste derde, alleen als het tempo binnen 6 procent bleef.',
          strength: `Het verschil is ${Math.round(pc)} procent. Vanaf ${NOISE.stancePct} procent staat het hier.`,
          meaning: 'Een langer grondcontact bij hetzelfde tempo kan op vermoeidheid wijzen, maar dat verschilt sterk per persoon.',
        },
      });
    }
    if (f.metric === 'stepLengthM' && f.change <= -0.03) {
      out.push({
        topic: 'Loopvorm',
        text: `In het laatste derde werd je pas ${Math.round(-f.change * 100)} cm korter.`,
        strength: -f.change / 0.03,
        why: {
          compared: 'Je staplengte in het eerste derde van de kilometers tegen het laatste derde, alleen als het tempo binnen 6 procent bleef.',
          strength: `Het verschil is ${Math.round(-f.change * 100)} cm. Vanaf 3 cm staat het hier.`,
          meaning: 'Een kortere pas bij hetzelfde tempo kan op vermoeide benen wijzen.',
        },
      });
    }
  }

  if (!ctx.indoor) {
    const meanPace = rd.totalM > 0 ? (rd.movingSec / rd.totalM) * 1000 : 0;
    const climbs = rd.kms
      .filter((k) => k.distanceM >= PACING.fullKmM && (k.gainM ?? 0) >= PACING.climbM && pct(k.paceSecKm, meanPace) >= PACING.sagPct)
      .sort((a, b) => b.paceSecKm - a.paceSecKm);
    if (climbs.length > 0 && !ctx.hills) {
      const k = climbs[0];
      const cost = k.paceSecKm - meanPace;
      out.push({
        topic: 'Terrein',
        text: `De klim op km ${k.index} (${Math.round(k.gainM as number)} m) kostte je ${secs(cost)} per kilometer.`,
        strength: pct(k.paceSecKm, meanPace) / PACING.sagPct,
        why: {
          compared: 'De kilometer met de klim tegen je gemiddelde tempo.',
          strength: `${GPS_NOTE} Deze kilometer was ${Math.round(pct(k.paceSecKm, meanPace))} procent trager.`,
          meaning: isNum(k.gapSecKm) ? `Gecorrigeerd voor de helling was het ${formatPace(k.gapSecKm)} per km.` : 'Bergop trager lopen bij dezelfde inspanning is gewoon.',
        },
      });
    }
    const windy = kms.filter((k) => (k.headwindKmh ?? 0) >= PACING.windKmh);
    if (windy.length > 0) {
      const top = Math.max(...windy.map((k) => k.headwindKmh as number));
      out.push({
        topic: 'Wind',
        text: `Op ${kmList(windy.map((k) => k.index))} had je tegenwind tot ongeveer ${Math.round(top)} km/u op borsthoogte.`,
        strength: top / PACING.windKmh,
        why: {
          compared: 'Je looprichting per kilometer tegen de wind van dat uur, omgerekend naar borsthoogte.',
          strength: `Vanaf ${PACING.windKmh} km/u kan tegenwind een kilometer merkbaar trager maken.`,
          meaning: 'Harde tegenwind kost grofweg 5 tot 10 procent tempo. Wind mee geeft maar ongeveer de helft terug. Een ruwe rekensom.',
        },
      });
    }
  }

  if (ctx.recurring) {
    out.push({
      topic: 'Gewoonte',
      text: `Je begint vaak te snel: ${ctx.recurring.count} van je laatste ${ctx.recurring.of} harde lopen.`,
      strength: 1 + ctx.recurring.count / 10,
      why: {
        compared: 'De verdeling van je laatste tests, wedstrijden en lopen met blokken.',
        strength: `Vanaf 3 van de laatste 5 heet het een gewoonte.`,
        meaning: 'Een gewoonte is makkelijker te veranderen als je hem kent. De grens is een eigen aanname.',
      },
    });
  }

  // A test: what played a part, after the patterns of the run.
  if (ctx.kind === 'test') {
    for (const f of testConditions(rd, ctx.played)) {
      if (f.kind === 'wind' && out.some((o) => o.topic === 'Wind')) continue;
      if (ctx.indoor && (f.kind === 'wind' || f.kind === 'route')) continue;
      out.push({
        topic: 'Omstandigheden',
        text: f.text,
        strength: 1,
        why: {
          compared: 'Wat er van die dag bekend is: het weer, je benen, wat je meldde en de reeks zelf.',
          strength: 'Een feit, geen oordeel.',
          meaning: 'Een test onder zwaardere omstandigheden geeft meestal tragere tempo\'s. Dat is de veilige kant op.',
        },
      });
    }
  }

  return out.sort((a, b) => b.strength - a.strength).slice(0, 3);
}

// A fast start that comes back.

interface RecurringStart {
  count: number;
  of: number;
}

const RECURRING_OF = 5;
const RECURRING_MIN = 3;

/** Three of the latest five tests, races and trainings with blocks began too fast, up to and including
 * `subject`. */
export function recurringFastStart(logs: SessionLog[], templates: SessionTemplate[], subject: Pick<SessionLog, 'completedAt'>): RecurringStart | undefined {
  const hard = logs
    .filter((l) => l.runDetail && l.completedAt <= subject.completedAt && !l.trim)
    .map((l) => ({ l, kind: runKindOf(l, templates) }))
    .filter((x) => x.kind === 'test' || x.kind === 'race' || x.kind === 'blocks')
    .sort((a, b) => b.l.completedAt.localeCompare(a.l.completedAt))
    .slice(0, RECURRING_OF);
  if (hard.length < RECURRING_MIN) return undefined;
  const count = hard.filter((x) => pacingOf(verdictKms(x.l.runDetail as RunDetail, x.kind))?.word === 'te snel begonnen').length;
  return count >= RECURRING_MIN ? { count, of: hard.length } : undefined;
}

// Advice for the next time.

export interface RunAdvice {
  title: 'Voor de volgende test' | 'Voor de volgende keer';
  lines: string[];
  why: string;
}

/** The one line of advice that is about the heart rate. */
export const DRIFT_ADVICE = 'Neem bij warm weer water mee en begin het eerste half uur rustig. Dat kan helpen je hartslag laag te houden.';

/** One or two suggestions from a fixed list; never a time or promise, never a planning change. Gone after
 * pain or "Slechter". */
export function runAdvice(rd: RunDetail, kind: RunKind, opts: { pain?: boolean; feltWorse?: boolean; indoor?: boolean } = {}): RunAdvice | undefined {
  if (opts.pain || opts.feltWorse) return undefined;
  const lines: string[] = [];
  if (kind === 'test' || kind === 'race') {
    const p = pacingOf(verdictKms(rd, kind));
    const a = nextTimeAdvice(p);
    if (a && a.kind !== 'even') lines.push(a.text);
    if (rd.bestFive && rd.bestFive.startSec < WARMUP_MIN * 60) lines.push('Loop voor je test eerst 10 minuten rustig in, met een paar versnellingen van 15 tot 20 seconden op testtempo.');
    if (rd.bestFive && rd.bestFive.kms.some((k) => (k.pauseSec ?? 0) > 0)) lines.push('Loop de 5 km aaneen, zonder te stoppen.');
    const kms = verdictKms(rd, kind);
    const km = sum(kms.map((k) => k.distanceM)) / 1000;
    const climb = sum(kms.map((k) => k.gainM ?? 0));
    if (!opts.indoor && km > 0 && climb / km > climbLimitFor(rd.counter, HILLY_M_PER_KM)) lines.push(`Kies voor je volgende test een vlakkere route; deze had ${Math.round(climb / km)} meter stijging per kilometer.`);
    if (lines.length === 0 && a?.kind === 'even') lines.push('Gelijkmatig gelopen. Houd dezelfde aanpak bij je volgende test.');
    return lines.length > 0
      ? { title: 'Voor de volgende test', lines: lines.slice(0, 2), why: 'Uit de verdeling van je test en wat er van die dag bekend is. Gelijkmatig lopen is meestal het snelst. Hoeveel sneller jij dan bent, zegt niemand vooraf.' }
      : undefined;
  }
  if (kind === 'blocks') {
    const fade = blockFade(rd.laps);
    if (fade) lines.push('Begin het eerste blok iets rustiger, zodat het laatste even snel kan.');
  } else {
    // An easy run goes on feel or heart rate: its pace is no advice.
    const p = kind === 'easy' ? undefined : pacingOf(rd.kms);
    if (p?.word === 'te snel begonnen') {
      const diff = Math.round(p.meanPace - p.firstPace);
      if (diff >= ADVICE_MIN_SEC) lines.push(`Begin de eerste kilometer ${secs(Math.round(diff / 5) * 5)} per kilometer rustiger. Dan blijft er meer over voor het eind.`);
    }
    if (easyOrLong(kind)) {
      const drift = driftFromKms(rd, { easyOrLong: true });
      if (!isUnavailable(drift) && heartRose(drift)) lines.push(DRIFT_ADVICE);
    }
  }
  return lines.length > 0 ? { title: 'Voor de volgende keer', lines: lines.slice(0, 2), why: 'Uit de verdeling van je tempo en je hartslag in deze loop. Een suggestie: je planning verandert er niet door.' } : undefined;
}
