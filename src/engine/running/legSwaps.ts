// Leg days that swap to keep their distance from a tempo run or test, and go back when that run moves or goes. Pure;
// raceBlock.ts applies it.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { isHardRun as isHardRunTemplate, isLegHeavyTemplate, testRestHours } from '../planning/scheduler';
import { idHasRole } from '../planning/templateRoles';
import { dayTakes } from '../week/openDays';
import { free } from './ladderRaceDays';
import { QUIET_TEMPLATE_ID, SATURDAY_FAMILY, TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID } from './runKinds';

// A tempo run or test that still happens: the legs keep their distance from it, also when you moved it.
const isHardKind = (s: PlannedSession) => s.templateId === TEMPO_TEMPLATE_ID || s.templateId === TEST_TEMPLATE_ID;
const isHardRun = (s: PlannedSession) => s.status !== 'skipped' && isHardKind(s);

// A tempo run or test too soon after heavy leg strength: the leg day swaps with an upper body day earlier in
// the week, in a test week also short. A swap for a run that has moved or gone is undone, unless you or an
// accepted proposal fixed either one; then only the markers go.
export function restoreLegSwaps(open: PlannedSession[], update: Map<string, PlannedSession>, byId: Map<string, SessionTemplate>, removed: Set<string>, raceWeeks: Set<string>, past: PlannedSession[], today?: string, lapsed?: ReadonlySet<string>): void {
  const now = () => open.filter((s) => !removed.has(s.id)).map((s) => update.get(s.id) ?? s);
  const sessions = now();
  const runs = sessions.filter(isHardRun);
  const marked = sessions.filter((s) => s.raceBlock);

  // Swaps from before the markers: short leg strength one day before the upper body day, in a week with
  // nothing to keep its distance from, goes back.
  const isStrength = (s: PlannedSession, legs: boolean) => { const t = byId.get(s.templateId); return !!t && t.type === 'strength' && isLegHeavyTemplate(t) === legs; };
  // Not one a trek shortened (mark with `shortened`, weekRepair.ts). A session a holiday only moved takes
  // part.
  for (const legs of sessions.filter((s) => !s.raceBlock && !s.leave?.shortened && free(s) && isStrength(s, true))) {
    const short = byId.get(legs.templateId)?.durationVariants.short;
    // Race week has its own short versions.
    if (!short || legs.plannedMinutes !== short || raceWeeks.has(legs.weekStartDate)) continue;
    const partner = sessions
      .filter((s) => !s.raceBlock && free(s) && s.weekStartDate === legs.weekStartDate && s.scheduledDate > legs.scheduledDate && isStrength(s, false))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    if (!partner || !dayTakes(partner.scheduledDate, byId.get(legs.templateId)) || !dayTakes(legs.scheduledDate, byId.get(partner.templateId))) continue;
    const needed = runs.some((r) => { const d = daysBetween(partner.scheduledDate, r.scheduledDate); return d >= 0 && d < needFor(r); });
    if (needed) continue;
    // Before a test or race the week check makes the leg day short (rule TEST-FRESH), which looks like an old
    // swap. Undoing it would make the two take turns on every run.
    if (beforeTestOrRace(legs, partner, sessions, byId)) continue;
    const { plannedMinutes: _short, ...rest } = legs;
    void _short;
    update.set(legs.id, { ...rest, scheduledDate: partner.scheduledDate, weekStartDate: mondayOfWeek(partner.scheduledDate) });
    update.set(partner.id, { ...partner, scheduledDate: legs.scheduledDate, weekStartDate: mondayOfWeek(legs.scheduledDate) });
  }
  for (const legs of marked.filter((s) => s.raceBlock!.pair === s.id)) {
    const members = marked.filter((s) => s.raceBlock!.pair === legs.id);
    if (members.some((m) => m.lock)) {
      for (const m of members) {
        const { raceBlock: _drop, ...rest } = m;
        void _drop;
        update.set(m.id, rest);
      }
      continue;
    }
    const from = legs.raceBlock!.from;
    const near = (r: PlannedSession) => { const d = daysBetween(from, r.scheduledDate); return d >= 0 && d < needFor(r); };
    if (runs.some(near) || past.some((r) => (isHardRun(r) || (isHardKind(r) && !!lapsed?.has(r.id))) && near(r))) continue;
    // Never back to a day that is over, or to one whose other training is done: the training would be gone.
    const over = (m: PlannedSession) => !!today && !!m.raceBlock && m.scheduledDate === m.raceBlock.to && m.raceBlock.from < today;
    if (members.some(over) || past.some((s) => s.raceBlock?.pair === legs.id)) continue;
    // Nor to a day that is off: then the pair stays where it stands, and only the marks go.
    const back = members.every(({ raceBlock, scheduledDate, templateId }) => !raceBlock || raceBlock.from === scheduledDate || dayTakes(raceBlock.from, byId.get(templateId)));
    for (const m of members) {
      const mark = m.raceBlock!;
      const { raceBlock: _drop, ...rest } = m;
      void _drop;
      const restored: PlannedSession = back && m.status === 'planned' && m.scheduledDate === mark.to
        ? { ...rest, scheduledDate: mark.from, weekStartDate: mondayOfWeek(mark.from) }
        : rest;
      if (mark.short && restored.plannedMinutes !== undefined && m.status === 'planned' && m.scheduledDate === mark.to) delete restored.plannedMinutes;
      update.set(m.id, restored);
    }
  }
}

