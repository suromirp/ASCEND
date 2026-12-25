import { describe, expect, it } from 'vitest';
import { resolveFigure, resolveFigureSetting } from './figureSettings';

describe('the setting Figuur', () => {
  it('without a choice Automatisch applies', () => {
    expect(resolveFigureSetting(undefined)).toBe('auto');
    expect(resolveFigureSetting({})).toBe('auto');
    expect(resolveFigureSetting({ figure: 'rommel' })).toBe('auto');
    expect(resolveFigureSetting({ figure: 42 })).toBe('auto');
  });

  it('a choice of your own goes first, also if the connection knows otherwise', () => {
    expect(resolveFigure({ figure: 'vrouw' }, 'man')).toEqual({ setting: 'vrouw', figure: 'vrouw', source: 'chosen' });
    expect(resolveFigure({ figure: 'man' })).toEqual({ setting: 'man', figure: 'man', source: 'chosen' });
  });

  it('Automatisch takes it over from the connection', () => {
    expect(resolveFigure({}, 'vrouw')).toEqual({ setting: 'auto', figure: 'vrouw', source: 'linked' });
  });

  it('Automatisch falls back on Man without a connection', () => {
    expect(resolveFigure({})).toEqual({ setting: 'auto', figure: 'man', source: 'fallback' });
    expect(resolveFigure({}, null)).toEqual({ setting: 'auto', figure: 'man', source: 'fallback' });
  });
});
