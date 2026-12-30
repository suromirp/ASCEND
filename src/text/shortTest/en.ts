import type { ShortTestText } from './nl';

export const en: ShortTestText = {
  early: (minute, warmup) => `Your test started in minute ${minute}. Warm up for ${warmup} minutes first.`,
  late: (minute, from, to) => `Your test only started in minute ${minute}. Start it between minute ${from} and ${to}.`,
  seconds: (n) => `${n} seconds`,
  minutes: (n) => (n === 1 ? '1 minute' : `${n} minutes`),
  paused: (count, length) =>
    `You paused ${count === 1 ? `for ${length} during your test` : `${count} times during your test, ${length} in total`}, so it does not count and your plan stays the same.`,
  pacedAt: (pace, asked) => `You ran ${pace} per km and your test pace is ${asked}.`,
  none: (minutes, pace, asked) => `You ran your fastest ${minutes} minutes at ${pace} per km and your test pace is ${asked}, so there is no test to read.`,
  unreadable: 'There is no test to read in this run.',
  noPace: 'Your pace along the way was not saved for this run, so your test cannot be read.',
};
