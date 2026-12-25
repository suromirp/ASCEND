import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { sportOfLog } from './sportOfLog';
import { logKindLabel, logSport } from './sports';
import { lookOfLog, sportKeyOfLog } from '../../components/history/logbook/sportLook';
import { extractEvidenceFromLogs } from '../goals/capability';
import { sportTemplateId } from './sportTemplate';
import { normalizeBackupToCurrentModel } from '../../storage/integrations/backupNormalize';
import { findSimilarLog } from '../integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';

// An older loose training has no countedSport or customSport, only the templateId of the derived template and type
// cardio. It is read as that sport, not as running, and the log itself never changes.
const base = { completedDate: '2026-11-10', completedAt: '2026-11-10T19:00:00Z', variant: 'full', durationMinutes: 60, source: 'manual' } as const;
const oldSwim: SessionLog = { ...base, id: 'old_swim', templateId: sportTemplateId('swimming'), type: 'cardio', cardioData: { distanceKm: 2 } } as SessionLog;
const oldPadel: SessionLog = { ...base, id: 'old_padel', templateId: 'sport_padel', type: 'cardio', rpe: 7 } as SessionLog;
const oldFootball: SessionLog = { ...base, id: 'old_foot', templateId: 'sport_football', type: 'cardio' } as SessionLog;
const oldCustom: SessionLog = { ...base, id: 'old_tennis', templateId: 'sport_custom_tennis', type: 'cardio' } as SessionLog;
const realRun: SessionLog = { ...base, id: 'run', templateId: 'tpl_easy_run', type: 'cardio', cardioData: { distanceKm: 8, durationMinutes: 48 } } as SessionLog;
const newPadel: SessionLog = { ...base, id: 'new_padel', templateId: 'sport_padel', type: 'cardio', countedSport: 'padel' } as SessionLog;
const unknownId: SessionLog = { ...base, id: 'odd', templateId: 'sport_kitesurf', type: 'cardio' } as SessionLog;

describe('sportOfLog (old sport logs)', () => {
  it('derives the sport from the templateId of an old log without its own field', () => {
    expect(sportOfLog(oldSwim)).toEqual({ countedSport: 'swimming' });
    expect(sportOfLog(oldPadel)).toEqual({ countedSport: 'padel' });
    expect(sportOfLog(oldFootball)).toEqual({ countedSport: 'football' });
    expect(sportOfLog(oldCustom)).toEqual({ customSport: 'custom_tennis' });
  });

  it('an old sport log does not count as running', () => {
    for (const l of [oldSwim, oldPadel, oldFootball, oldCustom]) {
      expect(logSport(l)).toBeUndefined();
      expect(sportKeyOfLog(l)).toBe('other');
    }
    expect(logKindLabel(oldSwim)).toBe('Zwemmen');
    expect(logKindLabel(oldCustom)).toBe('Tennis');
    expect(lookOfLog(oldPadel).label).toBe('Padel');
    expect(lookOfLog(oldCustom).label).toBe('Tennis');
    // Swimming 2 km is no evidence of running capacity.
    expect(extractEvidenceFromLogs([oldSwim]).some((e) => e.key.discipline === 'running')).toBe(false);
  });

  it('a real running log stays running', () => {
    expect(sportOfLog(realRun)).toEqual({});
    expect(logSport(realRun)).toBe('running');
    expect(lookOfLog(realRun).label).toBe('Lopen');
  });

  it('a log with countedSport stays as it is', () => {
    expect(sportOfLog(newPadel)).toEqual({ countedSport: 'padel' });
    // The field of the log itself goes before the templateId.
    expect(sportOfLog({ ...newPadel, templateId: 'sport_swimming' })).toEqual({ countedSport: 'padel' });
    expect(sportOfLog({ ...base, id: 'c', templateId: 'sport_padel', type: 'cardio', customSport: 'custom_tennis' } as SessionLog)).toEqual({ customSport: 'custom_tennis' });
  });

  it('an unknown templateId falls back as now', () => {
    expect(sportOfLog(unknownId)).toEqual({});
    expect(logSport(unknownId)).toBe('running');
    expect(sportOfLog({ ...oldPadel, templateId: 'sport_' })).toEqual({});
    expect(sportOfLog({ ...oldPadel, templateId: 'sport_custom_' })).toEqual({});
    expect(sportOfLog({ ...oldPadel, templateId: 'sport_custom_Ten nis' })).toEqual({});
    // A sport ASCEND plans is no counted sport: sport_running gives no false padel or swimming.
    expect(sportOfLog({ ...oldPadel, templateId: 'sport_running' })).toEqual({});
  });

  it('only an old log of type cardio without its own sport', () => {
    expect(sportOfLog({ ...oldPadel, type: 'hiking' })).toEqual({});
    expect(sportOfLog({ ...oldPadel, sport: 'cycling' })).toEqual({});
  });

  it('never rewrites the log', () => {
    const before = JSON.stringify(oldSwim);
    sportOfLog(oldSwim);
    logSport(oldSwim);
    lookOfLog(oldSwim);
    expect(JSON.stringify(oldSwim)).toBe(before);
    expect('countedSport' in oldSwim).toBe(false);
  });

  it('an import of a made-up old back-up reads the sport well, without migration of the shape', () => {
    const legacy = { schemaVersion: 1, exportDate: '2026-11-12T00:00:00.000Z', program: null, templates: [], plannedSessions: [], sessionLogs: [oldSwim, oldCustom, realRun], objectives: [], milestoneProgress: [], settings: {} };
    const logs = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(legacy))).sessionLogs ?? [];
    const byId = new Map(logs.map((l) => [l.id, l]));
    expect('countedSport' in byId.get('old_swim')!).toBe(false);
    expect(byId.get('old_swim')!.templateId).toBe('sport_swimming');
    expect(logSport(byId.get('old_swim')!)).toBeUndefined();
    expect(logKindLabel(byId.get('old_swim')!)).toBe('Zwemmen');
    expect(logKindLabel(byId.get('old_tennis')!)).toBe('Tennis');
    expect(logSport(byId.get('run')!)).toBe('running');
  });

  it('an old sport log links to a watch activity of the same sport, not to a run', () => {
    const act = (extra: Partial<ExternalActivity>): ExternalActivity => ({ externalId: 'a1', source: 'garmin', kind: 'other', start: '2026-11-10T18:00:00Z', durationSec: 3600, treadmill: false, ...extra } as ExternalActivity);
    expect(findSimilarLog(act({ countedSport: 'padel' }), [oldPadel])?.id).toBe('old_padel');
    expect(findSimilarLog(act({ countedSport: 'swimming' }), [oldPadel])).toBeUndefined();
    expect(findSimilarLog(act({ kind: 'run' }), [oldPadel])).toBeUndefined();
    expect(findSimilarLog(act({ kind: 'run' }), [realRun])?.id).toBe('run');
    expect(findSimilarLog(act({ otherType: 'Tennis' }), [oldCustom])?.id).toBe('old_tennis');
  });
});
