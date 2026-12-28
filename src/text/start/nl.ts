// The welcome of an empty app.

export const nl = {
  // What the app is, for someone who only got the link.
  what: 'Je krijgt hier een trainingsplan voor hardlopen, kracht en bergtochten dat bij je past.',
  began: 'Je was al begonnen. Je antwoorden staan er nog.',
  goOn: 'Verder waar je was',
  over: 'Opnieuw beginnen',
  // Which days you train on.
  which: {
    title: 'Op welke dagen wil je trainen?',
    line: 'Tik de dagen aan die jou uitkomen. Op andere dagen krijg je geen training.',
    none: 'Geen voorkeur? Ga dan verder, en je krijgt de dagen die het best passen.',
    few: (more: number) => `Kies er nog ${more}, of ga terug en kies minder dagen.`,
    exact: (days: string) => `Je koos ${days}.`,
    more: (days: number, wanted: number) => `Je koos ${days} dagen en traint er ${wanted}. Welke dat worden, zie je in je plan.`,
    and: 'en',
  },
  // This week or next.
  begin: {
    title: 'Wanneer wil je beginnen?',
    line: 'Voor je eerste week hoef je niets in te halen.',
    now: 'Deze week',
    nowNote: 'Je begint met de dagen die nog komen.',
    nowSunday: 'Vandaag',
    nowSundayNote: 'Van deze week is alleen vandaag over.',
    next: 'Volgende week',
    nextSunday: 'Morgen',
    nextNote: (day: string) => `Je eerste week begint op ${day}.`,
    chosen: (day: string) => `Je begint op ${day}.`,
    todayTitle: 'Je bent nog niet begonnen',
    todayBody: (day: string) => `Je eerste week begint op ${day}. Tot die dag hoef je niets.`,
  },
};

export type StartText = typeof nl;
