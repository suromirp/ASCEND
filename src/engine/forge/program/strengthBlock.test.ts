import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession } from '../../../models/training';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { mondayOfWeek } from '../../../utils/dates';
import { strengthBlockView } from './strengthBlock';
import { NO_BLOCK_LINE } from './strengthTraining';

const TEMPLATES = [
  { id: 't_a', name: 'Bovenlichaam A' },
  { id: 't_b', name: 'Benen A' },
  { id: 't_c', name: 'Bovenlichaam B' },
];

function strategy(over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy {
  return {
    id: 's1',
    source: 'manual',
    startDate: '2026-11-02',
    plannedBlockWeeks: 8,
    plannedEndDate: '2026-12-28',
    sessionsPerWeek: 3,
    splitType: 'upper_lower',
    sessionTemplateIds: ['t_a', 't_b', 't_c'],
    status: 'active',
    createdAt: '2026-11-02T08:00:00.000Z',
    updatedAt: '2026-11-02T08:00:00.000Z',
    ...over,
  };
}

const view = (strategies: StrengthProgramStrategy[], today: string, strengthModel?: unknown) =>
  strengthBlockView({ strategies, templates: TEMPLATES, strengthModel, today });

describe('strengthBlockView', () => {
  it('without a block: no fact line, the advice for goal and mode', () => {
    const v = view([], '2026-11-20');
    expect(v.hasBlock).toBe(false);
    expect(v.factLine).toBeUndefined();
    expect(v.aim).toBe('hypertrofie');
    expect(v.mode).toBe('vast');
    expect(NO_BLOCK_LINE).toBe('Nog geen krachtblok');
  });

  it('a finished or archived block does not count as a block', () => {
    expect(view([strategy({ status: 'completed' }), strategy({ id: 's2', status: 'archived' })], '2026-11-20').hasBlock).toBe(false);
  });

  it('states the number and the end of the block', () => {
    const v = view([strategy()], '2026-11-20');
    expect(v.perWeek).toBe(3);
    expect(v.week).toBe(3);
    expect(v.weeks).toBe(8);
    expect(v.factLine).toBe('3 keer per week, blok tot 28 december');
    expect(v.trainings.map((t) => t.name)).toEqual(['Bovenlichaam A', 'Benen A', 'Bovenlichaam B']);
  });

  it('says what strength stands after the end, only when the plan holds it', () => {
    const row = (templateId: string, scheduledDate: string, status = 'planned') => ({ id: scheduledDate, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status, order: 0 }) as PlannedSession;
    const line = (today: string, planned: PlannedSession[], over: Partial<StrengthProgramStrategy> = {}) =>
      strengthBlockView({ strategies: [strategy(over)], templates: [...TEMPLATES, ...buildDefaultProgramData().templates], strengthModel: undefined, today, planned }).goesOnLine;
    const same = 'Na dit blok lopen je krachttrainingen door tot je een nieuw blok kiest.';
    const over = 'Je krachttrainingen lopen door tot je een nieuw blok kiest.';
    expect(line('2026-11-20', [row('t_a', '2026-12-29')])).toBe(same);
    expect(line('2027-01-02', [row('t_a', '2027-01-05')])).toBe(over);
    // After a block with new trainings the earlier ones stand there.
    expect(line('2026-11-20', [row('tpl_upper_a', '2026-12-29')])).toBe('Na dit blok staan er andere krachttrainingen klaar, tot je een nieuw blok kiest.');
    expect(line('2027-01-02', [row('tpl_upper_a', '2027-01-05')])).toBe(over);
    // A block that ends midweek: the rest of that week is still its own.
    const midweek = { plannedEndDate: '2026-12-30' };
    expect(line('2026-11-20', [row('t_a', '2026-12-31')], midweek)).toBeUndefined();
    expect(line('2026-11-20', [row('t_a', '2026-12-31'), row('t_a', '2027-01-05')], midweek)).toBe(same);
    // A skipped one, a run, the one of today, and a block without an end.
    expect(line('2026-11-20', [row('t_b', '2026-12-30', 'skipped'), row('tpl_easy_run', '2026-12-30')])).toBeUndefined();
    expect(line('2027-01-05', [row('t_a', '2027-01-05')])).toBeUndefined();
    expect(line('2026-11-20', [row('t_a', '2026-12-29')], { plannedEndDate: undefined, plannedBlockWeeks: undefined })).toBeUndefined();
  });

  it('puts the focus in the fact line as long as it runs', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-11-09' } } } };
    const v = view([strategy()], '2026-11-20', model);
    expect(v.focus?.group).toBe('rug');
    expect(v.factLine).toBe('3 keer per week, focus rug, blok tot 28 december');
    // After the focus of 8 weeks it is no longer in the line.
    expect(view([strategy({ plannedBlockWeeks: 20, plannedEndDate: '2027-03-22' })], '2027-01-15', model).factLine).toBe('3 keer per week, blok tot 22 maart');
  });

  it('with levels the fact line names the groups on Meer', () => {
    const at = (levels: Record<string, string>, muscles: string[]) => view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles, from: '2026-11-09', levels } } } });
    const two = at({ armen: 'meer', rug: 'meer', borst: 'onderhouden' }, ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps']);
    expect(two.factLine).toBe('3 keer per week, focus rug en armen, blok tot 28 december');
    expect(two.focus?.group).toBeUndefined();
    const three = at({ kuit: 'meer', armen: 'meer', rug: 'meer' }, ['lats', 'upper_back', 'rear_delts', 'biceps', 'triceps', 'calves']);
    expect(three.factLine).toBe('3 keer per week, focus rug, armen en kuit, blok tot 28 december');
    const one = at({ borst: 'meer' }, ['chest']);
    expect(one.factLine).toBe('3 keer per week, focus borst, blok tot 28 december');
    expect(one.focus?.group).toBe('borst');
    // Nothing on Meer: no focus in the line.
    expect(at({ borst: 'onderhouden' }, []).factLine).toBe('3 keer per week, blok tot 28 december');
  });

  it('the focus in words, Meer and Onderhouden, without Normaal', () => {
    const at = (levels: Record<string, string>) => view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles: ['lats'], from: '2026-11-09', levels } } } });
    expect(at({ armen: 'meer', rug: 'meer', borst: 'onderhouden', romp: 'normaal' }).emphasisLine).toBe('Meer: rug en armen. Onderhouden: borst.');
    expect(at({ rug: 'meer' }).emphasisLine).toBe('Meer: rug.');
    expect(at({ romp: 'onderhouden', kuit: 'onderhouden' }).emphasisLine).toBe('Onderhouden: kuit en romp.');
    expect(at({ rug: 'normaal' }).emphasisLine).toBeUndefined();
    // Without levels (an old block) or without a running focus there is no line.
    expect(view([strategy()], '2026-11-20', { forgePlan: { s1: { focus: { muscles: ['chest'], from: '2026-11-09' } } } }).emphasisLine).toBeUndefined();
    expect(view([strategy()], '2026-11-20', {}).emphasisLine).toBeUndefined();
  });

  it('a focus of another block does not count', () => {
    const model = { forgePlan: { ander: { focus: { muscles: ['chest'], from: '2026-11-09' } } } };
    expect(view([strategy()], '2026-11-20', model).focus).toBeUndefined();
  });

  it('an own choice of muscles is called own muscles', () => {
    const model = { forgePlan: { s1: { focus: { muscles: ['chest', 'calves'], from: '2026-11-09' } } } };
    expect(view([strategy()], '2026-11-20', model).factLine).toBe('3 keer per week, focus eigen spieren, blok tot 28 december');
  });

  it('on the last day the block still runs, after that it is over', () => {
    const drained = view([strategy()], '2026-12-28');
    expect(drained.overSince).toBeUndefined();
    expect(drained.factLine).toBe('3 keer per week, blok tot 28 december');
    const na = view([strategy()], '2026-12-29');
    expect(na.overSince).toBe('2026-12-28');
    expect(na.week).toBeUndefined();
    expect(na.factLine).toBe('3 keer per week, blok voorbij sinds 28 december');
  });

  it('a year only in another year', () => {
    expect(view([strategy()], '2027-01-05').factLine).toBe('3 keer per week, blok voorbij sinds 28 december 2026');
  });

  it('an open block names no end', () => {
    const v = view([strategy({ plannedBlockWeeks: undefined, plannedEndDate: undefined })], '2026-11-20');
    expect(v.weeks).toBeUndefined();
    expect(v.overSince).toBeUndefined();
    expect(v.factLine).toBe('3 keer per week');
  });

  it('derives the length from the end date of an old block', () => {
    const v = view([strategy({ plannedBlockWeeks: undefined })], '2026-11-20');
    expect(v.weeks).toBe(8);
  });

  it('a block that has yet to start is week 1', () => {
    expect(view([strategy({ startDate: '2026-12-01', plannedEndDate: '2027-01-26' })], '2026-11-20').week).toBe(1);
  });

  it('reads an old back-up without new fields defensively', () => {
    const old = { ...strategy(), sessionTemplateIds: undefined, sessionsPerWeek: undefined } as unknown as StrengthProgramStrategy;
    const v = view([old], '2026-11-20', { enabled: true, forgePlan: 'kapot', forgeMode: 'raar' });
    expect(v.trainings).toEqual([]);
    expect(v.perWeek).toBe(0);
    expect(v.mode).toBe('vast');
    expect(v.factLine).toBe('blok tot 28 december');
  });

  it('leaves out a training that no longer exists', () => {
    expect(view([strategy({ sessionTemplateIds: ['t_a', 'weg'] })], '2026-11-20').trainings.map((t) => t.id)).toEqual(['t_a']);
  });

  it('gives goal and mode from the setting', () => {
    const v = view([strategy()], '2026-11-20', { forgeMode: 'slim', strengthAim: 'lopen_bergen' });
    expect(v.mode).toBe('slim');
    expect(v.aim).toBe('lopen_bergen');
  });
});
