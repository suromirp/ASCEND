import { describe, expect, it } from 'vitest';
import type { EngineEvent, PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import { DEFAULT_KIND, RULE_KIND, SHIFT_FIELDS, TRIGGER_KIND, contentKind, proposalKind, shiftKind, type NumberChange } from './proposalKind';

// I-432 stap 1: de soort van een voorstel, zonder gedragsverandering. Nagemaakte voorstellen.

const proposal = (changes: PlanChangeItem[], patch: Partial<PlanChangeProposal> = {}): PlanChangeProposal => ({
  id: 'p1', trigger: 'plan_check', issue: 'x', changes, alternatives: [], consequences: '', explanation: '', createdAt: '2026-12-14T08:00:00.000Z', ...patch,
});
const keep: PlanChangeItem = { plannedSessionId: 's1', action: 'keep' };

describe('de soort uit de inhoud', () => {
  it('een voorstel dat een rij verandert is een echte keuze, welke actie ook', () => {
    for (const action of ['add', 'move', 'swap', 'reduce', 'replace', 'remove'] as const) {
      expect(contentKind(proposal([{ plannedSessionId: 's1', action }])), action).toBe('choice');
    }
  });

  it('een voorstel met meer dan één uitkomst is een echte keuze, ook als geen rij iets doet', () => {
    const alt = { label: 'Anders', changes: [], consequences: '' };
    expect(contentKind(proposal([keep], { alternatives: [alt] }))).toBe('choice');
  });

  it('een kale "blijft staan" of een lege lijst is een melding', () => {
    expect(contentKind(proposal([]))).toBe('notice');
    expect(contentKind(proposal([keep, { plannedSessionId: 's2', action: 'keep' }]))).toBe('notice');
  });

  it('een "blijft staan" die toch iets doet (terugzetten, lengte, periode, samenvoegen) is een echte keuze', () => {
    const doing: PlanChangeItem[] = [
      { ...keep, restore: true }, { ...keep, plannedMinutes: 30 }, { ...keep, leave: null }, { ...keep, toDate: '2026-12-20' },
      { ...keep, forgeAdd: {} as never }, { ...keep, mergedInto: {} as never },
    ];
    for (const item of doing) expect(contentKind(proposal([item])), JSON.stringify(item)).toBe('choice');
  });

  it('kleine verschuiving komt nooit uit een voorstel met rijen', () => {
    expect(contentKind(proposal([{ plannedSessionId: 's1', action: 'move', toDate: '2026-12-20' }]))).not.toBe('shift');
  });
});

describe('zolang een trigger op choice staat is elk voorstel een echte keuze', () => {
  it('ook een melding (niets verandert) blijft nu een keuze: er verandert niets aan wat je ziet', () => {
    for (const trigger of Object.keys(TRIGGER_KIND) as EngineEvent[]) {
      expect(TRIGGER_KIND[trigger]).toBe(DEFAULT_KIND);
      expect(proposalKind(proposal([], { trigger })), trigger).toBe('choice');
    }
  });
});

describe('soort 2: een getal, nooit meer', () => {
  const ok: NumberChange = { field: 'max_heart_rate', setByYou: false, undoable: true, bounded: true, declinedBefore: false };

  it('de lijst van de eigenaar: Forge zwaarder, maximale hartslag, rusthartslag en drempel', () => {
    expect([...SHIFT_FIELDS]).toEqual(['forge_weight', 'max_heart_rate', 'rest_heart_rate', 'threshold_heart_rate']);
    for (const field of SHIFT_FIELDS) expect(shiftKind({ ...ok, field }), field).toBe('shift');
  });

  it('nooit trainingen, dagen, soort of doel, en het hoogtemeterdoel wacht op zijn besluit', () => {
    for (const field of ['ascent_goal', 'minutes', 'sets', 'exercises', 'days', 'session_kind', 'goal', 'goal_date'] as const) {
      expect(shiftKind({ ...ok, field }), field).toBe('choice');
    }
  });

  it('een getal dat jij vastzette, dat niet terug kan, niet begrensd is of eerder werd afgewezen blijft een keuze', () => {
    for (const patch of [{ setByYou: true }, { undoable: false }, { bounded: false }, { declinedBefore: true }]) {
      expect(shiftKind({ ...ok, ...patch }), JSON.stringify(patch)).toBe('choice');
    }
  });
});

// De vangrail: een nieuwe trigger of regel zonder soort breekt hier. TRIGGER_KIND is een Record over `EngineEvent`
// (een nieuwe trigger compileert niet zonder soort); voor de regels leest deze test de bron.
const SOURCES = import.meta.glob<string>('./**/*.ts', { query: '?raw', import: 'default', eager: true });
const RULE_WORD = /'([A-Z][A-Z0-9]+(?:-[A-Z0-9]+)*)'/g;

function rulesInEngine(): Set<string> {
  const found = new Set<string>();
  for (const [file, src] of Object.entries(SOURCES)) {
    if (file.includes('.test.')) continue;
    for (const line of src.split('\n')) {
      if (!/ruleId|_RULE\s*=/.test(line)) continue;
      for (const m of line.matchAll(RULE_WORD)) found.add(m[1]);
    }
  }
  return found;
}

describe('elke regel heeft een soort', () => {
  it('geen regel in src/engine zonder soort, en geen soort voor een regel die niet meer bestaat', () => {
    const found = rulesInEngine();
    const missing = [...found].filter((r) => !(r in RULE_KIND)).sort();
    expect(missing, `een regel zonder soort in proposalKind.ts#RULE_KIND: ${missing.join(', ')}`).toEqual([]);
    const stale = Object.keys(RULE_KIND).filter((r) => !found.has(r)).sort();
    expect(stale, `een soort voor een regel die niet meer bestaat: ${stale.join(', ')}`).toEqual([]);
  });

});
