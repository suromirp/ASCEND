// The texts of a language other than Dutch, each language one chunk that loads only when it is chosen. A language
// gets a collector `all.<code>.ts` beside this file; nothing else has to know it.
import type { Language, Texts } from './language';

const COLLECTORS = import.meta.glob<Texts>('./all.*.ts', { import: 'texts' });

export function loadTexts(code: Language): Promise<Texts> {
  const load = COLLECTORS[`./all.${code}.ts`];
  return load ? load() : Promise.reject(new Error(`No texts for ${code}`));
}
