import { describe, expect, it } from 'vitest';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { BlockReview, ReviewExercise, ReviewGroup } from './blockReview';
import { donePage, figureOf, focusPage, groupsInWords, othersPage, reachedPage, refusedLines, setLine, storyPages, storyRow, type StoryFigure } from './blockStory';

const exercise = (over: Partial<ReviewExercise> = {}): ReviewExercise => ({
  key: 'x', name: 'Lat Pulldown', group: 'rug', state: 'up', sessions: 8, kind: 'weight', from: { kg: 52.5, reps: 8 }, to: { kg: 60, reps: 8 }, change: { unit: 'kg', by: 7.5 }, ...over,
});
const group = (over: Partial<ReviewGroup> = {}): ReviewGroup => ({ group: 'rug', state: 'up', up: 1, down: 0, measured: 1, unmeasured: { few: 0, apart: 0, fresh: 0 }, row: exercise(), ...over });
const review = (over: Partial<BlockReview> = {}): BlockReview => ({
  from: '2026-10-05', to: '2026-11-30', weeks: Array.from({ length: 8 }, (_, i) => ({ start: `w${i}`, trainings: 3, done: 50, planned: 55 })), trainings: { done: 23, planned: 24, noSets: 0 }, sets: { done: 418, planned: 440 },
  silentWeeks: 0, short: false, others: [], milestones: [], tiredWeeks: 0, hardSets: {}, ...over,
});

describe('the pages', () => {
  it('leaves out what has nothing to say', () => {
    expect(storyPages(review())).toEqual(['done', 'next']);
    expect(storyPages(review({ focus: { ...group(), groups: ['rug'], ownMuscles: false }, others: [group()], milestones: [{} as StrengthMilestoneRow] }))).toEqual(['done', 'focus', 'others', 'reached', 'next']);
  });

  it('what was done, also when it was little or nothing', () => {
    expect(donePage(review({ perWeek: 3 }))).toMatchObject({
      eyebrow: 'Krachtblok · 8 weken', label: 'Trainingen gedaan', figure: { number: '23', unit: 'van 24' }, caption: '3 per week, 8 weken lang.', notes: [],
      halves: [{ label: 'Sets', value: '418', unit: 'van 440' }, { label: 'Weken getraind', value: '8', unit: 'van 8' }],
    });
    expect(donePage(review()).caption).toBeUndefined();
    expect(donePage(review({ perWeek: 3, trainings: { done: 26, planned: 24, noSets: 0 } }))).toMatchObject({ figure: { number: '26' }, caption: '24 gepland' });
    expect(donePage(review({ trainings: { done: 5, planned: 0, noSets: 0 } })).figure).toEqual({ number: '5' });
    expect(donePage(review({ silentWeeks: 2 })).halves?.[1]).toMatchObject({ caption: '2 weken stil', warn: true });
    expect(donePage(review({ short: true })).notes).toEqual(['Dit blok was te kort om te zien of je sterker werd.']);
    const none = donePage(review({ trainings: { done: 0, planned: 24, noSets: 0 }, short: true }));
    expect(none.notes).toEqual(['Je logde geen krachttraining in dit blok.']);
    expect(none.bars).toBeUndefined();
    expect(donePage(review({ trainings: { done: 8, planned: 8, noSets: 8 }, sets: { done: 0, planned: 90 }, short: true })).notes).toEqual(['Je logde geen sets, dus je vooruitgang is niet te zien.']);
    expect(donePage(review({ trainings: { done: 8, planned: 8, noSets: 1 } })).notes).toEqual(['Bij 1 training logde je geen sets.']);
  });

  it('the best milestone first, without the word twice', () => {
    const row = { id: 'volhouden:25', milestoneId: 'volhouden:25', clearedDate: '2026-11-02', sourceSessionLogId: 'l' } as StrengthMilestoneRow;
    expect(reachedPage([row], '2026-12-07')).toEqual({ head: 'Mijlpalen', title: 'Dit haalde je', first: { words: '25 krachttrainingen', date: '2 november' }, rest: [] });
    const lift = { id: 'v', milestoneId: 'vooruitgang:x', clearedDate: '2026-11-04', sourceSessionLogId: 'l', exerciseName: 'Leg Press', weightKg: 150, reps: 8, startKg: 120 } as StrengthMilestoneRow;
    expect(reachedPage([lift, row], '2026-12-07')).toMatchObject({ first: { words: 'Een kwart meer dan bij je start', date: '4 november' }, rest: [{ words: '25 krachttrainingen' }] });
    expect(reachedPage([], '2026-12-07')).toBeUndefined();
  });
});

