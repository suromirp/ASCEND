import { describe, expect, it } from 'vitest';
import { calAcceptedOf } from './forgeDraft';

const noRows = { exercises: [{ rows: [{ id: 'a:1' }] }] } as never;
const withCal = { exercises: [{ rows: [{ id: 'a:aijk' }] }] } as never;

describe('calAcceptedOf', () => {
  it('reads the saved Akkoord even when Lichter took the calibration set out of the rows', () => {
    expect(calAcceptedOf({ ...(noRows as object), calAccepted: true } as never)).toBe(true);
  });
  it('falls back to the rows for a draft without the field', () => {
    expect(calAcceptedOf(noRows)).toBe(false);
    expect(calAcceptedOf(withCal)).toBe(true);
    expect(calAcceptedOf(undefined)).toBe(false);
  });
  it('a calibration set in the rows always counts as accepted', () => {
    expect(calAcceptedOf({ ...(withCal as object), calAccepted: false } as never)).toBe(true);
  });
});
