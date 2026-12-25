// The phase names of a plan with a race and without mountains (engine/planning/phaseNames.ts).

export const nl = {
  calm: {
    name: 'RUSTIGE OPBOUW',
    // In the title of an activity: "Week 8 van de rustige opbouw".
    word: 'de rustige opbouw',
    description: 'Van wandelen en joggen naar hardlopen, rustig opgebouwd. Nog geen tempo, intervallen of testloop.',
    race: (week: number): string => `Je wedstrijd valt in week ${week}. Daarna loop je rustig door.`,
  },
  basis: { name: 'BASIS', description: 'Kracht, een rustige aerobe basis en het weekendblok met heuvels en een lange duurloop. Golven van vier weken: wennen, opbouw, zwaarste week, rustweek.' },
  aanloop: { name: 'AANLOOP', description: 'De weken voor je wedstrijdblok: je lopen bouwt op, de lange duurloop wordt langer en de rustige loop ook.' },
  blok: { name: 'WEDSTRIJDBLOK', description: 'De weken naar je wedstrijd: per week één stevige training, testlopen onderweg en in de wedstrijdweek kortere trainingen. Weken na de wedstrijd beginnen rustig.' },
  afbouw: { name: 'AFBOUW', description: 'De weken na je wedstrijd. Je plan loopt rustig door tot je een nieuw doel kiest.' },
  // A line of the season overview; the day only when it is always the same one.
  hard: (day: string | undefined, names: string): string => `Zware training${day ? ` op ${day}` : ''}: ${names}`,
};

export type PhasesText = typeof nl;
