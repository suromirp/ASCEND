import type { LegsTiredText } from './nl';

export const en: LegsTiredText = {
  soreness: 'muscle soreness',
  heavyDays: 'the hard days before',
  mountainHike: 'a mountain hike',
  longHike: 'a long hike',
  longRun: 'a long run',
  hardRun: 'a hard run',
  when: (what, daysAgo) => `${what} ${daysAgo <= 0 ? 'earlier today' : daysAgo === 1 ? 'yesterday' : 'two days ago'}`,
  tired: (because) => `Your legs are still tired from ${because}`,
  fresh: (because) => `Your legs are fresh, but ${because} still counts`,
  neutral: (because) => `${because} still counts`,
  reported: 'You reported sore legs',
  line: (lead) => `${lead}. Same weight, and one rep fewer is normal.`,
  freshLine: (lead) => `${lead}. One rep fewer is normal.`,
  reason: (lead) => `${lead}, so the weight stays the same and one rep fewer is normal.`,
  reasonNearest: (lead) => `${lead}, so the weight stays as close to last time as possible and one rep fewer is normal.`,
};
