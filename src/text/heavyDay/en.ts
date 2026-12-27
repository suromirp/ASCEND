import type { HeavyDayText } from './nl';

export const en: HeavyDayText = {
  was: (who, rpe) => `${who} was hard (effort ${rpe} out of 10)`,
  felt: (who) => `${who} felt worse than usual`,
  lastTraining: 'Your last training',
  rule: 'After a hard training, the next leg day gets one more day of recovery. If there is no room for that, the short version helps.',
  shorter: (name, day, to, from) => `${name} on ${day} shorter: ${to} instead of ${from} minutes.`,
  moved: (name, day) => `${name} to ${day}.`,
  reasonShorter: (after) => `Shorter after ${after}.`,
  reasonMoved: (after) => `More recovery after ${after}.`,
};
