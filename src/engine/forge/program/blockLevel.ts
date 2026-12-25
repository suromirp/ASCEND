// The level a block counts with in the wizard. A new block takes the level of today. An adjusted one keeps its own, or
// another length alone would give somebody other exercises because a few trainings were logged since.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { STRENGTH_PARTS, type StrengthPart } from '../../../data/strengthMilestones';
import { STARTER_RPE } from './aimPrescription';
import { levelEntry, levelNow, levelsByPart, resolveLevelMode, startsWithStrength } from './strengthLevel';
import type { DraftContext } from './strengthBlockDraft';
import type { LevelEntry } from './strengthSettings/levelHistory';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

// An older entry has only its day; one of the day of the Akkoord itself then counts as before it. Without a known
// moment of the Akkoord the block keeps its level.
const isAfter = (e: LevelEntry, accepted: string | undefined): boolean =>
  !!accepted && (e.at ? Date.parse(e.at) > Date.parse(accepted) : e.from > accepted.slice(0, 10));

export function blockLevelFor(args: {
  model: StrengthSettings | undefined;
  logs: readonly SessionLog[];
  today: string;
  /** The running block, when the draft adjusts it. */
  adjusts?: StrengthProgramStrategy | undefined;
  templates: readonly SessionTemplate[];
}): Pick<DraftContext, 'blockLevel' | 'starter'> {
  const { model, logs, today, adjusts, templates } = args;
  // The trainings of the standard plan are no block of the wizard, so a layout chosen for them is new.
  if (!adjusts?.generated) return { blockLevel: levelsByPart(model, logs, today), starter: startsWithStrength(model, logs, today) };
  const plan = model?.forgePlan?.[adjusts.id];
  const stored = plan?.level;
  const byPart = resolveLevelMode(model?.levelMode) === 'onderdeel';
  // Your own answer goes first. A level from a milestone waits for the next block, and then an answer you gave since the
  // Akkoord on this block still counts. A block from before the level was stored counted with Gevorderd.
  const levelOf = (part: StrengthPart) => {
    const { entry } = levelNow(model, logs, today, byPart ? part : undefined);
    if (entry && entry.source !== 'voorstel') return entry.level;
    const mine = model?.levelHistory?.filter((e) => e.source !== 'voorstel');
    const own = (byPart ? levelEntry(mine, part) : undefined) ?? levelEntry(mine);
    return (own && (!stored || isAfter(own, plan?.acceptedAt)) ? own.level : undefined) ?? stored?.[part] ?? 'gevorderd';
  };
  const blockLevel = { boven: levelOf('boven'), benen: levelOf('benen') };
  const slots = templates.filter((t) => adjusts.sessionTemplateIds.includes(t.id)).flatMap((t) => t.exercises ?? []);
  const careful = slots.length > 0 && slots.every((s) => s.rpe === STARTER_RPE);
  return { blockLevel, starter: careful && STRENGTH_PARTS.every((p) => blockLevel[p] === 'beginner') };
}
