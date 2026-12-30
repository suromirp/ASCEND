import { describe, expect, it } from 'vitest';
import { whyText } from '../text/why';
import { markOf, ruleRecord, SCHEDULE_RULES, type RuleId } from './scheduleRules';

const IDS = Object.keys(SCHEDULE_RULES) as RuleId[];

describe('the register of schedule rules', () => {
  it('says backed only with a supported verdict, a second reader and a source', () => {
    for (const id of IDS) {
      const { verdict, checked, sources } = ruleRecord(id);
      expect(markOf(id) === 'backed', id).toBe(verdict === 'supported' && checked && sources.length > 0);
      expect(markOf(id) === 'fits', id).toBe(verdict === 'within' && checked && sources.length > 0);
    }
  });

  it('these and no others are backed: a new one is a decision', () => {
    expect(IDS.filter((id) => markOf(id) === 'backed').sort()).toEqual(['besideStrength', 'descent', 'taper']);
  });

  it('every rule has words, and one that is more than a choice says who was measured', () => {
    expect(Object.keys(whyText.rules).sort()).toEqual([...IDS].sort());
    for (const id of IDS) if (markOf(id) !== 'choice') expect(whyText.rules[id].who, id).not.toBe('');
  });

  it('every source is a paper itself, never a front page', () => {
    for (const id of IDS) for (const s of ruleRecord(id).sources) expect(s.url, s.label).toMatch(/^https:\/\/(doi\.org\/10\.|pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/|pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC\d+\/|thesportjournal\.org\/article\/[a-z0-9-]+\/)/);
  });
});
