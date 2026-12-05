// ASCEND: Akkoord op een Krachtblok, alles of niets (Krachtblok-wizard 5.4 en randgeval R12). De volgorde: eerst de
// gemaakte trainingen, dan je doel en niveaus in de instellingen, dan het blok zelf via activateStrengthProgram (dat
// het voorstel vers rekent en de planning schrijft). Mislukt een stap, dan gaat wat al geschreven was terug: de
// instellingen naar hoe ze waren en de net gemaakte trainingen weg (daar wijst nog niets naar). Er staat dus nooit
// een half blok.
//
// IndexedDB kent geen transactie over deze winkels heen en activateStrengthProgram is een functie van de app (React),
// dus de schrijfacties komen van buiten (`deps`). Zo test krachtblokAccept.test.ts het met een opslag die halverwege
// faalt. activateStrengthProgram geeft false terug voor het iets schrijft; gooit hij een fout, dan kan hij al deels
// geschreven hebben (zie het werkbriefje Forge).

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import type { StrengthSettings } from '../engine/strengthSettings';

export interface KrachtblokAcceptDeps {
  putTemplate: (t: SessionTemplate) => Promise<unknown>;
  deleteTemplate: (id: string) => Promise<unknown>;
  // Schrijft `settings.strengthModel` in zijn geheel (ook terug naar hoe het was).
  writeStrengthModel: (model: StrengthSettings | undefined) => Promise<unknown>;
  activate: (strategy: StrengthProgramStrategy) => Promise<boolean>;
}

export interface KrachtblokAcceptInput {
  // De gemaakte trainingen (engine/krachtblokDraft.ts#draftTemplates); leeg bij "houden".
  templates: readonly SessionTemplate[];
  strategy: StrengthProgramStrategy;
  // De instellingen na Akkoord (draftStrengthModel) en zoals ze nu zijn.
  strengthModel: StrengthSettings;
  previousModel: StrengthSettings | undefined;
}

export type KrachtblokAcceptResult = { saved: true } | { saved: false; undone: boolean; note: string };

export const ACCEPT_FAILED = 'Je blok is niet opgeslagen. Er is niets veranderd.';
export const ACCEPT_FAILED_HALF = 'Je blok is niet opgeslagen, en terugzetten lukte niet helemaal. Open het Krachtblok opnieuw.';

export async function acceptKrachtblok(input: KrachtblokAcceptInput, deps: KrachtblokAcceptDeps): Promise<KrachtblokAcceptResult> {
  const written: string[] = [];
  let settingsWritten = false;
  try {
    for (const t of input.templates) {
      await deps.putTemplate(t);
      written.push(t.id);
    }
    await deps.writeStrengthModel(input.strengthModel);
    settingsWritten = true;
    if (await deps.activate(input.strategy)) return { saved: true };
  } catch {
    // Valt door naar terugzetten.
  }
  let undone = true;
  if (settingsWritten) {
    try {
      await deps.writeStrengthModel(input.previousModel);
    } catch {
      undone = false;
    }
  }
  for (const id of [...written].reverse()) {
    try {
      await deps.deleteTemplate(id);
    } catch {
      undone = false;
    }
  }
  return { saved: false, undone, note: undone ? ACCEPT_FAILED : ACCEPT_FAILED_HALF };
}
