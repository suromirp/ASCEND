import type { LegMomentText } from './nl';

export const en: LegMomentText = {
  heading: 'Second leg session',
  why: (missed, weeks) => `You missed your leg day in ${missed} of the last ${weeks} weeks. This gives your legs some work every week.`,
  info: 'Only weeks with strength training and a leg day in your plan count. If you trained your legs on another day, that week does not count as missed. Your leg day itself stays the same. If you say no, this stays quiet for eight weeks.',
  oneLegDay: (runs) => `You have ${runs} hard runs a week. That is why your week has one leg day.`,
  lightLegDay: (runs) => `You have ${runs} hard runs a week. That is why one leg session is light.`,
};
