import { counterMark } from '../../engine/route/elevation';
import { isUsableRunDetail } from '../../engine/running/detail/buildRunDetail';
import { deserializeStreams } from '../../engine/integrations/streamPack';
import { readZone2Pieces } from '../../engine/running/zone2Pieces';
import { readHrTime } from '../../engine/history/hrTime';
import { isGroundAnswer, readRunGround } from '../../engine/running/runGround';
import { readHeightCheck } from '../../engine/route/heightCalibration';
import type { ActivityStreams } from '../../models/activityStreams';
import type { ActivityDetail, DetailConditions, DetailSlice, RunDynamics, TerrainStretch } from '../../models/activityDetail';
import { isHeartSensor } from '../../engine/history/activityDetail';
import type { SessionLog } from '../../models/training';
import type { MetricSource, SessionTrim, SourceField, SourceNumbers, SourceSync, SourceUpdate, TrimField } from '../../models/sessionMeasures';
import { isObj, fin, optFin } from './migrationsShared';

// Reads `SessionLog.detail`, the compact profile of a run or hike. It is derived from the series of the watch and can
// be fetched again, so a damaged profile is dropped as a whole and the log keeps the rest. It is never half repaired,
// because a comparison on invented numbers is worse than none. Fields the reader does not know are not kept.
const DYNAMICS_KEYS: (keyof RunDynamics)[] = [
  'stanceTimeMs', 'stanceTimePercent', 'stanceBalanceLeftPct', 'verticalOscillationMm', 'verticalRatioPct', 'stepLengthM',
  'verticalSpeedMs', 'legSpringStiffness', 'impactLoadingRate',
];

function readDynamics(raw: unknown): RunDynamics | undefined | null {
  if (raw === undefined) return undefined;
  if (!isObj(raw)) return null;
  const out: RunDynamics = {};
  for (const key of DYNAMICS_KEYS) {
    if (raw[key] === undefined) continue;
    if (!fin(raw[key])) return null;
    out[key] = raw[key] as number;
  }
  return out;
}

function readSlice(raw: unknown): DetailSlice | undefined {
  if (!isObj(raw) || !fin(raw.sec) || !fin(raw.distanceM) || !fin(raw.gainM) || !fin(raw.lossM) || !optFin(raw.heartRate) || !optFin(raw.cadence)) return undefined;
  const dynamics = readDynamics(raw.dynamics);
  if (dynamics === null) return undefined;
  return {
    sec: raw.sec, distanceM: raw.distanceM, gainM: raw.gainM, lossM: raw.lossM,
    ...(raw.heartRate !== undefined ? { heartRate: raw.heartRate as number } : {}),
    ...(raw.cadence !== undefined ? { cadence: raw.cadence as number } : {}),
    ...(dynamics && Object.keys(dynamics).length > 0 ? { dynamics } : {}),
  };
}

function readStretch(raw: unknown): TerrainStretch | undefined {
  if (!isObj(raw) || (raw.kind !== 'climb' && raw.kind !== 'descent')) return undefined;
  if (!fin(raw.startSec) || !fin(raw.sec) || !fin(raw.distanceM) || !fin(raw.metres) || !fin(raw.gradientPct) || !optFin(raw.heartRate) || !optFin(raw.cadence)) return undefined;
  let thirds: TerrainStretch['thirds'];
  if (raw.thirds !== undefined) {
    if (!Array.isArray(raw.thirds) || raw.thirds.length !== 3) return undefined;
    thirds = [];
    for (const t of raw.thirds) {
      if (!isObj(t) || !fin(t.metresPerHour) || !optFin(t.heartRate) || !optFin(t.cadence)) return undefined;
      thirds.push({
        metresPerHour: t.metresPerHour,
        ...(t.heartRate !== undefined ? { heartRate: t.heartRate as number } : {}),
        ...(t.cadence !== undefined ? { cadence: t.cadence as number } : {}),
      });
    }
  }
  return {
    kind: raw.kind, startSec: raw.startSec, sec: raw.sec, distanceM: raw.distanceM, metres: raw.metres, gradientPct: raw.gradientPct,
    ...(raw.heartRate !== undefined ? { heartRate: raw.heartRate as number } : {}),
    ...(raw.cadence !== undefined ? { cadence: raw.cadence as number } : {}),
    ...(thirds ? { thirds } : {}),
  };
}

