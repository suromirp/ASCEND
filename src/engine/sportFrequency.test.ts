import { describe, it, expect } from 'vitest';
import { computeSportFrequencyPlan, lightestTemplateOf } from './sportFrequency';
import type { PlannedSession, SessionTemplate, SessionLog } from '../models/training';

const asOf = '2026-10-12'; // Monday
const week = '2026-10-12';
const stress = (lowerBodyLoad: 'none' | 'light' | 'moderate' | 'heavy') => ({ lowerBodyLoad, impact: 'none', eccentricLoad: 'none', intensity: 'low' }) as const;
const templates: SessionTemplate[] = [
  { id: 'easy', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: stress('light') },
  { id: 'hill', name: 'Heuvelintervallen', type: 'cardio', durationVariants: { full: 35 }, baseStressProfile: stress('heavy') },
  { id: 'bike', name: 'Fietstocht', type: 'cardio', sport: 'cycling', durationVariants: { full: 90 }, baseStressProfile: stress('moderate') },
  { id: 'upper', name: 'Upper A', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: stress('none') },
];
const ps = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: week, status: 'planned', order: 0 });
const base = { templates, sessionLogs: [] as SessionLog[], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic' as const, asOf };

describe('computeSportFrequencyPlan', () => {
  it('adds the sport’s lightest session on free days until the week has the number', () => {
    const planned = [ps('u', 'upper', '2026-10-13')];
    const { proposal, shortWeeks } = computeSportFrequencyPlan({ ...base, sport: 'cycling', perWeek: 2, plannedSessions: planned });
    const adds = proposal.changes.filter((c) => c.action === 'add');
    expect(adds).toHaveLength(2);
    expect(adds.every((c) => c.newSessionDraft?.templateId === 'bike')).toBe(true);
    expect(new Set(adds.map((c) => c.newSessionDraft?.scheduledDate)).size).toBe(2);
    expect(adds.some((c) => c.newSessionDraft?.scheduledDate === '2026-10-13')).toBe(false); // that day already had a session
    expect(shortWeeks).toBe(0);
  });

  it('removes the lightest first and never a logged session', () => {
    const planned = [ps('e', 'easy', '2026-10-13'), ps('h', 'hill', '2026-10-17'), ps('e2', 'easy', '2026-10-15')];
    const logs: SessionLog[] = [{ id: 'l', plannedSessionId: 'e', templateId: 'easy', type: 'cardio', completedDate: '2026-10-13', completedAt: '2026-10-13T08:00:00Z', variant: 'full', durationMinutes: 30, source: 'manual' }];
    const { proposal } = computeSportFrequencyPlan({ ...base, sport: 'running', perWeek: 2, plannedSessions: planned, sessionLogs: logs });
    expect(proposal.changes).toEqual([expect.objectContaining({ plannedSessionId: 'e2', action: 'remove' })]);
  });

  it('says plainly when it doesn’t fit instead of forcing a second session on a full day', () => {
    const full = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'].map((d, i) => ps(`u${i}`, 'upper', d));
    const { proposal, shortWeeks } = computeSportFrequencyPlan({ ...base, sport: 'cycling', perWeek: 1, plannedSessions: full });
    expect(proposal.changes).toEqual([]);
    expect(shortWeeks).toBe(1);
    expect(proposal.consequences).toContain('Past eigenlijk niet');
  });

  it('picks the lightest template of a sport to add', () => {
    expect(lightestTemplateOf('running', templates)?.id).toBe('easy');
  });

  // I-445: dezelfde voorkeur als het ontdubbelen. Nagemaakte week, maandag 12 oktober; rustdag vrijdag (restDay 5).
  describe('de rustdag is de uitweg (I-445)', () => {
    const climb: SessionTemplate = { id: 'climb', name: 'Klimtocht', type: 'cardio', sport: 'cycling', durationVariants: { full: 60 }, baseStressProfile: stress('heavy') };
    const legs: SessionTemplate = { id: 'legs', name: 'Benen', type: 'strength', durationVariants: { full: 60 }, baseStressProfile: stress('heavy') };
    const own = { ...base, templates: [...templates.filter((x) => x.id !== 'bike'), climb, legs], sameDayPairingPreference: 'never' as const };
    const addDate = (planned: PlannedSession[], restDay?: number) =>
      computeSportFrequencyPlan({ ...own, sport: 'cycling', perWeek: 1, plannedSessions: planned, restDay }).proposal.changes.find((c) => c.action === 'add')?.newSessionDraft?.scheduledDate;

    it('een schone vrije dag gaat voor de rustdag', () => {
      // Vrij: maandag en vrijdag. Zonder voorkeur kiest de zoekactie op score; met de rustdag altijd maandag.
      const planned = [ps('t', 'upper', '2026-10-13'), ps('w', 'upper', '2026-10-14'), ps('th', 'upper', '2026-10-15'), ps('sa', 'upper', '2026-10-17'), ps('su', 'upper', '2026-10-18')];
      expect(addDate(planned, 5)).toBe('2026-10-12');
    });

    it('vrije dag met regelbreuk, rustdag schoon: de rustdag', () => {
      // Vrij: donderdag (de dag na Benen op woensdag, zware benen twee dagen achter elkaar) en vrijdag, de rustdag.
      const planned = [ps('m', 'upper', '2026-10-12'), ps('t', 'upper', '2026-10-13'), ps('w', 'legs', '2026-10-14'), ps('sa', 'upper', '2026-10-17'), ps('su', 'upper', '2026-10-18')];
      expect(addDate(planned, 5)).toBe('2026-10-16');
    });

    it('alleen een dag met regelbreuk vrij: die dag, met de waarschuwing in het voorstel', () => {
      // Vandaag is dinsdag: maandag is voorbij en vrij, dus de week houdt een rustdag.
      const planned = [ps('t', 'upper', '2026-10-13'), ps('w', 'legs', '2026-10-14'), ps('f', 'upper', '2026-10-16'), ps('sa', 'upper', '2026-10-17'), ps('su', 'upper', '2026-10-18')];
      const r = computeSportFrequencyPlan({ ...own, asOf: '2026-10-13', sport: 'cycling', perWeek: 1, plannedSessions: planned, restDay: 5 });
      expect(r.proposal.changes.find((c) => c.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-10-15');
      expect(r.clashWeeks).toBe(1);
      expect(r.proposal.consequences).toContain('dicht op andere zware beenbelasting');
    });

    it('alleen de rustdag vrij: niet erbij, de week houdt zijn rustdag, en het voorstel zegt dat', () => {
      const planned = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-17', '2026-10-18'].map((d, i) => ps(`u${i}`, 'upper', d));
      const r = computeSportFrequencyPlan({ ...own, sport: 'cycling', perWeek: 1, plannedSessions: planned, restDay: 5 });
      expect(r.proposal.changes).toEqual([]);
      expect(r.restKeptWeeks).toBe(1);
      expect(r.shortWeeks).toBe(0);
      expect(r.proposal.consequences).toContain('een keer fietsen minder: anders blijft er geen rustdag over');
      expect(r.proposal.consequences).not.toContain('heeft al');
    });

    it('twee keer erbij met donderdag en de rustdag vrij: één erbij, de rustdag blijft (Lookout bij I-445)', () => {
      const planned = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-17', '2026-10-18'].map((d, i) => ps(`u${i}`, 'upper', d));
      const r = computeSportFrequencyPlan({ ...own, sport: 'cycling', perWeek: 2, plannedSessions: planned, restDay: 5 });
      const adds = r.proposal.changes.filter((c) => c.action === 'add').map((c) => c.newSessionDraft?.scheduledDate);
      expect(adds).toEqual(['2026-10-15']);
      expect(r.restKeptWeeks).toBe(1);
    });

    it('een opgegeven rustrij (skipped) houdt zijn dag de rustdag', () => {
      const rest: SessionTemplate = { id: 'rest', name: 'Herstelwandeling', type: 'recovery', durationVariants: { full: 45 }, baseStressProfile: stress('none') };
      const planned = [ps('t', 'upper', '2026-10-13'), ps('w', 'upper', '2026-10-14'), ps('th', 'upper', '2026-10-15'), ps('sa', 'upper', '2026-10-17'), ps('su', 'upper', '2026-10-18'),
        { ...ps('r', 'rest', '2026-10-12'), status: 'skipped' as const }];
      const changes = computeSportFrequencyPlan({ ...own, templates: [...own.templates, rest], sport: 'cycling', perWeek: 1, plannedSessions: planned }).proposal.changes;
      expect(changes.find((c) => c.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-10-16');
    });
  });
});

