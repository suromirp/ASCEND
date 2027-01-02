// "Niet fit" on the mission card: the person says why, and the app shows what moves before Akkoord.

export const nl = {
  move: 'Verplaatsen',
  button: 'Niet fit',
  sheet: 'Niet fit',
  reasons: { tired: 'Moe', noTime: 'Geen tijd', pain: 'Pijn', ill: 'Ziek' },
  now: 'Nu',
  later: 'Daarna',
  rest: 'Rust',
  // No day the app proposes by itself: every day asks a question, or it is a test or a race.
  noDay: 'Voor deze training kies je zelf een andere dag.',
  noLater: 'Later deze week past niet meer.',
  otherDay: 'Andere dag kiezen',
  shorter: 'Liever korter vandaag',
  week: 'Voorstel voor je week',
  painBody: 'Meld de plek bij Lichaam. Dan houdt je planning er rekening mee.',
  painButton: 'Naar Lichaam',
};

export type NotFitText = typeof nl;
