import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { askBeforeApplying, classifyChangeImpact, describeChanges } from './changeImpact';
import { laterChanges } from './laterChanges';
import { lengthChanges } from './lengthChanges';
import { previewBetween, sheetAnswer } from './proposalPreview';

// Made-up trainings and dates.
const TODAY = '2027-03-01';
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)); });
afterEach(() => vi.useRealTimers());

const template = (id: string, name: string, type = 'cardio', minutes = 40) => ({ id, name, type, durationVariants: { full: minutes, short: 25, minimum: 15 } }) as unknown as SessionTemplate;
const templates = [template('tempo', 'Tempoloop'), template('easy', 'Rustige duurloop'), template('long', 'Lange duurloop', 'cardio', 90), template('rest', 'Herstel', 'recovery')];
const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}) =>
  ({ id, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', ...over }) as unknown as PlannedSession;
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' ')) as T;
const far = (days: number) => addDays(TODAY, days);

describe('a proposal names every kind of change', () => {
  it('a training that gets another day and becomes another one says both', () => {
    const { moves, weeks } = previewBetween([row('a', 'tempo', far(3))], [row('a', 'easy', far(4), { plannedMinutes: 35 })], templates);
    expect(moves).toEqual([expect.objectContaining({ action: 'move', name: 'Tempoloop', newName: 'Rustige duurloop', from: far(3), to: far(4), minutes: 35 })]);
    expect(weeks[0].days.flatMap((d) => d.entries).find((e) => e.change === 'hierheen')).toMatchObject({ name: 'Rustige duurloop', otherName: 'Tempoloop' });
  });

  it('a training that makes way for an empty day goes, and one that takes its place comes', () => {
    const was = previewBetween([row('a', 'tempo', far(3)), row('b', 'rest', far(5))], [row('a', 'rest', far(4)), row('b', 'easy', far(5))], templates);
    expect(was.moves).toEqual([expect.objectContaining({ action: 'remove', name: 'Tempoloop', from: far(3) }), expect.objectContaining({ action: 'add', name: 'Rustige duurloop', to: far(5) })]);
    expect(was.changedIds).toEqual(['a', 'b']);
  });

  it('an empty day that moves is no line', () => {
    const { moves, changedIds, weeks } = previewBetween([row('r', 'rest', far(3))], [row('r', 'rest', far(4))], templates);
    expect([moves, changedIds, weeks]).toEqual([[], [], []]);
  });

  it('names far ahead what becomes another training, what goes and what comes, and counts days and lengths', () => {
    const before = [row('a', 'tempo', far(31)), row('b', 'tempo', far(38)), row('c', 'long', far(41)), row('d', 'easy', far(45)), row('e', 'easy', far(46))];
    const after = [row('a', 'easy', far(31)), row('b', 'easy', far(39)), row('d', 'easy', far(44)), row('e', 'easy', far(46), { plannedMinutes: 30 }), row('f', 'tempo', far(50))];
    const data = previewBetween(before, after, templates);
    expect(plain(laterChanges(data.moves))).toEqual({
      named: [
        { action: 'change', name: 'Tempoloop', lines: ['do 1 apr, do 8 apr naar vr 9 apr · wordt Rustige duurloop', 'di 20 apr · komt erbij'] },
        { action: 'remove', name: 'Lange duurloop', lines: ['zo 11 apr · vervalt'] },
        { action: 'length', name: 'Rustige duurloop', lines: ['vr 16 apr · wordt 30 minuten'] },
      ],
      counts: '1 training krijgt een andere dag.',
    });
    expect(laterChanges(data.moves, true).named.map((c) => c.name)).toEqual(['Tempoloop', 'Lange duurloop']);
    expect(sheetAnswer({ items: [{ plannedSessionId: 'a', action: 'move', toDate: far(31) }], data, extraLines: 0 }).canAccept).toBe(true);
  });

  it('gives many days as a number with the first and the last', () => {
    const days = [31, 38, 45, 52];
    const { moves } = previewBetween(days.map((d) => row(`t${d}`, 'tempo', far(d))), days.map((d) => row(`t${d}`, 'easy', far(d))), templates);
    expect(plain(laterChanges(moves)).named).toEqual([{ action: 'change', name: 'Tempoloop', lines: ['4 keer, van do 1 apr tot en met do 22 apr · wordt Rustige duurloop'] }]);
  });

  it('does not count a rest day as a training, and keeps a date on one line', () => {
    const { moves } = previewBetween([row('r', 'rest', far(38)), row('a', 'tempo', far(40))], [row('r', 'rest', far(39)), row('a', 'easy', far(40))], templates);
    const { named, counts } = laterChanges(moves);
    expect(counts).toBe('');
    expect(named[0].lines[0]).toContain('za\u00a010\u00a0apr');
  });

  it('says the length too when a fixed one goes together with another day', () => {
    const [before, after] = [[row('a', 'easy', far(3), { plannedMinutes: 55 })], [row('a', 'easy', far(4))]];
    expect(previewBetween(before, after, templates).moves[0]).toMatchObject({ action: 'move', usualLength: true });
    expect(plain(laterChanges(previewBetween(before, after, templates).moves)).named[0].lines).toEqual(['do 4 mrt naar vr 5 mrt · krijgt de gewone lengte']);
  });
});

