// ASCEND: de kaarten rond de missie op Vandaag (docs/beslissingen/2026-11-01-vandaag-volgorde.md).
//
// Elke kaart die boven de missie kan staan of ermee concurreert heeft een vaste plek in één rij:
// eerst veiligheid (ziek gemeld, vroeg ziek zien), dan de ochtendkaart, dan weer opbouwen, dan wat vandaag
// raakt, dan wat over gisteren gaat, dan onderhoud zoals de back-up. Hoogstens zoveel als je koos (het advies:
// één) staat boven de missie; de rest komt direct onder de missie, in dezelfde volgorde. Een kaart voor je
// veiligheid staat altijd boven, ook als dat het maximum overschrijdt; hij telt wel mee, zodat er daarna geen
// plek meer is voor een gewone kaart. Weer opbouwen is een rustige kaart zonder vraag: hij staat na de kaarten
// die een antwoord vragen en komt pas boven als er plek is. Een advies over je planning en een vraag
// over een training die niet doorging komen nooit boven de missie: die beantwoord je in een blad, en
// de missie is waar Vandaag over gaat. Puur: geen React, geen opslag.

export type TodayCardId = 'ill' | 'illnessSign' | 'weatherWarning' | 'morning' | 'ramp' | 'advice' | 'stagePosition' | 'missed' | 'sportAsk' | 'sportRest' | 'freshStart' | 'backup' | 'backupDue';
type TodayCardGroup = 'safety' | 'morning' | 'recovery' | 'today' | 'yesterday' | 'upkeep';
// Regel 6 (docs/beslissingen/2026-11-29-regel-6-drie-soorten.md): alles rond de missie is een beslissing (kaart met
// één regel wat verandert en een omlijnde knop), een melding (één rij zonder knoppen, met een pijltje naar een blad
// met Begrepen) of een tip (tekst zonder kaart, altijd onder de missie). De soort legt vorm en plek over de rangorde.
export type TodayCardKind = 'beslissing' | 'melding' | 'tip';

export interface TodayCardSpec {
  id: TodayCardId;
  group: TodayCardGroup;
  kind: TodayCardKind;
  // Mag boven de missie staan.
  lead: boolean;
  // Staat altijd boven de missie, ook boven het maximum (veiligheid).
  always?: boolean;
  // Een rustige regel die zelf weet of hij er is (de component geeft niets terug als er niets te zeggen is). Vandaag
  // geeft hem altijd mee; hij mag nooit boven de missie, dus zijn plek telt nergens mee.
  quiet?: true;
}

// De vaste rangorde, de belangrijkste eerst.
export const TODAY_CARD_RANK: readonly TodayCardSpec[] = [
  // Ziek gemeld.
  { id: 'ill', group: 'safety', kind: 'beslissing', lead: true, always: true },
  // Rusthartslag en HRV wijken een paar ochtenden samen af.
  { id: 'illnessSign', group: 'safety', kind: 'beslissing', lead: true, always: true },
  // Onweer, storm, hitte of lawinegevaar bij een tocht of een lange training buiten (engine/weatherWarnings.ts):
  // veiligheid, dus altijd boven de missie en nooit achter een tik.
  { id: 'weatherWarning', group: 'safety', kind: 'melding', lead: true, always: true },
  { id: 'morning', group: 'morning', kind: 'beslissing', lead: true },
  // Weer opbouwen na ziekte: alleen uitleg, geen vraag.
  { id: 'ramp', group: 'recovery', kind: 'melding', lead: true },
  // Het belangrijkste advies (CoachCard), zoals de rustdag terug.
  { id: 'advice', group: 'today', kind: 'beslissing', lead: false },
  // Op een dag van je etappe: hoeveel nog tot het eind (engine/stagePosition.ts). Een rustige regel die zelf weet
  // of hij er is; hij hoort bij vandaag, maar de missie zegt al wat je loopt
  // (docs/beslissingen/2026-11-02-vandaag-en-ongedaan.md).
  { id: 'stagePosition', group: 'today', kind: 'tip', lead: false, quiet: true },
  // Niet gedaan? of een log om te koppelen.
  { id: 'missed', group: 'yesterday', kind: 'beslissing', lead: false },
  // "Je deed padel. Hoe telt dit?" (engine/sportAsk.ts): een vraag over iets wat al gebeurd is. Een rustige regel
  // die zelf weet of hij er is; de planning verandert niet tot je antwoordt.
  { id: 'sportAsk', group: 'yesterday', kind: 'beslissing', lead: false, quiet: true },
  // "Je voorstel na padel is vervallen." (engine/sportRestOffer.ts, I-23 punt 10): een voorstel dat verviel zonder dat
  // je koos. Een rustige regel met Begrepen; de planning verandert niet.
  { id: 'sportRest', group: 'yesterday', kind: 'melding', lead: false, quiet: true },
  // Nieuw begonnen: je back-up terugzetten.
  { id: 'freshStart', group: 'upkeep', kind: 'beslissing', lead: true },
  { id: 'backup', group: 'upkeep', kind: 'melding', lead: true },
  // Tijd voor je back-up: het moment van de automatische back-up (engine/autoBackup.ts). Een rustige
  // kaart die nooit boven de missie komt (docs/beslissingen/2026-11-02-automatische-backup.md).
  { id: 'backupDue', group: 'upkeep', kind: 'melding', lead: false },
];

