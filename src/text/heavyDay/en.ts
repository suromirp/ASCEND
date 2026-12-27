import type { HeavyDayText } from './nl';

export const en: HeavyDayText = {
  was: (who, rpe) => `${who} was hard (effort ${rpe} out of 10)`,
  felt: (who) => `${who} felt worse than usual`,
  lastTraining: 'Your last training',
  rule: 'After a hard training, the next leg day gets one more day of recovery.',
  moved: (name, day) => `${name} goes to ${day}.`,
  reasonMoved: (after) => `You get one more day of recovery after ${after}.`,
};
