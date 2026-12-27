// The key numbers of the training as the panel divides them: how long and how much climb on top, the pace with its
// zone, and what is left over at the blocks.

import type { BriefFact } from '../sessionBrief';

export interface PanelFigures {
  // How long, or for a race how far: the first number.
  main?: BriefFact;
  climb?: BriefFact;
  pace?: BriefFact;
  // Other numbers, such as "5 × 1 min".
  numbers: BriefFact[];
  // Facts without a number ("Praten kan").
  words: BriefFact[];
}

const isNumber = (f: BriefFact) => /^[±]?\d/.test(f.value);
const isClimb = (f: BriefFact) => /^[±]?[\d.]+ m$/.test(f.value);
const isPace = (f: BriefFact) => f.label === 'per km';

export function panelFigures(facts: readonly BriefFact[]): PanelFigures {
  const [first, ...rest] = facts;
  const main = first && isNumber(first) ? first : undefined;
  const others = main ? rest : [...facts];
  const climb = others.find(isClimb);
  const pace = others.find(isPace);
  const left = others.filter((f) => f !== climb && f !== pace);
  return { ...(main ? { main } : {}), ...(climb ? { climb } : {}), ...(pace ? { pace } : {}), numbers: left.filter(isNumber), words: left.filter((f) => !isNumber(f)) };
}

/** "7:30" or "6:55 tot 7:55" per km as km per hour for a treadmill, slow to fast: [7.6, 8.7]. Undefined without a pace. */
export function beltSpeed(pace: string | undefined): [number, number] | undefined {
  const all = [...(pace ?? '').matchAll(/(\d+):(\d\d)/g)].map((m) => Number(m[1]) * 60 + Number(m[2])).filter((s) => s > 0);
  if (all.length === 0) return undefined;
  const speeds = all.map((s) => Math.round((3600 / s) * 10) / 10);
  return [Math.min(...speeds), Math.max(...speeds)];
}
