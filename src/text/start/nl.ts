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
    none: 'Maakt het je niet uit? Ga dan verder zonder te kiezen, en je krijgt de dagen die het best passen.',
    few: (days: string, more: number) => `Je koos ${days}. Kies er nog ${more}, of ga terug en kies minder dagen.`,
    exact: (days: string) => `Je koos ${days}.`,
    more: (days: string, wanted: number) => `Je koos ${days}. Je wilt er ${wanted} trainen: welke dat worden, zie je straks in je plan.`,
    and: 'en',
  },
  // This week or next.
  begin: {
    title: 'Wanneer wil je beginnen?',
    line: 'Tot je eerste week begint, kun je niets missen.',
    now: 'Deze week',
    nowNote: 'Je begint met de dagen die nog komen.',
    nowSunday: 'Vandaag',
    nowSundayNote: 'Van deze week is alleen vandaag nog over.',
    next: 'Volgende week',
    nextSunday: 'Morgen',
    nextNote: (day: string) => `Je eerste week begint op ${day}.`,
    chosen: (day: string) => `Je begint op ${day}.`,
    todayTitle: 'Je bent nog niet begonnen',
    todayBody: (day: string) => `Je eerste week begint op ${day}. Tot die dag hoef je niets.`,
  },
};

export type StartText = typeof nl;
