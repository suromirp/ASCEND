import { describe, expect, it } from 'vitest';
import todaySrcMain from './Today.tsx?raw';
import todaySrcSheets from './TodaySheets.tsx?raw';

const todaySrc = todaySrcMain + todaySrcSheets;

// At most one filled mint button (PrimaryButton) on Vandaag, the mission's (2026-11-12-mission-card.md). This scan
// reads which parts Vandaag draws and demands a reason for each with a PrimaryButton: it is the mission, the button
// is only in a sheet, or Vandaag quiets it. A new card with a filled button fails until it picks a place. Limit:
// it reads only the function with the component's own name, so a button in a child without its own head or in
// another file is missed. scripts/app-map/map.mjs counts the buttons at run time.
const sources = import.meta.glob('../components/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

// The mission itself: exactly one of these takes its place. The welcome stands instead of Vandaag.
const MISSION = new Set(['TodayMissionCard', 'QuietDayCard', 'DoneTodayCard', 'StartWelcome']);
// The button is only in a sheet the card opens (its own layer).
const IN_SHEET = new Set([
  'AdHocLogSheet', 'CoachCard', 'DailyStretchCard', 'ExerciseLogger', 'JourneyWeekCard', 'NotFitLink', 'ProposalSheet',
  'RescheduleDialog', 'SessionActionSheet', 'WatchAskSheet', 'WeekReviewCard', 'WeightReminder',
]);
// Vandaag passes a quiet state: the button is outlined next to the mission.
const QUIETED: Record<string, RegExp> = {
  IllnessStatusCard: /<IllnessStatusCard quiet=\{missionMint\} \/>/g,
  FreshStartCard: /<FreshStartCard state=\{freshStart\} quiet=\{missionMint \|\| !!illness\} \/>/,
  WatchActivityCard: /<WatchActivityCard quiet \/>/,
  ScheduleAnomalyCard: /<ScheduleAnomalyCard quiet \/>/,
};

function importsOfToday(): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of todaySrc.matchAll(/import \{([^}]*)\} from '\.\.\/components\/([^']+)'/g)) {
    for (const raw of m[1].split(',')) {
      const name = raw.replace(/\btype\b/, '').trim();
      if (name) map.set(name, `../components/${m[2]}.tsx`);
    }
  }
  return map;
}

// The function of a component in its file, up to the next top-level function.
function bodyOf(src: string, name: string): string {
  const start = src.search(new RegExp(`\\nexport function ${name}\\b`));
  if (start < 0) return src;
  const next = src.slice(start + 1).search(/\n(export )?function [A-Z]/);
  return next < 0 ? src.slice(start) : src.slice(start, start + 1 + next);
}

describe('Vandaag: at most one filled mint button (rule 5)', () => {
  const imports = importsOfToday();
  const used = [...new Set([...todaySrc.matchAll(/<([A-Z][A-Za-z]+)[\s/>]/g)].map((m) => m[1]))].filter((n) => imports.has(n));

  it('reads the parts of Vandaag', () => {
    expect(used).toContain('TodayMissionCard');
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter((name) => !sources[imports.get(name)!]), 'no source found').toEqual([]);
  });

  it('every part with a filled button is the mission, is in a sheet, or is made quiet', () => {
    const unexplained = used.filter((name) => {
      const src = sources[imports.get(name)!];
      if (!src || !bodyOf(src, name).includes('<PrimaryButton')) return false;
      return !MISSION.has(name) && !IN_SHEET.has(name) && !(name in QUIETED);
    });
    expect(unexplained).toEqual([]);
  });

  it('a part that is made quiet also really gets the quiet state passed on', () => {
    for (const [name, re] of Object.entries(QUIETED)) expect(todaySrc, name).toMatch(re);
  });

  it('a card that can be quiet then picks an outlined button instead of a filled one', () => {
    for (const name of ['IllnessStatusCard', 'FreshStartCard', 'WatchActivityCard', 'ScheduleAnomalyCard']) {
      const src = sources[imports.get(name)!];
      expect(src, name).toMatch(/quiet\s*(\?|&&)[\s\S]{0,200}?<SecondaryButton/);
    }
  });

  it('the mission card has one button per state: the filled buttons exclude each other', () => {
    const card = sources['../components/today/TodayMissionCard.tsx'];
    // The three PrimaryButtons are in one view.button chain; "Verplaatsen" and "Niet fit" are outlined buttons.
    expect(card).toMatch(/view\.button === 'elsewhere' \?[\s\S]*?view\.button === 'start' \?[\s\S]*?<PrimaryButton[\s\S]*?view\.button === 'briefing' \?[\s\S]*?<PrimaryButton[\s\S]*?\) : \([\s\S]*?<PrimaryButton/);
    expect(card).toContain('<MissionAction icon="verplaatst" onClick={() => setShowMove(true)}>{notFitText.move}</MissionAction>');
    expect(card).toContain('<MissionAction icon="lichaam" onClick={() => setShowNotFit(true)}>{notFitText.button}</MissionAction>');
    // The two are outlined and never a filled button: a fourth PrimaryButton would be a second mint.
    const action = card.slice(card.indexOf('function MissionAction('), card.indexOf('export function TodayMissionCard'));
    expect(action).toContain('border');
    expect(action).not.toMatch(/PrimaryButton|bg-mint|bg-accent/);
    expect(card.match(/<PrimaryButton/g)).toHaveLength(3);
    expect(card).not.toContain('<NotFitLink');
  });

  it('the mission appears once, with the cards in their place around the mission', () => {
    expect(todaySrc.match(/\{missionCard\}/g)).toHaveLength(1);
    expect(todaySrc).toContain('const missionMint = ');
  });
});
