export const nl = {
  range: (from: string, to: string) => `${from} tot ${to}`,
  minutes: (from: number, to: number) => `${from} tot ${to} minuten`,
  hours: (from: string, to: string) => `${from} tot ${to} uur`,
  onDay: (day: string, range: string) => `Op ${day}: ongeveer ${range}.`,
  onDayShort: (day: string, range: string) => `Verwacht ${day}: ${range}.`,
  verdict: {
    beyond: (goal: string, need: number, left: number) => `${goal} is dan niet realistisch: dat vraagt ongeveer ${need} weken werk en je hebt er ${left}.`,
    edge: (goal: string) => `${goal} lukt alleen als alles meezit.`,
    withAll: (goal: string) => `${goal} is realistisch als je je loopjes haalt.`,
    solid: (goal: string) => `${goal} is realistisch, ook als je blijft lopen zoals nu.`,
  },
  short: {
    beyond: (goal: string) => `${goal} is niet realistisch.`,
    edge: (goal: string) => `${goal} lukt alleen als alles meezit.`,
    withAll: (goal: string) => `${goal} kan als je je loopjes haalt.`,
    solid: (goal: string) => `${goal} is realistisch.`,
  },
  restsOnRuns: 'Het snelst als je alle loopjes doet, het langzaamst als je blijft lopen zoals nu.',
  restsOnGrowth: 'Hoe snel je vooruitgaat, verschilt per persoon.',
  restsOnSpread: 'De marge is het verschil dat twee testlopen vlak na elkaar al kunnen hebben.',
  testAge: (weeks: number) => `Die test is ${weeks} weken oud.`,
  help: {
    often: (done: string, planned: number) => `Het meest helpt vaker lopen: je schema vraagt ${planned} keer per week, je deed het gemiddeld ${done} keer.`,
    test: 'Het meest helpt een nieuwe testloop: je laatste is te oud om er veel op te bouwen.',
    keep: 'Blijf je loopjes doen, zo kom je het dichtst bij.',
  },
};