function readConditions(raw: unknown): DetailConditions | undefined {
  if (!isObj(raw) || (raw.source !== 'lookup' && raw.source !== 'manual' && raw.source !== 'import')) return undefined;
  const out: DetailConditions = { source: raw.source };
  for (const key of ['tempC', 'feelsC', 'windKmh', 'gustKmh', 'humidityPct', 'rainMm'] as const) {
    if (raw[key] === undefined) continue;
    if (!fin(raw[key])) return undefined;
    out[key] = raw[key] as number;
  }
  return out;
}

export function migrateActivityDetail(raw: unknown): ActivityDetail | undefined {
  if (!isObj(raw) || raw.version !== 1 || typeof raw.source !== 'string') return undefined;
  if (!Array.isArray(raw.slices) || !Array.isArray(raw.stretches) || !fin(raw.sliceCount) || raw.sliceCount !== raw.slices.length || raw.slices.length === 0 || raw.slices.length > 200) return undefined;
  if (!fin(raw.movingSec) || !isObj(raw.quality) || !fin(raw.quality.heartRateCoveragePct) || !optFin(raw.quality.gainAgreementPct)) return undefined;
  const slices = raw.slices.map(readSlice);
  if (slices.some((s) => !s)) return undefined;
  const stretches = raw.stretches.map(readStretch);
  if (stretches.some((s) => !s)) return undefined;
  const conditions = raw.conditions === undefined ? undefined : readConditions(raw.conditions);
  return {
    version: 1,
    // The version of the elevation counter. A whole number from 2 stays, also one this app does not know yet: a newer
    // count is not the old one. Anything else is a log of the old count.
    ...(counterMark(raw.counter) !== undefined ? { counter: counterMark(raw.counter) } : {}),
    source: raw.source as MetricSource,
    sliceCount: raw.sliceCount,
    slices: slices as DetailSlice[],
    stretches: stretches as TerrainStretch[],
    ...(conditions ? { conditions } : {}),
    movingSec: raw.movingSec,
    quality: {
      heartRateCoveragePct: raw.quality.heartRateCoveragePct,
      ...(raw.quality.gainAgreementPct !== undefined ? { gainAgreementPct: raw.quality.gainAgreementPct as number } : {}),
      ...(raw.quality.chestStrapSeen === true ? { chestStrapSeen: true as const } : {}),
      ...(isHeartSensor(raw.quality.heartSensor) ? { heartSensor: raw.quality.heartSensor } : {}),
    },
  };
}

// Keeps `detail` only when it is whole.
export function migrateLogDetail(log: SessionLog): SessionLog {
  if (!('detail' in log)) return log;
  const valid = migrateActivityDetail((log as { detail?: unknown }).detail);
  const { detail: _damaged, ...rest } = log;
  void _damaged;
  return valid ? { ...rest, detail: valid } : rest;
}

// Reads `SessionLog.runDetail`, the kilometres and laps derived from the full series, and `runDetailTried` for totals
// that gave nothing. A damaged `runDetail` is dropped as a whole and is read again from the series; `runDetailTried`
// must be a short text.
export function migrateLogRunDetail(log: SessionLog): SessionLog {
  let out = log;
  if ('runDetailTried' in out) {
    const tried = (out as { runDetailTried?: unknown }).runDetailTried;
    if (typeof tried !== 'string' || tried.length === 0 || tried.length > 40) {
      const { runDetailTried: _t, ...rest } = out;
      void _t;
      out = rest;
    }
  }
  if (!('runDetail' in out)) return out;
  const raw = (out as { runDetail?: unknown }).runDetail;
  if (isUsableRunDetail(raw)) return out;
  const { runDetail: _damaged, ...rest } = out;
  void _damaged;
  return rest;
}

// Reads `SessionLog.zone2Pieces`, the stable pieces derived from the full series. A damaged field is dropped as a
// whole, and the pieces are read again from a kept series at the next opening. Fields the reader does not know are
// not kept.
export function migrateLogZone2Pieces(log: SessionLog): SessionLog {
  let out = log;
  // A short text, like `runDetailTried`.
  if ('zone2PiecesTried' in out) {
    const tried = (out as { zone2PiecesTried?: unknown }).zone2PiecesTried;
    if (typeof tried !== 'string' || tried.length === 0 || tried.length > 40) {
      const { zone2PiecesTried: _t, ...rest } = out;
      void _t;
      out = rest;
    }
  }
  if (!('zone2Pieces' in out)) return out;
  const { zone2Pieces: raw, ...rest } = out;
  const read = readZone2Pieces(raw);
  return read ? { ...rest, zone2Pieces: read } : rest;
}

