const reasons = {
  excluded: 'zelf uitgezet',
  test: 'test of wedstrijd',
  hard: 'zware training',
  afterHard: 'hard stuk vooraf',
  outsideZone: 'hartslag buiten zone 2',
  unplanned: 'geen rustige loop uit je plan',
  walking: 'met wandelen ertussen',
  unsteady: 'te kort in één rustig tempo',
  hills: 'te veel hoogteverschil',
  noHeartRate: 'geen hartslag',
  warm: 'te warm',
};

/** Behind the i of Tempo bij zone 2: which runs do not count, and why. */
export const nl = {
  leftOutTitle: 'Telt niet mee',
  reasons,
  more: (runs: number) => (runs === 1 ? 'En nog 1 loop van eerder.' : `En nog ${runs} lopen van eerder.`),
  restRuns: (runs: number) => `${runs === 1 ? 'Eén rustige loop zonder stabiel stuk telt' : `${runs} rustige lopen zonder stabiel stuk tellen`} half mee, met de kilometers na de eerste 10 minuten.`,
  /** The running trends of your standing page: there are runs, but no trend has enough of them yet. */
  trendsGrowing: 'Nog te weinig lopen voor een trend',
  trendsWhy: 'Tik op een regel om te zien hoeveel lopen er nog nodig zijn.',
  restDot: 'rustige kilometers',
};
