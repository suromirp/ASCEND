import { settingsText } from '../../text/settings';
import { watchText } from '../../text/watch';
import { OLD_PAGE_IDS, isSettingsPageId, settingsPageTitle } from '../../data/settingsLayout';

// What is on screen while a lazy page loads: its own heading and one empty card, so that the app is never blank.
// `tab` is the high sky of a tab, `settings` the low sky without the gear, `page` the low sky with a back button.
export interface PageLoadingHeading {
  kind: 'tab' | 'settings' | 'page';
  eyebrow?: string;
  title: string;
}

const PAGES: { path: string; prefix?: boolean; eyebrow: string; title: string }[] = [
  { path: '/lichaam', prefix: true, eyebrow: 'Lichaam', title: 'Lichaam' },
  { path: '/koppelen/horloge', eyebrow: settingsText.groups.body, title: watchText.link.pageTitle },
  { path: '/koppelen/macrofactor', eyebrow: settingsText.groups.body, title: 'Gewicht uit MacroFactor' },
  { path: '/bronnen', eyebrow: 'Kennis', title: 'Bronnen' },
  { path: '/plekken', eyebrow: 'Gidsen', title: 'Trainingsplekken' },
  { path: '/weer', eyebrow: 'Buiten', title: 'Weer en kleding' },
  { path: '/forge', eyebrow: 'Stand', title: 'Forge' },
  { path: '/reis/paklijst', eyebrow: 'Reis', title: 'Paklijst' },
  { path: '/reis', eyebrow: 'Reis', title: 'Reisplanner' },
  { path: '/etappes', eyebrow: 'Reis', title: 'Etappes' },
  { path: '/onderweg', eyebrow: 'Reis', title: 'Alleen onderweg' },
  { path: '/kennis', prefix: true, eyebrow: 'Gidsen', title: 'Kennisbank' },
  { path: '/stretches', prefix: true, eyebrow: 'Lichaam', title: 'Lichaam' },
];

export function pageLoadingHeading(pathname: string): PageLoadingHeading {
  if (pathname === '/stand') return { kind: 'tab', title: 'Je stand' };
  if (pathname === '/more/planning/sporten') return { kind: 'settings', eyebrow: settingsText.groups.week, title: 'Sporten' };
  if (pathname === '/more/planning/hoeveel') return { kind: 'settings', eyebrow: settingsText.groups.week, title: 'Hoeveel per soort' };
  if (pathname === '/more' || pathname.startsWith('/more/')) {
    const raw = pathname.split('/')[2];
    const id = OLD_PAGE_IDS[raw] ?? raw;
    return isSettingsPageId(id) ? { kind: 'settings', eyebrow: 'Instellingen', title: settingsPageTitle(id) } : { kind: 'settings', eyebrow: 'Meer', title: 'Instellingen' };
  }
  const page = PAGES.find((p) => pathname === p.path || (p.prefix && pathname.startsWith(`${p.path}/`)));
  return page ? { kind: 'page', eyebrow: page.eyebrow, title: page.title } : { kind: 'page', title: 'ASCEND' };
}