// Reads `SessionLog.hrTime`, the seconds per heart rate derived from the full series. A damaged field is dropped as a
// whole, and is made again from a kept series at the next opening. Fields the reader does not know are not kept.
export function migrateLogHrTime(log: SessionLog): SessionLog {
  let out = log;
  if ('hrTimeTried' in out) {
    const tried = (out as { hrTimeTried?: unknown }).hrTimeTried;
    if (typeof tried !== 'string' || tried.length === 0 || tried.length > 40) {
      const { hrTimeTried: _t, ...rest } = out;
      void _t;
      out = rest;
    }
  }
  if (!('hrTime' in out)) return out;
  const { hrTime: raw, ...rest } = out;
  const read = readHrTime(raw);
  return read ? { ...rest, hrTime: read } : rest;
}

// Reads `SessionLog.heightCheck`, the pair that calibrates the elevation, derived at the import. A damaged pair is
// dropped as a whole and the log keeps the rest. Fields the reader does not know are not kept.
export function migrateLogHeightCheck(log: SessionLog): SessionLog {
  if (!('heightCheck' in log)) return log;
  const { heightCheck: raw, ...rest } = log;
  const read = readHeightCheck(raw);
  return read ? { ...rest, heightCheck: read } : rest;
}

// Reads what a run went over: `ground` with its fingerprint, your answer and the kind of the source. Each damaged part
// is dropped on its own; without them the run is simply of unknown ground.
export function migrateLogGround(log: SessionLog): SessionLog {
  if (!('ground' in log || 'groundTried' in log || 'groundAnswer' in log || 'trailRun' in log)) return log;
  const { ground: rawGround, groundTried, groundAnswer, trailRun, ...rest } = log;
  const ground = readRunGround(rawGround);
  return {
    ...rest,
    ...(ground ? { ground } : {}),
    ...(typeof groundTried === 'string' && groundTried.length <= 40 ? { groundTried } : {}),
    ...(isGroundAnswer(groundAnswer) ? { groundAnswer } : {}),
    ...(trailRun === true ? { trailRun } : {}),
  };
}

