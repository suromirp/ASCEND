import { describe, expect, it } from 'vitest';

// Regel 5 (docs/beslissingen/2026-11-29-regel-5-mint-per-scherm.md): op elk scherm en in elk blad hoogstens één
// gevulde mint knop. Vandaag heeft zijn eigen scan (src/pages/todayOneMint.scan.test.ts). Deze scan telt per
// bestand in src/pages/ en src/components/ de PrimaryButtons; een bestand met meer dan één heeft hier een reden:
// een andere stand (nooit tegelijk in beeld), een andere stap, of een eigen laag (een blad boven de pagina).
// Een nieuw bestand met een tweede gevulde knop faalt hier tot hij een reden heeft. Tijdens het draaien telt de
// tekstkaart dezelfde knoppen per scherm (invariant "Hoogstens één gevulde mint knop per scherm").
const SOURCES = {
  ...import.meta.glob<string>('../pages/**/*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};

const REASONS: Record<string, string> = {
  'components/StrengthProgramWizard.tsx': 'per stap één knop',
  'components/ImportWizard.tsx': 'per stap één knop',
  'components/SessionActionSheet.tsx': 'per stand van het blad één knop',
  'components/ExerciseLogger.tsx': 'per stand (voorbeeld, rustdag, loggen, klaar) één knop',
  'components/TodayMissionCard.tsx': 'per stand van de missie één knop',
  'components/RescheduleDialog.tsx': 'voorstel, vraag of geen voorstel: nooit tegelijk',
  'pages/GarminLink.tsx': 'koppelen alleen zonder koppeling; Ontkoppelen en Weghalen alleen als bevestiging na een tik',
  'pages/AlleenOnderweg.tsx': 'de tweede Kopiëren staat in het eigen blad Vertrekbrief',
  'components/welcome/PermissionWelcome.tsx': 'toestaan of verder: per stap één',
  'components/lichaam/BodyCheckSheet.tsx': 'opslaan, daarna klaar: per stap één',
  'components/forge/SessionChoiceSheet.tsx': 'afronden of hervatten: per stand één',
  'components/forge/AddOnWeights.tsx': 'twee bladen in één bestand, elk één knop',
  'components/ascend/GoalFormSheet.tsx': 'per stap één Volgende',
  'components/TrainingBriefing.tsx': 'de onderbalk heeft route of handmatig, nooit beide',
  'components/RoutePanel.tsx': 'versturen of downloaden, naar of er een horloge is',
  'components/HowDidItGoSheet.tsx': 'bevestigen van een lange duur of opslaan: per stand één',
};

const count = (src: string) => (src.match(/<PrimaryButton\b/g) ?? []).length;
const key = (path: string) => path.replace(/^(\.\.\/|\.\/)/, '').replace(/^(?!pages\/|components\/)/, 'components/');

describe('hoogstens één gevulde mint knop per laag (regel 5)', () => {
  const files = Object.entries(SOURCES).filter(([p]) => !/\.test\.tsx?$/.test(p)).map(([p, src]) => [key(p), src] as const);

  it('vindt de bestanden', () => {
    expect(files.some(([p]) => p === 'pages/Forge.tsx')).toBe(true);
    expect(files.some(([p]) => p === 'components/StrengthProgramWizard.tsx')).toBe(true);
  });

  it('elk bestand met een tweede PrimaryButton heeft een reden', () => {
    expect(files.filter(([p, src]) => count(src) > 1 && !REASONS[p]).map(([p]) => p)).toEqual([]);
  });

  it('geen reden zonder tweede knop (de lijst blijft eerlijk)', () => {
    const many = new Set(files.filter(([, src]) => count(src) > 1).map(([p]) => p));
    expect(Object.keys(REASONS).filter((p) => !many.has(p))).toEqual([]);
  });

  it('geen mint woord midden in een zin; nadruk is halfvet in gewone inkt', () => {
    const word = /[a-z,.] <span[^>]*var\(--color-action\)[^>]*>|var\(--color-action\)[^>]*>[^<]*<\/span>[ ,.][a-z]/;
    expect(files.filter(([, src]) => word.test(src)).map(([p]) => p)).toEqual([]);
  });
});
