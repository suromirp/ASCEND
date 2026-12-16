// ASCEND: de soort van een voorstel (I-432 stap 1, ontwerp "Wizard en voorstellen" 14 december, besluit
// 2026-12-14-voorstellen-in-drie-soorten.md). Puur, niet opgeslagen, en nergens gelezen die gedrag bepaalt: dit is
// alleen het vocabulaire en de vangrail. Tot een voorstel een soort heeft, is het een echte keuze (Akkoord en Liever niet).
//
// - choice: een echte keuze. Akkoord en Liever niet.
// - shift: een kleine verschuiving. Alleen een getal binnen een bestaande training of bij je lichaam, nooit trainingen,
//   dagen, soort of doel. Het mag later zelf met melding en één tik terug; deze stap bouwt dat niet.
// - notice: een melding. Er verandert niets in je planning; alleen Begrepen.
//
// De grens van de eigenaar (14 december): "Ja voor kleine verschuivingen, nee voor trainingen en doel."

import type { EngineEvent, PlanChangeProposal } from '../models/planChange';

export type ProposalKind = 'choice' | 'shift' | 'notice';

// Een voorstel dat geen soort kent is een echte keuze.
export const DEFAULT_KIND: ProposalKind = 'choice';

// Per trigger het plafond van de soort: een voorstel wordt nooit "losser" dan zijn trigger toestaat. Een Record over
// alle `EngineEvent`s: een nieuwe trigger zonder soort compileert niet. Alles staat op choice tot de bouwer van die
// trigger de inhoud heeft gelezen en bewust iets losser maakt (de bouwerinventaris las niet elke bouwer regel voor regel).
export const TRIGGER_KIND: Readonly<Record<EngineEvent, ProposalKind>> = {
  goal_created: 'choice', goal_changed: 'choice', goal_removed: 'choice', goal_paused: 'choice', goal_closed: 'choice',
  strategy_changed: 'choice', goal_priority_changed: 'choice',
  session_completed: 'choice', session_skipped: 'choice', session_moved: 'choice', no_time_today: 'choice',
  injury_added: 'choice', injury_resolved: 'choice',
  availability_changed: 'choice', new_training_data: 'choice',
  direction_changed: 'choice', wave_review: 'choice',
  strength_program_changed: 'choice',
  schedule_anomaly_detected: 'choice', weekly_prescription_computed: 'choice',
  illness_reported: 'choice', illness_resolved: 'choice',
  plan_check: 'choice',
  leave_added: 'choice', leave_removed: 'choice', leave_note: 'choice',
  reentry_planned: 'choice',
  week_load_changed: 'choice',
  place_longer: 'choice',
  sessions_merged: 'choice',
  sets_topped_up: 'choice',
};

// Per regel (`ruleId` van een advies) dezelfde afspraak. De scantest (proposalKind.test.ts) leest elke `ruleId` en elke
// `*_RULE` in `src/engine` en weigert een regel die hier niet staat of die hier blijft staan zonder te bestaan.
export const RULE_KIND: Readonly<Record<string, ProposalKind>> = {
  'BEGINNER-LADDER': 'choice', 'RACE-LEAD-IN': 'choice', 'DESCENT-CLOCK': 'choice', 'DESCENT-LATE': 'choice', 'DESCENT-TAPER': 'choice',
  'EXTRA-SESSION': 'choice', 'GOAL-CLOSING': 'choice', 'GR5-PACK-TENT': 'choice',
  'HARD-THEN-SPACE': 'choice',
  'HEURISTIC-ADVENTURE-FRESHEN': 'choice', 'HEURISTIC-POOR-RESPONSE-2-OF-3': 'choice',
  'HEURISTIC-PROGRESSION-CONFIDENCE-GATE': 'choice', 'HEURISTIC-PROGRESSION-READINESS-GATE': 'choice',
  'HEURISTIC-PROGRESSION-SPIKE-DETECTED': 'choice', 'HEURISTIC-PROGRESSION-TREND-GATE': 'choice',
  'IJKTOCHT': 'choice', 'INJURY-LEGS': 'choice', 'LEG-EASE': 'choice',
  // LIGHT-TWICE en STRENGTH-REGULARITY zijn volgens de inventaris alleen tekst (waarschijnlijk een melding), maar dat is
  // niet bij de bouwer nagelopen: tot dan een echte keuze.
  'LIGHT-TWICE': 'choice',
  'MISSED-CATCH-UP': 'choice', 'MISSED-MERGE': 'choice', 'MISSED-TOPUP': 'choice',
  'MORNING-CHECK': 'choice', 'MORNING-WATCH': 'choice',
  'NO-GOAL-WAVES': 'choice', 'PAIN-SPOT': 'choice',
  'PRODUCT-ASSESS-INSUFFICIENT-DATA': 'choice', 'PRODUCT-GUARDRAIL-BLOCK': 'choice',
  'REENTRY': 'choice', 'REPEAT-WEEK': 'choice',
  'REST-BACK': 'choice', 'REST-PULL': 'choice', 'REST-RHYTHM': 'choice', 'REST-SWAP': 'choice', 'REST-WEEK-SKIP': 'choice',
  'SAME-MUSCLE-SPACING': 'choice', 'SHORTER-TODAY': 'choice', 'SKIPPED-KEY-TO-REST': 'choice',
  'STRENGTH-REGULARITY': 'choice',
  'TARGET-TIME': 'choice',
  'TEST-INFLUENCE': 'choice', 'TEST-MAKE-ROOM': 'choice', 'TEST-RETRY': 'choice',
  'WEEK-CHECK': 'choice', 'WEEK-FULL': 'choice',
};

