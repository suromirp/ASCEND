// Calculation values and limits: the app picks them, so they are out of sight on the settings pages and in the search
// field (decision 2026-12-23-fewer-settings.md). The stored value keeps working. Someone who once chose
// something else than the advice keeps seeing that row, with the label and the way back. Bringing one back is removing
// its line. Every id here needs a rule in diff/, or a changed value could not stay in sight. No id that is the only off switch of
// a card or notice, or that decides what leaves the phone or goes into a backup.

import type { AdviceSettings } from './diff/diffTypes';
import { ADVICE_SPECS } from './settingsDiff';

export const FIXED_SETTINGS: readonly string[] = [
  // Planning
  'sport-voorstel', 'test-stilstaan', 'drempel-uit-test', 'week-na-keuze', 'sport-duur', 'vakantie-schuiven',
  'vakantie-achteraf', 'vakantie-opzij', 'niet-doorgegaan-dagen', 'bijvullen-extra', 'bijvullen-boven',
  // Goal
  'klaar-weging', 'klaar-groei', 'klaar-marge',
  // Forge
  'forge-uitleg-open', 'forge-rust-wissel', 'standen-onthouden', 'forge-samenvoegen-grens', 'forge-sets',
  'forge-vermoeidheid', 'forge-tussen-oefeningen', 'forge-pauze', 'forge-sets-per-training', 'forge-benen-sparen',
  'forge-lichte-week-max', 'forge-rustig-terug-dagen', 'forge-opbouw-stap', 'forge-lichte-week-sets',
  'forge-minder-nadruk', 'forge-niveau-stand', 'forge-bereik', 'forge-schatting', 'forge-inkorten', 'forge-concept',
  'forge-opwarmset-later', 'forge-gelaten-doel',
  // Body
  'gewichtstrend', 'gewicht-eigen', 'vroeg-ziek-een', 'oordeel-marge', 'oordeel-zwaarte', 'oordeel-drift',
  'hartslag-gat', 'tempo-stukken',
  // Today and notices
  'lichterbenen-hoe', 'kaart-bewaren', 'wandel-afstand', 'route-voorrang',
  'langer-voor-hoogte', 'lus-langer', 'rondje-lengte', 'hoogte-twijfel', 'route-wind', 'route-bij-plek', 'loop-efficientie', 'loop-langedagen', 'loop-berg', 'loop-vorm', 'borstband',
  'loopvorm-cadans', 'loopvorm-grondcontact', 'loopvorm-staplengte',
  'loopvorm-oscillatie', 'loopvorm-balans',
  // Connections
  'horloge-eigen-workout', 'horloge-wandel-hartslag', 'korte-test-horloge',
  // Data
  'voorstellen-opruimen',
];

// A list with one option is no choice.
const SINGLE_OPTION: readonly string[] = ['datavelden-model'];

const FIXED = new Set(FIXED_SETTINGS);

export function isOutOfSight(id: string, settings: AdviceSettings): boolean {
  if (SINGLE_OPTION.includes(id)) return true;
  return FIXED.has(id) && !ADVICE_SPECS.some((s) => s.id === id && s.differs(settings));
}
