// Why a run that should have held the short test gives no result.

export const nl = {
  early: (minute: number, warmup: number) => `Je test begon in minuut ${minute}. Loop eerst ${warmup} minuten in.`,
  late: (minute: number, from: number, to: number) => `Je test begon pas in minuut ${minute}. Begin hem tussen minuut ${from} en ${to}.`,
  seconds: (n: number) => `${n} seconden`,
  minutes: (n: number) => (n === 1 ? '1 minuut' : n === 1.5 ? 'anderhalve minuut' : `${String(n).replace('.', ',')} minuten`),
  paused: (count: number, length: string) =>
    `Je pauzeerde ${count === 1 ? `${length} tijdens je test` : `${count} keer tijdens je test, samen ${length}`}, dus hij telt niet mee en je plan blijft gelijk.`,
  pacedAt: (pace: string, asked: string) => `Je liep ${pace} per km en je testtempo is ${asked}.`,
  none: (minutes: number, pace: string, asked: string) => `Je snelste ${minutes} minuten liep je op ${pace} per km en je testtempo is ${asked}, dus er is geen test te lezen.`,
  unreadable: 'In deze loop is geen test te lezen.',
  noPace: 'Bij deze loop is je tempo onderweg niet bewaard, dus je test is niet te lezen.',
};

export type ShortTestText = typeof nl;
