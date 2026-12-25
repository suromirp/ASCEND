// Backup schema 8: what is left out or written smaller comes back exactly. Everything here is made up.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ActivityStreamsRepo, SessionLogsRepo, SessionTemplatesRepo, StrengthProgramRecommendationsRepo, ensureDefaultTemplates, getDB, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from './backupExport';
import { backupFileText } from './backupFile';
import { normalizeBackupToCurrentModel, parseBackupText } from './backupNormalize';
import { openBackupText } from './backupOpen';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import type { ImportMode } from './backupTypes';
import { packStreams, serializeStreams, toBase64 } from '../../engine/integrations/streamPack';
import * as streamDeflate from '../../engine/integrations/streamDeflate';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { StrengthProgramRecommendation } from '../../models/strengthProgram';

const day = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;

function run(d: number): SessionLog {
  return {
    id: `run_${d}`, templateId: 'tpl_easy_run', type: 'cardio', completedDate: day(d), completedAt: `${day(d)}T07:15:00.000Z`, variant: 'full',
    durationMinutes: 40, source: 'garmin', externalId: `made_${d}`, cardioData: { durationMinutes: 40, distanceKm: 7 },
  } as SessionLog;
}

function streamsOf(d: number) {
  const time = Array.from({ length: 2400 }, (_, i) => i);
  return packStreams({
    timeSec: time,
    distanceM: time.map((t) => (t % 97 === 0 ? null : Math.round(t * (2.8 + d / 100) * 100) / 100)),
    heartRate: time.map((t) => 130 + ((t * d) % 23)),
    altitudeM: time.map((t) => Math.round(Math.sin(t / 200) * 40 * 5) / 5),
    rrMs: time.map((t) => 400 + ((t * 7) % 90)),
  } as never, {
    logId: `run_${d}`, externalId: `made_${d}`, fetchedAt: `${day(d)}T09:00:00.000Z`, wholeKm: 7, wholeMinutes: 40,
    headwindKmh: [3.2, null, -4], laps: [{ startSec: 0, endSec: 345, kind: 'work', source: { distanceM: 1000 } }], unknownKinds: ['grit'],
  })!;
}

async function seedRuns(days = [1, 2, 3, 4]) {
  for (const d of days) {
    await SessionLogsRepo.put(run(d));
    await ActivityStreamsRepo.put(streamsOf(d));
  }
}

// Every store with the keys of meta, without the copies from before an import. Buffers as text, because two
// different buffers count as equal in a comparison.
async function dump() {
  const db = await getDB();
  const plain = (v: unknown): unknown => (v instanceof ArrayBuffer ? toBase64(v)
    : Array.isArray(v) ? v.map(plain)
      : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v);
  const out: Record<string, unknown> = {};
  for (const name of [...db.objectStoreNames]) {
    if (name === 'backupSnapshots') continue;
    if (name === 'meta') {
      const keys = await db.getAllKeys('meta');
      out.meta = Object.fromEntries(await Promise.all(keys.map(async (k) => [String(k), await db.get('meta', k)])));
    } else out[name] = plain(await db.getAll(name as never));
  }
  return out;
}

const exportText = async () => backupFileText(await buildBackupEnvelope({ streams: true }));

