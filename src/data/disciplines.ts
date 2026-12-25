import { SPORTS } from './sports';
import type { Discipline } from '../models/disciplines';

/** The values live here and the type in models/disciplines.ts, so models/ only imports types. */
export const DISCIPLINE_LABEL = Object.fromEntries(SPORTS.map((s) => [s.id, s.disciplineLabel])) as Record<Discipline, string>;

export const DISCIPLINE_OPTIONS = Object.keys(DISCIPLINE_LABEL) as Discipline[];

export function disciplineLabel(discipline: string | undefined): string | undefined {
  if (!discipline) return undefined;
  return DISCIPLINE_LABEL[discipline as Discipline] ?? discipline;
}
