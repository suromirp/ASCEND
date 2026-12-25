import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { strengthBlockRowLine } from './strengthTraining';

const block = (status: StrengthProgramStrategy['status']): StrengthProgramStrategy => ({
  id: 'b', source: 'manual', startDate: '2026-10-01', sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: [], status, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
});

describe('strengthBlockRowLine', () => {
  it('with strength on the row is always there', () => {
    expect(strengthBlockRowLine({}, [], false)).toBe('Nog geen krachtblok');
    expect(strengthBlockRowLine({ strengthTraining: true }, [block('active')], true)).toBe('Nog geen krachtblok');
  });
  it('with strength on and a block the row says the fact line of the block', () => {
    expect(strengthBlockRowLine({}, [block('active')], false, '3 keer per week, week 3 van 8')).toBe('3 keer per week, week 3 van 8');
  });
  it('with strength off, without a block and without an external schedule the row is not there', () => {
    expect(strengthBlockRowLine({ strengthTraining: false }, [], false)).toBeUndefined();
    expect(strengthBlockRowLine({ strengthTraining: false }, [block('completed'), block('archived')], false)).toBeUndefined();
  });
  it('with strength off and a running block or an external schedule the row stays, with the line that strength is off', () => {
    expect(strengthBlockRowLine({ strengthTraining: false }, [block('active')], false)).toBe('Kracht staat uit in je planning');
    expect(strengthBlockRowLine({ strengthTraining: false }, [block('ending')], false)).toBe('Kracht staat uit in je planning');
    expect(strengthBlockRowLine({ strengthTraining: false }, [], true)).toBe('Kracht staat uit in je planning');
  });
});
