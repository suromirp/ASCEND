// An exercise you left out of a strength training and that comes back later in the week.

import { plural } from '../plural';

export const nl = {
  doneOf: (done: number, total: number) => `${done} van ${total} oefeningen`,
  coach: (n: number) => (n === 1 ? 'Gedaan, op één oefening na.' : `Gedaan, op ${n} oefeningen na.`),
  back: (name: string, day: string) => `${name} komt ${day} terug`,
  backLine: (sets: number, training: string, more: number) => `${sets} ${plural(sets, 'set', 'sets')} erbij in ${training}, ongeveer ${more} ${plural(more, 'minuut', 'minuten')} langer.`,
  askLine: 'Zonder antwoord komt hij niet terug.',
  undo: 'Ongedaan maken',
  undone: (name: string) => `${name} komt deze week niet terug.`,
  ask: (name: string, day: string) => `${name} ${day} alsnog doen?`,
  yes: 'Akkoord',
  no: 'Liever niet',
  enough: (name: string, muscle: string) => `Ook zonder ${name} haal je deze week je sets voor ${muscle}.`,
  anyway: (day: string) => `Toch op ${day}`,
  noRoom: (name: string) => `${name} past deze week niet meer in een andere training. Je hoeft hem niet in te halen.`,
  pain: (name: string) => `Door je pijn zet Forge ${name} niet in een andere training.`,
  failed: 'Dat lukte niet. Kijk in je week wat er nu staat.',
  weekNote: (n: number) => `+ ${n} ${plural(n, 'oefening', 'oefeningen')}`,
  here: (name: string) => `${name} komt hier terug`,
  hereLine: (day: string, sets: number) => `Overgeslagen op ${day}, nu ${sets} ${plural(sets, 'set', 'sets')}.`,
  hereMinutes: (more: number) => `Ongeveer ${more} ${plural(more, 'minuut', 'minuten')} extra.`,
  waits: (name: string) => `${name} komt hier niet terug zolang je pijn hebt op die plek.`,
  waitsLegs: (name: string) => `${name} komt hier niet terug. Je benen moeten fris blijven voor wat er kort daarna staat.`,
  fromDay: (day: string) => `van ${day}`,
  remove: 'Uit deze training halen',
  removeSub: (day: string) => `Je sloeg hem ${day} over. Alleen deze training verandert.`,
  setting: {
    title: 'Overgeslagen oefening',
    line: 'Sla je een oefening over, dan kan hij later in de week terugkomen. Nooit bij pijn op die plek.',
    note: 'Een oefening die je oversloeg in een krachttraining komt later in dezelfde week terug, als het past. Vanzelf met een melding, na een vraag, of niet.',
    keywords: ['overgeslagen', 'oefening', 'gemist', 'inhalen', 'terug', 'kracht', 'vanzelf', 'vragen'],
    extraReason: 'Zichtbaar zodra Gemiste sets bijvullen of Overgeslagen oefening aan staat',
    auto: 'Vanzelf',
    autoNote: 'Met een melding en Ongedaan maken',
    ask: 'Vragen',
    askNote: 'Eén vraag na de training, jij kiest',
    off: 'Uit',
    offNote: 'Hij komt die week niet terug',
  },
};

export type LeftOutText = typeof nl;