describe('a row in words', () => {
  it.each<[string, Partial<ReviewExercise>, StoryFigure, string]>([
    ['more weight', {}, { number: '+7,5', unit: 'kg' }, 'Van 52,5 kg naar 60 kg voor 8'],
    ['less weight', { state: 'down', to: { kg: 50, reps: 8 }, change: { unit: 'kg', by: -2.5 } }, { number: '\u22122,5', unit: 'kg' }, 'Van 52,5 kg naar 50 kg voor 8'],
    ['more reps', { from: { kg: 50, reps: 8 }, to: { kg: 50, reps: 9 }, change: { unit: 'reps', by: 1 } }, { number: '+1', unit: 'herhaling' }, 'Met 50 kg: van 8 naar 9 herhalingen'],
    ['level with the same set', { state: 'same', to: { kg: 52.5, reps: 8 }, change: undefined }, { word: 'Gelijk' }, 'Bleef 52,5 kg voor 8'],
    ['level with other sets shows no numbers that contradict it', { state: 'same', from: { kg: 82.5, reps: 7 }, to: { kg: 72.5, reps: 10 }, change: undefined }, { word: 'Gelijk' }, 'Geen duidelijk verschil in kracht'],
    ['level on body weight with other reps', { state: 'same', kind: 'body', from: { kg: 0, reps: 7 }, to: { kg: 0, reps: 8 }, change: undefined }, { word: 'Gelijk' }, 'Geen duidelijk verschil in kracht'],
    ['heavier for fewer reps names both', { from: { kg: 60, reps: 10 }, to: { kg: 70, reps: 8 }, change: { unit: 'kg', by: 10 } }, { number: '+10', unit: 'kg' }, 'Van 10 keer met 60 kg naar 8 keer met 70 kg'],
    ['less help', { kind: 'help', from: { kg: 40, reps: 8 }, to: { kg: 30, reps: 8 }, change: { unit: 'kg', by: 10 } }, { number: '\u221210', unit: 'kg hulp' }, 'Hulp bij 8 herhalingen: van 40 kg naar 30 kg'],
    ['body weight', { kind: 'body', from: { kg: 0, reps: 6 }, to: { kg: 0, reps: 9 }, change: { unit: 'reps', by: 3 } }, { number: '+3', unit: 'herhalingen' }, 'Van 6 naar 9 herhalingen'],
    ['too few', { state: 'few', sessions: 2, change: undefined }, { state: 'Te weinig gemeten' }, '2 trainingen, er zijn er 3 nodig'],
    ['enough but too close together', { state: 'few', sessions: 4, change: undefined }, { state: 'Te weinig gemeten' }, 'De trainingen lagen te dicht op elkaar'],
    ['no body weight known', { state: 'load', noBodyKg: true, change: undefined }, { state: 'Niet te vergelijken' }, 'Je lichaamsgewicht is niet bekend'],
    ['no weight known', { state: 'load', change: undefined }, { state: 'Niet te vergelijken' }, 'Het gewicht van je sets is niet bekend'],
    ['swapped in', { state: 'new', insteadOf: 'Face Pull', change: undefined }, { state: 'Nieuw dit blok' }, 'Lat Pulldown kwam voor Face Pull'],
  ])('%s', (_name, over, figure, line) => {
    const e = exercise(over);
    expect(figureOf(e.state, e)).toEqual(figure);
    expect(setLine(e)).toBe(line);
  });

  it('only less asks for attention', () => {
    expect((['up', 'same', 'down', 'few', 'gym', 'new'] as const).map((state) => storyRow(group({ state })).tone)).toEqual(['up', 'same', 'down', 'none', 'none', 'none']);
  });

  it('one up and one down', () => {
    expect(storyRow(group({ state: 'same', up: 1, down: 1, measured: 2, unmeasured: { few: 0, apart: 0, fresh: 0 }, row: undefined }))).toMatchObject({ figure: { word: 'Gelijk' }, line: '1 omhoog, 1 omlaag' });
  });
});

