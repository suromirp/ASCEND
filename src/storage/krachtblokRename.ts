// Opstartstap (I-352): de gemaakte Krachtblok-trainingen (tpl_kb_...) krijgen Nederlandse namen. Alleen de naam en de
// omschrijving van het sjabloon; het id, de geplande trainingen en de logs blijven zoals ze zijn (historie is
// append-only). Idempotent en alleen schrijven als er iets verandert. Het is een opstartstap, geen schemastap: de
// vorm van de opgeslagen gegevens verandert niet, en een oude back-up die terugkomt laat de stap opnieuw lopen.

import { SessionTemplatesRepo } from './database';
import { renameGeneratedTemplate } from '../engine/krachtblokNames';

export async function renameKrachtblokTemplates(): Promise<number> {
  const all = await SessionTemplatesRepo.getAll();
  let changed = 0;
  for (const t of all) {
    const next = renameGeneratedTemplate(t);
    if (!next) continue;
    await SessionTemplatesRepo.put(next);
    changed += 1;
  }
  return changed;
}
