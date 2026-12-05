import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { SessionTemplate } from '../models/training';
import type { KrachtblokDraft } from './krachtblokDraft';
import { PHASE_BERG } from './programLayout';
import {
  FIRST_STEP, FIVE_DAYS_LINE, TEN_SETS_LINE, THREE_MORE_LINE, WIZARD_STEPS, canContinue, fiveDaysAdvice, initialConcept, isWizardStep, layoutRows, levelOptions,
  moreDaysDraft, nadrukPlan, parseConcept, placesView, runDaysOfWeek, runLoadLine, sameDraft, settleLayout, settleLevels, stepAfter, stepBefore, stepEyebrow, stepNumber, stepPath,
  wizardContext,
} from './krachtblokWizard';

// Krachtblok-wizard fase 3: wat de pagina weet zonder iets te tekenen. Nagemaakte invoer.

const DRAFT: KrachtblokDraft = { aim: 'uiterlijk', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} };
const draft = (patch: Partial<KrachtblokDraft>): KrachtblokDraft => ({ ...DRAFT, ...patch });
const CURRENT: StrengthProgramStrategy = {
  id: 'strength_oud', source: 'manual', startDate: '2026-11-23', plannedBlockWeeks: 8, plannedEndDate: '2027-01-18',
  sessionsPerWeek: 3, splitType: 'upper_lower', sessionTemplateIds: ['t1', 't2', 't3'], minutesPerSession: 75,
  status: 'active', createdAt: '2026-11-23T08:00:00.000Z', updatedAt: '2026-11-23T08:00:00.000Z',
};
const TEMPLATES = ['t1', 't2', 't3', 't4'].map((id) => ({ id, durationVariants: { full: 60 } }));

describe('de stappen', () => {
  it('elke stap heeft een eigen adres en een nummer', () => {
    expect(WIZARD_STEPS).toEqual(['doel', 'trainingen', 'tijd', 'nadruk', 'overzicht', 'klaar']);
    expect(stepPath('nadruk')).toBe('/forge/krachtblok/nadruk');
    expect(FIRST_STEP).toBe('doel');
    expect(stepEyebrow('tijd')).toBe('Krachtblok, stap 3 van 5');
    expect(stepNumber('klaar')).toBe(5);
    expect(isWizardStep('nadruk')).toBe(true);
    expect(isWizardStep('niveau')).toBe(false);
  });

  it('voor en na: de eerste heeft geen vorige, Klaar heeft geen volgende', () => {
    expect(stepBefore('doel')).toBeUndefined();
    expect(stepBefore('trainingen')).toBe('doel');
    expect(stepAfter('overzicht')).toBe('klaar');
    expect(stepAfter('klaar')).toBeUndefined();
  });

  it('Verder is aan zodra de gegevens er zijn, ook op stap 4 voor elke combinatie van aantal en minuten (E3.12)', () => {
    for (const days of [2, 3, 4, 5]) for (const minutes of [45, 60, 75]) {
      for (const levels of [{}, { rug: 'meer' }, { rug: 'meer', borst: 'meer', armen: 'meer' }, { benen: 'onderhouden' }] as const) {
        const d = draft({ days, minutes, levels });
        const settled = settleLevels(d, {});
        // Wat de pagina na het aanpassen toont, is altijd iets wat de regel toestaat.
        expect(nadrukPlan({ ...d, levels: settled.levels }, {}).refused).toEqual([]);
        expect(canContinue('nadruk', true)).toBe(true);
      }
    }
    expect(canContinue('nadruk', false)).toBe(false);
  });
});

