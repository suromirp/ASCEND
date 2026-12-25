import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import { activityToDraft } from '../integrations/activityImport/activityDraft';
import { pendingProposals, proposeImport } from '../integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../integrations/activityImport/externalActivity';
import { legFatigueOn } from '../body/legFatigue';
import { cleanSportCounting, resolveSportCounting, sportRole } from './sportRole';
import { countingSportTemplates, sportTemplate, sportTemplateId, withCountingSports } from './sportTemplate';
import { adviceFelt, pendingSports, sportQuestionLine } from './sportAsk';
import { logKindLabel, logSport, sessionKindLabel, templateSport } from './sports';
import { autoTickMatch } from '../core/autoTick';

const { templates } = buildDefaultProgramData();
const D = '2026-11-05';

const activity = (sport: ExternalActivity['countedSport'], start: string, minutes: number, extra: Partial<ExternalActivity> = {}): ExternalActivity => ({
  externalId: `test:${sport}:${start}`, source: 'garmin', start, kind: 'other', durationSec: minutes * 60, treadmill: false, countedSport: sport, ...extra,
});

const counting = { sportHandling: { padel: { role: 'count' }, swimming: { role: 'count' }, football: { role: 'count' } } };

let n = 0;
const sportLog = (sport: NonNullable<SessionLog['countedSport']>, date: string, minutes: number, rpe?: number): SessionLog => ({
  id: `s${n++}`, templateId: sportTemplateId(sport), type: 'cardio', countedSport: sport, completedDate: date, completedAt: `${date}T19:00:00Z`,
  variant: 'custom', durationMinutes: minutes, rpe, source: 'garmin',
});

describe('the role without a choice', () => {
  it('a new sport has no role yet and so does not count', () => {
    expect(sportRole({}, 'padel')).toBeUndefined();
    expect(countingSportTemplates({})).toEqual([]);
  });

  it('with Vragen bij een nieuwe sport off it starts on Telt mee', () => {
    expect(sportRole({ sportCounting: { askNew: false } }, 'padel')).toBe('count');
    // A sport ASCEND plans is not affected.
    expect(sportRole({ sportCounting: { askNew: false } }, 'cycling')).toBe('count');
  });

  it('the setting reads defensively and has the advice as default', () => {
    expect(resolveSportCounting(undefined)).toEqual({ askNew: true, askFelt: true, rest: 'ruim' });
    expect(resolveSportCounting({ askFelt: false, rest: 'korter' })).toEqual({ askNew: true, askFelt: false, rest: 'korter' });
    expect(cleanSportCounting({ askNew: 'ja', rest: 'kort', extra: 1 })).toEqual({ value: undefined, skipped: 3 });
    expect(cleanSportCounting({ askFelt: false })).toEqual({ value: { askFelt: false }, skipped: 0 });
  });
});

describe('the derived template', () => {
  it('is only there for a sport that counts', () => {
    expect(countingSportTemplates({ sportHandling: { padel: { role: 'count' }, swimming: { role: 'off' } } }).map((t) => t.id)).toEqual(['sport_padel']);
    expect(withCountingSports(templates, counting).length).toBe(templates.length + 3);
  });

  it('is not running, and is named after the sport', () => {
    const t = sportTemplate('swimming');
    expect(templateSport(t)).toBeUndefined();
    expect(sessionKindLabel(t)).toBe('Zwemmen');
    const l = sportLog('padel', D, 60);
    expect(logSport(l)).toBeUndefined();
    expect(logKindLabel(l)).toBe('Padel');
  });
});

describe('the question on Vandaag', () => {
  it('a sport without a role asks how it counts, the newest activity first', () => {
    const acts = [activity('swimming', '2026-11-01T07:00:00', 45), activity('swimming', '2026-11-04T07:00:00', 40), activity('padel', '2026-11-03T20:00:00', 90)];
    const qs = pendingSports(acts, {}, D);
    expect(qs.map((q) => [q.sport, q.activity.start.slice(0, 10), q.count])).toEqual([['swimming', '2026-11-04', 2], ['padel', '2026-11-03', 1]]);
    expect(sportQuestionLine(qs[0])).toBe('Je deed zwemmen. Hoe telt dit?');
  });

  it('after a choice the question is gone, with Negeren too', () => {
    const acts = [activity('padel', '2026-11-03T20:00:00', 90)];
    expect(pendingSports(acts, { sportHandling: { padel: { role: 'off' } } }, D)).toEqual([]);
    expect(pendingSports(acts, { sportCounting: { askNew: false } }, D)).toEqual([]);
  });

  it('the sheet preselects the usual heaviness', () => {
    expect(adviceFelt('football')).toBe('zwaar');
    expect(adviceFelt('padel')).toBe('pittig');
  });
});

