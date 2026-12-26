// Akkoord and "Liever niet" on the shared question about a race, through the real hooks: what the planning run is asked,
// whether the proposal comes first, and which answers are stored.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Advice } from '../../engine/today/adviceShared';
import type { RecentPlanChange } from '../../models/planChange';
import type { HorizonChangeInput } from '../../storage/planning/horizonPlan';
import type { HorizonProposeOptions } from '../goals/useHorizonChange';

const seen = vi.hoisted(() => ({ app: {} as Record<string, unknown>, propose: undefined as unknown }));
vi.mock('react', async (orig) => ({ ...(await orig<typeof import('react')>()), useRef: <T,>(current: T) => ({ current }), useCallback: <T,>(fn: T) => fn, useMemo: <T,>(fn: () => T) => fn() }));
vi.mock('../../utils/flipDom', () => ({ armFlip: () => undefined, disarmFlip: () => undefined }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => seen.app }));
vi.mock('../goals/useHorizonChange', () => ({ useHorizonChange: () => ({ busy: false, note: null, sheet: null, propose: seen.propose }) }));

import { usePlanChangeActions } from '../../state/planChangeActions';
import { MetaRepo, wipeAllData } from '../../storage/core/database';
import { useAdviceAccept } from './useAdviceAccept';

const lead = { goalId: 'ten', raceDate: '2027-03-28', from: '2027-01-04', choice: 'opbouw' as const };
const card = (more: Partial<Advice> = {}): Advice => ({ id: 'opbouw:ten:2027-03-28', trigger: 'plan_update', ruleId: 'RACE-LEAD-IN', title: 'T', effect: 'E', why: 'W', priority: 2, raceLeadIn: lead, ...more });

const show = (app: Record<string, unknown>, propose: unknown) => { seen.app = app; seen.propose = propose; };

function useAnswer(advice: Advice, answer: 'accepted' | 'declined', settings: Record<string, unknown> = {}) {
  const box: { change: RecentPlanChange | null } = { change: { trigger: 'availability_changed' } as RecentPlanChange };
  const { respondToAdvice } = usePlanChangeActions({
    setGoalEngineConfig: () => undefined, setSettings: () => undefined, recentChange: null, setAdviceResponses: () => undefined, refresh: async () => undefined,
    setRecentChange: (v: unknown) => { box.change = typeof v === 'function' ? v(box.change) : v as RecentPlanChange | null; },
  });
  const asked: { input?: HorizonChangeInput; options?: HorizonProposeOptions } = {};
  const answers: Promise<unknown>[] = [];
  show({ settings, trainingGoals: [], goalMilestones: [], plannedSessions: [], templates: [], sessionLogs: [], answeredAdviceIds: new Set(),
    respondToAdvice: (...a: Parameters<typeof respondToAdvice>) => { const p = respondToAdvice(...a); answers.push(p); return p; },
    planHorizonChange: async (input: HorizonChangeInput) => { asked.input = input; return null; } }, async (make: () => Promise<unknown>, options: HorizonProposeOptions) => { await make(); asked.options = options; (answer === 'accepted' ? options.onStored : options.onDeclined)?.(); });
  const { accept } = useAdviceAccept(advice);
  return async () => {
    await accept(true);
    await Promise.all(answers);
    const stored = (await MetaRepo.get<Record<string, { response: string }>>('adviceResponses')) ?? {};
    return { ...asked, change: box.change, stored: Object.fromEntries(Object.entries(stored).map(([id, r]) => [id, r.response])) };
  };
}

describe('the shared question about a race', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('asks for every consent, shows the proposal first and undo knows both answers', async () => {
    const { input, options, change, stored } = await useAnswer(card({ raceBuildUpToo: true }), 'accepted')();
    expect(input).toMatchObject({ settings: { raceLeadIn: lead, raceBuildUp: 'agreed', calmGoalDays: 'agreed' }, leadIn: lead });
    expect(options?.direct).toBe(false);
    expect(stored).toEqual({ 'opbouw:ten:2027-03-28': 'accepted', 'race-build-up': 'accepted', 'goal-days': 'accepted' });
    expect(change).toMatchObject({ adviceId: 'opbouw:ten:2027-03-28', alsoAnswered: ['race-build-up', 'goal-days'] });
  });

  it('takes Liever niet for all of them', async () => {
    expect((await useAnswer(card({ raceBuildUpToo: true }), 'declined')()).stored).toEqual({ 'opbouw:ten:2027-03-28': 'declined', 'race-build-up': 'declined', 'goal-days': 'declined' });
  });

  it('shows the proposal of the preparation first while the calm days around your goals come with it', async () => {
    expect((await useAnswer(card(), 'accepted')()).options?.direct).toBe(false);
  });

  it('stores the preparation at once when it stands alone', async () => {
    const { input, options, stored } = await useAnswer(card(), 'accepted', { calmGoalDays: 'agreed' })();
    expect(input?.settings).toEqual({ raceLeadIn: lead, calmGoalDays: 'agreed' });
    expect(options?.direct).toBe(true);
    expect(stored).toEqual({ 'opbouw:ten:2027-03-28': 'accepted', 'goal-days': 'accepted' });
  });
});
