// I-361 (Warden, 13 december): de pseudo-rij `looselog:` zit in geen lijst van geplande trainingen. De melding in
// Let op noemt de echte log, de echte dag en het echte aantal dagen, niet een verzonnen training ertussen.
import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { weekConcerns } from './weekConcerns';
import { weekNotice } from './weekFixProposal';
import type { CheckInput } from './weekValidator';

const { templates } = buildDefaultProgramData();
const MONDAY = '2026-12-07';
const TODAY = '2026-12-09';
const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0 });
const legLog: SessionLog = { id: 'log_loose', templateId: 'tpl_lower_a', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'macrofactor' };
const input = (sessions: PlannedSession[], logs: SessionLog[]): CheckInput => ({ sessions, logs, templates, today: TODAY, restDay: 1, goalDay: '2027-08-01' });

describe('losse beenkrachtlog in een melding van Week', () => {
  it('noemt de echte log en het echte aantal dagen', () => {
    const concerns = weekConcerns(input([row('loB', 'tpl_lower_b', '2026-12-10')], [legLog]), MONDAY).filter((c) => c.rule === 'LEG-SPACING');
    expect(concerns).toHaveLength(1);
    const c = concerns[0];
    const nameA = templates.find((t) => t.id === 'tpl_lower_a')!.name;
    const text = `${c.headline} ${c.fact}`;
    expect(text).toContain(nameA);
    expect(text).not.toContain('Training en');
    expect(text).not.toContain('drie zware beendagen');
    expect(text).toContain('geen dag');
    expect(c.notes?.loB).toContain('1 dag');
  });

  it('laat het voorstel van Week heel en zonder verzonnen naam', () => {
    const notice = weekNotice(input([row('loB', 'tpl_lower_b', '2026-12-10')], [legLog]), MONDAY, true);
    const c = notice.concerns.find((x) => x.rule === 'LEG-SPACING')!;
    expect(c.headline).not.toContain('Training en');
    for (const fix of Object.values(notice.fixes)) {
      for (const o of fix?.options ?? []) for (const ch of o.proposal.changes) expect(ch.plannedSessionId).toBe('loB');
    }
  });

  // I-400: een losse beenlog van vandaag, Benen B de dag erna. Naar de dag van de log zelf is geen oplossing.
  it('biedt Benen B nooit de dag van de losse log aan', () => {
    const notice = weekNotice(input([row('loB', 'tpl_lower_b', '2026-12-10')], [legLog]), MONDAY, true);
    const dates = Object.values(notice.fixes).flatMap((fix) => [fix?.proposal, ...(fix?.options ?? []).map((o) => o.proposal)].flatMap((p) => p?.changes.map((ch) => ch.toDate) ?? []));
    expect(dates).toContain('2026-12-11');
    expect(dates).not.toContain(TODAY);
  });
});
