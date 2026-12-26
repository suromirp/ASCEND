// The day a training counts on: the reason in the finish sheet, and "Dag wijzigen" in the sheet of a log.

export const nl = {
  why: (beganDay: string, time: string, countsOn: string) =>
    beganDay === countsOn ? `Je begon ${beganDay} om ${time}, dus je training hoort bij die dag.` : `Je begon ${beganDay} om ${time}, maar dit is je training van ${countsOn}.`,
  row: 'Dag',
  change: 'Wijzigen',
  changeAria: (day: string) => `Dag wijzigen, nu ${day}`,
  was: (day: string) => `Was ${day}`,
  title: 'Op welke dag?',
  line: 'Alleen de dag verandert, de rest van je training blijft staan.',
  days: 'Dagen',
  now: 'Staat hier nu',
  planned: 'gepland',
  began: (time: string) => `begonnen om ${time}`,
  madeOn: (day: string) => `Eerst was het ${day}.`,
  back: 'Terugzetten',
  backAria: (day: string) => `Terugzetten naar ${day}`,
  done: (day: string) => `Je training staat nu op ${day}.`,
  gone: 'Je training is intussen veranderd. Kijk nog eens.',
  slow: 'Dit duurt langer dan verwacht. Kijk zo of de dag klopt. Zo niet, probeer het nog eens.',
  failed: 'Aanpassen lukte niet. Er is niets veranderd. Probeer het zo nog eens.',
};

export type TrainingDayText = typeof nl;
