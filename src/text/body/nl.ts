// The body card and complaints.

export const nl = {
  painScored: (part: string, score: number) => `Pijn aan je ${part}: vanochtend gaf je ${score} van 10 aan.`,
  // The return after a long pause: shorter weeks and only easy runs at first.
  reentry: {
    allHalf: (until: string) => `Tot en met ${until} duren je trainingen de helft van de gewone tijd.`,
    steps: (until: string, half: number) => `Je bouwt op tot en met ${until}: eerst duren je trainingen ${half === 1 ? 'een week' : 'twee weken'} de helft van de gewone tijd, daarna een week driekwart.`,
    thenThreeQuarters: 'Daarna duren ze een week driekwart.',
    thenUsual: 'Daarna gaat je schema gewoon verder.',
    runOn: (name: string, day: string) => `${name} op ${day}`,
    becomesEasy: (run: string) => `${run} wordt een rustige duurloop.`,
    becomeEasy: (runs: string, last: string) => `${runs} en ${last} worden rustige duurlopen.`,
    hardBecomeEasy: 'Zware loopjes worden in het begin rustige duurlopen.',
    usualFrom: (day: string) => `Vanaf ${day} hebben je trainingen weer hun gewone duur.`,
    undoFrom: (day: string) => `Ongedaan maken geeft je trainingen vanaf ${day} weer hun gewone duur. Loopjes die rustig werden, blijven rustig.`,
    easyReason: 'Na een lange pauze loop je eerst rustig, zonder zware stukken en zonder test.',
  },
};

export type BodyText = typeof nl;
