import type { ShortTestText } from './nl';

export const en: ShortTestText = {
  early: (minute, warmup) => `Your test started in minute ${minute}. Warm up for ${warmup} minutes first.`,
  late: (minute, from, to) => `Your test only started in minute ${minute}. Start it between minute ${from} and ${to}.`,
  seconds: (n) => `${n} seconds`,
  minutes: (n) => (n === 1 ? '1 minute' : `${n} minutes`),
  paused: (count, length) =>
    `Your test was interrupted by ${count === 1 ? `a pause of ${length}` : `${count} pauses of ${length} in total`}, so it does not count. Nothing in your plan changes.`,
  pacedAt: (pace, asked) => `You ran ${pace} per km; your test pace is ${asked}.`,
  none: (minutes, asked) => `This run had no stretch of ${minutes} minutes around your test pace of ${asked} per km. Nothing in your plan changes.`,
  fastest: (minutes, pace) => `You ran your fastest ${minutes} minutes at ${pace} per km.`,
  noDistance: 'No distance was saved for this run, so your test cannot be read. Nothing in your plan changes.',
};
