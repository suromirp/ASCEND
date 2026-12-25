import { describe, expect, it } from 'vitest';
import { pageLoadingHeading } from './pageLoading';

describe('the heading of the loading state of a lazily loaded page', () => {
  it('Stand gets the high sky with the title of the tab', () => {
    expect(pageLoadingHeading('/stand')).toEqual({ kind: 'tab', title: 'Je stand' });
  });

  it('Instellingen and the groups get the low sky without a cog', () => {
    expect(pageLoadingHeading('/more')).toEqual({ kind: 'settings', eyebrow: 'Meer', title: 'Instellingen' });
    expect(pageLoadingHeading('/more/forge')).toEqual({ kind: 'settings', eyebrow: 'Instellingen', title: 'Kracht' });
    expect(pageLoadingHeading('/more/planning/sporten')).toEqual({ kind: 'settings', eyebrow: 'Mijn week', title: 'Sporten' });
    expect(pageLoadingHeading('/more/planning/hoeveel')).toEqual({ kind: 'settings', eyebrow: 'Mijn week', title: 'Hoeveel per soort' });
    expect(pageLoadingHeading('/more/bestaat-niet')).toEqual({ kind: 'settings', eyebrow: 'Meer', title: 'Instellingen' });
  });

  it('the separate pages get their own subheading and title', () => {
    expect(pageLoadingHeading('/kennis')).toEqual({ kind: 'page', eyebrow: 'Gidsen', title: 'Kennisbank' });
    expect(pageLoadingHeading('/kennis/hoogte')).toEqual({ kind: 'page', eyebrow: 'Gidsen', title: 'Kennisbank' });
    expect(pageLoadingHeading('/lichaam/knie')).toEqual({ kind: 'page', eyebrow: 'Lichaam', title: 'Lichaam' });
    expect(pageLoadingHeading('/forge')).toEqual({ kind: 'page', eyebrow: 'Stand', title: 'Forge' });
    expect(pageLoadingHeading('/reis/paklijst')).toEqual({ kind: 'page', eyebrow: 'Reis', title: 'Paklijst' });
  });

  it('an unknown address still gets a sky, with the name of the app', () => {
    expect(pageLoadingHeading('/iets')).toEqual({ kind: 'page', title: 'ASCEND' });
  });
});
