// "Klaar voor je test": whether your strap was on, the watch recorded every second and the RR series came
// in, read from your last run with a series. Three facts with the watch in Instellingen, and on a test day
// one line in the Briefing when something misses. Pure.

export interface RunStreamFacts {
  logId: string;
  date: string;
  strapSeen: boolean;
  /** Median time between two points, seconds. */
  stepSec?: number;
  rr: boolean;
}

// Up to here it is every second (one missed point does not count).
const EVERY_SECOND_MAX = 1.5;

interface ReadinessFact {
  id: 'strap' | 'recording' | 'rr';
  ok: boolean;
  line: string;
}

export interface TestReadiness {
  /** No run with a series yet: one line, no facts. */
  empty?: string;
  facts: ReadinessFact[];
}

export const NO_RUN_YET = 'Nog geen loop met een reeks om uit af te lezen.';

export function testReadiness(facts: RunStreamFacts | undefined): TestReadiness {
  if (!facts) return { empty: NO_RUN_YET, facts: [] };
  const out: ReadinessFact[] = [];
  out.push(facts.strapSeen
    ? { id: 'strap', ok: true, line: 'Borstband gezien bij je laatste loop.' }
    : { id: 'strap', ok: false, line: 'Je laatste loop had geen borstband. Een test zonder telt niet voor je drempel.' });
  if (facts.stepSec !== undefined) {
    const every = facts.stepSec <= EVERY_SECOND_MAX;
    const n = Math.round(facts.stepSec);
    out.push(every
      ? { id: 'recording', ok: true, line: 'Je horloge sloeg elke seconde een punt op.' }
      : { id: 'recording', ok: false, line: `Je horloge sloeg ongeveer elke ${n} seconden een punt op. Zet de opslag op Elke seconde.` });
  }
  out.push(facts.rr
    ? { id: 'rr', ok: true, line: 'De RR-reeks van je band kwam binnen.' }
    : { id: 'rr', ok: false, line: 'Er kwam geen RR-reeks binnen van intervals.icu.' });
  return { facts: out };
}

/** The Briefing line on a test day: only the first thing that affects the test (strap or recording); RR is
 * not used yet. */
export function testReadyLine(r: TestReadiness): string | undefined {
  const strap = r.facts.find((f) => f.id === 'strap' && !f.ok);
  if (strap) return 'Borstband om: bij je laatste loop zag ASCEND hem niet, en zonder telt je test niet voor je drempel.';
  const rec = r.facts.find((f) => f.id === 'recording' && !f.ok);
  if (rec) return 'Je horloge slaat niet elke seconde een punt op. Zet de opslag voor je test op Elke seconde.';
  return undefined;
}

/** Median time between two points of a clock; pauses do not weigh. */
export function medianStepSec(timeSec: readonly number[]): number | undefined {
  const steps: number[] = [];
  for (let i = 1; i < timeSec.length; i++) {
    const d = timeSec[i] - timeSec[i - 1];
    if (Number.isFinite(d) && d > 0) steps.push(d);
  }
  if (steps.length === 0) return undefined;
  steps.sort((a, b) => a - b);
  const mid = Math.floor(steps.length / 2);
  return steps.length % 2 ? steps[mid] : (steps[mid - 1] + steps[mid]) / 2;
}
