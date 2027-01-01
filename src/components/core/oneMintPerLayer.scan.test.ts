import { describe, expect, it } from 'vitest';

// At most one filled mint button on every screen and in every sheet. The scan counts the PrimaryButtons and StageBars per
// file; a file with more than one needs a reason here: another state (never on screen together), another step, or a layer of
// its own. The first tab has its own scan (src/pages/todayOneMint.scan.test.ts).
const SOURCES = {
  ...import.meta.glob<string>('/src/pages/**/*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('/src/components/**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};

const REASONS: Record<string, string> = {
  'components/integrations/ImportWizard.tsx': 'per stap één knop',
  'components/today/SessionActionSheet.tsx': 'per stand van het blad één knop',
  'components/forge/exercises/ExerciseLogger.tsx': 'per stand (voorbeeld, rustdag, loggen, klaar) één knop',
  'components/today/TodayMissionCard.tsx': 'per stand van de missie één knop',
  'components/week/RescheduleDialog.tsx': 'voorstel, vraag of geen voorstel: nooit tegelijk',
  'pages/WatchLink.tsx': 'koppelen alleen zonder koppeling; Ontkoppelen en Weghalen alleen als bevestiging na een tik',
  'pages/SoloOnTrail.tsx': 'de tweede Kopiëren staat in het eigen blad Vertrekbrief',
  'components/core/welcome/PermissionWelcome.tsx': 'toestaan of verder: per stap één',
  'components/body/complaints/BodyCheckSheet.tsx': 'opslaan, daarna klaar: per stap één',
  'components/forge/session/SessionChoiceSheet.tsx': 'afronden of hervatten: per stand één',
  'components/forge/exercises/AddOnWeights.tsx': 'twee bladen in één bestand, elk één knop',
  'components/forge/exercises/GymGear.tsx': 'opslaan, daarna begrepen: nooit tegelijk',
  'components/today/briefing/TrainingBriefing.tsx': 'the bar at the bottom has the run, the route or filling in by hand, never two',
  'components/route/RoutePanel.tsx': 'versturen of downloaden, naar of er een horloge is',
  'components/route/start/RouteStartScreen.tsx': 'indoors Klaar, outdoors the route: never on screen together',
  'components/forge/program/BlockEndStory.tsx': 'one bar per page: read on, choose, or close',
  'components/integrations/ActivityFileSheet.tsx': 'kiezen, opslaan of akkoord: per stand één',
  'components/offline/OfflineSheet.tsx': 'with a place it keeps that one, without a place you choose one: never both',
  'components/history/HowDidItGoSheet.tsx': 'bevestigen van een lange duur of opslaan: per stand één',
};

const count = (src: string) => (src.match(/<(PrimaryButton|StageBar)\b/g) ?? []).length;
const key = (path: string) => path.replace(/^\/src\//, '');

describe('at most one filled mint button per layer (rule 5)', () => {
  const files = Object.entries(SOURCES).filter(([p]) => !/\.test\.tsx?$/.test(p)).map(([p, src]) => [key(p), src] as const);

  it('finds the files', () => {
    expect(files.some(([p]) => p === 'pages/Forge.tsx')).toBe(true);
    expect(files.some(([p]) => p === 'components/forge/program/StrengthBlockSheet.tsx')).toBe(true);
  });

  it('every file with a second PrimaryButton has a reason', () => {
    expect(files.filter(([p, src]) => count(src) > 1 && !REASONS[p]).map(([p]) => p)).toEqual([]);
  });

  it('no reason without a second button (the list stays honest)', () => {
    const many = new Set(files.filter(([, src]) => count(src) > 1).map(([p]) => p));
    expect(Object.keys(REASONS).filter((p) => !many.has(p))).toEqual([]);
  });

  it('no mint word in the middle of a sentence; emphasis is semibold in plain ink', () => {
    const word = /[a-z,.] <span[^>]*var\(--color-action\)[^>]*>|var\(--color-action\)[^>]*>[^<]*<\/span>[ ,.][a-z]/;
    expect(files.filter(([, src]) => word.test(src)).map(([p]) => p)).toEqual([]);
  });
});
