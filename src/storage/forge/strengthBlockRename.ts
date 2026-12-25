// Boot step: gives the generated trainings (tpl_kb_) their gym terms back (Upper A, Lower A) where an earlier boot
// step had made them Dutch. It touches only the name and description of the template, never an own name, a planned
// session or a log. A boot step and not a schema step, because the stored shape stays the same and a restored backup
// with Dutch names has to go through it again. Running it twice changes nothing.

import { SessionTemplatesRepo } from '../core/database';
import { restoreGeneratedTemplate } from '../../engine/forge/program/strengthBlockNames';

export async function restoreStrengthBlockGymNames(): Promise<number> {
  const all = await SessionTemplatesRepo.getAll();
  let changed = 0;
  for (const t of all) {
    const next = restoreGeneratedTemplate(t);
    if (!next) continue;
    await SessionTemplatesRepo.put(next);
    changed += 1;
  }
  return changed;
}
