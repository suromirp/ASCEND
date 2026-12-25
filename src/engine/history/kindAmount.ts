// Less, normal or more per kind of training: first the duration (15 percent, rounded to 5 minutes, never over the
// session peak), then the number. The wish is stored; the plan only changes through a proposal with Akkoord, and
// Normaal puts back what more or less did. Safety never gives way: an extra training stays only when the week check
// finds nothing new. At least one of a kind stays per week.

import { TRAINING_KINDS, type KindAmount, type KindAmountMap, type TrainingKind, type TrainingKindId } from '../../data/trainingKinds';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { scaledMinutes, trainingKindOf } from '../planning/trainingKind';
import { lockLevel, validateWeeks, type CheckInput } from '../week/weekValidator';
import type { Repair } from '../week/weekRepair';
import { dayRules } from '../week/dayRules';
import { dayTakes } from '../week/openDays';
export { scaledMinutes, trainingKindOf };

// Only known kinds with less or more; normal is not in the map.
export function parseKindAmounts(raw: unknown): { value: KindAmountMap | undefined; skipped: number } {
  if (raw === undefined) return { value: undefined, skipped: 0 };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const out: KindAmountMap = {};
  let skipped = 0;
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    const kind = TRAINING_KINDS.find((k) => k.id === key);
    if (kind && (v === 'less' || v === 'more')) out[kind.id] = v;
    else skipped++;
  }
  return { value: Object.keys(out).length > 0 ? out : undefined, skipped };
}

// Only what is in your week pattern, and the backpack walk only with a trek as goal. A kind that is not there is left
// out, never greyed out.
export function visibleKinds(pattern: readonly SessionTemplate[], opts: { trek: boolean }): TrainingKind[] {
  const present = new Set(pattern.map(trainingKindOf).filter(Boolean));
  return TRAINING_KINDS.filter((k) => (k.onlyWithTrek ? opts.trek : present.has(k.id)));
}

// "Alles normaal" or "Kracht meer, Lange duur minder".
export function kindAmountSummary(map: KindAmountMap | undefined): { value: string; sub?: string } {
  const parts = TRAINING_KINDS.filter((k) => map?.[k.id]).map((k) => `${k.label} ${map![k.id] === 'more' ? 'meer' : 'minder'}`);
  if (parts.length === 0) return { value: 'Alles normaal' };
  return { value: parts.length === 1 ? '1 anders' : `${parts.length} anders`, sub: parts.join(', ') };
}

// "Normaal: 45 minuten, 2 keer per week. Meer: 50 minuten." With `ladder` the training is in the start weeks of the
// ladder, which goes first, so more does not make it longer.
export function kindAmountLine(minutes: number, perWeek: number, amount: KindAmount | undefined, ladder = false): string {
  const base = `Normaal: ${minutes} minuten, ${perWeek} keer per week.`;
  if (ladder && (!amount || amount === 'more')) return `${base} Meer: in je startweken gaat de ladder voor, de minuten blijven.`;
  if (!amount) return `${base} Meer: ${scaledMinutes(minutes, 'more')} minuten.`;
  return `${base} ${amount === 'more' ? 'Meer' : 'Minder'}: ${scaledMinutes(minutes, amount)} minuten.`;
}

// What less costs when it touches the key training of your goal.
export function kindCostLine(kind: TrainingKindId, amount: KindAmount | undefined, goal: { trek: boolean; key?: TrainingKindId }): string | undefined {
  if (amount !== 'less') return undefined;
  if (kind === 'ruck' && goal.trek) return 'Met minder rugzakwandelingen is de stap naar je volle rugzak groot. Toch doen?';
  if (kind === goal.key) return 'Je doel vraagt deze training elke week. Korter kan, maar de stap naar je doel wordt groter. Toch doen?';
  return undefined;
}

const WEEKS_AHEAD = 8;

export interface KindAmountContext {
  today: string;
  until?: string;
  leave?: readonly LeavePeriod[];
  check: Omit<CheckInput, 'sessions'>;
  // Weeks with only what matters most: the user said what stays there, so nothing is added, dropped or put back.
  floorWeeks?: ReadonlySet<string>;
  newId: () => string;
}

const findingKey = (f: { rule: string; sessionIds: string[] }) => `${f.rule}:${[...f.sessionIds].sort().join(',')}`;

// No additions on a holiday or trek day, or without a gym, because you train less there on purpose. Made once per
// round, not per day.
function leaveBlocker(leave: readonly LeavePeriod[] | undefined, today: string): (date: string) => boolean {
  const rules = dayRules({ today, leave });
  return (date) => !rules.ok({ date, step: 'add' });
}

