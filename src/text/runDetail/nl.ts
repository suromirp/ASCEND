import { plural } from '../plural';

const beats = (n: number) => plural(n, 'slag', 'slagen');

export const nl = {
  screen: 'Run in detail',
  back: 'Terug',
  lines: 'Lijnen kiezen',
  treadmill: 'Loopband',
  graph: 'Hartslag, tempo en hoogte over je loop. Hieronder staat elke kilometer in een lijst.',
  zone: { 1: 'heel rustig', 2: 'rustig', 3: 'stevig', 4: 'hard', 5: 'voluit' } as Record<1 | 2 | 3 | 4 | 5, string>,
  band: (word: string, zone: number) => `${word}, zone ${zone}`,
  legend: { km: 'Elk blok is een kilometer. Hoger is sneller, de kleur is je zone.', lap: 'Elk blok is een ronde. Hoger is sneller, de kleur is je zone.' },
  legendNoZone: { km: 'Elk blok is een kilometer. Hoger is sneller.', lap: 'Elk blok is een ronde. Hoger is sneller.' },
  // Under the four numbers at the top.
  read: {
    total: 'totaal', here: 'hier', piece: 'dit stuk', km: 'kilometer', lap: 'ronde', work: 'blok', hill: 'heuvel', recovery: 'herstel',
    pace: 'tempo', heart: 'hart', up: 'omhoog', height: 'hoogte', time: 'tijd',
  },
  extra: { cadence: 'Cadans', powerW: 'Vermogen' },
  stretch: {
    kms: (a: number, b: number) => (a === b ? `km ${a}` : `km ${a} tot ${b}`),
    fastStart: 'Snel van start', calmStart: 'Rustig op gang', atOnce: 'Meteen op tempo',
    rhythm: 'Mooi in je ritme', hilly: 'Op en neer met de heuvels', varied: 'Wisselend tempo',
    heartWorks: 'Je hart werkt harder', slower: 'Het ging langzamer', slowerUp: 'Langzamer, met klimmen', faster: 'Sneller naar het eind', held: 'Je hield het vol',
    warm: 'Inlopen', best: 'Beste 5 km', bestIn: (clock: string) => `5 km in ${clock}`, cool: 'Uitlopen',
    blocks: (n: number) => `${n} blokken`, hills: (n: number) => `${n} heuvels`,
  },
  split: {
    title: 'Verdeling', testTitle: 'Verdeling 5 km', bestTime: 'je beste 5 km',
    even: 'helften even snel',
    slower: (sec: number) => `tweede helft ${sec} s per km trager`, faster: (sec: number) => `tweede helft ${sec} s per km sneller`,
    first: 'eerste helft', second: 'tweede helft', difference: 'verschil per km',
  },
  heart: {
    title: 'Hart bij je tempo', testTitle: 'Je hart in de test', plainTitle: 'Je hartslag',
    rose: 'Liep op', roseNote: (n: number) => `${n} ${beats(n)} bij hetzelfde tempo`,
    pattern: (n: number, same: boolean) => `Je hartslag liep ${n} ${beats(n)} op${same ? ' terwijl je tempo ongeveer gelijk bleef' : ''}. Dat kan passen bij vermoeidheid of warmte.`,
    steady: 'Bleef in de pas', mean: (bpm: number) => `Gemiddeld ${bpm}`, meanNote: (bpm: number) => `gemiddeld ${bpm}`,
    higher: (n: number) => `${n} ${beats(n)} hoger in de tweede helft`, lower: (n: number) => `${n} ${beats(n)} lager in de tweede helft`, same: 'in beide helften gelijk',
    first: 'eerste helft', second: 'tweede helft', max: 'hoogst', drift: 'hart bij je tempo',
    pace: 'tempo', heart: 'hartslag',
  },
  steps: {
    title: 'Je stappen', same: 'Bleven gelijk', apart: 'Liepen uiteen', fewer: 'Werden minder', more: 'Werden sneller', perMinute: (n: number) => `${n} per minuut`,
    mean: 'gemiddeld over je loop', choose: 'Wat je wilt zien', perKm: (label: string, unit: string) => `${label} per kilometer, in ${unit}`,
  },
  noticed: { title: 'Over deze loop', word: 'Wat opviel' },
  climb: {
    title: 'Klimmen', flat: 'Bijna vlak', rolling: 'Licht op en neer', hilly: 'Heuvelachtig', up: (m: number) => `${m} m omhoog`,
    factUp: 'omhoog', factDown: 'omlaag', lowest: 'laagste punt', highest: 'hoogste punt', most: (km: number) => `meeste, in km ${km}`, map: 'Vlak is je horloge, lijn is de kaart.',
  },
  reps: {
    blocks: 'Je blokken', hills: 'Je heuvels', even: (n: number) => `Alle ${n} bijna gelijk`, fade: 'De laatste was trager', varied: 'Wisselend',
    count: (n: number, hills: boolean) => (hills ? `${n} heuvels` : `${n} blokken`),
    fadeNote: (sec: number) => `${sec} s per km trager dan de eerste`, spreadNote: (sec: number) => `${sec} s per km verschil`, timeNote: (clock: string) => `gemiddeld ${clock} per keer`,
    short: 'Voor een eerlijk tempo per keer zijn ze te kort. De gps is daar te grof voor.',
    someShort: 'Ze zijn niet allemaal lang genoeg voor een eerlijk tempo per keer, dus zie je hun tijd.',
    one: (n: number, hills: boolean) => `${hills ? 'heuvel' : 'blok'} ${n}`,
  },
  rest: {
    title: 'Herstel ertussen', word: (n: number) => `${n} ${beats(n)} omlaag`, note: 'in de eerste minuut erna',
    after: (n: number, hills: boolean) => `na ${hills ? 'heuvel' : 'blok'} ${n}`,
  },
  why: 'Waarom',
  explain: {
    ground: 'Waar het op rust', plan: 'Je planning', planText: (rule: string) => `verandert niet door dit advies. ${rule}`,
    compared: 'Vergeleken', strength: 'Hoe sterk', meaning: 'Wat het kan betekenen',
  },
  compare: {
    title: 'Tegen je eerdere lopen', testTitle: 'Tegen je eerdere tests',
    faster: (sec: number) => `${sec} s per km sneller`, slower: (sec: number) => `${sec} s per km trager`, same: 'Ongeveer even snel',
    than: (n: number) => `dan het midden van je ${n} vorige lopen van deze soort`, as: (n: number) => `als het midden van je ${n} vorige lopen van deze soort`,
    today: 'deze loop', before: 'eerder', up: 'hoger is sneller', more: 'Alle vergelijkingen',
    not: (reason: string) => `Niet te vergelijken: ${reason}.`, notPlain: 'Niet te vergelijken.', trend: 'Je trend over weken staat op Stand, onder Lopen.',
  },
  list: {
    km: 'Alle kilometers', lap: 'Alle rondes', per: 'Lijst', perKm: 'Per kilometer', perLap: 'Per ronde', all: (n: number) => `Alle ${n} kilometer tonen`,
    flat: 'vlak', hint: 'tik voor elk getal', work: 'werk', recovery: 'herstel',
  },
  // Small names under the numbers of one kilometre or lap.
  fact: {
    time: 'tijd', distance: 'afstand', pace: 'tempo', flatPace: 'alsof het vlak was', heart: 'hart gemiddeld', heartMax: 'hart hoogst', drop: 'slagen omlaag, eerste minuut',
    up: 'omhoog', down: 'omlaag', stopped: 'stilgestaan', headwind: 'tegenwind', tailwind: 'wind mee', kmh: 'km/u', power: 'vermogen', cadence: 'stappen per min',
    contact: 'voet aan de grond', step: 'per stap', bounce: 'op en neer', ratio: 'op en neer per stap', left: 'gewicht links',
  },
  note: {
    corrected: 'De loop is gecorrigeerd bij intervals.icu. De kilometers hieronder horen bij de vorige getallen. Ze worden opnieuw gelezen.',
    stopped: (clock: string) => `Je stond samen ${clock} stil. Dat telt niet mee in je tempo.`,
    indoor: 'Op een loopband komen afstand en tempo van de band of je pols.',
    short: 'Deze loop is te kort voor een verdeling.',
  },
  empty: {
    title: 'Je kilometers staan nog op je horloge', text: 'Haal ze op en je ziet hier je hele loop.', fetch: 'Details ophalen', again: 'Opnieuw proberen', busy: 'Details ophalen…',
    fileTitle: 'Geen kilometers bij deze loop', noWatchTitle: 'Deze loop heeft geen kilometers', noWatch: 'Koppel je horloge bij Instellingen, Lijf en horloge.',
  },
};
