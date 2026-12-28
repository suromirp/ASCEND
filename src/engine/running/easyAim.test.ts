import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';
import { briefingText as text } from '../../text/briefing';
import { resolveWatchModel } from '../integrations/watchFields';
import { zoneGuide } from '../body/zoneGuide';
import { briefing } from '../today/briefing/briefing';
import { beltSpeed } from '../today/briefing/briefingFigures';
import type { BriefingInput } from '../today/briefing/briefingModel';
import { aerobicTrend } from './aerobicTrend';
import { aroundPace, easyAim, measuredEasy } from './easyAim';
import { racePaces } from './racePaces';

// Made-up runs and heart rates.
const { templates, program } = buildDefaultProgramData();
const hr = { lthr: 168 };
const TODAY = '2026-10-19';
const paces = racePaces([{ date: '2026-09-02', km: 5, minutes: 28 }])!;
const run = (date: string, secPerKm: number): SessionLog => ({
  id: date, templateId: 'tpl_easy_run', type: 'cardio', completedDate: date, completedAt: `${date}T17:00:00Z`, variant: 'full', durationMinutes: (secPerKm * 6) / 60, source: 'manual', sport: 'running', groundAnswer: 'road',
  cardioData: { durationMinutes: (secPerKm * 6) / 60, distanceKm: 6, avgHeartRate: 143, elevationGainM: 0, source: 'manual' },
} as SessionLog);
const DAYS = ['2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06', '2026-10-13'];
const measure = (logs: SessionLog[], zones?: typeof hr) => measuredEasy(aerobicTrend(logs, templates, program, zones, TODAY), zones);
const six = DAYS.map((d) => run(d, 466));

describe('measuredEasy', () => {
  it('six runs on the road over four weeks give a pace, rounded to five seconds', () => {
    expect(measure(six, hr)).toEqual({ paceSec: 465, runs: 6 });
    expect(aroundPace({ paceSec: 465, runs: 6 })).toBe('rond 7:45');
  });
  it('gives none with five runs, with six in two weeks, or without your own zones', () => {
    expect(measure(six.slice(1), hr)).toBeUndefined();
    expect(measure(DAYS.map((_, i) => run(`2026-10-${10 + i}`, 466)), hr)).toBeUndefined();
    expect(measure(six)).toBeUndefined();
  });
  it('gives none when the runs differ too much', () => {
    expect(measuredEasy({ recentSec: 465, statement: { kind: 'uitspraak', verdict: 'te-veel-verschil', runs: 6 } as never }, hr)).toBeUndefined();
  });
});

describe('easyAim', () => {
  it('heart rate leads as long as the pace is an estimate', () => {
    const aim = easyAim(paces.easy, undefined, hr);
    expect(aim?.lead).toBe('136 tot 150');
    expect(aim?.line).toContain('geschat uit een tijd die je eerder liep');
  });
  it('without your own zones the pace stays large and says that it is an estimate', () => {
    expect(easyAim(paces.easy, undefined, undefined)).toEqual({ line: text.aim.fromTest });
  });
  it('says nothing without a test and without enough runs', () => {
    expect(easyAim(undefined, undefined, hr)).toBeUndefined();
  });
});

describe('the Briefing', () => {
  const at = (id: string, over: Partial<BriefingInput> = {}) => briefing({ template: templates.find((t) => t.id === id)!, date: TODAY, now: new Date(`${TODAY}T08:00:00`), program, logs: [], routeOn: false, paces, heartRate: hr, watch: { showStatus: true, fieldsShown: false, model: resolveWatchModel(undefined), store: undefined, hasZonesNote: false, brand: 'garmin' }, ...over } as unknown as BriefingInput)!.heart;
  const paceOf = (h: ReturnType<typeof at>) => h.facts.find((f) => f.label === 'per km')?.value;

  it('puts the measured pace in place of the one from the test, on the card and in the sheet with all zones', () => {
    const h = at('tpl_easy_run', { measured: { paceSec: 465, runs: 6 } });
    expect(paceOf(h)).toBe('rond 7:45');
    expect(h.aim).toEqual({ line: text.aim.measured(6) });
    expect(h.paceNote).toContain(text.aim.source(6));
    expect(h.zones?.rows[1].pace).toBe('rond 7:45 /km');
    expect(h.zones?.source).toContain(text.aim.source(6));
  });
  it('keeps the range beside a leading heart rate, so a treadmill still has its speed', () => {
    const h = at('tpl_easy_run');
    expect(h.aim?.lead).toBe('136 tot 150');
    expect(paceOf(h)).toMatch(/^\d+:\d\d tot \d+:\d\d$/);
  });
  it('leaves intervals and tempo on the pace of the test', () => {
    for (const id of ['tpl_tempo_run', 'tpl_intervals']) {
      const h = at(id, { measured: { paceSec: 465, runs: 6 } });
      expect(h.aim).toBeUndefined();
      expect(paceOf(h)).toBe(paceOf(at(id)));
    }
  });
  it('leaves a recovery run alone: that pace is too fast for zone 1', () => {
    const h = at('tpl_recovery_run', { measured: { paceSec: 465, runs: 6 } });
    expect(h.zone).toBe(1);
    expect(h.aim).toBeUndefined();
    expect(paceOf(h)).toBe(paceOf(at('tpl_recovery_run')));
    expect(h.paceNote).toBe(at('tpl_recovery_run').paceNote);
  });
  it('leaves a done training alone, the line about the pace as well', () => {
    const log = { ...run(TODAY, 466), plannedSessionId: 'p1' } as SessionLog;
    const session = { id: 'p1', templateId: 'tpl_easy_run', scheduledDate: TODAY, weekStartDate: TODAY, status: 'planned', order: 0 } as BriefingInput['session'];
    const measured = { paceSec: 465, runs: 6 };
    const texts = (h: ReturnType<typeof at>) => JSON.stringify([h.facts, h.paceNote, h.zones, h.aim]);
    expect(texts(at('tpl_easy_run', { session, logs: [log], measured }))).toBe(texts(at('tpl_easy_run', { session, logs: [log] })));
  });
  it('a treadmill gets one speed from the measured pace', () => {
    expect(beltSpeed(aroundPace({ paceSec: 465, runs: 6 }))).toEqual([7.7, 7.7]);
  });
  it('works without a test too', () => {
    const h = at('tpl_easy_run', { paces: undefined, measured: { paceSec: 465, runs: 6 } });
    expect(paceOf(h)).toBe('rond 7:45');
    expect(h.aim).toEqual({ line: text.aim.measured(6) });
    expect(h.zones?.source.join(' ')).not.toContain('na een testloop');
  });
  it('walking gets no pace', () => {
    expect(zoneGuide(2, hr, paces, false, { paceSec: 465, runs: 6 }).rows.every((r) => !r.pace)).toBe(true);
  });
});
