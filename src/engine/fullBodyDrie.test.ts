// I-362 (testrapport schermen na een nieuw blok, 10 december): Full body C kwam nooit in de planning. De wizard koos
// maandag, woensdag en vrijdag voor drie zware Full body-dagen zonder te weten dat maandag de hersteldag is en dat de
// planner zonder dagbudget niets bij een andere training zet. Daarna was er voor de derde zware beendag geen dag meer
// die 48 uur van de andere lag, en bleef C stil weg.
//
// Nagemaakte week zoals de kit-stand `kracht`: ma herstel, di Bovenlichaam A, wo Benen A, do rustige duurloop,
// zo lange duurloop.
import { describe, it, expect } from 'vitest';
import { draftPreview, draftStrategy, draftTemplates, type KrachtblokDraft } from './krachtblokDraft';
import { busyDaysOfWeek, runDaysOfWeek, wizardContext } from './krachtblokWizard';
import { computeStrengthPlacementPlan } from './strengthScheduling';
import { applyPlanChangeItems } from './proposalEngine';
import { findHeavyConflicts } from './scheduler';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { placeDays, weekFromRules } from './weekFromRules';
import type { PlannedSession } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';

const TODAY = '2026-12-09';
const { templates } = buildDefaultProgramData();
const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: [], temporaryExceptions: [] };

const row = (id: string, templateId: string, date: string, monday: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: monday, status: 'planned', order: 0 });
const kitWeek = (monday: string, days: string[]): PlannedSession[] => [
  row(`${monday}-her`, 'tpl_herstel', days[0], monday),
  row(`${monday}-upA`, 'tpl_upper_a', days[1], monday),
  row(`${monday}-loA`, 'tpl_lower_a', days[2], monday),
  row(`${monday}-easy`, 'tpl_easy_run', days[3], monday),
  row(`${monday}-long`, 'tpl_long_run', days[6], monday),
];
const thisWeek = kitWeek('2026-12-07', ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
const laterWeek = kitWeek('2026-12-21', ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);

const DRAFT: KrachtblokDraft = { aim: 'hypertrofie', days: 3, layout: 'full_body', minutes: 60, weeks: 8, levels: {} };

function block(withBusy: boolean) {
  const ctx = wizardContext({
    model: undefined,
    runs: runDaysOfWeek({ planned: thisWeek, templates, today: TODAY }),
    ...(withBusy ? { busyDays: busyDaysOfWeek({ planned: [...thisWeek, ...laterWeek], templates, today: TODAY, dailyTimeBudget: availability.dailyTimeBudget }) } : {}),
    today: TODAY,
  });
  const preview = draftPreview(DRAFT, ctx);
  const made = draftTemplates({ draft: DRAFT, week: preview.week, blockId: 'blok', existingIds: [] });
  const strategy = draftStrategy({ draft: DRAFT, current: undefined, over: false, templateIds: made.map((t) => t.id), today: TODAY, id: 'blok', now: `${TODAY}T09:00:00.000Z` });
  const all = [...templates, ...made];
  const proposal = computeStrengthPlacementPlan(strategy, [...thisWeek, ...laterWeek], all, availability, TODAY, [], null, undefined);
  const { sessions } = applyPlanChangeItems(proposal.changes, [...thisWeek, ...laterWeek]);
  const week = sessions.filter((s) => s.weekStartDate === '2026-12-21' && s.status !== 'skipped');
  return { preview, made, strategy, week, byId: new Map(all.map((t) => [t.id, t])) };
}

describe('Full body C komt in de planning (I-362)', () => {
  it('de wizard kent de dagen waar al een training staat', () => {
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY })).toEqual([0, 3, 6]);
    // Met een dagbudget mag de planner er wel iets bij zetten, dus dan is die dag niet bezet.
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY, dailyTimeBudget: { thu: { preferredMinutes: 90, softFlexMinutes: 15 } } })).toEqual([0, 6]);
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY, dailyTimeBudget: { thu: { preferredMinutes: 90, softFlexMinutes: 15 } }, sameDayPairingPreference: 'never' })).toEqual([0, 3, 6]);
  });

  // I-379: het blok begint in week +2; die week kan er anders uitzien dan de week van vandaag.
  it('de bezette dagen komen uit de eerste voorspelde week, de week van vandaag alleen als die nog leeg is', () => {
    const other = [row('x1', 'tpl_easy_run', '2026-12-22', '2026-12-21'), row('x2', 'tpl_long_run', '2026-12-26', '2026-12-21')];
    expect(busyDaysOfWeek({ planned: [...thisWeek, ...other], templates, today: TODAY })).toEqual([1, 5]);
    expect(busyDaysOfWeek({ planned: thisWeek, templates, today: TODAY })).toEqual([0, 3, 6]);
  });

  it('alle drie trainingen van het blok staan in de week, op een vrije dag en 48 uur uit elkaar', () => {
    const { strategy, week, byId } = block(true);
    expect(strategy.sessionsPerWeek).toBe(3);
    for (const id of strategy.sessionTemplateIds) expect(week.filter((s) => s.templateId === id), id).toHaveLength(1);
    const strength = week.filter((s) => strategy.sessionTemplateIds.includes(s.templateId));
    for (const s of strength) {
      expect(week.filter((o) => o.scheduledDate === s.scheduledDate), s.scheduledDate).toHaveLength(1);
      expect(findHeavyConflicts(s.id, byId.get(s.templateId)!, s.scheduledDate, week, byId, [])).toEqual([]);
    }
    // De lange en de rustige duurloop blijven staan.
    expect(week.some((s) => s.templateId === 'tpl_long_run')).toBe(true);
    expect(week.some((s) => s.templateId === 'tpl_easy_run')).toBe(true);
  });

  it('past er geen derde zware beendag, dan wordt er één licht en zegt het voorbeeld dat', () => {
    const { preview } = block(true);
    expect(preview.week.days.filter((d) => d.kind === 'heel_zwaar')).toHaveLength(2);
    expect(preview.week.days.filter((d) => d.kind === 'heel_licht')).toHaveLength(1);
    expect(preview.week.notes).toContain('Geen plek voor nog een zware beendag in deze week: die dag wordt licht.');
    expect(preview.week.days.some((d) => [0, 3, 6].includes(d.weekday))).toBe(false);
  });

  // Warden: met hooguit twee vrije dagen kiest de wizard nooit stil een dag die de planner weigert.
  it('hooguit twee vrije dagen: het voorbeeld zegt eerlijk dat een krachtdag niet in de planning komt', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', busyDays: [0, 1, 2, 3, 6] });
    const onBusy = w.days.filter((d) => [0, 1, 2, 3, 6].includes(d.weekday)).length;
    expect(onBusy).toBeGreaterThan(0);
    expect(w.notes.some((n) => n.startsWith('Te weinig vrije dagen naast je andere trainingen:'))).toBe(true);
    // Met genoeg vrije dagen geen notitie.
    expect(weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', busyDays: [0, 6] }).notes.some((n) => n.startsWith('Te weinig'))).toBe(false);
  });

  it('nooit twee zware beendagen op dagen achter elkaar', () => {
    // Alleen dinsdag, woensdag en vrijdag vrij: drie zware dagen passen niet zonder twee achter elkaar.
    expect(placeDays(['heel_zwaar', 'heel_zwaar', 'heel_zwaar'], [], undefined, [0, 3, 5, 6])).toBeUndefined();
    expect(placeDays(['heel_zwaar', 'heel_zwaar', 'heel_licht'], [], undefined, [0, 3, 5, 6])).toBeDefined();
  });
});
