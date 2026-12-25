import { describe, expect, it } from 'vitest';
import { routeFromNativeShortcut, wantsLogShortcut, wantsMorningLink, withoutShortcut } from './shortcutAction';

describe('routeFromNativeShortcut', () => {
  it('turns the addresses of the Android shortcuts into hash routes', () => {
    expect(routeFromNativeShortcut('app.ascend.training://open/vandaag')).toBe('/');
    expect(routeFromNativeShortcut('app.ascend.training://open/week')).toBe('/week');
    expect(routeFromNativeShortcut('app.ascend.training://open/logboek')).toBe('/history');
    expect(routeFromNativeShortcut('app.ascend.training://open/afvinken')).toBe('/?actie=afvinken');
  });
  it('ignores everything else', () => {
    expect(routeFromNativeShortcut('https://localhost/week')).toBeNull();
    expect(routeFromNativeShortcut('app.ascend.training://open/onbekend')).toBeNull();
    expect(routeFromNativeShortcut('')).toBeNull();
  });
  it('finds nothing through the prototype', () => {
    for (const name of ['constructor', 'tostring', 'hasownproperty', 'valueof']) {
      expect(routeFromNativeShortcut(`app.ascend.training://open/${name}`)).toBeNull();
    }
  });
});

describe('shortcut tick off', () => {
  it('recognises the action with or without a question mark', () => {
    expect(wantsLogShortcut('?actie=afvinken')).toBe(true);
    expect(wantsLogShortcut('actie=afvinken')).toBe(true);
  });
  it('ignores another or missing action', () => {
    expect(wantsLogShortcut('')).toBe(false);
    expect(wantsLogShortcut('?actie=iets')).toBe(false);
    expect(wantsLogShortcut('?x=1')).toBe(false);
  });
  it('removes only the action', () => {
    expect(withoutShortcut('?actie=afvinken')).toBe('');
    expect(withoutShortcut('?x=1&actie=afvinken')).toBe('?x=1');
  });
});

describe('the morning notice opens Vandaag', () => {
  it('recognises the action ochtend and not the tick off action', () => {
    expect(wantsMorningLink('?actie=ochtend')).toBe(true);
    expect(wantsMorningLink('?actie=afvinken')).toBe(false);
    expect(wantsLogShortcut('?actie=ochtend')).toBe(false);
    expect(wantsMorningLink('')).toBe(false);
  });
  it('removes the action and leaves the rest', () => {
    expect(withoutShortcut('?actie=ochtend')).toBe('');
  });
});
