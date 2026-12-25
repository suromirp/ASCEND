// The second leg moment and why a week has one leg day.

export const nl = {
  heading: 'Tweede beenmoment',
  why: (missed: number, weeks: number) => `Je beendag ging in ${missed} van de laatste ${weeks} weken niet door. Zo krijgen je benen elke week iets.`,
  info: 'Alleen weken met krachttraining en een beendag in je schema tellen. Haalde je de benen op een andere dag in, dan telt die week niet als gemist. Je beendag zelf verandert niet. Na Liever niet blijft het acht weken stil.',
  oneLegDay: (runs: number) => `Je loopt ${runs} keer zwaar. Daarom heeft je week één beendag.`,
  lightLegDay: (runs: number) => `Je loopt ${runs} keer zwaar. Eén beentraining wordt daarom licht.`,
};

export type LegMomentText = typeof nl;
