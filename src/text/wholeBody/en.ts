import type { WholeBodyText } from './nl';

export const en: WholeBodyText = {
  name: 'Full body',
  focus: 'Legs • Chest • Back',
  notes: 'Your only strength training of the week. Legs first, then push and pull. Short on time? Then the first four exercises are enough.',
  otherRow: 'Or another row.',
  style: 'full body',
  purpose: 'Keeping your strength while you run more: legs first, then chest and back.',
  stop: { pain: 'your knee or back hurts sharply', form: 'your form slips in the last repetitions' },
  summary: 'Strength once for your whole body: squat, hinge, push and pull.',
  builds: { legs: 'Strong legs and tendons take the impact of running.', upper: 'Once a week is enough to hold your chest and back for a few months.' },
  guide: {
    subtitle: 'Strength · full body',
    goal: 'Keeping your strength in the months before a race. You grow less from this than from twice a week.',
    orderHead: 'Order',
    order: 'The squat and the hinge come first, while you are fresh. Then push and pull.',
    checkHead: 'Check',
    check: 'Are your legs still heavy in your hard run? Then do one set less for your legs and keep the weight.',
    gear: ['ordinary gym equipment', 'a bottle of water', 'suitable shoes'],
  },
  back: {
    offer: {
      title: 'Strength twice a week again',
      brief: 'Your race is done or no longer planned. A run can become a strength training again.',
      effect: 'You do strength twice, for your legs and your upper body, and run twice. You stay at four trainings. With Rather not your plan stays as it is.',
      why: 'Strength once a week holds your strength for a few months. To get stronger again you need more.',
    },
    from: (upper, weekday, week) => `From the week of ${week} you do ${upper} on ${weekday}.`,
    legs: (whole, legs) => `${whole} becomes ${legs} again.`,
    run: (weekday) => `Your third run, on ${weekday}, goes.`,
    same: (weeks) => (weeks === 1 ? 'One week stays as it is.' : `${weeks} weeks stay as they are.`),
    reason: 'Strength twice a week again.',
  },
};
