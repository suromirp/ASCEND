import { describe, expect, it } from 'vitest';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { TrainingGoal } from '../../models/goals';
import type { SessionTemplate } from '../../models/training';
import { buildGoalDraft } from '../goals/goalDraft';
import { planUpdateAdvice } from './planUpdateOffer';
import { declinedKinds, plannerCard, PLANNER_RULE } from './plannerCard';

const add = (templateId: string, scheduledDate: string): PlanChangeItem => ({ action: 'add', newSessionDraft: { templateId, scheduledDate, weekStartDate: scheduledDate } });
const goal = (over: Partial<TrainingGoal> = {}) => ({ id: 'g', kind: 'trek', status: 'active', targetDate: '2027-06-05', requirements: [], details: { days: 5 }, ...over }) as unknown as TrainingGoal;
const templates = [{ id: 'tpl_a', name: 'Bergop wandelen' }, { id: 'tpl_b', name: 'Rustige loop' }] as SessionTemplate[];
const card = (realChanges: PlanChangeItem[], goals = [goal()]) => plannerCard({ proposal: { explanation: '' } as PlanChangeProposal, realChanges, templates, goals });

describe('the card of the weekly prescription', () => {
  it('says what comes on top, how often and between which days', () => {
    const c = card([add('tpl_b', '2030-03-13'), add('tpl_a', '2030-05-03'), add('tpl_a', '2030-03-08'), add('tpl_a', '2030-04-05')]);
    expect(c.title).toBe('Trainingen erbij');
    expect(c.lead).toBe('3 keer Bergop wandelen erbij, van vr 8 maart 2030 tot en met vr 3 mei 2030. 1 keer Rustige loop erbij, op wo 13 maart 2030.');
    expect(c.brief).toBe('4 trainingen van 8 mrt 2030 tot en met 3 mei 2030, na jouw Akkoord.');
    expect(c.tip).toBe('Met Liever niet blijft dit eruit, tot je een doel verandert.');
  });

  it('counts the other changes apart, and keeps its title for them', () => {
    const other: PlanChangeItem = { action: 'move', plannedSessionId: 'x', fromDate: '2030-03-08', toDate: '2030-03-09' };
    expect(card([add('tpl_a', '2030-03-08'), other])).toMatchObject({ title: 'Weekplanning voor de komende weken', lead: '1 keer Bergop wandelen erbij, op vr 8 maart 2030. En 1 andere wijziging.' });
    expect(card([other])).toMatchObject({ lead: '1 wijziging in de komende weken.' });
    expect(card([other]).tip).toBeUndefined();
  });

  it('waits behind a question about the plan itself', () => {
    const facts = { settings: { calmStart: undefined }, goals: [buildGoalDraft({ id: 't', now: '2027-01-05T08:00:00.000Z', tile: 'trek', details: { shelter: 'hut', days: 5, distanceKm: 80, gainM: 4000, lossM: 4000 }, date: '2027-06-05', name: '', priority: 'top', order: 1 })], milestones: [], today: '2027-01-05', logs: [], templates: [], planned: [], program: null, responded: () => false };
    const [offer] = planUpdateAdvice(facts);
    // The list on Vandaag shows the highest number first.
    expect([card([add('tpl_a', '2030-03-08')]), offer].sort((a, b) => b.priority - a.priority).map((a) => a.ruleId)).toEqual(['PLAN-UPDATE', PLANNER_RULE]);
  });

  it('keeps a no as long as the goal asks the same', () => {
    const responses = { [card([add('tpl_a', '2030-03-08')]).id]: { response: 'declined' as const, at: '2030-01-01T08:00:00.000Z' } };
    const kinds = (g: TrainingGoal) => [...declinedKinds(responses, [g])];
    expect(kinds(goal())).toEqual(['tpl_a']);
    expect(kinds(goal({ targetDate: '2027-06-12' }))).toEqual([]);
    expect(kinds(goal({ details: { days: 14 } as TrainingGoal['details'] }))).toEqual([]);
  });
});
