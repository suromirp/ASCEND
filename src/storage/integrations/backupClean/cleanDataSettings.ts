// The part of cleanSettings that checks the settings of the sources, the watch and the backup.

import { migrateExternalOneRm, migrateDataSettings, migrateAutoBackupSettings, migrateOldRunsMonths } from '../../core/migrations';
import { readApplied } from '../../../engine/integrations/sourceAnchors';
import { cleanWatchFieldStore } from '../../../engine/integrations/watchFields';
import { isWatchBrand } from '../../../engine/integrations/watchBrand';
import { WATCH_MODELS } from '../../../data/watchModels';
import type { Counter } from './cleanRecords';

export function cleanDataSettings(s: Record<string, unknown>, skipped: Counter): void {
  if ('sourceAnchors' in s && s.sourceAnchors !== 'auto' && s.sourceAnchors !== 'show' && s.sourceAnchors !== 'off') {
    delete s.sourceAnchors;
    skipped.n++;
  }
  if ('sourceMaxApplied' in s) {
    const raw = s.sourceMaxApplied;
    const ok = !!raw && typeof raw === 'object' && !Array.isArray(raw);
    const kept = readApplied(raw);
    if (!ok || Object.keys(kept).length === 0) delete s.sourceMaxApplied;
    else s.sourceMaxApplied = kept;
    if (!ok || Object.keys(kept).length !== Object.keys(raw as object).length) skipped.n++;
  }
  if ('anchorNoticeSeen' in s && typeof s.anchorNoticeSeen !== 'string') {
    delete s.anchorNoticeSeen;
    skipped.n++;
  }
  if ('externalOneRm' in s) {
    const oneRm = migrateExternalOneRm(s.externalOneRm);
    if (oneRm.series === undefined) delete s.externalOneRm;
    else s.externalOneRm = oneRm.series;
    skipped.n += oneRm.skipped;
  }
  {
    const data = migrateDataSettings(s);
    delete s.streamsBackup;
    delete s.proposalTidyMonths;
    Object.assign(s, data.value);
    skipped.n += data.skipped;
  }
  if ('oldRunsMonths' in s) {
    const old = migrateOldRunsMonths(s.oldRunsMonths);
    if (old.value === undefined) delete s.oldRunsMonths;
    skipped.n += old.skipped;
  }
  {
    const auto = migrateAutoBackupSettings(s);
    delete s.autoBackup;
    delete s.autoBackupKeep;
    Object.assign(s, auto.value);
    skipped.n += auto.skipped;
  }
  if ('stravaTextParts' in s && s.stravaTextParts !== 'title' && s.stravaTextParts !== 'title-line') {
    delete s.stravaTextParts;
    skipped.n++;
  }
  if ('watchBrand' in s && !isWatchBrand(s.watchBrand)) {
    delete s.watchBrand;
    skipped.n++;
  }
  // A field the watch model does not know stays: it is replaced when it is read (engine/integrations/watchFields.ts
  // #resolveVersion). Only a damaged version goes, and counts once.
  if ('watchModel' in s && !(typeof s.watchModel === 'string' && Object.hasOwn(WATCH_MODELS, s.watchModel))) {
    delete s.watchModel;
    skipped.n++;
  }
  if ('watchFieldVersions' in s) {
    const { store, dropped } = cleanWatchFieldStore(s.watchFieldVersions);
    if (store) s.watchFieldVersions = store;
    else delete s.watchFieldVersions;
    if (dropped) skipped.n++;
  }
  if ('watchNamePrefix' in s && s.watchNamePrefix !== 'short' && s.watchNamePrefix !== 'long' && s.watchNamePrefix !== 'none') {
    delete s.watchNamePrefix;
    skipped.n++;
  }
  if ('watchHeartRate' in s && s.watchHeartRate !== 'ascend' && s.watchHeartRate !== 'intervals') {
    delete s.watchHeartRate;
    skipped.n++;
  }
  if ('watchCalmRun' in s && typeof s.watchCalmRun !== 'boolean') {
    delete s.watchCalmRun;
    skipped.n++;
  }
}
