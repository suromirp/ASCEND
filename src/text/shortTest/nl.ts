// Why a run that should have held the short test gives no result.

export const nl = {
  early: (minute: number, warmup: number) => `Je test begon in minuut ${minute}. Loop eerst ${warmup} minuten in.`,
  late: (minute: number, from: number, to: number) => `Je test begon pas in minuut ${minute}. Begin hem tussen minuut ${from} en ${to}.`,
  seconds: (n: number) => `${n} seconden`,
  minutes: (n: number) => (n === 1 ? '1 minuut' : `${n} minuten`),
  paused: (count: number, length: string) =>
    `Je test is onderbroken door ${count === 1 ? `een pauze van ${length}` : `${count} pauzes van samen ${length}`}, dus hij telt niet mee. Er verandert niets aan je plan.`,
  pacedAt: (pace: string, asked: string) => `Je liep ${pace} per km; je testtempo is ${asked}.`,
  none: (minutes: number, asked: string) => `In deze loop zat geen stuk van ${minutes} minuten rond je testtempo van ${asked} per km. Er verandert niets aan je plan.`,
  fastest: (minutes: number, pace: string) => `Je snelste ${minutes} minuten liep je in ${pace} per km.`,
  noDistance: 'Van deze loop is geen afstand bewaard, dus je test is niet te lezen. Er verandert niets aan je plan.',
};

export type ShortTestText = typeof nl;