describe('trainings that only get another length', () => {
  const side = (minutes: number, sessions: PlannedSession[]) => ({ sessions, templates: [template('long', 'Lange duurloop', 'cardio', minutes)], program: null });

  const at = { today: TODAY, listedUntil: far(13) };

  it('are named by date for two weeks and per kind after that', () => {
    const rows = [row('a', 'long', far(6)), row('b', 'long', far(20)), row('c', 'long', far(27))];
    expect(lengthChanges(side(90, rows), side(80, rows), at)).toEqual({
      lines: ['Lange duurloop op zo 7 maart: 90 naar 80 minuten', 'Lange duurloop vanaf zo 21 maart: 2 trainingen korter, hooguit 10 minuten verschil'],
      count: 3,
      rows: [{ id: 'a', date: far(6) }, { id: 'b', date: far(20) }, { id: 'c', date: far(27) }],
    });
  });

  it('are named when all of them are far ahead, unless a sentence says it already', () => {
    const rows = [row('b', 'long', far(20))];
    expect(lengthChanges(side(90, rows), side(100, rows), at).lines).toEqual(['Lange duurloop op zo 21 maart: 90 naar 100 minuten']);
    expect(lengthChanges(side(90, rows), side(100, rows), { ...at, told: new Set(['long']) })).toEqual({ lines: [], count: 0, rows: [{ id: 'b', date: far(20) }] });
  });

  it('are named too when the day changes, and left out when nothing changes', () => {
    const moved = lengthChanges(side(90, [row('a', 'long', far(6))]), side(80, [row('a', 'long', far(5))]), at);
    expect(moved.lines).toEqual(['Lange duurloop op za 6 maart: 90 naar 80 minuten']);
    expect(lengthChanges(side(90, [row('a', 'long', far(6))]), side(90, [row('a', 'long', far(5))]), at).count).toBe(0);
  });
});

describe('a fixed length', () => {
  const side = (sessions: PlannedSession[]) => ({ sessions, templates, program: null });
  const at = { today: TODAY, listedUntil: far(13) };

  it('that goes far ahead is a line, also when the day moves, and stands in the list before that', () => {
    const fixed = (days: number) => row('a', 'easy', far(days), { plannedMinutes: 55 });
    expect(lengthChanges(side([fixed(20)]), side([row('a', 'easy', far(21))]), at).lines).toEqual(['Rustige duurloop op ma 22 maart: 55 naar 40 minuten']);
    expect(lengthChanges(side([row('a', 'easy', far(20))]), side([fixed(20)]), at).lines).toEqual(['Rustige duurloop op zo 21 maart: 40 naar 55 minuten']);
    expect(lengthChanges(side([fixed(6)]), side([row('a', 'easy', far(6))]), at).count).toBe(0);
  });

  it('that says what the training already took, and a training that is done, are no change', () => {
    expect(lengthChanges(side([row('a', 'easy', far(20))]), side([row('a', 'easy', far(20), { plannedMinutes: 40 })]), at).count).toBe(0);
    expect(lengthChanges(side([row('a', 'easy', far(20))]), side([row('a', 'easy', far(20), { plannedMinutes: 55 })]), { ...at, logged: new Set(['a']) }).count).toBe(0);
  });

  it('goes per kind when more than eight change in the first two weeks', () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(`l${i}`, 'long', far(i)));
    const long = (minutes: number) => ({ sessions: rows, templates: [template('long', 'Lange duurloop', 'cardio', minutes)], program: null });
    expect(lengthChanges(long(90), long(80), at)).toMatchObject({ lines: ['Lange duurloop vanaf ma 1 maart: 9 trainingen korter, hooguit 10 minuten verschil'], count: 9 });
  });
});

describe('a training that becomes another one', () => {
  const sessions = [row('a', 'tempo', far(38))];
  const item = (over: Partial<PlanChangeItem> = {}): PlanChangeItem => ({ plannedSessionId: 'a', action: 'move', fromDate: far(38), toDate: far(38), ...over }) as PlanChangeItem;

  it('is asked first, however far ahead; another day keeps following the setting', () => {
    expect(classifyChangeImpact([item({ templateId: 'easy' })], sessions, TODAY)).toBe('decision');
    expect(askBeforeApplying([item({ templateId: 'easy' })], sessions, TODAY, undefined)).toBe(true);
    expect(classifyChangeImpact([item({ toDate: far(39) })], sessions, TODAY)).toBe('notice');
    expect(classifyChangeImpact([item({ toDate: far(39), templateId: 'tempo' })], sessions, TODAY)).toBe('notice');
  });

  it('the notice names another length beside another day', () => {
    expect(describeChanges([item({ toDate: far(39), plannedMinutes: 30 })], sessions, templates)).toEqual(['Tempoloop: do 8 april → vr 9 april, 30 minuten']);
  });
});
