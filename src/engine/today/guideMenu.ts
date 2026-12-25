import type { WorkoutPlan } from '../forge/session/workoutPlan';

export type GuideRowId = 'teZwaar' | 'varianten' | 'weken' | 'achtergrond';

export interface GuideRowSpec {
  id: GuideRowId;
  title: string;
  // One fact, one line. Every row opens a sheet on top; no row leaves the guide.
  sub?: string;
}

export interface GuideMenuInput {
  plan?: Pick<WorkoutPlan, 'weeks'>;
  easeOffCount: number;
  modalityCount: number;
  backgroundCount: number;
  hasGear: boolean;
  sourceCount: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function guideMenu(input: GuideMenuInput): GuideRowSpec[] {
  const { plan } = input;
  const rows: GuideRowSpec[] = [];
  if (input.easeOffCount > 0) rows.push({ id: 'teZwaar', title: 'Te zwaar? Zo pas je het aan' });
  if (input.modalityCount > 0) rows.push({ id: 'varianten', title: 'Waar train je het best?', sub: plural(input.modalityCount, 'optie', 'opties') });
  if (plan && plan.weeks.length > 0) {
    const now = plan.weeks.find((w) => w.current);
    rows.push({ id: 'weken', title: 'Deze fase, week voor week', sub: now ? `Week ${now.week} van ${plan.weeks.length}` : undefined });
  }
  if (input.backgroundCount > 0 || input.hasGear || input.sourceCount > 0) {
    const parts = [
      input.backgroundCount > 0 ? plural(input.backgroundCount, 'deel', 'delen') : '',
      input.sourceCount > 0 ? plural(input.sourceCount, 'bron', 'bronnen') : '',
    ].filter(Boolean);
    rows.push({ id: 'achtergrond', title: 'Achtergrond en bronnen', sub: parts.length > 0 ? parts.join(', ') : undefined });
  }
  return rows;
}
