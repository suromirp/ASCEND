import { describe, it, expect } from 'vitest';
import { announcementFor, isRestLog, type SavedMoment } from './savedMoments';
import { buildDefaultProgramData } from '../data/defaultProgram';

const moment = (logId: string, extra: Partial<SavedMoment> = {}): SavedMoment => ({ logId, recovery: false, ...extra });

describe('announcementFor', () => {
  it('says nothing for nothing', () => {
    expect(announcementFor([])).toBeUndefined();
  });

  it('gives a single training its own moment, the coach line and what it means', () => {
    expect(announcementFor([moment('a', { coachNote: 'Netjes.' })])).toEqual({
      kind: 'session', title: undefined, coachNote: 'Netjes.', logIds: ['a'], meaningLogId: 'a',
    });
  });

  it('says no meaning for a training that was ticked off by itself, also when it cleared a milestone', () => {
    const auto = announcementFor([moment('a', { auto: true, clearedTitle: 'Tien kilometer' })]);
    expect(auto).toMatchObject({ kind: 'milestone', title: 'Tien kilometer', logIds: ['a'] });
    expect(auto?.meaningLogId).toBeUndefined();
    expect(announcementFor([moment('a', { auto: true })])?.meaningLogId).toBeUndefined();
  });

  it('gives several one summary, without coach line or meaning, and the milestone wins', () => {
    const several = announcementFor([moment('a', { coachNote: 'x' }), moment('b', { clearedTitle: 'Vijf kilometer' }), moment('c')]);
    expect(several).toEqual({ kind: 'milestone', title: 'Vijf kilometer', coachNote: undefined, logIds: ['a', 'b', 'c'], meaningLogId: undefined });
  });

  it('calls it a recovery moment only when all of them are recovery', () => {
    expect(announcementFor([moment('a', { recovery: true }), moment('b', { recovery: true })])?.kind).toBe('recovery');
    expect(announcementFor([moment('a', { recovery: true }), moment('b')])?.kind).toBe('session');
  });
});

describe('isRestLog: een gewone wandeling is geen herstel', () => {
  it('geeft de wandeling Gedaan en de herstelwandeling Herstel gedaan', () => {
    const { templates } = buildDefaultProgramData();
    const walk = isRestLog({ type: 'recovery', templateId: 'tpl_walk' }, templates);
    const rest = isRestLog({ type: 'recovery', templateId: 'tpl_herstel' }, templates);
    expect(walk).toBe(false);
    expect(rest).toBe(true);
    expect(announcementFor([moment('a', { recovery: walk })])?.kind).toBe('session');
    expect(announcementFor([moment('a', { recovery: rest })])?.kind).toBe('recovery');
  });
});

describe('mijlpaalregels na een training (fase 4)', () => {
  it('staan er alleen bij één training, en niet als ze leeg zijn', () => {
    const lines = ['Mijlpaal: Squat 100 kg voor 5'];
    expect(announcementFor([moment('a', { milestoneLines: lines })])?.milestoneLines).toEqual(lines);
    expect(announcementFor([moment('a', { milestoneLines: lines }), moment('b')])?.milestoneLines).toBeUndefined();
    expect(announcementFor([moment('a', { milestoneLines: [] })])?.milestoneLines).toBeUndefined();
  });
});
