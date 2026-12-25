// Where a rule comes from. Every threshold the app enforces refers to an entry in data/evidenceRegistry.ts or is
// labelled 'ascend_heuristic' in data/algorithmRules.ts.

export type RuleClass = 'evidence_backed' | 'evidence_informed' | 'ascend_heuristic' | 'product_rule';
type EvidenceStrength = 'strong' | 'moderate' | 'limited' | 'heuristic';
type PopulationDirectness = 'high' | 'medium' | 'low';
export type PublicationType =
  | 'systematic_review' | 'meta_analysis' | 'rct' | 'cohort_study'
  | 'cross_sectional' | 'case_series' | 'consensus_statement' | 'other';

export interface EvidenceSource {
  id: string;
  title: string;
  authors: string;
  year?: number;
  publicationType: PublicationType;
  url: string;
  population?: string;
  supports: string[];
  limitations: string[];
  lastReviewed: string;
}

export interface AlgorithmRuleMetadata {
  ruleId: string;
  ruleClass: RuleClass;
  evidenceStrength: EvidenceStrength;
  populationDirectness: PopulationDirectness;
  evidenceRefs: string[];
  limitations: string[];
  lastReviewed: string;
  ruleVersion: number;
}
