import type { PlaceText } from './nl';

export const en: PlaceText = {
  purpose: {
    walkJog: 'Short stretches of jogging let your tendons and muscles get used to running step by step.',
    walk: 'A walk keeps you moving without making your week harder.',
    rest: 'Rest gives your body time to recover from your training.',
    legs: 'This makes your legs stronger.',
    upper: 'This makes your chest, back, shoulders and arms stronger.',
    wholeBody: 'This makes your whole body stronger.',
    race: 'This is your race.',
    test: 'This test shows how fast you are now.',
    longRun: 'Your long run teaches you to keep going for longer.',
    hills: 'Hills make your legs stronger and improve your fitness.',
    fastRun: 'The fast parts teach you to hold a higher pace.',
    easyRun: 'Easy running builds your endurance without tiring your legs much.',
    hike: 'Long walks get you used to hours on your feet.',
    bike: 'Cycling trains your heart and lungs and spares your legs the impact of running.',
  },
  usualDay: (weekday) => `The usual day for this training is ${weekday}.`,
  otherDay: (usual, now) => `The usual day is ${usual}, but this time it is on ${now}.`,
  planDay: (weekday) => `Your plan puts this training on ${weekday}.`,
  movable: 'If another day suits you better, you can move it.',
  movedFrom: (day) => `The planning moved it here from ${day}.`,
};