async function importText(text: string, mode: ImportMode = 'full_restore') {
  const backup = await openBackupText(text);
  const sel = defaultActionsForMode(mode);
  const policy = defaultPlanPolicyForMode(mode);
  const preview = await buildImportPreview(backup, sel, policy);
  const snapshot = await createPreImportSnapshot();
  await applyImportPlan(backup, createImportPlan(backup, mode, sel, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
  return { backup, preview };
}

interface RawFile { backupSchemaVersion: number; payload: Record<string, unknown> & { activityStreams: Record<string, unknown>[] } }
const rawFile = (text: string) => JSON.parse(text) as RawFile;

describe('the watch series in a backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('come back byte for byte, also after a second round', async () => {
    await seedRuns();
    const before = await dump();
    const first = await exportText();
    expect(rawFile(first).payload.activityStreams.every((s) => typeof s.deflated === 'string')).toBe(true);
    await wipeAllData();
    const { backup } = await importText(first);
    expect(backup.skippedInvalid).toBe(0);
    const once = await dump();
    expect(once.activityStreams).toEqual(before.activityStreams);
    expect(once.sessionLogs).toEqual(before.sessionLogs);
    const second = await exportText();
    expect(rawFile(second).payload.activityStreams).toEqual(rawFile(first).payload.activityStreams);
    await wipeAllData();
    await importText(second);
    expect((await dump()).activityStreams).toEqual(before.activityStreams);
  });

  it('a damaged run is counted and the rest comes back', async () => {
    await seedRuns();
    const before = (await dump()).activityStreams as { logId: string }[];
    const file = rawFile(await exportText());
    const damaged = file.payload.activityStreams[1];
    const text = damaged.deflated as string;
    damaged.deflated = `${text.slice(0, 200)}${text[200] === 'A' ? 'B' : 'A'}${text.slice(201)}`;
    await wipeAllData();
    const { backup, preview } = await importText(JSON.stringify(file));
    expect(backup.skippedInvalid).toBe(1);
    expect(preview.backupMeta).toMatchObject({ skippedInvalid: 1, skippedStreams: 1 });
    const after = await dump();
    expect(after.activityStreams).toEqual(before.filter((s) => s.logId !== damaged.logId));
    expect(after.sessionLogs).toHaveLength(4);
  });

  it('on a slow phone the runs that are left go along in the older form, and all come back', async () => {
    await seedRuns();
    const before = await dump();
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 10));
    const text = backupFileText(await buildBackupEnvelope({ streams: true, deflateMs: 40 }));
    clock.mockRestore();
    const forms = rawFile(text).payload.activityStreams.map((s) => 'deflated' in s);
    expect(forms).toContain(true);
    expect(forms).toContain(false);
    await wipeAllData();
    const { backup } = await importText(text);
    expect(backup.skippedInvalid).toBe(0);
    expect((await dump()).activityStreams).toEqual(before.activityStreams);
  });

  it('an older file with base64 per series gives the same rows', async () => {
    await seedRuns();
    const before = await dump();
    const file = rawFile(await exportText());
    file.backupSchemaVersion = 7;
    file.payload.activityStreams = (await ActivityStreamsRepo.getAll()).map(serializeStreams) as never;
    await wipeAllData();
    await importText(JSON.stringify(file));
    expect((await dump()).activityStreams).toEqual(before.activityStreams);
  });

  it('a merge keeps the series of the device and adds the others', async () => {
    await seedRuns();
    const before = await dump();
    const text = await exportText();
    await wipeAllData();
    await seedRuns([2]);
    const own = { ...streamsOf(2), fetchedAt: '2026-11-20T09:00:00.000Z' };
    await ActivityStreamsRepo.put(own);
    await importText(text, 'merge');
    const after = (await dump()).activityStreams as { logId: string; fetchedAt: string }[];
    expect(after.find((s) => s.logId === 'run_2')?.fetchedAt).toBe(own.fetchedAt);
    expect(after.filter((s) => s.logId !== 'run_2')).toEqual((before.activityStreams as { logId: string }[]).filter((s) => s.logId !== 'run_2'));
  });

  it('a backup is still made, in the older form, when the code for deflating does not load', async () => {
    await seedRuns();
    const before = await dump();
    vi.spyOn(streamDeflate, 'loadDeflateCodec').mockRejectedValueOnce(new Error('offline'));
    const text = await exportText();
    expect(rawFile(text).payload.activityStreams.every((s) => !('deflated' in s))).toBe(true);
    await wipeAllData();
    await importText(text);
    expect((await dump()).activityStreams).toEqual(before.activityStreams);
  });

  it('an import that cannot open the series stops with a sentence instead of leaving them out', async () => {
    await seedRuns();
    const text = await exportText();
    vi.spyOn(streamDeflate, 'loadDeflateCodec').mockRejectedValueOnce(new Error('offline'));
    await expect(openBackupText(text)).rejects.toThrow('Er is niets gewijzigd');
    expect(() => normalizeBackupToCurrentModel(parseBackupText(text))).toThrow('openBackupText');
  });

  it('a file of a newer app gives the message to update, whatever its series look like', async () => {
    const newer = { backupSchemaVersion: 9, createdAt: `${day(1)}T09:00:00.000Z`, payload: { version: 5, activityStreams: [{ deflated: 'x' }] } };
    await expect(openBackupText(JSON.stringify(newer))).rejects.toThrow('Werk de app bij');
  });
});