// Reads `activityStreams` of a backup, the full series in base64, one by one. A damaged one is dropped and counted.
// No key means "not in this backup", so the device keeps its own.
export function migrateActivityStreams(raw: unknown): { list: ActivityStreams[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byLog = new Map<string, ActivityStreams>();
  let skipped = 0;
  for (const item of raw) {
    const read = deserializeStreams(item);
    if (!read) {
      skipped++;
      continue;
    }
    byLog.set(read.logId, read);
  }
  return { list: [...byLog.values()], skipped };
}

// Reads `SessionLog.trim`: the numbers a cut replaced, for putting them back. A damaged field is dropped as a whole,
// because putting back from damaged numbers writes nonsense into the log. Numbers must be finite, minutes and length
// above zero, the rest not below zero, and the kept piece must lie inside the activity. When the replaced profile is
// damaged, the profile of the cut piece goes too: putting back the wrong one is worse than having none.
const TRIM_KEYS: TrimField[] = ['distanceKm', 'elevationGainM', 'elevationLossM', 'avgHeartRate', 'maxHeartRate'];

export function migrateSessionTrim(raw: unknown): { trim: SessionTrim | undefined; detailLost: boolean } {
  const none = { trim: undefined, detailLost: false };
  if (!isObj(raw) || typeof raw.at !== 'string' || (raw.block !== 'cardioData' && raw.block !== 'outdoorData')) return none;
  if (!fin(raw.startSec) || !fin(raw.endSec) || !fin(raw.totalSec) || raw.startSec < 0 || raw.totalSec <= 0 || raw.endSec <= raw.startSec || raw.endSec > raw.totalSec) return none;
  const o = raw.original;
  if (!isObj(o) || !fin(o.durationMinutes) || o.durationMinutes <= 0) return none;
  if (o.blockDurationMinutes !== undefined && !(fin(o.blockDurationMinutes) && o.blockDurationMinutes > 0)) return none;
  const original: SessionTrim['original'] = { durationMinutes: o.durationMinutes };
  if (o.blockDurationMinutes !== undefined) original.blockDurationMinutes = o.blockDurationMinutes;
  for (const key of TRIM_KEYS) {
    if (o[key] === undefined) continue;
    if (!fin(o[key]) || (o[key] as number) < 0) return none;
    original[key] = o[key] as number;
  }
  let detailLost = false;
  if (o.detail !== undefined) {
    const detail = migrateActivityDetail(o.detail);
    if (detail) original.detail = detail;
    else detailLost = true;
  }
  return { trim: { at: raw.at, startSec: raw.startSec, endSec: raw.endSec, totalSec: raw.totalSec, block: raw.block, original }, detailLost };
}

// Keeps `trim` only when it is whole.
export function migrateLogTrim(log: SessionLog): SessionLog {
  if (!('trim' in log)) return log;
  const { trim: damaged, ...rest } = log;
  const { trim, detailLost } = migrateSessionTrim(damaged);
  if (!trim) return rest;
  // A trim of a block the log does not have could only put back half a block.
  if (trim.block && !(rest as Record<string, unknown>)[trim.block]) return rest;
  if (detailLost) {
    const { detail: _wrong, ...withoutDetail } = rest;
    void _wrong;
    return { ...withoutDetail, trim };
  }
  return { ...rest, trim };
}

// Reads `SessionLog.sourceSync`: a fingerprint of the numbers the source gave, and after an update from the source
// the numbers from before it. Only the damaged part is dropped. A lost fingerprint is made again at the next fetch;
// an update that cannot be read goes, because putting back from damaged numbers writes nonsense. The whole field goes
// from a log that is not from the watch or that has no block. Numbers must be finite and not below zero, minutes
// above zero.
const SOURCE_KEYS: SourceField[] = ['durationMinutes', 'distanceKm', 'elevationGainM', 'elevationLossM', 'avgHeartRate', 'maxHeartRate', 'cadence'];

function readSourceNumbers(raw: unknown): SourceNumbers | undefined {
  if (!isObj(raw)) return undefined;
  const out: SourceNumbers = {};
  for (const key of SOURCE_KEYS) {
    const v = raw[key];
    if (v === undefined) continue;
    if (!fin(v) || v < 0 || (key === 'durationMinutes' && v <= 0)) return undefined;
    out[key] = v;
  }
  return out;
}

function readSourceUpdate(raw: unknown): SourceUpdate | undefined {
  if (!isObj(raw) || typeof raw.at !== 'string' || (raw.block !== 'cardioData' && raw.block !== 'outdoorData') || !isObj(raw.previous)) return undefined;
  const previous: SourceUpdate['previous'] = {};
  for (const key of SOURCE_KEYS) {
    const v = raw.previous[key];
    if (v === undefined) continue;
    if (v === null) previous[key] = null;
    else if (fin(v) && v >= 0 && (key !== 'durationMinutes' || v > 0)) previous[key] = v;
    else return undefined;
  }
  if (Object.keys(previous).length === 0) return undefined;
  const update: SourceUpdate = { at: raw.at, block: raw.block, previous };
  if (raw.blockDurationMinutes !== undefined) {
    if (!(fin(raw.blockDurationMinutes) && raw.blockDurationMinutes > 0)) return undefined;
    update.blockDurationMinutes = raw.blockDurationMinutes;
  }
  return update;
}

export function migrateSourceSync(raw: unknown): SourceSync | undefined {
  if (!isObj(raw)) return undefined;
  // An empty or unreadable fingerprint counts as missing. The update and the offered numbers stay next to it: the
  // next fetch gives the log a new baseline without overwriting anything, and putting back an update still works.
  const read = readSourceNumbers(raw.seen);
  const seen: SourceNumbers = read && Object.keys(read).length > 0 ? read : {};
  const sync: SourceSync = { seen };
  const updated = readSourceUpdate(raw.updated);
  if (updated) sync.updated = updated;
  const offered = readSourceNumbers(raw.offered);
  if (offered && Object.keys(offered).length > 0) sync.offered = offered;
  if (Object.keys(seen).length === 0 && !sync.updated && !sync.offered) return undefined;
  // The activity the fingerprint belongs to.
  if (typeof raw.externalId === 'string' && raw.externalId.length > 0) sync.externalId = raw.externalId;
  return sync;
}

// Keeps `sourceSync` only when it is whole.
export function migrateLogSourceSync(log: SessionLog): SessionLog {
  if (!('sourceSync' in log)) return log;
  const { sourceSync: damaged, ...rest } = log;
  const sync = migrateSourceSync(damaged);
  const block = rest.cardioData ?? rest.outdoorData;
  if (!sync || !block || !rest.externalId?.startsWith('intervals.icu')) return rest;
  // An update of a block the log does not have could only put back half a block.
  if (sync.updated && !(rest as Record<string, unknown>)[sync.updated.block]) delete sync.updated;
  return { ...rest, sourceSync: sync };
}
