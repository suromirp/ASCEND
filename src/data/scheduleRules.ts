// The rules of the schedule with what research says about each, in one register. The words are in src/text/why/; the
// screens read the mark from here and never decide it themselves.

export type WhyMark = 'backed' | 'fits' | 'choice';

// `supported`: research shows it. `within`: inside the range research used. `craft`: coaching practice or our own number.
type Verdict = 'supported' | 'within' | 'craft';

interface RuleSource {
  label: string;
  url: string;
  // Advice that experts agreed on, not a study, so the link may not call it research.
  guideline?: true;
}

interface RuleRecord {
  verdict: Verdict;
  // A second reader judged the sources without seeing this verdict.
  checked: boolean;
  // Who was measured, when the study says it.
  people?: { count: number; menPct: number };
  sources: readonly RuleSource[];
}

const at = (name: string, year: number, url: string) => ({ label: `${name} ${year}`, url });
const pubmed = (name: string, year: number, id: number) => at(name, year, `https://pubmed.ncbi.nlm.nih.gov/${id}/`);

export const SCHEDULE_RULES = {
  longestRun: {
    verdict: 'within', checked: true, people: { count: 5205, menPct: 78 },
    sources: [at('Frandsen', 2025, 'https://doi.org/10.1136/bjsports-2024-109380'), at('Buist', 2008, 'https://doi.org/10.1177/0363546507307505')],
  },
  exactLength: { verdict: 'craft', checked: true, sources: [] },
  firstRuns: { verdict: 'within', checked: false, sources: [] },
  // The guideline is the agreement of experts, not a measurement, so this stays a choice.
  afterBreak: { verdict: 'craft', checked: true, sources: [{ ...at('Caterisano', 2019, 'https://doi.org/10.1519/SSC.0000000000000477'), guideline: true }, pubmed('Coyle', 1984, 6511559), at('Feely', 2022, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9871827/')] },
  taper: { verdict: 'supported', checked: true, sources: [pubmed('Bosquet', 2007, 17762369), at('Smyth', 2021, 'https://doi.org/10.3389/fspor.2021.735220')] },
  mostlyEasy: { verdict: 'within', checked: true, sources: [pubmed('Rosenblat', 2025, 39888556), pubmed('Lenk', 2025, 40976973)] },
  intervals: { verdict: 'within', checked: true, sources: [pubmed('Helgerud', 2007, 17414804), pubmed('Wen', 2019, 30733142)] },
  blocks: { verdict: 'craft', checked: true, sources: [] },
  // The runs toward a race (engine/running/steadyRuns.ts). Fewer kilometres with the same number of runs is measured with
  // athletes; the day of the last run is not.
  lastRun: { verdict: 'within', checked: true, sources: [pubmed('Bosquet', 2007, 17762369), pubmed('Wang', 2023, 37163550)] },
  // Both studies keep at least two hard trainings a week, which a preparation with three runs does not have.
  keepHard: { verdict: 'craft', checked: true, sources: [pubmed('Hickson', 1981, 7219129), pubmed('Spiering', 2021, 33629972)] },
  // The study is about running faster and faster, not about more blocks.
  moreBlocks: { verdict: 'craft', checked: true, sources: [pubmed('McNicol', 2009, 18762454)] },
  spread: { verdict: 'craft', checked: true, sources: [pubmed('McGawley', 2017, 28659826), pubmed('Wang', 2025, 40025365)] },
  // Measured after an earlier 5 km, not after a long easy run, so the hours stay a choice.
  testRest: { verdict: 'craft', checked: true, sources: [at('Bosak', 2009, 'https://thesportjournal.org/article/comparison-of-5km-running-performance-after-24-and-72-hours-of-passive-recovery/'), at('Nuuttila', 2021, 'https://doi.org/10.1055/a-1263-1034')] },
  day: { verdict: 'craft', checked: true, sources: [] },
  // The three guidelines beside your training days (engine/week/trainingDays.ts). The first rests on
  // one questionnaire among endurance athletes, which shows a link and no cause.
  emptyDays: { verdict: 'craft', checked: true, sources: [pubmed('Ristolainen', 2014, 24445548)] },
  daysInRow: { verdict: 'craft', checked: true, sources: [] },
  // Measured up to 48 hours after strength, and only what it does to running.
  betweenHeavy: { verdict: 'within', checked: true, sources: [pubmed('Doma', 2017, 28553994)] },
  runsPerWeek: { verdict: 'craft', checked: true, sources: [pubmed('Fokkema', 2020, 32421886), pubmed('Spiering', 2021, 33629972)] },
  hikeLength: { verdict: 'craft', checked: true, sources: [] },
  // Training with a pack is researched, but the question is about the kilos, and those are not.
  pack: { verdict: 'craft', checked: true, sources: [pubmed('Knapik', 2012, 22130400), pubmed('Stoltzfus', 2022, 35067448)] },
  descent: { verdict: 'supported', checked: true, sources: [pubmed('Maeo', 2015, 25693898), pubmed('Byrnes', 1985, 4055561), at('Maeo', 2017, 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5348007/')] },
  flatRace: { verdict: 'within', checked: true, sources: [pubmed('Barnes', 2013, 23538293), pubmed('Ferley', 2013, 22996027)] },
  hillyRace: { verdict: 'craft', checked: true, sources: [] },
  climbMetres: { verdict: 'craft', checked: true, sources: [] },
  besideStrength: { verdict: 'supported', checked: true, sources: [pubmed('Schumann', 2022, 34757594), pubmed('Huiberts', 2024, 37847373), pubmed('Llanos-Lagos', 2024, 38627351)] },
  twoGoals: { verdict: 'craft', checked: true, sources: [pubmed('Spiering', 2021, 33629972)] },
} as const satisfies Record<string, RuleRecord>;

export type RuleId = keyof typeof SCHEDULE_RULES;

/** The rules a proposal names as its source; the first source of the rule is the one it links. */
export type AdviceRule = Extract<RuleId, 'afterBreak' | 'lastRun' | 'keepHard' | 'moreBlocks' | 'spread' | 'testRest'>;

export const ruleRecord = (id: RuleId): RuleRecord => SCHEDULE_RULES[id];

/** "Backed" asks for all of it: a supported verdict, a second reader who agreed and a source to read. */
export function markOf(id: RuleId): WhyMark {
  const { verdict, checked, sources } = ruleRecord(id);
  if (!checked || sources.length === 0 || verdict === 'craft') return 'choice';
  return verdict === 'supported' ? 'backed' : 'fits';
}