describe('the templates in a backup', () => {
  const generated = { id: 'tpl_kb_made_1', name: 'Kracht A', type: 'strength', exercises: [] } as unknown as SessionTemplate;
  const unknown = { id: 'tpl_van_later', name: 'Later', type: 'cardio' } as unknown as SessionTemplate;

  async function seedTemplates() {
    await ensureDefaultTemplates();
    await SessionLogsRepo.put(run(1));
    const upper = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_upper_a')!;
    await SessionTemplatesRepo.put({ ...upper, notes: 'Eigen notitie.' });
    await SessionTemplatesRepo.put(generated);
    await SessionTemplatesRepo.put(unknown);
  }

  beforeEach(async () => {
    await wipeAllData();
  });

  it('only own, changed, generated and unknown ones go along whole, and all come back', async () => {
    await seedTemplates();
    const before = await dump();
    const text = await exportText();
    const { payload } = rawFile(text);
    expect((payload.templates as { id: string }[]).map((t) => t.id)).toEqual(['tpl_kb_made_1', 'tpl_upper_a', 'tpl_van_later']);
    expect(payload.builtInTemplates).toContain('tpl_easy_run');
    await wipeAllData();
    const { backup } = await importText(text);
    expect(backup.skippedInvalid).toBe(0);
    expect((await dump()).sessionTemplates).toEqual(before.sessionTemplates);
    // Without a start in between, and a second round gives the same file part.
    expect(rawFile(await exportText()).payload.templates).toEqual(payload.templates);
  });

  it('the preview on the same device says nothing is removed or changed', async () => {
    await seedTemplates();
    const backup = await openBackupText(await exportText());
    const preview = await buildImportPreview(backup, defaultActionsForMode('full_restore'), 'restore_backup_plan');
    const count = (await SessionTemplatesRepo.getAll()).length;
    expect(preview.diffByCategory.find((d) => d.category === 'program_and_templates')).toMatchObject({ toRemove: 0, toAdd: 0, toReplace: 0, toSkipDuplicate: count });
    expect(preview.backupMeta.recordCounts.program_and_templates).toBe(count);
  });

  it('a merge keeps an own template of the device', async () => {
    await seedTemplates();
    const text = await exportText();
    await wipeAllData();
    await ensureDefaultTemplates();
    const own = { id: 'tpl_eigen', name: 'Eigen', type: 'cardio' } as unknown as SessionTemplate;
    await SessionTemplatesRepo.put(own);
    await importText(text, 'merge');
    const after = await SessionTemplatesRepo.getAll();
    expect(after).toContainEqual(own);
    expect(after).toContainEqual(generated);
    expect(after.find((t) => t.id === 'tpl_upper_a')?.notes).toBe('Eigen notitie.');
  });

  it('a damaged list gives every built-in template and is counted; an id nobody knows is counted too', async () => {
    await seedTemplates();
    const total = (await SessionTemplatesRepo.getAll()).length;
    const file = rawFile(await exportText());
    const read = (builtInTemplates: unknown) => openBackupText(JSON.stringify({ ...file, payload: { ...file.payload, builtInTemplates } }));
    for (const damaged of ['kapot', null, [1, 2]]) {
      const backup = await read(damaged);
      expect(backup.templates).toHaveLength(total);
      expect(backup.skippedInvalid).toBe(1);
    }
    const backup = await read([...(file.payload.builtInTemplates as string[]), 'tpl_bestaat_niet']);
    expect(backup.templates).toHaveLength(total);
    expect(backup.skippedInvalid).toBe(1);
  });

  it('names without the list of templates count as damaged, and the device keeps its own', async () => {
    await seedTemplates();
    const file = rawFile(await exportText());
    const { templates: _gone, ...payload } = file.payload;
    const backup = await openBackupText(JSON.stringify({ ...file, payload }));
    expect(backup.present.program_and_templates).toBe(false);
    expect(backup.skippedInvalid).toBe(1);
  });

  it('a file of schema 7 is read as it stands', async () => {
    const backup = await openBackupText(JSON.stringify({ backupSchemaVersion: 7, createdAt: `${day(1)}T09:00:00.000Z`, payload: { version: 5, templates: [generated], plannedSessions: [], sessionLogs: [], settings: {} } }));
    expect(backup.templates).toEqual([generated]);
    expect(backup.skippedInvalid).toBe(0);
  });

  it('the copy before an import holds every template whole, and undo gives them back', async () => {
    await seedTemplates();
    const before = await dump();
    const snapshot = await createPreImportSnapshot();
    const payload = snapshot.envelope.payload as unknown as { templates: unknown[]; builtInTemplates?: unknown };
    expect(payload.templates).toEqual(before.sessionTemplates);
    expect(payload.builtInTemplates).toBeUndefined();
    await SessionTemplatesRepo.put({ ...generated, name: 'Anders' });
    await restoreSnapshot(snapshot.id);
    expect((await dump()).sessionTemplates).toEqual(before.sessionTemplates);
  });
});

