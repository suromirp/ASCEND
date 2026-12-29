// "Niet fit" on the mission card: the person says why, and the app shows what moves before Akkoord.

export const nl = {
  move: 'Verplaatsen',
  button: 'Niet fit',
  sheet: 'Niet fit',
  reasons: { tired: 'Moe', noTime: 'Geen tijd', pain: 'Pijn', ill: 'Ziek' },
  now: 'Nu',
  later: 'Straks',
  rest: 'Rust',
  // No day that needs no further question.
  noDay: 'Deze week is er geen vrije dag voor deze training.',
  otherDay: 'Andere dag kiezen',
  shorter: 'Liever korter vandaag',
  floor: 'Alleen het belangrijkste deze week',
  painBody: 'Meld de plek bij Lichaam. Dan houdt je planning er rekening mee.',
  painButton: 'Naar Lichaam',
};

export type NotFitText = typeof nl;
