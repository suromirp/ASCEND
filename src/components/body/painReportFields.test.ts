import { describe, expect, it } from 'vitest';
import { PAIN_AREA_OPTIONS } from '../../data/bodyAreas';
import { painWhereMissing } from '../history/logForm/formRules';
import fieldsSrc from './PainReportFields.tsx?raw';
import loggerSrc from '../forge/exercises/ExerciseLogger.tsx?raw';
import sheetSrc from '../history/HowDidItGoSheet.tsx?raw';
import watchSrc from '../integrations/WatchAskSheet.tsx?raw';
import finishSrc from '../forge/session/FinishSheet.tsx?raw';
import partsSrc from '../history/logForm/LogFormParts.tsx?raw';

// Pain without a spot must never be stored silently as no pain.
describe('Pijn Ja always asks where', () => {
  it('Ja without a place is no answer; Nee, nog niets or Ja with a place is', () => {
    expect(painWhereMissing(true, [])).toBe(true);
    expect(painWhereMissing(true, [{ area: 'Knie', score: 3 }])).toBe(false);
    expect(painWhereMissing(false, [])).toBe(false);
    expect(painWhereMissing(undefined, [])).toBe(false);
  });

  it('the field asks Waar? in amber', () => {
    expect(fieldsSrc).toContain('Waar? Tik de plek aan.');
    expect(fieldsSrc).toMatch(/missing && <p[^>]*color: 'var\(--color-warning\)'/);
  });

  it('every form with the pain question keeps Opslaan off while the place is missing', () => {
    expect(partsSrc).toContain('onWhereMissing={form.setPainWhereMissing}');
    expect(loggerSrc).toContain('|| form.painWhereMissing');
    expect(sheetSrc).toContain('|| form.painWhereMissing');
    expect(watchSrc).toContain('onWhereMissing={setPainWhere}');
    expect(watchSrc).toContain('disabled={busy || painWhere}');
    expect(finishSrc).toContain('onWhereMissing={setPainWhere}');
    expect(finishSrc).toContain('tooShort || painWhere');
  });

  it('the shoulder and other places on the upper body are included', () => {
    for (const p of ['Schouder', 'Elleboog', 'Pols', 'Nek', 'Bovenrug']) expect(PAIN_AREA_OPTIONS).toContain(p);
  });
});
