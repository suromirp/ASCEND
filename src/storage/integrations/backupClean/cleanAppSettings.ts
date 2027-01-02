// The part of cleanSettings that checks the settings of the app itself and of Forge.

import { cleanLockShows } from '../../../engine/settings/forgeLockSetting';
import { cleanCardOrder } from '../../../engine/today/cardOrder';
import { normalizeStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { cleanCreatineMode, cleanCreatineTime } from '../../../engine/core/creatine';
import { cleanWeekNoticeTime } from '../../../engine/core/deviceNotices';
import { cleanEveningTime } from '../../../engine/today/eveningBefore';
import { cleanNavigationSettings, migrateCardsAboveMission, migrateFirstSheet } from '../../core/migrations';
import { BREAK_ASK_OPTIONS, LEFT_AFTER_OPTIONS } from '../../../engine/forge/session/forgeSession';
import { TIME_CAP_OPTIONS } from '../../../engine/forge/session/forgeTimeCap';
import { chosenLanguage } from '../../../engine/settings/languageSettings';
import { parseStrengthStart } from '../../../engine/planning/strengthStart';
import { isRecord } from '../../../utils/guards';
import { FORGE_SLIM_FIELDS, migrateForgeSlim } from '../../core/migrationsSettings';
import type { Counter } from './cleanRecords';

export function cleanAppSettings(s: Record<string, unknown>, skipped: Counter): void {
  if ('firstSheet' in s) {
    const first = migrateFirstSheet(s.firstSheet);
    if (first.value === undefined) delete s.firstSheet;
    else s.firstSheet = first.value;
    skipped.n += first.skipped;
  }
  if ('showSeasonStrip' in s && typeof s.showSeasonStrip !== 'boolean') {
    delete s.showSeasonStrip;
    skipped.n++;
  }
  if ('showSkillGoals' in s && typeof s.showSkillGoals !== 'boolean') {
    delete s.showSkillGoals;
    skipped.n++;
  }
  // An older file can hold these settings, which no longer exist. That is not a fault in the file, so it is not counted.
  for (const key of ['forgeQuickButtons', 'restDayMode', 'restDayBack', 'restDayFollows', 'restDayRhythm', 'floorStrength', 'floorLong']) delete (s as Record<string, unknown>)[key];
  if ('cardsAboveMission' in s) {
    const above = migrateCardsAboveMission(s.cardsAboveMission);
    if (above === undefined) {
      delete s.cardsAboveMission;
      skipped.n++;
    }
  }
  if ('language' in s && !chosenLanguage(s)) {
    delete s.language;
    skipped.n++;
  }
  if ('forgeLayout' in s && s.forgeLayout !== 'scherm' && s.forgeLayout !== 'lijst') {
    delete s.forgeLayout;
    skipped.n++;
  }
  if ('forgeLogView' in s && s.forgeLogView !== 'wijzigingen' && s.forgeLogView !== 'alle') {
    delete s.forgeLogView;
    skipped.n++;
  }
  if ('forgeLongBreak' in s && !(BREAK_ASK_OPTIONS as readonly number[]).includes(s.forgeLongBreak as number)) {
    delete s.forgeLongBreak;
    skipped.n++;
  }
  if ('forgeLeftAfter' in s && !(LEFT_AFTER_OPTIONS as readonly number[]).includes(s.forgeLeftAfter as number)) {
    delete s.forgeLeftAfter;
    skipped.n++;
  }
  for (const key of ['forgeCapStrength', 'forgeCapLegs'] as const) {
    if (key in s && !(TIME_CAP_OPTIONS as readonly number[]).includes(s[key] as number)) {
      delete s[key];
      skipped.n++;
    }
  }
  if ('exerciseArt' in s && s.exerciseArt !== 'beide' && s.exerciseArt !== 'spierkaart' && s.exerciseArt !== 'uit') {
    delete s.exerciseArt;
    skipped.n++;
  }
  if ('shorterToday' in s && s.shorterToday !== 'kern' && s.shorterToday !== 'volume' && s.shorterToday !== 'off') {
    delete s.shorterToday;
    skipped.n++;
  }
  if ('journeyOnToday' in s && s.journeyOnToday !== 'last-week' && s.journeyOnToday !== 'every-week' && s.journeyOnToday !== 'never') {
    delete s.journeyOnToday;
    skipped.n++;
  }
  if ('tabBack' in s || 'resumeMinutes' in s) {
    const nav = cleanNavigationSettings({ tabBack: s.tabBack, resumeMinutes: s.resumeMinutes });
    delete s.tabBack;
    delete s.resumeMinutes;
    Object.assign(s, nav.value);
    skipped.n += nav.skipped;
  }
  // The engine reads every key defensively (engine/settings/overviewSettings.ts#resolveOverviews), so a record is
  // enough.
  if ('overviews' in s && !isRecord(s.overviews)) {
    delete s.overviews;
    skipped.n++;
  }
  if ('cardOrder' in s) {
    const clean = cleanCardOrder(s.cardOrder);
    if (clean) s.cardOrder = clean;
    else {
      delete s.cardOrder;
      skipped.n++;
    }
  }
  if ('strengthModel' in s) {
    // These fields are counted per field and per damaged row. After that they are clean, and normalize counts only the
    // rest.
    if (isRecord(s.strengthModel)) {
      const model: Record<string, unknown> = { ...s.strengthModel };
      const slim = migrateForgeSlim(model);
      for (const key of FORGE_SLIM_FIELDS) {
        if (slim.value[key] === undefined) delete model[key];
        else model[key] = slim.value[key];
      }
      s.strengthModel = model;
      skipped.n += slim.skipped;
    }
    const clean = normalizeStrengthSettings(s.strengthModel);
    if (!clean) {
      delete s.strengthModel;
      skipped.n++;
    } else {
      // Only a value that really fell away or was corrected counts, not another order of the keys. `learnStacks` is the
      // older form of `stackWeights`, and carrying it over is no damage.
      const { learnStacks, ...model } = s.strengthModel as Record<string, unknown>;
      if (learnStacks === false && model.stackWeights === undefined) model.stackWeights = 'profile';
      // The same for an older name that is read as one of today, such as a sound of the rest timer.
      for (const [key, value] of Object.entries(clean)) if (typeof value === 'string' && typeof model[key] === 'string') model[key] = value;
      if (sortedJson(clean) !== sortedJson(model)) skipped.n++;
      s.strengthModel = clean;
    }
  }
  if ('strengthStart' in s) {
    const start = parseStrengthStart(s.strengthStart);
    if (!start || sortedJson(start) !== sortedJson(s.strengthStart)) skipped.n++;
    if (start) s.strengthStart = start;
    else delete s.strengthStart;
  }
  if ('eveningBeforeTime' in s) {
    const time = cleanEveningTime(s.eveningBeforeTime);
    if (time) s.eveningBeforeTime = time;
    else {
      delete s.eveningBeforeTime;
      skipped.n++;
    }
  }
  if ('weekNoticeTime' in s) {
    const time = cleanWeekNoticeTime(s.weekNoticeTime);
    if (time) s.weekNoticeTime = time;
    else {
      delete s.weekNoticeTime;
      skipped.n++;
    }
  }
  if ('forgeOnLock' in s && cleanLockShows(s.forgeOnLock) === undefined) {
    delete s.forgeOnLock;
    skipped.n++;
  }
  if ('creatineReminder' in s) {
    const mode = cleanCreatineMode(s.creatineReminder);
    if (mode) s.creatineReminder = mode;
    else {
      delete s.creatineReminder;
      skipped.n++;
    }
  }
  if ('creatineTime' in s) {
    const time = cleanCreatineTime(s.creatineTime);
    if (time) s.creatineTime = time;
    else {
      delete s.creatineTime;
      skipped.n++;
    }
  }
}

// With the keys in alphabetical order, so that two equal objects with another order are equal.
function sortedJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}
