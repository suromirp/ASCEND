import type { GoalsText } from './nl';

const span = (weeks: number) => (weeks <= 1 ? 'One week' : `${weeks} weeks`);

export const en: GoalsText = {
  zero: 'A 0 is not possible here. Fill in a higher number.',
  readyAverage: (n, trek) =>
    n === 1
      ? 'Only the part below counts here. It stops at 100%.'
      : `This is the average of the ${n} parts below. Each part stops at 100%${trek ? ', so a heavy pack does not make up for a short day' : ''}.`,
  cautionTitle: 'Take care',
  caution: {
    trek_tent: 'Going alone? Without signal a satellite communicator is your safety net. Work out your water per day from your own sweat loss.',
    mountaineering: 'ASCEND measures your legs and endurance, not your experience at altitude or on a glacier. Take a course with a mountaineering club or go with a certified mountain guide. Medical question? Ask a doctor. ASCEND gives no altitude advice.',
    trail: 'The evidence for trail running is thin. Read the meters and targets as starting values.',
    bike: 'There is almost no research on amateur cyclists. Read the meters and targets as starting values. Descending on the bike does not count as leg load.',
    triathlon: 'There is hardly any research on triathlon, most numbers come from coaching plans. Swimming does not count in ASCEND yet.',
    stronger: 'How fast you get stronger is not established. Nothing is ever converted from one exercise to another.',
  },
  tooSoon: {
    races: { '5k': '5 km race', '10k': '10 km race', half: 'half marathon', marathon: 'full marathon', other: 'race' },
    race: (weeks, needed, day, name, shorter) =>
      `${span(weeks)} is too short to build up calmly to a ${name}: count on about ${needed} weeks. Better is a day from ${day} on${shorter ? `, or a ${shorter} first` : ''}. If you keep this day, run easy and walk parts of it.`,
    raceOpen: (weeks, name) =>
      `${span(weeks)} is too short to build up calmly to a ${name}. Further on you fill in what you run now, and then your plan shows what does fit.`,
    trek: (weeks, needed, day) =>
      `${span(weeks)} is too short to get used to long days with a pack: count on about ${needed} weeks. Better is to leave from ${day} on. If you keep this date, choose shorter days and a lighter pack.`,
    trekShort: 'For a trek of three days at most you need fewer weeks.',
    day: (weeks, needed, day) =>
      `${span(weeks)} is too short to get used to a long day in the mountains: count on about ${needed} weeks. Better is a day from ${day} on. If you keep this date, choose a shorter hike with less climbing.`,
  },
  noBuildUpNames: { trail: 'a trail run', bike: 'a cycling goal', triathlon: 'a triathlon' },
  noBuildUp: (name, ownDay) => `ASCEND has no build-up to ${name} yet.${ownDay ? '' : ' Your ordinary trainings go on, also in the days before it and on the day itself.'}`,
  trek: {
    phases: (name) => `Your weeks count back from ${name}. Just before you leave they get lighter.`,
    days: (name) => `During ${name} there is no training in your planning.`,
    bigStep: (was, now) => `Your longest training goes from ${was} to ${now}, a mountain hike at an easy pace. If that is too much at once, walk less that day.`,
    weekend: (day, first, second) => `The weekend of ${day}: first ${first} and then ${second} minutes of hiking.`,
    weekendWas: (first, second) => `That weekend now has ${first} and ${second} minutes.`,
    longHike: (day, minutes) => `Your long hike of ${day}: ${minutes} minutes.`,
    longHikeWas: (minutes) => `That hike now has ${minutes} minutes.`,
    hikesGrow: 'After that your long hikes get longer step by step.',
    route: {
      day: (name, time, up, down, oneDay) => `${oneDay ? name : `A day of ${name}`} is about ${time} of walking${up ? `, with ${up} up and ${down} down` : ''}.`,
      measures: (time, climb, pack) => `${time}, ${climb} up and ${pack} in your pack`,
      peak: (measures) => `Your mountain hikes become ${measures} at most.`,
      now: (measures) => `In your plan of now that is ${measures}.`,
      over: (more, pack) => `In the hardest weeks you carry ${more} more than the ${pack} of your trek.`,
      part: 'That is less than the day itself. Your hikes grow in small steps, so that your legs keep up.',
      oneDay: 'There are no more weekends with two hiking days in your plan, because your trek takes one day.',
      metres: (count) => `${count === 1 ? 'One hike gets' : `${count} hikes get`} a different climb.`,
      pack: (count) => `${count === 1 ? 'One hike gets' : `${count} hikes get`} a different weight in your pack.`,
      sameDays: 'Your days stay the same, only your hikes change.',
      offer: {
        title: 'Your hikes follow your route',
        brief: 'Your mountain hikes do not look at the days, distance and climb of your trek yet. You choose.',
        effect: 'Your mountain hikes come to fit what a day of your trek asks: shorter or longer, in small steps. If you say no, your plan stays as it is and you will not be asked again.',
        why: 'A short, flat trek asks something else than a long one with a lot of climbing. Because this changes your planning, it only happens after your Akkoord.',
      },
    },
    weekendOffer: {
      title: 'Your long hikes grow more calmly',
      brief: 'A smaller step to your long days. You choose.',
      effect: 'Each weekend grows from your longest hike before it. If you say no, your plan stays as it is and you will not be asked again.',
      why: 'Now your hiking days get longer in big steps just before your trek. Because this changes your planning, it only happens after your Akkoord.',
    },
    offer: {
      title: 'Your plan counts your trek',
      brief: 'Your trek is still separate from your planning. Your plan stays as it is until you choose.',
      effect: 'Your weeks build up to your trek and get lighter just before you leave. On the days themselves there is no training. If you say no, your plan stays as it is and you will not be asked again.',
      why: 'You set off better with fresh legs than after a heavy week. Because this changes your planning, it only happens after your Akkoord.',
    },
    goesOn: (past, next) => `Your plan no longer stops at ${past}, but goes on to ${next}. ${past} stays open until you close it.`,
    offerPast: {
      title: 'Go on to your next goal',
      brief: 'Your plan still stops at a main goal that is over.',
      effect: 'Your weeks then run on to your next goal. Your main goal stays open, you can close it later on Ascend. If you say no, your plan stays as it is and you will not be asked again.',
      why: 'You have not closed your main goal yet, so nothing is planned after it. Because this changes your planning, it only happens after your Akkoord.',
    },
    eve: (name) => `On the day before ${name} you take a short walk instead of a long training.`,
    walkBefore: (training, minutes) => `${training} becomes ${minutes} minutes of walking (day before your trek)`,
    nothingAhead: 'Nothing is planned after your main goal. Choose a new goal on Ascend.',
    waits: (next) => `Your plan still stops at your main goal. Close it on Ascend and your plan goes on to ${next}.`,
    otherKind: (training, now) => `${training} becomes ${now} (fits that week)`,
    otherDay: (training, day) => `${training} moves to ${day} (fits that week)`,
    raceLength: (training, minutes) => `${training} takes ${minutes} minutes (fits your goal)`,
    goesOnKept: (past, next) => `Your plan no longer counts ${past}, but goes on to ${next}. ${past} stays open until you close it.`,
    offerPastKept: {
      title: 'Go on to your next goal',
      brief: 'Your plan still counts a main goal that is over.',
      effect: 'Your weeks then run on to your next goal. Your main goal stays open, you can close it later on Ascend. If you say no, your plan stays as it is and you will not be asked again.',
      why: 'You have not closed your main goal yet, so for now your trainings only keep you fit. Because this changes your planning, it only happens after your Akkoord.',
    },
    offerNext: {
      title: 'Count your next trek',
      brief: 'Your weeks still count back from a trek that is over.',
      effect: 'Your weeks build up to your next trek and get lighter just before you leave. If you say no, your plan stays as it is and you will not be asked again.',
      why: 'You have not closed your last trek yet, so your plan still counts it. Because this changes your planning, it only happens after your Akkoord.',
    },
  },
  fixedRace: {
    title: (day) => `Keep the race on ${day}?`,
    titleMany: (days) => `Keep the races on ${days}?`,
    whyGoes: 'This day is fixed, but its goal goes away. Next you see the proposal; nothing changes yet.',
    whyMoves: 'This day is fixed, but your goal gets another day. Next you see the proposal; nothing changes yet.',
    keep: 'Keep',
    drop: 'Remove',
    goes: (days) => `The race on ${days} goes, as you chose.`,
    goesMany: (days) => `The races on ${days} go, as you chose.`,
    restStays: 'What you did and what else you fixed stays.',
    stays: (day) => `Your race on ${day} stays, without a goal.`,
  },
  zone2Empty: {
    noRuns: 'No runs yet. Every run becomes a mark here.',
    old: 'Your last run is too long ago for this chart.',
    noHeartRate: (runs: number) => `${runs === 1 ? 'Your run has' : 'Your runs have'} no heart rate, so there is no pace here yet.`,
    warm: (runs: number) => (runs === 1 ? '1 warm run does not count.' : `${runs} warm runs do not count.`),
    other: 'No run from the last weeks counts. What counts is behind the i.',
  },
  load: {
    usual: (times, same, planLength) => `${planLength ? 'Effort like' : 'Like'} your last ${times} ${same ? 'times' : 'strength sessions'}`,
    ridgeNote: 'Planned strength counts as your strength sessions went in the last weeks.',
    info: 'Planned strength counts as your strength sessions went in the last eight weeks, never longer than your plan. If fewer than three of them have an effort, your plan counts.',
  },
  change: {
    title: (name) => `${name || 'Your goal'}: how your plan changes`,
    whyNew: 'Follows your new goal.',
    whyEdit: 'Follows what you changed.',
    edit: (proposal) => `Another date, kind or a tent instead of huts never changes your plan unnoticed. ${proposal} What you did and fixed yourself stays.`,
    keep: 'Everything stays as it was.',
    notAdded: 'Nothing added. Your plan stays as it was.',
  },
  needs: {
    timedRace: 'Shows once you have a race with a target time',
    weighed: 'Shows once you have a target time or a strength goal',
    growth: 'Shows once you have a target time, strength goal or time limit',
    limit: 'Shows once you have a time limit or cutoff',
  },
};
