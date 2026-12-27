const reasons = {
  excluded: 'zelf uitgezet',
  test: 'test of wedstrijd',
  hard: 'zware training',
  afterHard: 'hard stuk vooraf',
  outsideZone: 'hartslag buiten zone 2',
  unplanned: 'geen rustige loop uit je plan',
  walking: 'met wandelen ertussen',
  unsteady: 'te kort in één rustig tempo',
  hills: 'heuvels of trail',
  unknownGround: 'niet bekend waar je liep',
  noHeartRate: 'geen hartslag',
  warm: 'te warm',
};

const times = (n: number) => `${n} keer`;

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
  // The card itself.
  onRoad: 'op de weg',
  today: 'vandaag',
  legend: { road: 'weg', hills: 'heuvels of trail', unknown: 'onbekend', warm: 'te warm' },
  climb: (metres: number) => `${metres} m omhoog`,
  chart: (runs: number) => `Tempo bij zone 2 per loop, sneller staat boven: ${runs === 1 ? 'één loop' : `${runs} lopen`}.`,
  chartLine: (from: string, to: string) => `De lijn door je lopen op de weg gaat van ${from} naar ${to} per km.`,
  card: {
    need: (runs: number, more: number) => `Je liep ${times(runs)} op de weg. Na nog ${times(more)} zie je of je sneller wordt.`,
    wait: (runs: number) => `Je liep ${times(runs)} op de weg. Over een paar weken zie je of je sneller wordt.`,
    noRoad: (runs: number) => `Er telt nog geen loop op de weg mee. Na ${times(runs)} op de weg zie je of je sneller wordt.`,
    unknown: (runs: number) => (runs === 1 ? 'Van één loop is niet bekend waar je liep.' : `Van ${runs} lopen is niet bekend waar je liep.`),
    faster: (seconds: string) => `Op de weg loop je ${seconds} per km sneller dan een maand geleden.`,
    slower: (seconds: string) => `Op de weg loop je ${seconds} per km langzamer dan een maand geleden.`,
    same: 'Op de weg loop je even snel als een maand geleden.',
    unclear: 'Op de weg loop je nog niet duidelijk sneller of langzamer dan een maand geleden.',
    apart: 'Je lopen op de weg verschillen nog te veel om iets te zeggen.',
  },
  seconds: (near: number, far: number) => (near === far ? `ongeveer ${far} seconden` : near === 0 ? `tot ${far} seconden` : `${near} tot ${far} seconden`),
  headIs: (runs: number, line: boolean) =>
    line ? `Het getal boven is waar de lijn door je ${runs} lopen op de weg nu staat. Elk teken is één loop.` : runs === 1 ? 'Het getal boven is je ene loop op de weg. Elk teken is één loop.' : `Het getal boven is het gemiddelde van je ${runs} lopen op de weg. Elk teken is één loop.`,
  groundWhy: 'Alleen lopen op de weg worden met elkaar vergeleken. Heuvels en onverharde paden maken je langzamer bij dezelfde hartslag, en dat zegt niets over je conditie.',
  // What a run went over, in the log and on the card.
  ground: {
    title: 'Ondergrond',
    paved: (pct: number) => `${pct}% verhard`,
    unpaved: (pct: number) => `${pct}% onverhard`,
    ask: 'Waar liep je?',
    askOn: (day: string) => `Waar liep je op ${day}?`,
    noTrack: 'Van deze loop is geen route bekend',
    unknown: 'Van deze loop is de ondergrond nog niet bekend',
    tooLittle: 'Van deze loop is te weinig van de ondergrond bekend',
    answers: { road: 'Weg', mixed: 'Gemengd', trail: 'Trail' },
    slow: 'Dit duurt langer dan verwacht. Kijk zo of je keuze klopt.',
    failed: 'Bewaren lukte niet. Probeer het zo nog eens.',
  },
};
