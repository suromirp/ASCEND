import type { PlaceText } from './nl';

export const en: PlaceText = {
  purpose: {
    walkJog: 'Short stretches of jogging let your tendons and muscles get used to running step by step.',
    walk: 'A walk keeps you moving without making your week harder.',
    rest: 'Rest gives your body time to recover from your training.',
    legs: 'This makes your legs stronger.',
    upper: 'This makes your chest, back, shoulders and arms stronger.',
    wholeBody: 'This makes your whole body stronger.',
    race: 'This is your race, on the day you chose yourself.',
    test: 'This test shows how fast you are now.',
    longRun: 'Your long run teaches you to keep going for longer.',
    hills: 'Hills make your legs stronger and improve your fitness.',
    fastRun: 'The fast parts teach you to hold a higher pace.',
    easyRun: 'Easy running builds your endurance without tiring your legs much.',
    hike: 'Long walks get you used to hours on your feet.',
    stairs: 'Walking down stairs gets your thighs used to descending in the mountains.',
    uphill: 'Walking uphill trains your heart and legs without the impact of running.',
    bike: 'Cycling trains your heart and lungs and spares your legs the impact of running.',
  },
  usualDay: (weekday) => `The usual day for this training is ${weekday}.`,
  otherDay: (usual, now) => `The usual day is ${usual}, but this time it is on ${now}.`,
  planDay: (weekday) => `In your plan this training is on ${weekday}.`,
  movable: 'If another day suits you better, you can move it.',
  movedFrom: (day) => `It was on ${day} first, but your plan changed after that.`,
};