export function applyKindAmounts(all: readonly PlannedSession[], amounts: KindAmountMap | undefined, ctx: KindAmountContext): { sessions: PlannedSession[]; repairs: Repair[] } {
  const byId = new Map(ctx.check.templates.map((t) => [t.id, t]));
  const logged = new Set(ctx.check.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const open = (s: PlannedSession) => s.scheduledDate >= ctx.today && !logged.has(s.id) && !ctx.floorWeeks?.has(mondayOfWeek(s.scheduledDate));
  const from = ctx.check.placeFrom ?? ctx.today;
  const repairs: Repair[] = [];
  const blockedByLeave = leaveBlocker(ctx.leave, ctx.today);
  let sessions = [...all];

  // Back to normal: what more added goes and what less dropped returns. Only open rows.
  sessions = sessions.flatMap((s) => {
    if (!s.amount || !open(s)) return [s];
    const still = amounts?.[s.amount.kind] === (s.amount.change === 'extra' ? 'more' : 'less');
    if (still) return [s];
    if (s.amount.change === 'extra') {
      repairs.push({ sessionId: s.id, rule: 'KIND-AMOUNT', from: s.scheduledDate, to: s.scheduledDate, removed: true, reason: 'je koos weer Normaal' });
      return [];
    }
    if (s.scheduledDate < from) return [s];
    const { amount: _gone, ...rest } = s;
    void _gone;
    repairs.push({ sessionId: s.id, rule: 'KIND-AMOUNT', from: s.scheduledDate, to: s.scheduledDate, reason: 'je koos weer Normaal, hij staat er weer' });
    return [{ ...rest, status: 'planned' as const }];
  });
  if (!amounts || Object.keys(amounts).length === 0) return { sessions, repairs };

  const last = [addDays(mondayOfWeek(ctx.today), 7 * WEEKS_AHEAD - 1), ctx.until].filter((d): d is string => !!d).sort()[0];
  const kindOf = (s: PlannedSession) => { const t = byId.get(s.templateId); return t ? trainingKindOf(t) : undefined; };
  const isTraining = (s: PlannedSession) => s.status !== 'skipped' && byId.get(s.templateId)?.type !== 'recovery';

  for (let monday = mondayOfWeek(ctx.today); monday <= last; monday = addDays(monday, 7)) {
    if (ctx.floorWeeks?.has(monday)) continue;
    const weekOf = () => sessions.filter((s) => mondayOfWeek(s.scheduledDate) === monday);
    for (const [kind, amount] of Object.entries(amounts) as [TrainingKindId, KindAmount][]) {
      const week = weekOf();
      if (week.some((s) => s.amount?.kind === kind)) continue;
      const ofKind = week.filter((s) => s.status !== 'skipped' && kindOf(s) === kind);
      if (amount === 'less') {
        // Never less than one of a kind. Only what belongs to the system and is still to come.
        const mine = ofKind.filter((s) => open(s) && lockLevel(s, logged, ctx.today) === 3 && !s.fixed && !s.raceBlock && !s.leave);
        if (ofKind.length <= 1 || mine.length === 0) continue;
        const out = mine.sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
        sessions = sessions.map((s) => (s.id === out.id ? { ...s, status: 'skipped' as const, amount: { kind, change: 'left_out' as const } } : s));
        repairs.push({ sessionId: out.id, rule: 'KIND-AMOUNT', from: out.scheduledDate, to: out.scheduledDate, removed: true, reason: 'je koos Minder' });
        continue;
      }
      // More: an extra training of that kind on a free day, only when the week check finds nothing new (48 hours
      // between heavy leg days, the rest day, the number of hard days).
      const model = ofKind[0];
      if (!model) continue;
      const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
        .filter((d) => d >= from && d <= last && isoWeekday(d) !== ctx.check.restDay && dayTakes(d, byId.get(model.templateId)) && !blockedByLeave(d) && !sessions.some((s) => s.scheduledDate === d && isTraining(s)))
        .sort((a, b) => Math.abs(isoWeekday(a) - 3) - Math.abs(isoWeekday(b) - 3) || a.localeCompare(b));
      // Only the best free day. Does it not fit there, then that week only gets longer. So a round costs at most two
      // week checks per week and kind.
      const d = days[0];
      if (!d) continue;
      const weeks = new Set([-7, 0, 7].map((o) => addDays(monday, o)));
      const before = new Set(validateWeeks({ ...ctx.check, sessions }, weeks).map(findingKey));
      const probe: PlannedSession = { id: `kind-extra-${kind}-${d}`, templateId: model.templateId, scheduledDate: d, weekStartDate: monday, status: 'planned', order: 9, amount: { kind, change: 'extra' } };
      const after = validateWeeks({ ...ctx.check, sessions: [...sessions, probe] }, weeks);
      if (after.every((f) => before.has(findingKey(f)))) {
        const extra = { ...probe, id: ctx.newId() };
        sessions = [...sessions, extra];
        repairs.push({ sessionId: extra.id, rule: 'KIND-AMOUNT', from: d, to: d, added: true, reason: 'je koos Meer' });
      }
    }
  }
  return { sessions, repairs };
}