describe('the advice about a strength block that no screen shows', () => {
  const row = (id: string, over: Partial<StrengthProgramRecommendation> = {}): StrengthProgramRecommendation => ({
    id, triggeredBy: ['user_reported_schema_ended'], suggestedSessionsPerWeek: 3, suggestedSplitType: 'upper_lower', rationale: 'Verzonnen.', createdAt: `${day(1)}T09:00:00.000Z`, ...over,
  });
  const accepted = row('ja', { resolvedAt: `${day(2)}T09:00:00.000Z`, resolution: 'accepted' });
  const seed = async () => {
    for (const r of [row('open'), row('weg', { resolvedAt: `${day(2)}T09:00:00.000Z`, resolution: 'dismissed' })]) await StrengthProgramRecommendationsRepo.put(r);
  };

  beforeEach(async () => {
    await wipeAllData();
  });

  it('stays out of the file, and an import leaves the rows of the device alone', async () => {
    await seed();
    const before = await dump();
    const text = await exportText();
    expect(rawFile(text).payload).not.toHaveProperty('strengthProgramRecommendations');
    const { backup } = await importText(text);
    expect(backup.skippedInvalid).toBe(0);
    expect((await dump()).strengthProgramRecommendations).toEqual(before.strengthProgramRecommendations);
  });

  it('what somebody accepted goes along and comes back', async () => {
    await seed();
    await StrengthProgramRecommendationsRepo.put(accepted);
    const text = await exportText();
    await wipeAllData();
    await importText(text);
    expect(await StrengthProgramRecommendationsRepo.getAll()).toEqual([accepted]);
  });

  it('an older file still brings every row, and the copy before an import holds them all', async () => {
    const payload = { version: 5, templates: [], plannedSessions: [], sessionLogs: [], settings: {}, strengthProgramRecommendations: [row('open'), accepted] };
    await importText(JSON.stringify({ backupSchemaVersion: 7, createdAt: `${day(1)}T09:00:00.000Z`, payload }));
    expect((await StrengthProgramRecommendationsRepo.getAll()).map((r) => r.id).sort()).toEqual(['ja', 'open']);
    const snapshot = await createPreImportSnapshot();
    expect((snapshot.envelope.payload as { strengthProgramRecommendations?: unknown[] }).strengthProgramRecommendations).toHaveLength(2);
  });
});
