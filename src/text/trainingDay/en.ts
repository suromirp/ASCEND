import type { TrainingDayText } from './nl';

export const en: TrainingDayText = {
  why: (beganDay, time, countsOn) =>
    beganDay === countsOn ? `You began on ${beganDay} at ${time}, so your training belongs to that day.` : `You began on ${beganDay} at ${time}, but this is your training of ${countsOn}.`,
  row: 'Day',
  change: 'Change',
  changeAria: (day) => `Change the day, now ${day}`,
  was: (day) => `Moved from ${day}`,
  title: 'On which day?',
  line: 'Only the day changes, the rest of your training stays as it is.',
  days: 'Days',
  now: 'Now on this day',
  planned: 'planned',
  began: (time) => `began at ${time}`,
  madeOn: (day) => `It was ${day} before.`,
  back: 'Put back',
  backAria: (day) => `Put back to ${day}`,
  done: (day) => `Your training is now on ${day}.`,
  gone: 'Your training has changed in the meantime. Look again.',
  slow: 'This takes longer than expected. Check in a moment whether the day is right. If not, try again.',
  failed: "That didn't work. Nothing has changed. Try again in a moment.",
};
