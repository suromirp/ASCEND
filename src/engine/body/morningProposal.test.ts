import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { AdviceInputs } from '../today/adviceEngine';
import type { MorningRule } from './morningRule';
import { addDays } from '../../utils/dates';
import { morningProposal, morningProposalCause, morningProposalId, morningProposalLine } from './morningProposal';

const { templates } = buildDefaultProgramData();
// A Wednesday.
const TODAY = '2026-11-04';
const MONDAY = '2026-11-02';

// A made-up week: easy run on Monday, strength on Tuesday, tempo run on Wednesday, rest on Thursday, and so on.
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_tempo_run', 'tpl_herstel', 'tpl_upper_b', 'tpl_easy_run', 'tpl_long_run'];
const week = (monday: string, over: Partial<Record<number, string>> = {}): PlannedSession[] =>
  DAYS.map((id, i) => ({ id: `${monday}-${i}`, templateId: over[i] ?? id, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));

const offRule: MorningRule = {
  date: TODAY, offCount: 2, askTired: true, line: '',
  signals: [
    { key: 'restingHeartRate', verdict: 'hoger', off: true, text: 'rusthartslag 6 hoger dan normaal' },
    { key: 'hrv', verdict: 'lager', off: true, text: 'HRV lager dan normaal' },
    { key: 'sleep', verdict: 'normaal', off: false, text: 'slaap normaal' },
  ],
};
const oneOff: MorningRule = { ...offRule, offCount: 1, askTired: false, signals: offRule.signals.map((s, i) => (i === 1 ? { ...s, off: false, verdict: 'normaal' } : s)) };

function cause(plannedSessions: PlannedSession[], over: Partial<Parameters<typeof morningProposalCause>[0]> = {}) {
  return morningProposalCause({ today: TODAY, rule: offRule, plannedSessions, templates, logs: [], enabled: true, ...over });
}

function inputs(plannedSessions: PlannedSession[], over: Partial<AdviceInputs> = {}): AdviceInputs {
  return {
    logs: [], plannedSessions, templates, injuries: [], program: null, dailyTimeBudget: undefined, sameDayPairingPreference: 'automatic',
    respondedIds: new Set(), asOf: TODAY, ...over,
  } as AdviceInputs;
}

describe('morningProposalCause: when a proposal comes', () => {
  it('with a heavy session today and two of the three off', () => {
    const c = cause(week(MONDAY));
    expect(c?.session.templateId).toBe('tpl_tempo_run');
    expect(c?.off.map((s) => s.key)).toEqual(['restingHeartRate', 'hrv']);
  });

  it('not with one number off, without a rule, switched off, or when you said you are not tired', () => {
    expect(cause(week(MONDAY), { rule: oneOff })).toBeUndefined();
    expect(cause(week(MONDAY), { rule: undefined })).toBeUndefined();
    expect(cause(week(MONDAY), { enabled: false })).toBeUndefined();
    expect(cause(week(MONDAY), { checkIns: [{ date: TODAY, energy: 'gewoon' }] })).toBeUndefined();
    expect(cause(week(MONDAY), { checkIns: [{ date: TODAY, allNormal: true }] })).toBeUndefined();
    // Tired keeps the proposal.
    expect(cause(week(MONDAY), { checkIns: [{ date: TODAY, energy: 'moe' }] })).toBeDefined();
    // A rule of yesterday does not count.
    expect(cause(week(MONDAY), { rule: { ...offRule, date: addDays(TODAY, -1) } })).toBeUndefined();
  });

  it('not with an easy training, a race, a done or a skipped session, and not when you are sick', () => {
    expect(cause(week(MONDAY, { 2: 'tpl_easy_run' }))).toBeUndefined();
    expect(cause(week(MONDAY, { 2: 'tpl_race' }))).toBeUndefined();
    const done: SessionLog = { id: 'l1', plannedSessionId: `${MONDAY}-2`, templateId: 'tpl_tempo_run', type: 'cardio', completedDate: TODAY, completedAt: `${TODAY}T07:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual' };
    expect(cause(week(MONDAY), { logs: [done] })).toBeUndefined();
    expect(cause(week(MONDAY).map((s) => (s.scheduledDate === TODAY ? { ...s, status: 'skipped' as const } : s)))).toBeUndefined();
    expect(cause(week(MONDAY), { illnessEpisodes: [{ id: 'z', kind: 'above_neck', startDate: addDays(TODAY, -1) }] as never })).toBeUndefined();
  });

  it('also with a heavy leg day and a test', () => {
    expect(cause(week(MONDAY, { 2: 'tpl_lower_a' }))?.session.templateId).toBe('tpl_lower_a');
    expect(cause(week(MONDAY, { 2: 'tpl_test_run' }))?.isTest).toBe(true);
  });
});

describe('morningProposal: always a proposal with Akkoord', () => {
  it('moves the session to a good later day, with what is off in the help', () => {
    // Thursday is free, so that this week has a good later day.
    const plan = week(MONDAY).filter((s) => s.scheduledDate !== addDays(TODAY, 1));
    const c = cause(plan)!;
    const a = morningProposal(inputs(plan), c, new Set());
    expect(a?.id).toBe(morningProposalId(c.session.id, TODAY));
    expect(a?.ruleId).toBe('MORNING-WATCH');
    expect(a?.proposal?.changes[0]).toMatchObject({ plannedSessionId: c.session.id, action: 'move', fromDate: TODAY });
    expect((a?.proposal?.changes[0].toDate ?? '') > TODAY).toBe(true);
    expect(a?.effect).toContain('rusthartslag 6 hoger dan normaal en HRV lager dan normaal');
    expect(a?.why).toMatch(/kan het helpen/);
    expect(a?.why).not.toMatch(/voorkom/i);
  });

  it('does not come back after an answer, and not beside another proposal for the same session', () => {
    // Thursday is free, so that this week has a good later day.
    const plan = week(MONDAY).filter((s) => s.scheduledDate !== addDays(TODAY, 1));
    const c = cause(plan)!;
    expect(morningProposal(inputs(plan, { respondedIds: new Set([morningProposalId(c.session.id, TODAY)]) }), c, new Set())).toBeUndefined();
    expect(morningProposal(inputs(plan), c, new Set([`morning:${TODAY}:${c.session.id}`]))).toBeUndefined();
    expect(morningProposal(inputs(plan), c, new Set([`leg-ease:${TODAY}:${c.session.id}`]))).toBeUndefined();
    expect(morningProposal(inputs(plan), undefined, new Set())).toBeUndefined();
  });

  it('never stands beside the card Benen or an answered proposal of the morning check for the same training', () => {
    const plan = week(MONDAY, { 2: 'tpl_lower_a' }).filter((s) => s.scheduledDate !== addDays(TODAY, 1));
    const sore = [{ date: TODAY, legs: 'spierpijn' as const }];
    const c = cause(plan, { checkIns: sore })!;
    expect(c.session.templateId).toBe('tpl_lower_a');
    // With the leg card as a proposal and soreness that card speaks, and this proposal stays silent.
    expect(morningProposal(inputs(plan, { legEase: 'voorstel', checkIns: sore }), c, new Set())).toBeUndefined();
    // With the card off the proposal may be there.
    expect(morningProposal(inputs(plan, { legEase: 'uit', checkIns: sore }), c, new Set())).toBeDefined();
    // Without soreness the leg card does not speak from the morning check.
    const plain = cause(plan)!;
    expect(morningProposal(inputs(plan, { legEase: 'voorstel', checkIns: [] }), plain, new Set())).toBeDefined();
    // An answered proposal of the morning check or the leg card for the same session.
    for (const id of [`morning:${TODAY}:${plain.session.id}`, `leg-ease:${TODAY}:${plain.session.id}`]) {
      expect(morningProposal(inputs(plan, { respondedIds: new Set([id]) }), plain, new Set())).toBeUndefined();
    }
  });

  it('says on Vandaag in one sentence what there is', () => {
    const c = cause(week(MONDAY))!;
    expect(morningProposalLine(c, 'Tempoloop')).toBe('Twee van de drie getallen van je horloge wijken vanochtend af, en vandaag staat Tempoloop. Er ligt een voorstel om hem later te doen.');
  });
});
