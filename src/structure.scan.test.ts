import { describe, expect, it } from 'vitest';

// Layer direction: a layer may only import from the layers listed here. Imports that break it today are in KNOWN
// below; that list only shrinks: a violation not in it fails, and so does an entry that no longer occurs.
const SOURCES = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true });

const ALLOWED: Record<string, string[]> = {
  // The catalogs know nothing of the app: main.tsx loads from here before anything else.
  text: ['text'],
  models: ['models', 'utils', 'data'],
  utils: ['utils', 'text', 'models', 'data', 'integrations'],
  data: ['data', 'text', 'models', 'utils'],
  integrations: ['integrations', 'text', 'models', 'utils', 'data', 'engine'],
  engine: ['engine', 'text', 'models', 'utils', 'data', 'integrations'],
  storage: ['storage', 'text', 'models', 'utils', 'data', 'integrations', 'engine'],
  state: ['state', 'text', 'models', 'utils', 'data', 'integrations', 'engine', 'storage'],
  components: ['components', 'text', 'models', 'utils', 'data', 'integrations', 'engine', 'storage', 'state'],
  pages: ['pages', 'text', 'models', 'utils', 'data', 'integrations', 'engine', 'storage', 'state', 'components'],
};

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

const files = new Map(Object.entries(SOURCES).map(([p, text]) => [p.replace(/^\.\//, ''), text]));

function resolve(from: string, spec: string, tree: Map<string, string> = files): string | undefined {
  const parts = from.split('/').slice(0, -1);
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  const base = parts.join('/').replace(/\?.*$/, '');
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((c) => tree.has(c));
}

const layerOf = (file: string) => file.split('/')[0];

function violations(): string[] {
  const out = new Set<string>();
  for (const [file, text] of files) {
    const layer = layerOf(file);
    const allowed = ALLOWED[layer];
    if (!allowed) continue;
    for (const m of text.matchAll(SPECIFIER)) {
      const target = resolve(file, m[1]);
      if (target && !allowed.includes(layerOf(target)) && ALLOWED[layerOf(target)]) out.add(`${file} -> ${target}`);
    }
  }
  return [...out].sort();
}

const KNOWN: string[] = [
  'components/settings/groups/PlanningGroup.tsx -> pages/settings/sportsRoute.ts',
  'components/settings/groups/TodayGroup.tsx -> pages/settings/placesRoute.ts',
  'components/history/sports/SportAskLine.tsx -> pages/settings/sportsRoute.ts',
  'data/defaultProgram.ts -> engine/goals/gr5Profile.ts',
  'data/defaultProgram.ts -> engine/planning/programLayout.ts',
  'data/researchSources.ts -> engine/integrations/sourceLibrary.ts',
  'data/runInsightBackground.ts -> engine/running/runComparison.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/goal.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/forge.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/data.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/connections.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/body.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/planning.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/types.ts',
  'data/settingsChoices.ts -> engine/settings/settingsDefs/today.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/index.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/goal.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/forge.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/data.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/guides.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/connections.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/body.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/planning.ts',
  'data/settingsHelp.ts -> engine/settings/settingsDefs/help/today.ts',
  'data/settingsHelpKeys.ts -> engine/settings/settingsDefs/derive.ts',
  'data/settingsIndex.ts -> engine/settings/settingsDefs/derive.ts',
  'data/settingsLayout.ts -> engine/settings/settingsDefs/derive.ts',
  'data/settingsLayout.ts -> engine/settings/settingsDefs/types.ts',
  'data/settingsLayout.ts -> storage/core/database.ts',
  'data/sports.ts -> components/core/pictograms.tsx',
  'data/strengthMilestones.ts -> engine/settings/figureSettings.ts',
  'engine/week/dropOnTraining.ts -> storage/core/database.ts',
  'engine/forge/session/forgeShortfall.ts -> storage/core/database.ts',
  'engine/forge/session/forgeShown.ts -> storage/core/database.ts',
  'engine/goals/goalDraft.ts -> components/core/pictograms.tsx',
  'engine/integrations/morningBackup.ts -> storage/core/database.ts',
  'engine/goals/noGoalWaves.ts -> storage/core/database.ts',
  'engine/settings/settingsAvailability.ts -> storage/core/database.ts',
  'engine/settings/settingsDefs/parts.ts -> storage/core/database.ts',
  'engine/settings/settingsDefs/types.ts -> storage/core/database.ts',
  'engine/settings/diff/diffTypes.ts -> storage/core/database.ts',
  'engine/settings/settingsProfiles.ts -> storage/core/database.ts',
  'engine/settings/summary/summaryTypes.ts -> storage/core/database.ts',
  'engine/settings/signalSettings.ts -> storage/core/database.ts',
  'engine/body/sleepRefetch.ts -> storage/integrations/externalActivities.ts',
  'engine/integrations/streamsBackup.ts -> storage/core/database.ts',
  'engine/planning/waves.ts -> storage/core/database.ts',
  'engine/week/weekKept.ts -> storage/core/database.ts',
  'integrations/mapLibre.ts -> components/route/routeMapView.ts',
  'models/strengthMilestone.ts -> engine/settings/figureSettings.ts',
  'state/AppDataProvider.tsx -> components/history/CompletionMoment.tsx',
  'state/appDataTypes.ts -> components/history/CompletionMoment.tsx',
  'state/goalActions.ts -> components/history/CompletionMoment.tsx',
  'state/logActions.ts -> components/history/CompletionMoment.tsx',
  'utils/briefingReturn.ts -> engine/today/briefingReturn.ts',
  'utils/exerciseArtLoader.ts -> engine/forge/exercises/exerciseArtData.ts',
  'utils/flipDom.ts -> components/core/flip.ts',
  'utils/forgeSessionStore.ts -> engine/forge/session/calibration.ts',
  'utils/forgeSessionStore.ts -> engine/forge/session/forgeSession.ts',
  'utils/forgeSessionStore.ts -> engine/forge/session/forgeWorkout/workoutRow.ts',
  'utils/haptics.ts -> engine/settings/restVibration.ts',
  'utils/strengthBlockConcept.ts -> engine/forge/program/strengthBlockWizard/wizardConcept.ts',
  'utils/launchRoute.ts -> engine/settings/navigationSettings.ts',
  'utils/morningNotice.ts -> engine/body/morningNotice.ts',
  'utils/muscleDeclines.ts -> engine/forge/muscles/mountainMuscles.ts',
  'utils/restBell.ts -> engine/settings/restSounds.ts',
  'utils/sheetDragDom.ts -> components/core/sheetDrag.ts',
  'utils/sheetGrowDom.ts -> components/planning/growPlan.ts',
  'utils/sheetGrowDom.ts -> engine/settings/motionSettings.ts',
  'utils/tabNav.ts -> engine/settings/navigationSettings.ts',
];

// Files loose in the root of a layer. These numbers only go down.
const LOOSE = { engine: 0, components: 0, storage: 0 };
const isLoose = (layer: string) => (f: string) => f.startsWith(`${layer}/`) && f.split('/').length === 2;

describe('structure: domain folders', () => {
  it.each(Object.entries(LOOSE))('%s has no more loose files than its ceiling', (layer, ceiling) => {
    expect([...files.keys()].filter(isLoose(layer))).toHaveLength(ceiling);
  });

  it('a domain is a folder without a front door (settingsDefs/index.ts is the register of all settings)', () => {
    expect([...files.keys()].filter((f) => /^(engine|components|storage)\/.+\/index\.tsx?$/.test(f) && f !== 'engine/settings/settingsDefs/index.ts')).toEqual([]);
  });
});

// File names that occur twice in a layer: the settings next to their help texts, and one sheet file. The list only
// shrinks. In src/text/ every domain has the same three files.
const SAME_NAME = [
  'components/ForgeSheets.tsx',
  ...['body', 'connections', 'data', 'forge', 'goal', 'guides', 'planning', 'today'].map((group) => `engine/${group}.ts`),
];

describe('structure: file names', () => {
  it('no file name occurs twice in a layer, apart from the known list', () => {
    const inLayer = [...files.keys()].filter((f) => f.includes('/') && !/^text\/.+\/(nl|en|index)\.ts$/.test(f)).map((f) => `${layerOf(f)}/${f.split('/').pop()}`);
    expect(inLayer.length).toBeGreaterThan(1000);
    expect([...new Set(inLayer.filter((name, i) => inLayer.indexOf(name) !== i))].sort()).toEqual(SAME_NAME);
  });
});

describe('structure: layer direction', () => {
  it('every source file sits in a known layer', () => {
    const loose = [...files.keys()].filter((f) => f.includes('/') && !ALLOWED[layerOf(f)] && !['test', 'assets'].includes(layerOf(f)));
    expect(loose).toEqual([]);
  });

  it('no import goes the wrong way, apart from the known list', () => {
    expect(violations().filter((v) => !KNOWN.includes(v))).toEqual([]);
  });

  it('the known list holds no entry that has been fixed', () => {
    const now = violations();
    expect(KNOWN.filter((k) => !now.includes(k))).toEqual([]);
  });
});
