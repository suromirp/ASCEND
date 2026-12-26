import type { WeekText } from './nl';

export const en: WeekText = {
  allDone: (n) => (n === 1 ? 'Your week is complete: your training is done.' : `Your week is complete: all ${n} trainings done.`),
  year: { title: 'Year overview', toGoal: 'All the weeks to your goal', all: 'All your weeks in a row' },
  failed: 'That did not work.',
  notSwapped: 'That did not work, nothing was swapped.',
  lookAtWeek: 'Check your week to see what is there now.',
  changedMeanwhile: 'Your week changed in the meantime. Check what is there now.',
  tryAgain: 'Something went wrong while saving. Try again in a moment.',
  answerNotSaved: 'Your answer was not saved. Try again in a moment.',
  settingOnly: 'Your setting is saved, but your plan did not change. Check your week to see what is there now.',
  stayed: 'Both trainings are still on their own day.',
  walk: (minutes) => `Walk at your own pace, ${minutes} min.`,
  walkName: 'Walk',
  gone: 'Training not found.',
  planStored: 'Your change is saved. Refreshing after it did not work; open ASCEND again if you do not see it.',
  lengths: {
    movedOrLength: (n) => (n === 1 ? '1 training moves or gets another length' : `${n} trainings move or get another length`),
    otherLoad: (n) => (n === 1 ? '1 training gets another climb or pack' : `${n} trainings get another climb or pack`),
    otherLength: (n) => (n === 1 ? '1 training gets another length' : `${n} trainings get another length`),
    one: (name, day, was, now) => `${name} on ${day}: ${was} to ${now} minutes`,
    many: (name, first, longer, shorter, most) => {
      const trainings = (count: number) => (count === 1 ? '1 training' : `${count} trainings`);
      const what = longer && shorter ? `${trainings(longer)} longer and ${shorter} shorter` : longer ? `${trainings(longer)} longer` : `${trainings(shorter)} shorter`;
      return `${name} from ${first}: ${what}, at most ${most} minutes difference`;
    },
  },
  later: {
    title: 'In the weeks after that',
    becomes: (name) => `becomes ${name}`,
    goes: 'is dropped',
    comes: 'is added',
    length: (minutes) => `becomes ${minutes} minutes`,
    usualLength: 'gets its usual length',
    wasLength: (minutes) => `${minutes} min, becomes `,
    fromTo: (from, to) => `${from} to ${to}`,
    span: (count, first, last) => `${count} times, from ${first} to ${last}`,
    moved: (count) => (count === 1 ? '1 training gets another day.' : `${count} trainings get another day.`),
    marked: (count) => (count === 1 ? '1 training now counts, or no longer counts, as part of your holiday or trek.' : `${count} trainings now count, or no longer count, as part of your holiday or trek.`),
  },
  planner: {
    title: 'Your plan for the coming weeks',
    addTitle: 'Trainings on top',
    training: 'Session',
    addedOnce: (name, day) => `1 more ${name}, on ${day}.`,
    added: (name, count, first, last) => `${count} more ${name}, from ${first} to ${last}.`,
    brief: (count, first, last) => (count === 1 ? `1 training on ${first}, once you agree.` : `${count} trainings from ${first} to ${last}, once you agree.`),
    others: (count) => (count === 1 ? 'And 1 other change.' : `And ${count} other changes.`),
    changes: (count) => (count === 1 ? '1 change in the coming weeks.' : `${count} changes in the coming weeks.`),
    declineReach: 'If you say no, this stays out until you change a goal.',
    why: 'Your goals, your trainings and your recovery now decide what belongs in each week.',
  },
  closedDay: 'Not a training day',
  addedNotice: (count) => (count === 1 ? '1 training added' : `${count} trainings added`),
  otherKind: {
    period: (training, day, now) => `${training} on ${day} becomes ${now}: your week looks different because of your period.`,
    restDay: (training, now) => `${training} becomes ${now} in the week with your new rest day.`,
  },
  oneLegDay: (name, room) => `One heavy leg day: ${name}.${room ? ' Your legs have room.' : ''}`,
  flatNearLegs: {
    headline: (first, second) => `${second} comes soon after ${first}.`,
    fact: (first, second) => `${first === second ? `Both are on ${first}` : `They are on ${first} and ${second}`}. With more room between them you start the second one fresher.`,
    title: 'More room between them',
    why: 'With more room between them you start the second training fresher.',
    before: (days, name) => `${days} ${days === 1 ? 'day' : 'days'} before ${name}`,
    after: (days, name) => `${days} ${days === 1 ? 'day' : 'days'} after ${name}`,
  },
};
