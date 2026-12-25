import type { PhasesText } from './nl';

export const en: PhasesText = {
  calm: {
    name: 'GENTLE BUILD-UP',
    word: 'the gentle build-up',
    description: 'From walking and jogging to running, built up gently. No tempo, intervals or test run yet.',
    race: (week) => `Your race is in week ${week}. After it you keep running gently.`,
  },
  basis: { name: 'BASE', description: 'Strength, an easy aerobic base and the weekend block with hills and a long run. Waves of four weeks: settle in, build, hardest week, rest week.' },
  aanloop: { name: 'LEAD-IN', description: 'The weeks before your race block: your running builds up, the long run gets longer and so does the easy run.' },
  blok: { name: 'RACE BLOCK', description: 'The weeks towards your race: one solid session a week, test runs along the way and shorter training in race week. Weeks after the race start easy.' },
  afbouw: { name: 'WIND-DOWN', description: 'The weeks after your race. Your plan keeps going gently until you pick a new goal.' },
  hard: (day, names) => `Hard session${day ? ` on ${day}` : ''}: ${names}`,
};