describe('importeren', () => {
  const padel = activity('padel', '2026-11-03T20:00:00', 90, { avgHeartRate: 142 });

  it('without a role no proposal: nothing changes', () => {
    expect(proposeImport(padel, [], templates, [])).toBeUndefined();
    expect(pendingProposals([padel], [], [], templates, [])).toEqual([]);
  });

  it('with Telt mee a proposal under the template of the sport', () => {
    const all = withCountingSports(templates, counting);
    const p = proposeImport(padel, [], all, []);
    expect(p?.template?.id).toBe('sport_padel');
    const draft = activityToDraft(padel, p!.template!);
    expect(draft).toMatchObject({ templateId: 'sport_padel', type: 'cardio', countedSport: 'padel', durationMinutes: 90, completedDate: '2026-11-03', externalId: padel.externalId });
    expect(draft.sport).toBeUndefined();
    expect(draft.cardioData?.avgHeartRate).toBe(142);
  });

  it('a saved activity is not proposed a second time', () => {
    const all = withCountingSports(templates, counting);
    const stored = { ...activityToDraft(padel, sportTemplate('padel')), id: 'x' } as SessionLog;
    expect(proposeImport(padel, [], all, [stored])).toBeUndefined();
  });

  it('a padel match never ticks off a run by itself', () => {
    const all = withCountingSports(templates, counting);
    const run = { id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-11-03', weekStartDate: '2026-11-02', status: 'planned' as const, order: 0 };
    expect(autoTickMatch(padel, [run], all, [], D)).toBeUndefined();
  });
});

describe('counting for your legs', () => {
  const all = withCountingSports(templates, counting);
  const at = (logs: SessionLog[], tpls = all) => legFatigueOn(addDay(D), { logs, plannedSessions: [], templates: tpls, today: D }).index;

  it('a padel match raises the leg index, an hour of swimming hardly', () => {
    const padel = at([sportLog('padel', D, 90, 5)]);
    const swim = at([sportLog('swimming', D, 60, 5)]);
    expect(padel).toBeGreaterThan(8);
    expect(swim).toBeLessThan(3);
    expect(padel).toBeGreaterThan(swim * 4);
  });

  it('a football match counts heavier than padel', () => {
    expect(at([sportLog('football', D, 90, 7)])).toBeGreaterThan(at([sportLog('padel', D, 90, 7)]));
  });

  it('a logged sport with role Negeren does not count', () => {
    const off = withCountingSports(templates, { sportHandling: { padel: { role: 'off' } } });
    expect(at([sportLog('padel', D, 90, 7)], off)).toBe(0);
  });
});

function addDay(d: string): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}

describe('an ordinary walk is called Wandelen, not Herstel', () => {
  it('in the template and the logbook', () => {
    const { templates } = buildDefaultProgramData();
    const walk = templates.find((t) => t.id === 'tpl_walk')!;
    const rest = templates.find((t) => t.id === 'tpl_herstel')!;
    expect(walk.type).toBe('recovery');
    expect(sessionKindLabel(walk)).toBe('Wandelen');
    expect(sessionKindLabel(rest)).toBe('Herstel');
    expect(logKindLabel({ type: 'recovery', templateId: 'tpl_walk' })).toBe('Wandelen');
    expect(logKindLabel({ type: 'recovery', templateId: 'tpl_herstel' })).toBe('Herstel');
  });
});

describe('walking and jogging is called that, not Hardlopen', () => {
  it('on the card of Vandaag, in the sheet and in the logbook', () => {
    const { templates } = buildDefaultProgramData();
    for (const id of ['tpl_walk_jog', 'tpl_walk_jog_long']) {
      const t = templates.find((x) => x.id === id)!;
      expect(sessionKindLabel(t)).toBe('Wandelen en joggen');
      expect(logKindLabel({ type: 'cardio', templateId: id })).toBe('Wandelen en joggen');
    }
    // A normal run stays Hardlopen.
    expect(sessionKindLabel(templates.find((x) => x.id === 'tpl_easy_run')!)).toBe('Hardlopen');
    expect(logKindLabel({ type: 'cardio', templateId: 'tpl_easy_run' })).toBe('Hardlopen');
  });
});
