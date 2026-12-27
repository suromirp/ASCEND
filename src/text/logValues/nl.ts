// Correcting the duration and the rating of a training you logged by hand, in the sheet of a log.

export const nl = {
  row: 'Duur en zwaarte',
  value: (duration: string, rpe: number | undefined) => (rpe === undefined ? duration : `${duration}, zwaarte ${rpe} van 10`),
  was: (values: string) => `Was ${values}`,
  change: 'Wijzigen',
  changeAria: (values: string) => `Duur en zwaarte wijzigen, nu ${values}`,
  title: 'Hoe lang en hoe zwaar?',
  first: (values: string) => `Eerst vulde je ${values} in.`,
  duration: 'Duur',
  minutes: 'min',
  back: 'Terugzetten',
  backAria: (values: string) => `Terugzetten naar ${values}`,
  gone: 'Je training is intussen veranderd. Sluit dit blad en kijk nog eens.',
  slow: 'Dit duurt langer dan verwacht. Kijk zo of de getallen kloppen. Zo niet, probeer het nog eens.',
  // For a counted sport without a rating. `fixed`: a training from another source, whose answer cannot be changed.
  assumed: (felt: string, fixed: boolean) => `Aangenomen: ${felt}. Tik als het anders was.${fixed ? ' Je antwoord staat daarna vast.' : ''}`,
  failed: 'Aanpassen lukte niet. Er is niets veranderd. Probeer het zo nog eens.',
};

export type LogValuesText = typeof nl;
