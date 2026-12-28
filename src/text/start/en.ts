import type { StartText } from './nl';

export const en: StartText = {
  what: 'Here you get a training plan for running, strength and mountain treks that suits you.',
  began: 'You had already started. Your answers are still here.',
  goOn: 'Continue where you were',
  over: 'Start again',
  which: {
    title: 'Which days do you want to train on?',
    line: 'Tap the days that suit you. You get no training on other days.',
    none: 'No preference? Then go on, and you get the days that fit best.',
    few: (more) => `Choose ${more} more, or go back and choose fewer days.`,
    exact: (days) => `You chose ${days}.`,
    more: (days, wanted) => `You chose ${days} days and train on ${wanted}. You see which ones in your plan.`,
    and: 'and',
  },
  begin: {
    title: 'When do you want to start?',
    line: 'There is nothing to catch up on from before your first week.',
    now: 'This week',
    nowNote: 'You start with the days still to come.',
    nowSunday: 'Today',
    nowSundayNote: 'Only today is left of this week.',
    next: 'Next week',
    nextSunday: 'Tomorrow',
    nextNote: (day) => `Your first week begins on ${day}.`,
    chosen: (day) => `You start on ${day}.`,
    todayTitle: 'You have not started yet',
    todayBody: (day) => `Your first week begins on ${day}. Until then there is nothing you have to do.`,
  },
};
