import type { Exercise, ExerciseGuide } from '../../../models/exercise';

/** Always visible under "In het kort", never behind "Lees verder". */
export const GUIDE_CARE = 'Doet het pijn, stop dan en vraag een arts of fysiotherapeut.';

export interface GuideLink {
  id: string;
  name: string;
}

export function guideLinks(guide: ExerciseGuide, byId: (id: string) => Exercise | undefined): { easier: GuideLink | null; harder: GuideLink | null } {
  const link = (id: string | undefined): GuideLink | null => {
    const e = id ? byId(id) : undefined;
    return e ? { id: e.id, name: e.name } : null;
  };
  return { easier: link(guide.easier), harder: link(guide.harder) };
}

function readMoreText(guide: ExerciseGuide): string[] {
  return [guide.setup, guide.movement, guide.tempo, ...guide.mistakes.flatMap((m) => [m.fault, m.fix])];
}

export function readMoreWords(guide: ExerciseGuide): number {
  return readMoreText(guide).join(' ').split(/\s+/).filter(Boolean).length;
}
