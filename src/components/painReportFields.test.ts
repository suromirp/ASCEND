import { describe, expect, it } from 'vitest';
import { PAIN_AREA_OPTIONS } from '../data/bodyAreas';
import { painWhereMissing } from './logForm/formRules';
import fieldsSrc from './PainReportFields.tsx?raw';
import loggerSrc from './ExerciseLogger.tsx?raw';
import sheetSrc from './HowDidItGoSheet.tsx?raw';
import watchSrc from './WatchAskSheet.tsx?raw';
import finishSrc from './forge/FinishSheet.tsx?raw';
import partsSrc from './logForm/LogFormParts.tsx?raw';

// I-243: Pijn Ja zonder plek werd stil als "geen pijn" opgeslagen.
describe('Pijn Ja vraagt altijd waar', () => {
  it('Ja zonder plek is geen antwoord; Nee, nog niets of Ja met een plek wel', () => {
    expect(painWhereMissing(true, [])).toBe(true);
    expect(painWhereMissing(true, [{ area: 'Knie', score: 3 }])).toBe(false);
    expect(painWhereMissing(false, [])).toBe(false);
    expect(painWhereMissing(undefined, [])).toBe(false);
  });

  it('het veld vraagt Waar? in amber', () => {
    expect(fieldsSrc).toContain('Waar? Tik de plek aan.');
    expect(fieldsSrc).toMatch(/missing && <p[^>]*color: 'var\(--color-warning\)'/);
  });

  it('elk formulier met de pijnvraag zet Opslaan uit zolang de plek ontbreekt', () => {
    expect(partsSrc).toContain('onWhereMissing={form.setPainWhereMissing}');
    expect(loggerSrc).toContain('|| form.painWhereMissing');
    expect(sheetSrc).toContain('|| form.painWhereMissing');
    expect(watchSrc).toContain('onWhereMissing={setPainWhere}');
    expect(watchSrc).toContain('disabled={busy || painWhere}');
    expect(finishSrc).toContain('onWhereMissing={setPainWhere}');
    expect(finishSrc).toContain('tooShort || painWhere');
  });

  it('de schouder en andere plekken aan het bovenlichaam staan erbij', () => {
    for (const p of ['Schouder', 'Elleboog', 'Pols', 'Nek', 'Bovenrug']) expect(PAIN_AREA_OPTIONS).toContain(p);
  });
});