// Een rij van een voorstel die iets aan de planning verandert is nooit alleen een melding: elk item behalve een kale
// "blijft staan". Een `keep` met een lengte, terugzetten, samenvoegen, bijvullen of periode doet wel iets.
const doesNothing = (c: PlanChangeProposal['changes'][number]): boolean =>
  c.action === 'keep'
  && !c.restore && !c.forgeAdd && !c.mergedInto && c.leave === undefined
  && c.plannedMinutes === undefined && c.templateId === undefined && c.toDate === undefined && c.toMinutes === undefined;

// Hoe streng een soort is: een echte keuze gaat voor een kleine verschuiving, die voor een melding.
const STRICTNESS: Record<ProposalKind, number> = { notice: 0, shift: 1, choice: 2 };
const stricter = (a: ProposalKind, b: ProposalKind): ProposalKind => (STRICTNESS[a] >= STRICTNESS[b] ? a : b);

// De soort uit de inhoud (niet uit de regel die het voorstel maakte): een regel kan een keer iets raken wat jij vastzette,
// de inhoud beslist. `choice` zodra er iets te kiezen of te veranderen is (een rij, een andere uitkomst); `notice` als er
// niets verandert en niets te kiezen valt. `shift` komt hier nooit uit: een voorstel met rijen verandert trainingen of
// dagen. Een kleine verschuiving is een getal en heeft zijn eigen vorm (`shiftKind`).
export function contentKind(proposal: Pick<PlanChangeProposal, 'changes' | 'alternatives'>): ProposalKind {
  if (proposal.alternatives.length > 0) return 'choice';
  return proposal.changes.every(doesNothing) ? 'notice' : 'choice';
}

// De soort van een voorstel: de strengste van wat de inhoud zegt en wat zijn trigger heeft aangegeven. Zolang een
// trigger op `choice` staat (nu allemaal) is elk voorstel een echte keuze: deze stap verandert niets aan wat je ziet.
export const proposalKind = (proposal: PlanChangeProposal): ProposalKind => stricter(TRIGGER_KIND[proposal.trigger] ?? DEFAULT_KIND, contentKind(proposal));

// --- soort 2: een getal, nooit meer -------------------------------------------------------------
// Een kleine verschuiving is geen PlanChangeProposal (er verandert geen rij) maar een getal. Dit is de lijst en de
// poort; het zelf bijstellen met melding bouwt een latere stap (het besluit voor CLAUDE.md volgt).

// Wat er verandert. Alleen de eerste vier staan op de lijst van de eigenaar (Forge zwaarder, maximale hartslag,
// rusthartslag, drempelhartslag). Het hoogtemeterdoel wacht op zijn antwoord (het besluit van 13 december zegt
// "stil verlagen: nooit"); minuten, sets, oefeningen, dagen en doel zijn nooit een getal om stil bij te stellen.
export const SHIFT_FIELDS = ['forge_weight', 'max_heart_rate', 'rest_heart_rate', 'threshold_heart_rate'] as const;
export type ShiftField = (typeof SHIFT_FIELDS)[number];
export type OtherField = 'ascent_goal' | 'minutes' | 'sets' | 'exercises' | 'days' | 'session_kind' | 'goal' | 'goal_date';

export interface NumberChange {
  field: ShiftField | OtherField;
  // Het getal staat er omdat jij het zelf vastzette of invulde (een labwaarde of eigen invoer gaat altijd voor).
  setByYou: boolean;
  // Ongedaan maken of Terugzetten bestaat en is getest voor dit getal.
  undoable: boolean;
  // De regel zelf begrenst de stap (binnen het voorschrift, maximum alleen omhoog, nooit onder de beste lus).
  bounded: boolean;
  // Dit ding is eerder met Liever niet of Ongedaan maken afgewezen.
  declinedBefore: boolean;
}

const isShiftField = (f: NumberChange['field']): f is ShiftField => (SHIFT_FIELDS as readonly string[]).includes(f);

// Soort 2 alleen als alles waar is; anders een echte keuze (Akkoord blijft).
export function shiftKind(change: NumberChange): ProposalKind {
  if (!isShiftField(change.field)) return 'choice';
  return !change.setByYou && change.undoable && change.bounded && !change.declinedBefore ? 'shift' : 'choice';
}
