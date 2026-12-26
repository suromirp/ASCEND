// Every card that can stand above the mission has a fixed place in one ranking. A safety card always stands above,
// also over the maximum, and still counts, so no ordinary card joins it. Advice about a day and a question about a
// missed training never stand above: a sheet answers those, and Vandaag is about the mission. Only a proposal about the
// whole plan does, as one row (`planWaiting`).

export type TodayCardId = 'ill' | 'illnessSign' | 'weatherWarning' | 'morning' | 'planWaiting' | 'ramp' | 'advice' | 'stagePosition' | 'missed' | 'sportAsk' | 'sportRest' | 'freshStart' | 'backup' | 'backupDue';
type TodayCardGroup = 'safety' | 'morning' | 'recovery' | 'today' | 'yesterday' | 'upkeep';
// A decision is a card with an outlined button, a notice one row that opens a sheet, a tip text without a card. The
// kind sets the form and the place, on top of the ranking.
export type TodayCardKind = 'beslissing' | 'melding' | 'tip';

export interface TodayCardSpec {
  id: TodayCardId;
  group: TodayCardGroup;
  kind: TodayCardKind;
  // May stand above the mission.
  lead: boolean;
  // Always above the mission, also over the maximum (safety).
  always?: boolean;
  // The component shows nothing when there is nothing to say, so Vandaag always passes it along. It never stands
  // above the mission, so its place counts nowhere.
  quiet?: true;
}

// The most important first.
export const TODAY_CARD_RANK: readonly TodayCardSpec[] = [
  { id: 'ill', group: 'safety', kind: 'beslissing', lead: true, always: true },
  // Resting heart rate and HRV deviate together for a few mornings.
  { id: 'illnessSign', group: 'safety', kind: 'beslissing', lead: true, always: true },
  // Thunder, storm, heat or avalanche danger on a trek or a long outdoor training: safety, so never behind a tap.
  { id: 'weatherWarning', group: 'safety', kind: 'melding', lead: true, always: true },
  { id: 'morning', group: 'morning', kind: 'beslissing', lead: true },
  // A proposal about the whole plan waits for Akkoord: one row, so the mission stays in view. Without it the plan keeps
  // its old form and nobody notices.
  { id: 'planWaiting', group: 'recovery', kind: 'beslissing', lead: true },
  // Building up after illness: an explanation, no question.
  { id: 'ramp', group: 'recovery', kind: 'melding', lead: true },
  // The most important advice (CoachCard).
  { id: 'advice', group: 'today', kind: 'beslissing', lead: false },
  // How far it still is on a stage day. The mission already says what you walk, so this stays a quiet line.
  { id: 'stagePosition', group: 'today', kind: 'tip', lead: false, quiet: true },
  // A missed training, or a log to link.
  { id: 'missed', group: 'yesterday', kind: 'beslissing', lead: false },
  // "Je deed padel. Hoe telt dit?": the planning does not change until there is an answer.
  { id: 'sportAsk', group: 'yesterday', kind: 'beslissing', lead: false, quiet: true },
  // A proposal that lapsed before there was an answer; the planning does not change.
  { id: 'sportRest', group: 'yesterday', kind: 'melding', lead: false, quiet: true },
  // A fresh install: put the backup back.
  { id: 'freshStart', group: 'upkeep', kind: 'beslissing', lead: true },
  { id: 'backup', group: 'upkeep', kind: 'melding', lead: true },
  // The moment of the automatic backup.
  { id: 'backupDue', group: 'upkeep', kind: 'melding', lead: false },
];

export type AboveMission = 1 | 2 | 'all';
export const ABOVE_MISSION_CHOICES: readonly AboveMission[] = [1, 2, 'all'];
export const ABOVE_MISSION_ADVICE: AboveMission = 1;