// The same 7 days as scheduler.ts#findHeavyConflicts looks back for TEST-FRESH.
const FRESH_LEGS_DAYS = 7;
// A test or race after the leg day, at most FRESH_LEGS_DAYS after the day it would go back to.
function beforeTestOrRace(legs: PlannedSession, backTo: PlannedSession, sessions: PlannedSession[], byId: Map<string, SessionTemplate>): boolean {
  return sessions.some((s) => {
    if (s.status === 'skipped' || !(idHasRole(s.templateId, 'test', byId) || idHasRole(s.templateId, 'race', byId))) return false;
    return daysBetween(legs.scheduledDate, s.scheduledDate) >= 1 && daysBetween(backTo.scheduledDate, s.scheduledDate) <= FRESH_LEGS_DAYS;
  });
}

// Days a hard run keeps from heavy leg strength before it: 2 for a tempo run, for a test the setting
// "Rust voor een test" (3 or 2 days).
const needFor = (run: PlannedSession) => (run.templateId === TEST_TEMPLATE_ID ? testRestHours() / 24 : 2);

export function swapLegsBeforeHardRuns(open: PlannedSession[], update: Map<string, PlannedSession>, byId: Map<string, SessionTemplate>, removed: Set<string>, past: PlannedSession[], today?: string, done?: ReadonlySet<string | undefined>, restDay?: number): void {
  const now = () => open.filter((s) => !removed.has(s.id) && free(s)).map((s) => update.get(s.id) ?? s);
  const all = () => open.filter((s) => !removed.has(s.id)).map((s) => update.get(s.id) ?? s);
  const runs = all().filter(isHardRun);
  const isLegs = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type === 'strength' && isLegHeavyTemplate(t); };
  const isUpper = (s: PlannedSession) => byId.get(s.templateId)?.type === 'strength' && !isLegs(s);
  // Heavy for the legs or a hard run: what leg strength keeps 48 hours from.
  const heavyNeighbour = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type !== 'strength' && t.type !== 'recovery' && (isLegHeavyTemplate(t) || isHardRunTemplate(t)); };
  // Not onto a day within 48 hours of something heavy you did. What you missed does not count.
  const justDone = (day: string) => past.some((s) => done?.has(s.id) && (heavyNeighbour(s) || isLegs(s)) && Math.abs(daysBetween(s.scheduledDate, day)) < 2);
  for (const run of runs) {
    const need = needFor(run);
    const isTest = run.templateId === TEST_TEMPLATE_ID;
    for (const legs of now().filter((s) => isLegs(s) && daysBetween(s.scheduledDate, run.scheduledDate) >= 0 && daysBetween(s.scheduledDate, run.scheduledDate) < need)) {
      const partner = now()
        .filter((s) => s.weekStartDate === legs.weekStartDate && s.scheduledDate < legs.scheduledDate && isUpper(s) && !justDone(s.scheduledDate) && dayTakes(s.scheduledDate, byId.get(legs.templateId)) && dayTakes(legs.scheduledDate, byId.get(s.templateId)))
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
      const pair = legs.raceBlock?.pair ?? legs.id;
      const from = legs.raceBlock?.from ?? legs.scheduledDate;
      // A test: swap earlier only with the full rest, otherwise first a day after the test
      // (2026-11-02-rest-before-a-test.md).
      if (isTest && !(partner && daysBetween(partner.scheduledDate, run.scheduledDate) >= need) && placeAfterTest(legs, run, pair, from)) continue;
      let moved = legs;
      if (partner) {
        moved = { ...legs, scheduledDate: partner.scheduledDate, raceBlock: { pair, from, to: partner.scheduledDate, short: legs.raceBlock?.short } };
        update.set(partner.id, { ...partner, scheduledDate: legs.scheduledDate, raceBlock: { pair, from: partner.raceBlock?.from ?? partner.scheduledDate, to: legs.scheduledDate } });
        update.set(legs.id, moved);
      }
      const short = byId.get(legs.templateId)?.durationVariants.short;
      if (daysBetween(moved.scheduledDate, run.scheduledDate) < need && short && moved.plannedMinutes !== short) {
        update.set(legs.id, { ...moved, plannedMinutes: short, raceBlock: moved.raceBlock ? { ...moved.raceBlock, short: true } : { pair: legs.id, from: legs.scheduledDate, to: legs.scheduledDate, short: true } });
      }
    }
  }

  // A leg day already moved after a test keeps its quiet Saturday on every run (the first loop puts the
  // Saturday back first), so a second run changes nothing.
  const afterTest = (s: PlannedSession) => [...runs, ...past].some((r) => r.templateId === TEST_TEMPLATE_ID && r.weekStartDate === s.weekStartDate && r.scheduledDate < s.scheduledDate);
  // Once the old day has come the mark itself decides: the test can move or go, the heavy legs stay.
  const stays = (s: PlannedSession) => !!s.raceBlock && s.raceBlock.to > s.raceBlock.from && ((!!today && s.raceBlock.from <= today) || afterTest(s));
  for (const legs of [...now(), ...past].filter((s) => isLegs(s) && stays(s))) {
    const next = now().find((o) => o.scheduledDate === addDays(legs.scheduledDate, 1) && SATURDAY_FAMILY.includes(o.templateId));
    if (!next || !byId.has(QUIET_TEMPLATE_ID)) continue;
    const stored = open.find((o) => o.id === next.id);
    if (stored?.templateId === QUIET_TEMPLATE_ID && stored.blockQuiet) { update.delete(next.id); continue; }
    const { blockQuiet: _q, ...rest } = next;
    void _q;
    update.set(next.id, { ...rest, templateId: QUIET_TEMPLATE_ID, blockQuiet: true });
  }

  // To a free day or one with an upper body day of the block after the test. Never the test day, never next
  // to another heavy day or hard run. A system Saturday session right after becomes the quiet run
  // (blockQuiet, so it comes back). A day that needs no change goes first. Your rest day stays free.
  function placeAfterTest(legs: PlannedSession, test: PlannedSession, pair: string, from: string): boolean {
    const week = all().filter((s) => s.id !== legs.id && s.weekStartDate === legs.weekStartDate && s.status !== 'skipped');
    const sunday = addDays(legs.weekStartDate, 6);
    const options: { day: string; partner?: PlannedSession; quiet?: PlannedSession }[] = [];
    for (let d = addDays(test.scheduledDate, 1); d <= sunday; d = addDays(d, 1)) {
      if (isoWeekday(d) === restDay || !dayTakes(d, byId.get(legs.templateId))) continue;
      const there = week.filter((s) => s.scheduledDate === d && byId.get(s.templateId)?.type !== 'recovery');
      if (there.length > 1 || (there.length === 1 && !(isUpper(there[0]) && free(there[0]) && dayTakes(legs.scheduledDate, byId.get(there[0].templateId))))) continue;
      const near = (day: string) => all().filter((s) => s.id !== legs.id && s.status !== 'skipped' && s.scheduledDate === day);
      if (near(addDays(d, -1)).some((s) => s.id !== test.id && (heavyNeighbour(s) || isLegs(s)))) continue;
      const after = near(addDays(d, 1)).filter((s) => heavyNeighbour(s) || isLegs(s));
      if (after.length === 0) { options.push({ day: d, partner: there[0] }); continue; }
      const quietable = after.length === 1 && free(after[0]) && SATURDAY_FAMILY.includes(after[0].templateId) && byId.has(QUIET_TEMPLATE_ID);
      if (quietable) options.push({ day: d, partner: there[0], quiet: after[0] });
    }
    const pick = options.find((o) => !o.quiet) ?? options[0];
    if (!pick) return false;
    if (pick.partner) update.set(pick.partner.id, { ...pick.partner, scheduledDate: legs.scheduledDate, raceBlock: { pair, from: pick.partner.raceBlock?.from ?? pick.partner.scheduledDate, to: legs.scheduledDate } });
    const { plannedMinutes: _short, ...whole } = legs;
    void _short;
    const keep = legs.raceBlock?.short ? whole : legs;
    update.set(legs.id, { ...keep, scheduledDate: pick.day, raceBlock: { pair, from, to: pick.day } });
    if (pick.quiet) {
      const { blockQuiet: _q, ...rest } = pick.quiet;
      void _q;
      update.set(pick.quiet.id, { ...rest, templateId: QUIET_TEMPLATE_ID, blockQuiet: true });
    }
    return true;
  }
}
