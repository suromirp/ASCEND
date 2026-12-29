// Why a strength training goes easier on the legs. The state of the legs comes from the leg index, as on the page about
// the legs; what you did before it is only the reason.

export const nl = {
  soreness: 'spierpijn',
  heavyDays: 'de zware dagen ervoor',
  mountainHike: 'een bergtocht',
  longHike: 'een lange tocht',
  longRun: 'een lange duurloop',
  hardRun: 'een harde loop',
  when: (what: string, daysAgo: number) => `${what} ${daysAgo <= 0 ? 'eerder vandaag' : daysAgo === 1 ? 'gisteren' : 'eergisteren'}`,
  tired: (because: string) => `Je benen zijn nog moe van ${because}`,
  fresh: (because: string) => `Je benen zijn fris, maar ${because} telt nog mee`,
  // Nothing about how the legs are, after pain.
  neutral: (because: string) => `${because} telt nog mee`,
  reported: 'Je meldde spierpijn in je benen',
  line: (lead: string) => `${lead}. Zelfde gewicht, een herhaling minder is normaal.`,
  // Shorter, because this start is longer: two lines on a narrow phone.
  freshLine: (lead: string) => `${lead}. Een herhaling minder is normaal.`,
  reason: (lead: string) => `${lead}, dus het gewicht blijft gelijk en één herhaling minder is normaal.`,
  // Your gym does not have the weight of last time.
  reasonNearest: (lead: string) => `${lead}, dus het gewicht blijft zo dicht mogelijk bij vorige keer en één herhaling minder is normaal.`,
};

export type LegsTiredText = typeof nl;
