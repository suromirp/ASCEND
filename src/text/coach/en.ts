import type { CoachText } from './nl';

const trainings = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;

export const en: CoachText = {
  illness: {
    choose: 'Choose what fits best. If a training leaves your plan, you see that first.',
    recover: 'This is how you build up again.',
    nothingGoes: 'All your trainings stay.',
  },
  planWaiting: 'A proposal waits for your Akkoord',
  floor: {
    title: 'Only what matters most',
    rowTitle: 'Only what matters most this week',
    eyebrow: 'This week',
    failed: 'Nothing changed.',
    whyTitle: 'Why this way?',
    rowSub: (stays, lapses) => (stays === 0
      ? `Busy or tired? ${trainings(lapses)} ${lapses === 1 ? 'goes' : 'go'}.`
      : `Busy or tired? ${stays} ${stays === 1 ? 'stays' : 'stay'}, ${lapses} ${lapses === 1 ? 'goes' : 'go'}.`),
    reason: 'You kept only what matters most this week. No need to catch up.',
    item: (name, day) => `${name} on ${day}`,
    staysNone: 'No training is left this week.',
    and: ' and ',
    stays: (items) => `This stays: ${items}.`,
    goes: 'The rest goes and does not count as missed.',
    past: 'What you missed earlier this week stays missed.',
    often: (weeks) => `This is week ${weeks} in a row with only what matters most. Does your plan still fit? In Settings, Planning, How much per kind you choose fewer sessions.`,
    why: (strength, long, twoByPlan, key) => [
      key ? 'Your key session stays, because it helps your goal the most.' : '',
      strength === 'kept' ? `One strength session a week at the same weight holds your strength for a long time.${twoByPlan ? ' You keep two, because your plan has three or more a week.' : ''}`
        : strength === 'chosen' ? 'Strength goes, because you chose no strength in such a week.' : 'There is no strength session left this week.',
      long === 'kept' ? 'Keeping the long session is a choice, not a research finding.'
        : long === 'chosen' ? 'Your long session can go, because you set it that way.' : '',
      'Nothing moves to next week. You choose how much strength stays, and whether the long session does, in Settings, Planning, Messages in Week.',
    ].filter(Boolean).join(' '),
    titleOthers: 'Let your other sessions go',
    titleNone: 'Let the rest of your week go',
    backSub: 'Makes it an ordinary week again',
    back: 'This makes it an ordinary week again. What went and still fits comes back.',
    notFit: 'Busy or tired',
    notFitHint: 'Keep only what matters most this week. You first see what stays.',
    noExtraRun: 'You kept only what matters most in one of the last weeks. First a few normal weeks again.',
  },
  sleep: {
    info: 'This never changes your plan by itself. If it stays short, you get at most a proposal for an easier run.',
    title: 'You have been sleeping short for a while',
    average: (time) => `You slept ${time} on average over the last two weeks.`,
    shortNights: (nights) => `You slept less than 6 hours on ${nights} nights last week.`,
    change: (name, day, easy, minutes) => `If you agree, your ${name} on ${day} becomes ${easy}, ${minutes} minutes.`,
    rest: 'The rest of your week stays.',
    brief: (day) => `${day}: easy instead of hard`,
    reason: 'Easier, because you have been sleeping short for a while.',
    why: 'Weeks with less than 7 hours of sleep go together with more injuries and colds, and a hard session suffers most. That is a link, not proof that it works this way for you. How much easier you should train has not been studied; this is a careful estimate. If you decline, your week stays as it is and this question stays away for four weeks.',
  },
  settings: {
    group: 'My week',
    strength: {
      title: 'Only what matters most: strength',
      note: 'How many strength sessions stay when you choose Only what matters most in Week.',
      line: 'How many strength sessions stay when you bring a week back to what matters most.',
      keywords: ['matters most', 'floor', 'minimum', 'busy', 'tired', 'busy week', 'less', 'drop', 'strength', 'this week'],
      plan: 'Follows your plan',
      planNote: 'The advice. 2 if your plan has 3 or more strength sessions a week, otherwise 1',
      one: '1 session',
      oneNote: 'Once a week at the same weight holds your strength for a long time',
      two: '2 sessions',
      twoNote: 'If strength matters to you as much as running',
      three: '3 sessions',
      threeNote: 'Almost no strength goes then',
      none: 'None',
      noneNote: 'All strength goes in such a week',
      lead: 'In a busy or heavy week you can bring your week back to what matters most, in Week. Here you choose how many strength sessions stay.',
      points: [
        { head: 'Follows your plan', text: 'with 3 or more strength sessions in your week, 2 stay. Otherwise 1 stays. The 2 is a choice: once a week at the same weight also holds your strength for a long time.' },
        { head: 'What you already did', text: 'counts. If you did enough strength this week, the rest goes.' },
        { head: 'Only when you ask', text: 'ASCEND never brings it up. You first see what stays and what goes, and nothing changes until you agree.' },
      ],
    },
    long: {
      title: 'Only what matters most: long session',
      note: 'Whether your long run or long walk stays when you choose Only what matters most in Week.',
      keywords: ['matters most', 'floor', 'minimum', 'busy', 'tired', 'busy week', 'less', 'long run', 'long walk', 'this week'],
      lead: 'Whether your long run or long walk stays when you bring your week back to what matters most.',
      points: [
        { head: 'On', text: 'your long session stays. That is a choice, not a research finding.' },
        { head: 'Off', text: 'only your strength stays, and what is listed below.' },
        { head: 'Always stays', text: 'the key session of your goal if that is another run, a test, a race, a fixed appointment and what you placed or moved yourself.' },
        { head: 'What goes', text: 'does not count as missed and does not move to next week.' },
      ],
    },
    sleep: {
      title: 'Proposal after short sleep',
      note: 'If you sleep short for two weeks, ASCEND proposes to run your hardest run of the week easy.',
      keywords: ['sleep', 'short', 'sleeping', 'two weeks', 'proposal', 'easier', 'hard run', 'tired', 'recovery'],
      needsPattern: 'First turn on Sleep as a pattern',
      lead: 'If you sleep short for two weeks, ASCEND proposes to run the hardest run of the coming week easy, for the same time.',
      points: [
        { head: 'Only the intensity', text: 'short sleep mostly hurts hard sessions. So the time stays, and so does the rest of your week.' },
        { head: 'Never', text: 'a test, a race or the last two weeks before a race. Also not when another proposal for these days is open.' },
        { head: 'Only if you agree', text: 'after you agree it stays quiet for two weeks, after you decline for four. Those are our own choices.' },
        { head: 'Needed', text: 'Sleep as a pattern has to be on. Otherwise ASCEND does not look at your weeks.' },
      ],
    },
  },
  shorterCore: (core, rest, less) => `You do the core exercises${less ? ', with one set less each' : ''}: ${core}.${rest ? ` You leave out ${rest} today.` : ''}`,
};