export type AboveMission = 1 | 2 | 'all';
export const ABOVE_MISSION_CHOICES: readonly AboveMission[] = [1, 2, 'all'];
export const ABOVE_MISSION_ADVICE: AboveMission = 1;

// Leest defensief: een back-up kan van een oudere of beschadigde versie zijn.
export function resolveAboveMission(raw: unknown): AboveMission {
  return ABOVE_MISSION_CHOICES.find((c) => c === raw) ?? ABOVE_MISSION_ADVICE;
}

export interface TodayArrangement {
  above: TodayCardId[];
  below: TodayCardId[];
}

// `present`: de kaarten die er nu zijn, in welke volgorde ook.
export function arrangeToday(present: Iterable<TodayCardId>, limit: AboveMission): TodayArrangement {
  const here = new Set(present);
  const max = limit === 'all' ? Infinity : limit;
  const above: TodayCardId[] = [];
  const below: TodayCardId[] = [];
  for (const card of TODAY_CARD_RANK) {
    if (!here.has(card.id)) continue;
    if (card.always || (card.lead && above.length < max)) above.push(card.id);
    else below.push(card.id);
  }
  return { above, below };
}

// De rustige regels: Vandaag geeft ze altijd mee, ze staan onder de missie op hun plek in de rij.
export const QUIET_TODAY_LINES: readonly TodayCardId[] = TODAY_CARD_RANK.filter((c) => c.quiet).map((c) => c.id);

export const isSafetyCard = (id: TodayCardId): boolean => TODAY_CARD_RANK.some((c) => c.id === id && c.always === true);

// Hoeveel kaarten er te veel boven de missie staan: een kaart die nooit boven mag telt altijd, en verder staan er
// hoogstens zoveel gewone kaarten als het maximum toelaat. Veiligheid mag altijd, en telt mee voor het maximum.
// Dezelfde regel leest de tekstkaart uit het scherm (scripts/app-kaart/kaart.mjs, invariant "Hoogstens het
// afgesproken aantal kaarten boven de missie").
export function aboveMissionOverflow(above: readonly TodayCardId[], limit: AboveMission): number {
  const spec = new Map(TODAY_CARD_RANK.map((c) => [c.id, c]));
  const never = above.filter((id) => !spec.get(id)?.lead).length;
  if (limit === 'all') return never;
  const safety = above.filter(isSafetyCard).length;
  const plain = above.length - safety - never;
  return never + Math.max(0, plain - Math.max(0, limit - safety));
}

// Regel 6 van de ontwerpregels (docs/visie/Ontwerp trainingsscherm minimaal.md, besluit 2026-11-12-missiekaart.md):
// nooit meer dan twee kaarten boven de missie. Een oude keuze Alles leest als twee; de waarde blijft bewaard zoals hij
// was, zodat een oudere back-up gewoon importeert.
export function capAboveMission(limit: AboveMission): 1 | 2 {
  return limit === 1 ? 1 : 2;
}

// Wat nooit boven de missie komt, ook als het in de rij mag (regel 6):
// - een vraag over vandaag (de ochtendkaart) staat direct onder de missie: het is een taak van vandaag;
// - een melding die niet over vandaag gaat (de back-up) staat onder Je dag.
const QUESTION_UNDER_MISSION: readonly TodayCardId[] = ['morning'];
const NOTICE_UNDER_DAY: readonly TodayCardId[] = ['backup'];

export interface TodayPlacement {
  // Boven de missie: veiligheid altijd, verder hoogstens de grens (één of twee).
  above: TodayCardId[];
  // Direct onder de missie, voor Je dag.
  underMission: TodayCardId[];
  // Onder Je dag, in de vaste volgorde van de rij.
  underDay: TodayCardId[];
}

// De plek van elke kaart rond de missie. De rangorde zelf (TODAY_CARD_RANK, arrangeToday) verandert niet; dit legt
// alleen regel 6 eroverheen.
export function placeTodayCards(present: Iterable<TodayCardId>, limit: AboveMission): TodayPlacement {
  const here = [...present];
  const held = new Set<TodayCardId>([...QUESTION_UNDER_MISSION, ...NOTICE_UNDER_DAY]);
  const { above, below } = arrangeToday(here.filter((id) => !held.has(id)), capAboveMission(limit));
  const underMission = QUESTION_UNDER_MISSION.filter((id) => here.includes(id));
  const rest = new Set<TodayCardId>([...below, ...NOTICE_UNDER_DAY.filter((id) => here.includes(id))]);
  return { above: byKind(above), underMission: byKind(underMission), underDay: byKind(TODAY_CARD_RANK.map((c) => c.id).filter((id) => rest.has(id))) };
}

const KIND_ORDER: Record<TodayCardKind, number> = { beslissing: 0, melding: 1, tip: 2 };

export function todayCardKind(id: TodayCardId): TodayCardKind {
  return TODAY_CARD_RANK.find((c) => c.id === id)?.kind ?? 'melding';
}

// Binnen een plek: veiligheid eerst, dan wat je beslist, dan wat je weet, dan wat je mag lezen. Verder de rangorde
// (sort is stabiel); welke kaart boven de missie komt kiest arrangeToday, de soort verandert dat niet.
function byKind(ids: TodayCardId[]): TodayCardId[] {
  const weight = (id: TodayCardId) => (isSafetyCard(id) ? -1 : KIND_ORDER[todayCardKind(id)]);
  return [...ids].sort((a, b) => weight(a) - weight(b));
}
