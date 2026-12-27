import type { LogValuesText } from './nl';

export const en: LogValuesText = {
  row: 'Duration and effort',
  value: (duration, rpe) => (rpe === undefined ? duration : `${duration}, effort ${rpe} out of 10`),
  was: (values) => `Was ${values}`,
  change: 'Change',
  changeAria: (values) => `Change duration and effort, now ${values}`,
  title: 'How long and how hard?',
  first: (values) => `You first entered ${values}.`,
  duration: 'Duration',
  minutes: 'min',
  back: 'Put back',
  backAria: (values) => `Put back to ${values}`,
  gone: 'Your training has changed in the meantime. Close this sheet and look again.',
  slow: 'This takes longer than expected. Check in a moment whether the numbers are right. If not, try again.',
  assumed: (felt, fixed) => `Assumed: ${felt}. Tap if it was different.${fixed ? ' Your answer is final after that.' : ''}`,
  failed: "That didn't work. Nothing has changed. Try again in a moment.",
};