describe('de startstand', () => {
  const base = { aim: 'uiterlijk' as const, over: false, templates: TEMPLATES, model: undefined };

  it('zonder blok: het advies, een nieuw blok', () => {
    const c = initialConcept({ ...base, strategy: undefined });
    expect(c.draft).toEqual({ aim: 'uiterlijk', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} });
    expect(c.notes).toEqual([]);
  });

  it('met een eigen blok: wat het blok nu is, en je huidige trainingen houden (R: Akkoord blijft uit tot er iets verandert)', () => {
    const c = initialConcept({ ...base, strategy: CURRENT });
    expect(c.draft).toMatchObject({ days: 3, layout: 'keep', minutes: 75, weeks: 8 });
  });

  it('een blok van de wizard houdt zijn opgeloste opzet', () => {
    const made: StrengthProgramStrategy = { ...CURRENT, generated: true, splitType: 'upper_heavy', sessionsPerWeek: 4, sessionTemplateIds: ['t1', 't2', 't3', 't4'] };
    expect(initialConcept({ ...base, strategy: made }).draft).toMatchObject({ days: 4, layout: 'upper_heavy' });
  });

  it('een voorbij blok geeft het advies als start', () => {
    const c = initialConcept({ ...base, strategy: CURRENT, over: true });
    expect(c.draft).toMatchObject({ days: 3, layout: 'auto', minutes: 60 });
  });

  it('een blok met één training opent op 2 met de regel (R18)', () => {
    const c = initialConcept({ ...base, strategy: { ...CURRENT, sessionsPerWeek: 1, sessionTemplateIds: ['t1'] } });
    expect(c.draft.days).toBe(2);
    expect(c.notes).toEqual(['Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt.']);
  });

  it('een oud blok met alleen een focus op één groep toont die groep op Meer als voorstel (R24a)', () => {
    const model = { forgePlan: { strength_oud: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'] as never, from: '2026-11-23' } } } };
    const c = initialConcept({ ...base, strategy: CURRENT, model });
    expect(c.draft.levels).toEqual({ rug: 'meer' });
  });

  it('niveaus uit het blok komen mee', () => {
    const model = { forgePlan: { strength_oud: { focus: { muscles: [], from: '2026-11-23', levels: { borst: 'meer', kuit: 'normaal' } as never } } } };
    expect(initialConcept({ ...base, strategy: CURRENT, model }).draft.levels).toEqual({ borst: 'meer', kuit: 'normaal' });
  });

  it('sameDraft telt niveaus op inhoud, niet op volgorde of op lege waarden', () => {
    expect(sameDraft(draft({ levels: { rug: 'meer', borst: 'meer' } }), draft({ levels: { borst: 'meer', rug: 'meer' } }))).toBe(true);
    expect(sameDraft(draft({}), draft({ minutes: 75 }))).toBe(false);
  });
});

describe('het concept in sessionStorage', () => {
  const concept = { draft: draft({ levels: { rug: 'meer' } }), notes: ['een regel'], blockChoice: 'new' as const };

  it('heen en terug geeft hetzelfde (R19)', () => {
    expect(parseConcept(JSON.stringify(concept))).toEqual(concept);
  });

  it('onbekende of kapotte vormen zijn geen concept', () => {
    for (const raw of [null, '', '{', '[]', '{"draft":{}}', JSON.stringify({ draft: { ...DRAFT, days: 9 } }), JSON.stringify({ draft: { ...DRAFT, minutes: 50 } }), JSON.stringify({ draft: { ...DRAFT, layout: 'raar' } })]) {
      expect(parseConcept(raw)).toBeUndefined();
    }
  });

  it('meer dan drie groepen op Meer uit een kapot concept wordt teruggebracht tot drie', () => {
    const raw = JSON.stringify({ draft: { ...DRAFT, levels: { rug: 'meer', borst: 'meer', schouders: 'meer', armen: 'meer' } }, notes: [] });
    expect(Object.values(parseConcept(raw)?.draft.levels ?? {}).filter((l) => l === 'meer')).toHaveLength(3);
  });
});

describe('de loopdagen', () => {
  const run = (id: string, kind: 'lang' | 'rustig'): SessionTemplate => ({
    id, name: id, type: 'cardio', focus: '', durationVariants: { full: 60 }, exercises: [], warmup: [], cooldown: [],
    baseStressProfile: kind === 'lang'
      ? { lowerBodyLoad: 'heavy', impact: 'heavy', eccentricLoad: 'moderate', intensity: 'high', upperBodyLoad: 'none', cardioLoad: 'high' }
      : { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'light', intensity: 'low', upperBodyLoad: 'none', cardioLoad: 'moderate' },
  } as SessionTemplate);
  const templates = [run('lang', 'lang'), run('rustig', 'rustig')];
  const plan = (templateId: string, scheduledDate: string, status = 'planned') => ({ templateId, scheduledDate, status }) as never;

  it('alleen een beenzware loop van deze week telt, met zijn dag van de week', () => {
    // 2026-12-05 is een zaterdag; de week loopt van 30 november tot en met 6 december.
    const runs = runDaysOfWeek({
      planned: [plan('lang', '2026-12-01'), plan('rustig', '2026-12-02'), plan('lang', '2026-12-04'), plan('lang', '2026-12-08'), plan('lang', '2026-12-03', 'skipped')],
      templates,
      today: '2026-12-05',
    });
    expect(runs.map((r) => r.weekday)).toEqual([1, 4]);
  });

  it('een lege week geeft geen loopdagen', () => {
    expect(runDaysOfWeek({ planned: [], templates, today: '2026-12-05' })).toEqual([]);
  });

  it('de regels erbij: vijf keer is alleen veel bij een zware loop, en zware loopdagen maken een beentraining licht', () => {
    const heavy = [{ weekday: 1, kind: 'lang' as const }, { weekday: 4, kind: 'interval' as const }];
    expect(fiveDaysAdvice(5, [])).toBeUndefined();
    expect(fiveDaysAdvice(5, heavy)).toBe(FIVE_DAYS_LINE);
    expect(fiveDaysAdvice(4, heavy)).toBeUndefined();
    expect(runLoadLine(heavy, 3)).toBe('Je loopt 2 keer zwaar. Eén beentraining wordt daarom licht.');
    expect(runLoadLine(heavy.slice(0, 1), 3)).toBeUndefined();
  });

  it('wizardContext neemt de instellingen mee en laat zonder instelling het advies gelden', () => {
    const ctx = wizardContext({ model: { setsPerSession: 14, spareLegs: false }, runs: [], today: '2026-12-05' });
    expect(ctx).toMatchObject({ setsPerSession: 14, spareLegs: false, repsFollowAim: true, fewerPlacesWhenRunning: false });
    expect(ctx.phaseId).toBeUndefined();
  });
});

describe('stap 2', () => {
  const ctx = {};
  const rows = (d: KrachtblokDraft, current?: StrengthProgramStrategy) => layoutRows({ draft: d, ctx, current, over: false, names: new Map([['t1', 'Boven A'], ['t2', 'Onder A'], ['t3', 'Boven B']]) });

  it('de rijen volgen het aantal, en Automatisch noemt wat het nu kiest uit de rekenregel', () => {
    expect(rows(draft({ days: 2 })).map((r) => r.title)).toEqual(['Automatisch', 'Heel lichaam, 2 keer']);
    expect(rows(draft({ days: 3 })).map((r) => r.title)).toEqual(['Automatisch', 'Heel lichaam, 3 keer', 'Boven, onder, boven']);
    expect(rows(draft({ days: 4 })).map((r) => r.title)).toEqual(['Automatisch', 'Boven en onder, 2 keer']);
    expect(rows(draft({ days: 5 })).map((r) => r.title)).toEqual(['Automatisch', 'Boven en onder, 2 keer, plus een dag zonder benen']);
    expect(rows(draft({ days: 3 }))[0].sub).toBe('Het advies. Nu: heel lichaam, 3 keer.');
  });

  it('Automatisch zegt bij zwaar bovenlichaam op 4 trainingen de opzet die focusDayKinds kiest, niet die van dayKindsFor', () => {
    const heavy = draft({ days: 4, levels: { rug: 'meer', borst: 'meer' } });
    expect(rows(heavy)[0].sub).toBe('Het advies. Nu: boven, onder, boven, zonder benen.');
    expect(rows(draft({ days: 4 }))[0].sub).toBe('Het advies. Nu: boven en onder, 2 keer.');
  });

  it('je huidige trainingen houden staat er bij een eigen blok, en uit als het aantal niet past', () => {
    const ok = rows(draft({ days: 3 }), CURRENT).find((r) => r.value === 'keep');
    expect(ok).toMatchObject({ title: 'Je huidige trainingen houden', sub: 'Boven A, Onder A, Boven B' });
    expect(ok?.disabled).toBeUndefined();
    const no = rows(draft({ days: 4 }), CURRENT).find((r) => r.value === 'keep');
    expect(no).toMatchObject({ disabled: true, sub: 'Je hebt er 3 en kiest 4 keer.' });
    expect(rows(draft({ days: 3 })).find((r) => r.value === 'keep')).toBeUndefined();
  });

  it('een rij die bij een ander aantal niet bestaat springt naar Automatisch, met één regel', () => {
    const available = rows(draft({ days: 4 })).map((r) => r.value);
    expect(settleLayout(draft({ days: 4, layout: 'full_body' }), available)).toEqual({ layout: 'auto', note: 'Bij 4 keer past Heel lichaam niet. Automatisch gekozen.' });
    expect(settleLayout(draft({ days: 4, layout: 'upper_lower' }), available)).toEqual({ layout: 'upper_lower' });
  });

  it('"naar 4 keer" verhoogt het aantal en zet de opzet op Automatisch (R21)', () => {
    expect(moreDaysDraft(draft({ days: 3, layout: 'full_body' }))).toMatchObject({ days: 4, layout: 'auto' });
    expect(moreDaysDraft(draft({ days: 5 })).days).toBe(5);
  });
});

describe('stap 4', () => {
  it('het aantal plekken is dat van focusPlan, en de tekst zegt het eerlijk (E3.10, R22)', () => {
    for (const [days, minutes] of [[2, 45], [2, 60], [3, 45], [3, 60], [3, 75], [4, 45], [4, 60], [5, 75]] as const) {
      const d = draft({ days, minutes });
      const view = placesView(d, {});
      expect(view.places).toBe(nadrukPlan(d, {}).places);
      expect(view.line.startsWith(view.places > 0 ? `Met ${days} trainingen van ${minutes} minuten is er ruimte voor nadruk op` : `Bij ${days} trainingen van ${minutes} minuten is er geen ruimte voor extra nadruk.`)).toBe(true);
    }
    expect(placesView(draft({ days: 2, minutes: 60 }), {}).usedText).toBe('');
    expect(placesView(draft({ days: 3, minutes: 75 }), {}).line).toBe('Met 3 trainingen van 75 minuten is er ruimte voor nadruk op 2 spiergroepen.');
  });

  it('zijn de plekken op, dan is Meer uit bij de andere groepen en staat er wat je kunt doen (E3.10)', () => {
    const d = draft({ days: 3, minutes: 60, levels: { rug: 'meer' } });
    const view = placesView(d, {});
    expect(view).toMatchObject({ places: 1, used: 1, full: true, moreDays: true, usedText: '1 van 1 plek gebruikt' });
    expect(view.fullLine).toBe('Geen plek meer. Zet een groep op Onderhouden of train een keer vaker.');
    const borst = levelOptions(d, {}, 'borst').find((o) => o.value === 'meer');
    expect(borst).toMatchObject({ disabled: true, reason: 'Geen plek meer.' });
    // De groep die al op Meer staat, kan er altijd af en weer op.
    expect(levelOptions(d, {}, 'rug').every((o) => !o.disabled)).toBe(true);
    // Bij 5 trainingen is er geen "naar" meer.
    expect(placesView(draft({ days: 5, minutes: 45, levels: { rug: 'meer' } }), {}).moreDays).toBe(false);
  });

  it('een groep op Onderhouden kan een plek erbij geven, en de regel noemt die groep', () => {
    const plain = placesView(draft({ days: 3, minutes: 60 }), {});
    const keeping = placesView(draft({ days: 3, minutes: 60, levels: { borst: 'onderhouden', schouders: 'onderhouden', armen: 'onderhouden', kuit: 'normaal' } }), {});
    if (keeping.places > plain.places) expect(keeping.gainLine).toMatch(/^Borst op Onderhouden maakt ruimte: je hebt nu \d plekken?\.$/);
    else expect(keeping.gainLine).toBeUndefined();
  });

  it('Kuit heeft geen Onderhouden: dat segment is uit met de reden', () => {
    const kuit = levelOptions(draft({}), {}, 'kuit');
    expect(kuit.find((o) => o.value === 'onderhouden')).toMatchObject({ disabled: true, reason: 'Kuit staat al op het minimum.' });
  });

  it('benen en bil op Meer zijn uit bij twee zware loopdagen, met de reden (R: lopen)', () => {
    const ctx = { runs: [{ weekday: 1, kind: 'lang' as const }, { weekday: 4, kind: 'interval' as const }] };
    expect(levelOptions(draft({ days: 4 }), ctx, 'benen').find((o) => o.value === 'meer')).toMatchObject({ disabled: true, reason: 'Je loopt 2 keer zwaar. Je benen krijgen daar al genoeg van.' });
    expect(levelOptions(draft({ days: 4 }), ctx, 'bil').find((o) => o.value === 'meer')?.disabled).toBe(true);
    expect(levelOptions(draft({ days: 4 }), {}, 'benen').find((o) => o.value === 'meer')?.disabled).toBe(false);
  });

  it('benen en bil op Meer zijn uit in een fase die dat niet toestaat', () => {
    const opt = levelOptions(draft({ days: 4 }), { phaseId: PHASE_BERG }, 'benen').find((o) => o.value === 'meer');
    expect(opt).toMatchObject({ disabled: true, reason: 'Niet in deze fase van je bergdoel.' });
    expect(levelOptions(draft({ days: 4 }), { phaseId: 'een_andere_fase' }, 'benen').find((o) => o.value === 'meer')?.disabled).toBe(false);
  });

  it('bij het bergdoel is borst op Meer uit met de reden', () => {
    const option = levelOptions(draft({ aim: 'lopen_bergen', days: 4 }), {}, 'borst').find((o) => o.value === 'meer');
    expect(option).toMatchObject({ disabled: true, reason: 'Bij dit doel blijft borst op peil.' });
  });

  it('een keuze die niet meer past gaat zichtbaar naar Normaal, met de groep erbij (R20)', () => {
    const settled = settleLevels(draft({ days: 2, minutes: 45, levels: { rug: 'meer', armen: 'meer' } }), {});
    expect(settled.levels).toEqual({ rug: 'normaal', armen: 'normaal' });
    expect(settled.notes).toHaveLength(2);
    expect(settled.notes[0].startsWith('Rug past niet meer op Meer en staat op Normaal.')).toBe(true);
    expect(settleLevels(draft({ days: 3, minutes: 60, levels: { rug: 'meer' } }), {})).toEqual({ levels: { rug: 'meer' }, notes: [] });
  });

  it('bij Spiermassa en een groep op 6 tot 9 sets staat de regel over 10 sets; bij 10 of meer niet (E3.13)', () => {
    // 4 keer 60 met rug op Meer: schouders komt op 6 uit (zie voorbeeld), dus de regel staat er.
    const six = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer' } }), {});
    expect(six.aimLine).toBe(TEN_SETS_LINE);
    // Niet bij een ander doel, ook niet als een groep tussen 6 en 9 uitkomt.
    expect(placesView(draft({ aim: 'kracht', days: 4, minutes: 60, levels: { rug: 'meer' } }), {}).aimLine).toBeUndefined();
  });

  it('bij 4 trainingen en drie groepen op Meer staat de rustige regel, zonder blokkade (E3.14)', () => {
    const three = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', schouders: 'meer' } }), {});
    expect(three.used).toBe(3);
    expect(three.threeLine).toBe(THREE_MORE_LINE);
    const two = placesView(draft({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer' } }), {});
    expect(two.threeLine).toBeUndefined();
    // Bij 3 trainingen is drie niet mogelijk; en bij 5 niet de regel van 4.
    expect(placesView(draft({ days: 5, minutes: 75, levels: { rug: 'meer', borst: 'meer', schouders: 'meer' } }), {}).threeLine).toBeUndefined();
  });
});
