import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { GoalStanding } from '../../../engine/goals/standing/answerTypes';

// The card and the rows as they stand on the page: one heading, a button only with a step, a row opens only with a place.
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ advice: [] }) }));
vi.mock('../../body/useIllnessProposal', () => ({ useIllnessProposal: () => ({ busy: false }) }));
vi.mock('../../today/CoachCard', () => ({ AdviceItem: () => null }));
const { AnswerCard, AnswerRows } = await import('./AnswerCard');

const base: GoalStanding = { state: 'course', name: '10 kilometer', when: 'nog 9 weken', answer: 'Je ligt op schema', line: 'Je langste loop is nu 55 min.', rows: [] };
const html = (s: GoalStanding) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(AnswerCard, { standing: s }), createElement(AnswerRows, { rows: s.rows, label: 'Je stand' })));

describe('the card of Je stand', () => {
  it('one heading and no button when nothing is needed', () => {
    const out = html(base);
    expect(out.match(/<h2/g)).toHaveLength(1);
    expect(out).toContain('10 kilometer');
    expect(out).not.toContain('<button');
  });

  it('a step is one button, and a row is a button only when it opens something', () => {
    const out = html({ ...base, step: { kind: 'recover', label: 'Ik ben weer beter' }, rows: [
      { id: 'a', question: 'Je doel', answer: 'Blijft staan' }, { id: 'b', question: 'Je lichaam', answer: 'Fris', picture: { kind: 'legs', level: 4, warn: false }, target: { to: '/stand/benen', from: true } },
    ] });
    expect(out.match(/<button/g)).toHaveLength(2);
    expect(out).toMatch(/<button[^>]*>Ik ben weer beter<\/button>/);
    expect(out).toMatch(/data-standing-answer-row="a"><div/);
  });

  it.each([
    [{ kind: 'line', sport: 'run', label: 'Langste loop per week', values: [30, null, 55, 60], planned: 3, startLabel: '30 min', endLabel: '1:00 uur', axis: { start: '1 feb', end: '8 mei' }, now: { index: 2, label: 'Nu 55 min' } }, 'aria-label="Langste loop per week. Nu 55 min"'],
    [{ kind: 'time', from: 40, width: 30, mark: 14, goal: 'Doel 47:00', lo: '51', hi: '55', out: true }, 'Doel 47:00'],
    [{ kind: 'lifts', lifts: [{ name: 'Bankdrukken', now: '70 kg', share: 0.87, was: 0.8 }], note: 'Het streepje is zes weken geleden.' }, '70 kg'],
    [{ kind: 'weeks', label: 'Minuten per week, deze week 40', minutes: [120, 150, 40], asks: 150 }, 'aria-label="Minuten per week, deze week 40"'],
    [{ kind: 'days', done: [true, false, false, false, false, false, false], today: 2 }, '>wo<'],
  ] as const)('draws %o', (picture, holds) => {
    expect(html({ ...base, picture: picture as unknown as GoalStanding['picture'] })).toContain(holds);
  });
});