// Reads defensively: a backup can come from an older or damaged version.
export function resolveAboveMission(raw: unknown): AboveMission {
  return ABOVE_MISSION_CHOICES.find((c) => c === raw) ?? ABOVE_MISSION_ADVICE;
}

export interface TodayArrangement {
  above: TodayCardId[];
  below: TodayCardId[];
}

// `present` may be in any order.
export function arrangeToday(present: Iterable<TodayCardId>, limit: AboveMission): TodayArrangement {
  const here = new Set(present);
  const max = limit === 'all' ? Infinity : limit;
  const above: TodayCardId[] = [];
  const below: TodayCardId[] = [];
  for (const card of TODAY_CARD_RANK) {
    if (!here.has(card.id)) continue;
    if (card.always || (card.lead && above.length < max)) above.push(card.id);
    else below.push(card.id);
  }
  return { above, below };
}

export const QUIET_TODAY_LINES: readonly TodayCardId[] = TODAY_CARD_RANK.filter((c) => c.quiet).map((c) => c.id);

export const isSafetyCard = (id: TodayCardId): boolean => TODAY_CARD_RANK.some((c) => c.id === id && c.always === true);

// A card that may never stand above always counts as too many; safety may always stand there and uses up the maximum.
// The app map (scripts/app-map/map.mjs) checks the same rule on the real screen.
export function aboveMissionOverflow(above: readonly TodayCardId[], limit: AboveMission): number {
  const spec = new Map(TODAY_CARD_RANK.map((c) => [c.id, c]));
  const never = above.filter((id) => !spec.get(id)?.lead).length;
  if (limit === 'all') return never;
  const safety = above.filter(isSafetyCard).length;
  const plain = above.length - safety - never;
  return never + Math.max(0, plain - Math.max(0, limit - safety));
}

// Never more than two cards above the mission. A stored 'all' reads as two and stays stored as it is, so an older
// backup imports unchanged.
export function capAboveMission(limit: AboveMission): 1 | 2 {
  return limit === 1 ? 1 : 2;
}

// These never stand above the mission, although the ranking allows it: the morning card is a task of today, and the
// backup is not about today.
const QUESTION_UNDER_MISSION: readonly TodayCardId[] = ['morning'];
const NOTICE_UNDER_DAY: readonly TodayCardId[] = ['backup'];

export interface TodayPlacement {
  // Safety always, further at most the limit.
  above: TodayCardId[];
  underMission: TodayCardId[];
  underDay: TodayCardId[];
}

// Adds the placement rules on top of the ranking, which stays the same.
export function placeTodayCards(present: Iterable<TodayCardId>, limit: AboveMission): TodayPlacement {
  const here = [...present];
  const held = new Set<TodayCardId>([...QUESTION_UNDER_MISSION, ...NOTICE_UNDER_DAY]);
  const { above, below } = arrangeToday(here.filter((id) => !held.has(id)), capAboveMission(limit));
  const underMission = QUESTION_UNDER_MISSION.filter((id) => here.includes(id));
  const rest = new Set<TodayCardId>([...below, ...NOTICE_UNDER_DAY.filter((id) => here.includes(id))]);
  return { above: byKind(above), underMission: byKind(underMission), underDay: byKind(TODAY_CARD_RANK.map((c) => c.id).filter((id) => rest.has(id))) };
}

const KIND_ORDER: Record<TodayCardKind, number> = { beslissing: 0, melding: 1, tip: 2 };

export function todayCardKind(id: TodayCardId): TodayCardKind {
  return TODAY_CARD_RANK.find((c) => c.id === id)?.kind ?? 'melding';
}

// Safety first, then what you decide, what you should know and what you may read. The sort is stable, so the ranking
// decides the rest.
function byKind(ids: TodayCardId[]): TodayCardId[] {
  const weight = (id: TodayCardId) => (isSafetyCard(id) ? -1 : KIND_ORDER[todayCardKind(id)]);
  return [...ids].sort((a, b) => weight(a) - weight(b));
}
