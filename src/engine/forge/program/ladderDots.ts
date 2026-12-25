import type { SkillStepView } from '../../goals/goalReadinessFor';

// The ladder as dots: one per step up to the target step. When it does not fit (more than DOTS_FIT steps), only the
// last five before your current step and everything after it, with "…" in front.

const DOTS_FIT = 10;
const BEFORE = 5;

export type DotState = 'cleared' | 'current' | 'ahead' | 'target';

export interface LadderDots {
  dots: { step: number; state: DotState }[];
  /** There are steps before the first dot that are not shown. */
  clipped: boolean;
}

export function ladderDots(steps: readonly SkillStepView[], fit = DOTS_FIT): LadderDots {
  const all = steps.map((s) => ({
    step: s.step,
    state: (s.status === 'cleared' ? 'cleared' : s.status === 'current' ? 'current' : s.target ? 'target' : 'ahead') as DotState,
  }));
  if (all.length <= fit) return { dots: all, clipped: false };
  // Without a current step the first open one counts; when everything is reached, the last.
  let anchor = all.findIndex((d) => d.state === 'current');
  if (anchor < 0) {
    const open = all.findIndex((d) => d.state !== 'cleared');
    anchor = open >= 0 ? open : all.length - 1;
  }
  const start = Math.max(0, anchor - BEFORE);
  return { dots: all.slice(start), clipped: start > 0 };
}

/** What a screen reader hears for a row: the current step out of the total, and what is below it. */
export function ladderRowLabel(name: string, steps: readonly SkillStepView[], below: string): string {
  const at = steps.find((s) => s.status === 'current');
  const cleared = steps.filter((s) => s.status === 'cleared').length;
  const where = at ? `stap ${at.step} van ${steps.length}` : `${cleared} van ${steps.length} gehaald`;
  return `${name}, ${where}. ${below}`;
}
