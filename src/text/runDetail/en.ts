import { plural } from '../plural';
import type { nl } from './nl';

const beats = (n: number) => plural(n, 'beat', 'beats');

export const en: typeof nl = {
  screen: 'Run details',
  back: 'Back',
  lines: 'Choose lines',
  treadmill: 'Treadmill',
  graph: 'Heart rate, pace and height over your run. Every kilometre is in a list below.',
  zone: { 1: 'very easy', 2: 'easy', 3: 'steady', 4: 'hard', 5: 'all out' },
  band: (word, zone) => `zone ${zone}, ${word}`,
  legend: { km: 'Each block is a kilometre. Higher is faster, the colour is your zone.', lap: 'Each block is a lap. Higher is faster, the colour is your zone.' },
  legendNoZone: { km: 'Each block is a kilometre. Higher is faster.', lap: 'Each block is a lap. Higher is faster.' },
  read: {
    total: 'total', here: 'here', piece: 'this part', km: 'kilometre', lap: 'lap', work: 'block', hill: 'hill', recovery: 'recovery',
    pace: 'pace', heart: 'heart', up: 'climbed', height: 'height', time: 'time',
  },
  extra: { cadence: 'Cadence', powerW: 'Power' },
  stretch: {
    kms: (a, b) => (a === b ? `km ${a}` : `km ${a} to ${b}`),
    fastStart: 'Quick off the mark', calmStart: 'Easing into it', atOnce: 'On pace straight away',
    rhythm: 'Settled in your rhythm', hilly: 'Up and down with the hills', varied: 'Changing pace',
    heartWorks: 'Your heart works harder', slower: 'You slowed down', slowerUp: 'Slower, with climbing', faster: 'Faster to the end', held: 'You kept it up',
    warm: 'Warm-up', best: 'Best 5 km', bestIn: (clock) => `5 km, ${clock}`, cool: 'Cool-down',
    blocks: (n) => `${n} blocks`, hills: (n) => `${n} hills`,
  },
  split: {
    title: 'How you paced it', testTitle: 'Pacing of 5 km', bestTime: 'your best 5 km',
    even: 'both halves the same',
    slower: (sec) => `second half ${sec} s per km slower`, faster: (sec) => `second half ${sec} s per km faster`,
    first: 'first half', second: 'second half', difference: 'difference per km',
  },
  heart: {
    title: 'Heart at your pace', testTitle: 'Your heart in the test', plainTitle: 'Your heart rate',
    rose: 'Crept up', roseNote: (n) => `${n} ${beats(n)} at the same pace`,
    pattern: (n, same) => `Your heart rate rose by ${n} ${beats(n)}${same ? ' while your pace stayed about the same' : ''}. That can go with fatigue or heat.`,
    steady: 'Stayed in step', mean: (bpm) => `Average ${bpm}`, meanNote: (bpm) => `average ${bpm}`,
    higher: (n) => `${n} ${beats(n)} higher in the second half`, lower: (n) => `${n} ${beats(n)} lower in the second half`, same: 'the same in both halves',
    first: 'first half', second: 'second half', max: 'highest', drift: 'heart at your pace',
    pace: 'pace', heart: 'heart rate',
  },
  steps: {
    title: 'Your steps', same: 'Stayed the same', apart: 'Varied', fewer: 'Became fewer', more: 'Became quicker', perMinute: (n) => `${n} per minute`,
    mean: 'average over your run', choose: 'What you want to see', perKm: (label, unit) => `${label} per kilometre, in ${unit}`,
  },
  noticed: { title: 'About this run', word: 'What stood out' },
  climb: {
    title: 'Climbing', flat: 'Almost flat', rolling: 'Gently rolling', hilly: 'Hilly', up: (m) => `${m} m climbed`,
    factUp: 'up', factDown: 'down', lowest: 'lowest point', highest: 'highest point', most: (km) => `most, in km ${km}`, map: 'The area is your watch, the line is the map.',
  },
  reps: {
    blocks: 'Your blocks', hills: 'Your hills', even: (n) => `All ${n} almost equal`, fade: 'The last was slower', varied: 'Varied',
    count: (n, hills) => (hills ? `${n} hills` : `${n} blocks`),
    fadeNote: (sec) => `${sec} s per km slower than the first`, spreadNote: (sec) => `${sec} s per km apart`, timeNote: (clock) => `${clock} each on average`,
    short: 'They are too short for a fair pace each. GPS is too coarse for that.',
    someShort: 'Not all of them are long enough for a fair pace each, so you see their time.',
    one: (n, hills) => `${hills ? 'hill' : 'block'} ${n}`,
  },
  rest: {
    title: 'Recovery in between', word: (n) => `${n} ${beats(n)} down`, note: 'in the first minute after',
    after: (n, hills) => `after ${hills ? 'hill' : 'block'} ${n}`,
  },
  why: 'Why',
  explain: {
    ground: 'What it rests on', plan: 'Your plan', planText: (rule) => `does not change because of this advice. ${rule}`,
    compared: 'Compared', strength: 'How strong', meaning: 'What it can mean',
  },
  compare: {
    title: 'Against your earlier runs', testTitle: 'Against your earlier tests',
    faster: (sec) => `${sec} s per km faster`, slower: (sec) => `${sec} s per km slower`, same: 'About as fast',
    than: (n) => `than the middle of your last ${n} runs of this kind`, as: (n) => `as the middle of your last ${n} runs of this kind`,
    today: 'this run', before: 'earlier', up: 'higher is faster', more: 'All comparisons',
    not: (reason) => `Cannot be compared: ${reason}.`, notPlain: 'Cannot be compared.', trend: 'Your trend over weeks is on Stand, under Running.',
  },
  list: {
    km: 'All kilometres', lap: 'All laps', per: 'List', perKm: 'Per kilometre', perLap: 'Per lap', all: (n) => `Show all ${n} kilometres`,
    flat: 'flat', hint: 'tap for every number', work: 'work', recovery: 'recovery',
  },
  fact: {
    time: 'time', distance: 'distance', pace: 'pace', flatPace: 'as if it were flat', heart: 'heart, average', heartMax: 'heart, highest', drop: 'beats down, first minute',
    up: 'up', down: 'down', stopped: 'stood still', headwind: 'headwind', tailwind: 'tailwind', kmh: 'km/h', power: 'power', cadence: 'steps per min',
    contact: 'foot on the ground', step: 'per step', bounce: 'up and down', ratio: 'up and down per step', left: 'weight on the left',
  },
  note: {
    corrected: 'This run was corrected on intervals.icu. The kilometres below belong to the earlier numbers. They are being read again.',
    stopped: (clock) => `You stood still for ${clock} in all. That does not count in your pace.`,
    indoor: 'On a treadmill the distance and pace come from the belt or your wrist.',
    short: 'This run is too short to say how you paced it.',
  },
  empty: {
    title: 'Your kilometres are still on your watch', text: 'Fetch them and your whole run appears here.', fetch: 'Fetch details', again: 'Try again', busy: 'Fetching details…',
    fileTitle: 'No kilometres with this run', noWatchTitle: 'This run has no kilometres', noWatch: 'Connect your watch in Settings, Body and watch.',
  },
};
