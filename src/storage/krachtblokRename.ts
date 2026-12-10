// Opstartstap (I-373): de gemaakte Krachtblok-trainingen (tpl_kb_..., ook verweesde van een eerder blok) krijgen hun
// gymtermen terug (Upper A, Lower A, Full body A) als de opstartstap van I-352 ze Nederlands had gemaakt. Alleen de
// naam en de omschrijving van het sjabloon; het id, de geplande trainingen en de logs blijven zoals ze zijn (historie
// is append-only; I-352 raakte de logs ook niet). Een eigen naam blijft. Idempotent en alleen schrijven als er iets
// verandert. Het is een opstartstap, geen schemastap: de vorm van de opgeslagen gegevens verandert niet, en een back-up
// met Nederlandse namen die terugkomt laat de stap opnieuw lopen.

import { SessionTemplatesRepo } from './database';
import { restoreGeneratedTemplate } from '../engine/krachtblokNames';

export async function restoreKrachtblokGymNames(): Promise<number> {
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
