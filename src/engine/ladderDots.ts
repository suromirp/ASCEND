import type { SkillStepView } from './goalReadinessFor';

// De trap als stippen (docs/visie/Ontwerp Ascend en Logboek minimaal.md, Vaardigheid en Algemeen sterk): één stip per
// stap tot de doelstap. Past de hele trap niet (meer dan DOTS_FIT stappen), dan de laatste vijf voor je stap van nu en
// alles erna, met "…" vooraan. Alleen weergave van wat skillReadinessFor en generalReadinessFor al zeggen.

export const DOTS_FIT = 10;
const BEFORE = 5;

export type DotState = 'cleared' | 'current' | 'ahead' | 'target';

export interface LadderDots {
  dots: { step: number; state: DotState }[];
  // Er staan stappen voor de eerste stip die niet getoond worden.
  clipped: boolean;
}

export function ladderDots(steps: readonly SkillStepView[], fit = DOTS_FIT): LadderDots {
  const all = steps.map((s) => ({
    step: s.step,
    state: (s.status === 'cleared' ? 'cleared' : s.status === 'current' ? 'current' : s.target ? 'target' : 'ahead') as DotState,
  }));
  if (all.length <= fit) return { dots: all, clipped: false };
  // Zonder stap van nu telt de eerste open stap; is alles gehaald, de laatste.
  let anchor = all.findIndex((d) => d.state === 'current');
  if (anchor < 0) {
    const open = all.findIndex((d) => d.state !== 'cleared');
    anchor = open >= 0 ? open : all.length - 1;
  }
  const start = Math.max(0, anchor - BEFORE);
  return { dots: all.slice(start), clipped: start > 0 };
}

// Wat een schermlezer bij een rij hoort: de stap van nu op het totaal, en wat eronder staat.
export function ladderRowLabel(name: string, steps: readonly SkillStepView[], below: string): string {
  const at = steps.find((s) => s.status === 'current');
  const cleared = steps.filter((s) => s.status === 'cleared').length;
  const where = at ? `stap ${at.step} van ${steps.length}` : `${cleared} van ${steps.length} gehaald`;
  return `${name}, ${where}. ${below}`;
}