describe('the focus and the rest', () => {
  it('names two groups, or muscles of your own', () => {
    expect(groupsInWords(['rug', 'armen'])).toBe('Rug en armen');
    expect(groupsInWords([])).toBe('Eigen spieren');
  });

  it('names the groups you cannot choose once per reason', () => {
    expect(refusedLines([{ choice: 'rug', refused: 'Geen plek meer.' }, { choice: 'borst' }, { choice: 'armen', refused: 'Geen plek meer.' }, { choice: 'none' }])).toEqual(['Rug en armen: geen plek meer.']);
  });

  it('counts the exercises honestly', () => {
    const tally = (over: Partial<ReviewGroup>) => focusPage(review({ focus: { ...group(over), groups: ['rug'], ownMuscles: false } }), false)?.tally;
    expect(tally({ up: 3, measured: 3, unmeasured: { few: 0, apart: 0, fresh: 0 } })).toBe('Alle 3 oefeningen gingen omhoog.');
    expect(tally({ up: 1, measured: 3, unmeasured: { few: 0, apart: 0, fresh: 0 }, state: 'same' })).toBe('1 van de 3 oefeningen ging omhoog.');
    expect(tally({ up: 0, measured: 2, unmeasured: { few: 0, apart: 0, fresh: 0 }, state: 'same' })).toBe('Geen van de 2 oefeningen ging omhoog.');
    expect(tally({ up: 1, measured: 1, unmeasured: { few: 0, apart: 0, fresh: 0 } })).toBeUndefined();
    expect(tally({ up: 2, measured: 2, unmeasured: { few: 1, apart: 0, fresh: 0 } })).toBe('2 van de 3 oefeningen gingen omhoog. Van 1 zijn er te weinig metingen.');
    expect(tally({ up: 2, measured: 2, unmeasured: { few: 0, apart: 1, fresh: 1 } })).toBe('2 van de 4 oefeningen gingen omhoog. 1 is niet te vergelijken. 1 is nieuw.');
    expect(tally({ up: 0, measured: 0, unmeasured: { few: 2, apart: 0, fresh: 0 }, state: 'few' })).toBeUndefined();
  });

  it('tired legs stand beside legs that did not go up, and nowhere else', () => {
    const legs = group({ group: 'benen', state: 'same' });
    const line = 'In 3 van de 8 weken trainde je met vermoeide benen. Dat kan meespelen.';
    expect(othersPage(review({ others: [legs], tiredWeeks: 3 }), false).notes).toEqual([line]);
    expect(othersPage(review({ others: [group()], tiredWeeks: 3 }), false).notes).toEqual([]);
  });

  it('a beginner hears where the first gains come from, once', () => {
    const r = review({ focus: { ...group(), groups: ['rug'], ownMuscles: false }, others: [group({ group: 'borst' })] });
    expect(focusPage(r, true)?.notes).toHaveLength(1);
    expect(othersPage(r, true).notes).toEqual([]);
  });

  it('counts the groups, with the best result first and what cannot be compared last', () => {
    const page = othersPage(review({ others: [group({ state: 'gym', group: 'kuit' }), group({ state: 'down', group: 'borst' }), group({ group: 'armen' }), group({ group: 'benen', row: exercise({ change: { unit: 'kg', by: 15 } }) }), group({ state: 'few', group: 'bil' })] }), false);
    expect(page.counts?.map((c) => c.value)).toEqual([2, 0, 1]);
    expect(page.caption).toBe('Dit gaat over 5 groepen. Van 1 zijn er te weinig metingen. 1 is niet te vergelijken.');
    expect(page.rows.map((r) => r.group)).toEqual(['benen', 'armen', 'borst', 'kuit', 'bil']);
    expect(othersPage(review({ others: [group({ state: 'few' })] }), false).counts).toBeUndefined();
  });

  it('the line runs per week from the first number to the last, with a hole for a week without', () => {
    const weeks = Array.from({ length: 8 }, (_, i) => ({ start: `2026-10-${String(1 + i * 3).padStart(2, '0')}`, trainings: 1, done: 5, planned: 5 }));
    const at = (day: number, value: number, kg = value) => ({ date: `2026-10-${String(day).padStart(2, '0')}`, value, kg });
    const points = [at(1, 50), at(4, 52.5), at(7, 57.5), at(8, 55), at(13, 60), at(16, 62.5)];
    const page = focusPage(review({ weeks, focus: { ...group({ row: exercise({ points, fromAt: 1, toAt: 4 }) }), groups: ['rug'], ownMuscles: false } }), false);
    expect(page?.chart).toEqual({ title: 'Zwaarste set per week', values: [52.5, 57.5, null, 60], from: '52,5 kg', to: '60 kg', start: 'week 2', end: 'week 5', aria: 'Van 52,5 kg in week 2 naar 60 kg in week 5. Geen meting in week 4.' });
    const chart = (over: Partial<ReviewExercise>) => focusPage(review({ weeks, focus: { ...group({ row: exercise({ points, fromAt: 1, toAt: 4, ...over }) }), groups: ['rug'], ownMuscles: false } }), false)?.chart;
    expect(chart({ change: { unit: 'reps', by: 3 } })?.title).toBe('Herhalingen bij je zwaarste set');
    // In week 3 the lighter set had more reps.
    expect(chart({ change: { unit: 'reps', by: 3 }, points: [at(4, 7, 60), at(7, 12, 55), at(8, 8, 60), at(13, 10, 60)], fromAt: 0, toAt: 3 })?.values).toEqual([7, 8, null, 10]);
    expect(chart({ kind: 'body', change: { unit: 'reps', by: 3 } })?.title).toBe('Meeste herhalingen per week');
    expect(chart({ leftOutBelow: 8 })?.caption).toBe('Sets van minstens 8 herhalingen.');
  });
});
