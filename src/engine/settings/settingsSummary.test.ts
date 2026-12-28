import { buildDefaultProgramData } from '../../data/defaultProgram';
import { calmStartOpen } from '../today/calmStart';
import { describe, expect, it } from 'vitest';
import { durationNote } from './summary/summaryForge';
import { groupSummary } from './summary/summaryGroups';
import { rowSummary, searchValue, SUB_MAX_LENGTH } from './settingsSummary';
import { type SettingsFacts } from './summary/summaryTypes';
import { adviceDifferences } from './settingsDiff';
import { PAGE_ROWS, SETTINGS_PAGES, allRowIds } from '../../data/settingsLayout';
import { DEFAULT_WATCH_USE } from '../integrations/watchUse';
import { WEEK_SHAPE_CARDIO, WEEK_SHAPE_STRENGTH } from '../history/sports';
import { settingsHelp } from '../../data/settingsHelp';

const TODAY = '2026-10-22';

function facts(over: Partial<SettingsFacts> = {}): SettingsFacts {
  return {
    today: TODAY,
    settings: { strengthTrackedExternally: false, introSoundEnabled: true, lastExportedAt: '2026-10-10T09:00:00.000Z' },
    dailyTimeBudget: {
      tue: { preferredMinutes: 60 }, wed: { preferredMinutes: 60 }, thu: { preferredMinutes: 60 },
      fri: { preferredMinutes: 60 }, sat: { preferredMinutes: 120 }, sun: { preferredMinutes: 150 },
    },
    pairing: 'automatic',
    position: { weekInProgram: 9, totalWeeks: 45, phaseName: 'OPBOUW', phaseWeek: 3, phaseWeeks: 18 },
    goal: { name: 'GR5 / ALPENKLAAR', date: '2027-07-04' },
    treks: 2,
    vacations: 1,
    activeInjuries: 0,
    ambition: { chosen: 'standaard', effective: 'standaard' },
    weight: { kg: 71.62, source: 'macrofactor', date: '2026-10-22' },
    watch: { linked: true, syncedAt: new Date(2026, 9, 22, 14, 2).toISOString(), use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: true },
    strengthDurations: [
      { name: 'Bovenlichaam A', minutes: 55, source: 'learned', basedOn: 3 },
      { name: 'Benen A', minutes: 70, source: 'learned', basedOn: 4 },
    ],
    journeyOpen: 5,
    packKg: 8.4,
    folderSupported: true,
    folderChosen: true,
    storage: 'protected',
    snapshots: 2,
    buildLabel: '22 okt, 18:59',
    longSundayVisible: true,
    ...over,
  };
}

describe('rowSummary: planning', () => {
  it('counts the days with time and names the rest day', () => {
    expect(rowSummary('trainingstijd', facts()).value).toBe('6 dagen');
    expect(rowSummary('trainingstijd', facts({ dailyTimeBudget: {} }))).toEqual({ value: 'Niet ingesteld', dim: true });
    expect(rowSummary('rustdag', facts()).value).toBe('Maandag');
    expect(rowSummary('rustdag', facts({ settings: { ...facts().settings, restDay: 3 } })).value).toBe('Woensdag');
  });

  it('the row Rustdag says that you chose a week of your own, with the days', () => {
    expect(rowSummary('rustdag', facts()).sub).toBeUndefined();
    const shaped = facts({ settings: { ...facts().settings, restDay: 3, weekShape: { days: { tpl_long_run: 7, tpl_upper_a: 2, tpl_easy_run: 4, tpl_hill_intervals: 6 } } } });
    expect(rowSummary('rustdag', shaped)).toEqual({ value: 'Woensdag', sub: 'Eigen week: di, do, za, zo' });
    // A damaged shape does not count.
    const damaged = facts({ settings: { ...facts().settings, weekShape: { days: { tpl_long_run: 9 } } } });
    expect(rowSummary('rustdag', damaged).sub).toBeUndefined();
  });

  it('the row Sporten counts the roles (sports that count, step 5)', () => {
    expect(rowSummary('sporten', facts())).toEqual({ value: '2 gepland', sub: '1 telt mee' });
  });

  it('two trainings on one day shows the short choice', () => {
    expect(rowSummary('meerdere', facts({ pairing: 'never' })).value).toBe('Nee');
    expect(rowSummary('meerdere', facts({ pairing: 'only_if_useful' })).value).toBe('Alleen nodig');
  });

  it('Ambitie says temporary when ASCEND falls back', () => {
    expect(rowSummary('ambitie', facts()).value).toBe('Standaard');
    expect(rowSummary('ambitie', facts({ ambition: { chosen: 'stevig', effective: 'standaard' } })).value).toBe('Standaard, tijdelijk');
  });

  it('Groei van de lange loop: the advice, a choice and a damaged value', () => {
    expect(rowSummary('lange-loop', facts()).value).toBe('Volgens het onderzoek');
    expect(rowSummary('lange-loop', facts({ settings: { ...facts().settings, longRunGrowth: 'biweekly' } })).value).toBe('Rustiger');
    expect(rowSummary('lange-loop', facts({ settings: { ...facts().settings, longRunGrowth: 'wave' } })).value).toBe('Heel rustig');
    expect(rowSummary('lange-loop', facts({ settings: { ...facts().settings, longRunGrowth: 'snel' as never } })).value).toBe('Volgens het onderzoek');
  });

  it('Benen en een zware loop disappears if two trainings is not allowed', () => {
    expect(rowSummary('zware-dingen', facts()).hidden).toBe(false);
    expect(rowSummary('zware-dingen', facts({ pairing: 'never' })).hidden).toBe(true);
  });

  it('the group Planning says the rest day and the number of days, not only "6 dagen"', () => {
    const s = groupSummary('planning', facts({ settings: { ...facts().settings, sportFrequency: { running: 3 } } }));
    expect(s.value).toBe('Rust ma, 6 dagen');
    expect(s.sub).toBe('Hardlopen 3× per week');
  });

  it('a week from the first questions counts its own days, and without a strength day Kracht does not say "Aan"', () => {
    const settings = { ...facts().settings, weekShape: { days: { tpl_easy_run: 2, tpl_hill_intervals: 4, tpl_long_run: 6, tpl_herstel: 1 } } as never };
    expect(groupSummary('planning', facts({ settings })).value).toBe('Rust ma, 3 dagen');
    expect(groupSummary('forge', facts({ settings }))).toMatchObject({ value: 'Niet in je week', dim: true });
    expect(groupSummary('forge', facts()).value).toBe('Aan');
    expect(rowSummary('bundel-dagen', facts({ settings })).value).toBe('3 dagen');
  });

  it('strength switched off takes its days out of the count', () => {
    const { templates } = buildDefaultProgramData();
    const settings = { ...facts().settings, weekShape: { days: { tpl_easy_run: 2, tpl_upper_a: 3, tpl_lower_a: 5, tpl_long_run: 6 } } as never };
    expect(groupSummary('planning', facts({ settings, templates })).value).toBe('Rust ma, 4 dagen');
    expect(groupSummary('planning', facts({ settings: { ...settings, strengthTraining: false }, templates })).value).toBe('Rust ma, 2 dagen');
  });
});

describe('rowSummary: goal and treks', () => {
  it('shows the goal, the programme and the treks with real values', () => {
    expect(rowSummary('doelen', facts()).value).toBe('GR5, 4 jul');
    expect(rowSummary('programma', facts())).toEqual({ value: 'Week 9 van 45', sub: 'Nu Opbouw, week 3 van 18', hidden: false });
    expect(rowSummary('vrije-dagen', facts()).value).toBe('1 gepland');
    expect(rowSummary('reisplanner', facts()).value).toBe('5 open');
    expect(rowSummary('paklijst', facts()).value).toBe('8,4 kg');
    // The goal is in the row, and the state below it as soon as there is a date.
    expect(rowSummary('bergschoenen', facts()).value).toBe('100 km');
    expect(rowSummary('bergschoenen', facts()).sub).toBeUndefined();
    expect(rowSummary('bergschoenen', facts({ settings: { ...facts().settings, bootBreakInKm: 150 }, bootKm: 42.4 }))).toMatchObject({ value: '150 km', sub: '42 van 150 km ingelopen' });
    expect(rowSummary('bergschoenen-herinnering', facts()).checked).toBe(true);
    expect(rowSummary('bergschoenen-herinnering', facts({ settings: { ...facts().settings, bootBreakInReminder: false } })).checked).toBe(false);
    expect(rowSummary('water-per-etappe', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('zweet-vragen', facts()).checked).toBe(true);
    expect(rowSummary('zweet-vragen', facts({ settings: { ...facts().settings, askSweat: false } })).checked).toBe(false);
    expect(rowSummary('seizoensstrook', facts()).checked).toBe(true);
    expect(rowSummary('seizoensstrook', facts({ settings: { ...facts().settings, showSeasonStrip: false } })).checked).toBe(false);
  });

  it('the group Doel en tochten names the number of treks, not the week', () => {
    const s = groupSummary('doel', facts());
    expect(s.value).toBe('2 tochten');
    expect(s.sub).toBe('GR5 op 4 juli, opbouw');
    expect(groupSummary('doel', facts({ treks: 1 })).value).toBe('1 tocht');
  });

  it('without a goal there is no goal and an invitation', () => {
    const s = groupSummary('doel', facts({ goal: null, treks: 0 }));
    expect(s).toEqual({ value: 'Geen doel', dim: true, sub: 'Kies een doel om naartoe te plannen' });
    expect(rowSummary('doelen', facts({ goal: null }))).toEqual({ value: 'Geen doel', dim: true, sub: 'Een doel geeft je planning een einddatum' });
  });

  it('the long Sunday is hidden with a mountain goal', () => {
    expect(rowSummary('lange-zondag', facts({ longSundayVisible: false })).hidden).toBe(true);
    expect(rowSummary('lange-zondag', facts()).value).toBe('Bergtocht');
  });

  it('the gentle start is only there in its first two weeks (adjustable)', () => {
    expect(rowSummary('rustige-instap', facts()).hidden).toBe(true);
    expect(rowSummary('rustige-instap', facts({ calmStartOpen: true }))).toMatchObject({ value: 'Aan' });
    expect(calmStartOpen('2026-11-30', '2026-12-13')).toBe(true);
    expect(calmStartOpen('2026-11-30', '2026-12-14')).toBe(false);
    expect(calmStartOpen('2026-12-01', '2026-12-02')).toBe(false);
    expect(calmStartOpen(undefined, '2026-12-02')).toBe(false);
  });
});

describe('rowSummary: the sound after the rest and the vibration', () => {
  // The rest timer only exists when you keep your sets in ASCEND.
  const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });

  it('with sound and vibration, or only sound, the row is just there', () => {
    expect(rowSummary('forge-geluid', withForge({})).hidden).toBeFalsy();
    expect(rowSummary('forge-geluid', withForge({ restAlert: 'sound' })).hidden).toBeFalsy();
    expect(rowSummary('forge-geluid', withForge({ restAlert: 'sound' })).sub).toBeUndefined();
  });

  it('with only vibration the sound chooses the rhythm: the row stays, with a fact below it', () => {
    const r = rowSummary('forge-geluid', withForge({ restAlert: 'vibrate', restSound: 'boxing' }));
    expect(r.hidden).toBeFalsy();
    // An older choice reads as the clear bell.
    expect(r.value).toBe('Heldere bel');
    expect(r.sub).toBe('Je voelt alleen het ritme');
  });

  it('without a signal, or without an automatic rest timer, there is nothing to choose', () => {
    expect(rowSummary('forge-geluid', withForge({ restAlert: 'off' })).hidden).toBe(true);
    expect(rowSummary('forge-geluid', withForge({ restAuto: false })).hidden).toBe(true);
  });
});

describe('rowSummary: forge', () => {
  it('Forge is on by default, with the advice as choice', () => {
    expect(rowSummary('forge', facts()).checked).toBe(true);
    expect(rowSummary('forge-volgorde', facts()).value).toBe('Gewicht');
    expect(rowSummary('forge-sets', facts()).value).toBe('Dalend');
    expect(rowSummary('forge-opwarmen', facts()).value).toBe('Slim');
    expect(rowSummary('forge-opwarmbereik', facts()).value).toBe('Per spiergroep');
    // On by default; with a warm-up per exercise there is nothing to dim.
    expect(rowSummary('forge-opwarmset-later', facts())).toMatchObject({ checked: true, sub: 'Gedempt, met één zin waarom' });
    expect(rowSummary('forge-opwarmset-later', facts({ settings: { ...facts().settings, strengthModel: { warmupScope: 'exercise' } } })).sub).toBe('Niets te dempen bij Per oefening');
    expect(rowSummary('forge-schatting', facts()).value).toBe('Tot 20');
    expect(rowSummary('forge-rust', facts()).checked).toBe(true);
    expect(rowSummary('forge-signaal', facts()).value).toBe('Geluid en trillen');
    expect(rowSummary('forge-geluid', facts()).value).toBe('Heldere bel');
    expect(rowSummary('forge-geluid', facts({ settings: { ...facts().settings, strengthModel: { restSound: 'lyre' } } })).value).toBe('Lier');
    expect(rowSummary('forge-scherm', facts()).checked).toBe(true);
    // Plates per set are off by default, and what was left is only asked when it went differently.
    expect(rowSummary('forge-schijven', facts()).checked).toBe(false);
    expect(rowSummary('forge-rir-snel', facts()).value).toBe('Bij afwijking');
    expect(rowSummary('forge-rir-snel', facts({ settings: { ...facts().settings, strengthModel: { quickRir: false } } }))).toMatchObject({ value: 'Uit', dim: true });
    expect(rowSummary('forge-rir-snel', facts({ settings: { ...facts().settings, strengthModel: { quickRirMode: 'vaker' } } })).value).toBe('Vaker vragen');
    expect(rowSummary('forge-ijkset', facts()).value).toBe('Vragen');
    expect(rowSummary('forge-ijkset', facts({ settings: { ...facts().settings, strengthModel: { calibration: false } } }))).toMatchObject({ value: 'Uit', dim: true });
    expect(rowSummary('forge-ijkset', facts({ settings: { ...facts().settings, strengthModel: { calibrationMode: 'automatisch' } } })).value).toBe('Automatisch');
    expect(rowSummary('forge-1rm', facts()).checked).toBe(true);
    expect(rowSummary('forge-1rm', facts({ settings: { ...facts().settings, strengthModel: { showOneRm: false } } })).checked).toBe(false);
    expect(rowSummary('forge-doorvoeren', facts()).value).toBe('Gelijke sets');
    expect(rowSummary('forge-doorvoeren', facts({ settings: { ...facts().settings, strengthModel: { carryWeights: false } } })).value).toBe('Uit');
    expect(rowSummary('forge-doorvoeren', facts({ settings: { ...facts().settings, strengthModel: { carryMode: 'shift' } } })).value).toBe('Zelfde verschil');
    expect(groupSummary('forge', facts())).toEqual({ value: 'Aan', sub: 'Eerst gewicht, opwarmen slim' });
  });

  it('Forge shows: 1RM as advice, working weight if you choose it, and gone without the 1RM block', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('forge-weergave', facts())).toEqual({ value: '1RM', hidden: false });
    expect(rowSummary('forge-weergave', withForge({ oneRmView: 'work_weight' })).value).toBe('Werkgewicht');
    expect(rowSummary('forge-weergave', withForge({ showOneRm: false })).hidden).toBe(true);
    expect(rowSummary('forge-weergave', withForge({ enabled: false })).hidden).toBe(true);
  });

  it('Vergelijken met, extra lines and order: the advice is in it, a choice changes the row, off hides it', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('forge-vergelijken', facts())).toEqual({ value: '4 en 8 weken', hidden: false });
    expect(rowSummary('forge-vergelijken', withForge({ compareWeeks: '2_4' })).value).toBe('2 en 4 weken');
    expect(rowSummary('forge-vergelijken', withForge({ enabled: false })).hidden).toBe(true);
    expect(rowSummary('forge-extras', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('forge-extras', withForge({ showExtras: false })).checked).toBe(false);
    expect(rowSummary('forge-vegen', facts()).checked).toBe(true);
    expect(rowSummary('forge-bergspieren-aan', facts()).checked).toBe(true);
    expect(rowSummary('forge-enkel', facts()).checked).toBe(true);
    expect(rowSummary('forge-enkel', withForge({ mountainBalance: false })).checked).toBe(false);
    expect(rowSummary('forge-bergspieren-aan', withForge({ mountainMuscles: false })).checked).toBe(false);
    // This row belongs to the mountain muscles: with those off it does not exist.
    expect(rowSummary('forge-enkel', withForge({ mountainMuscles: false })).hidden).toBe(true);
    expect(rowSummary('forge-vegen', facts({ settings: { ...facts().settings, forgeSwipeDelete: false } })).checked).toBe(false);
    expect(rowSummary('forge-oefeningen', facts()).value).toBe('Een per scherm');
    expect(rowSummary('forge-oefeningen', facts({ settings: { ...facts().settings, forgeLayout: 'lijst' } })).value).toBe('Onder elkaar');
    expect(rowSummary('forge-verloop', facts()).value).toBe('Alleen wijzigingen');
    expect(rowSummary('forge-verloop', facts({ settings: { ...facts().settings, forgeLogView: 'alle' } })).value).toBe('Alle sets');
    expect(rowSummary('forge-onderbreking', facts()).value).toBe('45 minuten');
    expect(rowSummary('forge-onderbreking', facts({ settings: { ...facts().settings, forgeLongBreak: 0 } })).value).toBe('Uit');
    expect(rowSummary('forge-onderbreking', facts({ settings: { ...facts().settings, forgeLongBreak: 90 } })).value).toBe('90 minuten');
    expect(rowSummary('forge-lijntjes', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('forge-lijntjes', withForge({ showTrendLines: false })).checked).toBe(false);
    expect(rowSummary('forge-volgorde-lijst', facts()).value).toBe('Meest getraind');
    expect(rowSummary('forge-volgorde-lijst', withForge({ listSort: 'name' })).value).toBe('Op naam');
  });

  it('Uitleg standaard uitgeklapt is off by default', () => {
    expect(rowSummary('forge-uitleg-open', facts()).checked).toBe(false);
    expect(rowSummary('forge-uitleg-open', facts({ settings: { ...facts().settings, guideOpen: true } })).checked).toBe(true);
    expect(rowSummary('forge-uitleg-open', facts({ settings: { ...facts().settings, guideOpen: 'ja' as unknown as boolean } })).checked).toBe(false);
  });

  it('Bijsturen is on, RIR beforehand is on hint, and a choice changes the row', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('forge-bijsturen', withForge({}))).toEqual({ checked: true, hidden: false });
    expect(rowSummary('forge-bijsturen', withForge({ adjustLive: false })).checked).toBe(false);
    expect(rowSummary('forge-bijsturen', withForge({ enabled: false })).hidden).toBe(true);
    // Three modes; an old switch that was off stays off.
    expect(rowSummary('forge-zwaarder', withForge({})).value).toBe('Zelf zetten');
    expect(rowSummary('forge-zwaarder', withForge({ adjustHeavier: true })).value).toBe('Zelf zetten');
    expect(rowSummary('forge-zwaarder', withForge({ heavierMode: 'vragen' })).value).toBe('Eerst vragen');
    expect(rowSummary('forge-zwaarder', withForge({ adjustHeavier: false }))).toMatchObject({ value: 'Uit', dim: true });
    expect(rowSummary('forge-rir-vooraf', facts()).value).toBe('Als hint');
    expect(rowSummary('forge-rir-vooraf', withForge({ rirPrefill: 'target' })).value).toBe('Met het doel');
    expect(rowSummary('forge-rir-vooraf', withForge({ rirPrefill: 'rommel' })).value).toBe('Als hint');
  });

  it('calisthenics: three switches, on by default; they have a row of their own, so Bij het invullen does not count them', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    for (const id of ['forge-stappen', 'forge-netjes', 'forge-band']) expect(rowSummary(id, withForge({})), id).toMatchObject({ checked: true });
    expect(rowSummary('forge-stappen', withForge({ ladderRow: false })).checked).toBe(false);
    expect(rowSummary('forge-netjes', withForge({ askClean: false })).checked).toBe(false);
    expect(rowSummary('forge-band', withForge({ askBand: false })).checked).toBe(false);
    expect(rowSummary('forge-netjes', withForge({ ladderRow: false })).hidden).toBe(true);
    expect(rowSummary('bundel-invullen', withForge({})).value).toBe('Advies');
    expect(rowSummary('bundel-invullen', withForge({ askClean: false, askBand: false })).value).toBe('Advies');
    expect(rowSummary('bundel-invullen', withForge({ rirPrefill: 'target' })).value).toBe('1 aangepast');
  });

  it('Zonder spotter is on, and the safety arms belong to the gym', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('forge-spotter', withForge({}))).toEqual({ checked: true, hidden: false });
    expect(rowSummary('forge-spotter', withForge({ noSpotter: false })).checked).toBe(false);
    expect(rowSummary('forge-spotter', withForge({ enabled: false })).hidden).toBe(true);
    expect(rowSummary('spotterrek', withForge({})).checked).toBe(false);
    const rack = { activeProfileId: 'a', profiles: [{ id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 }, stackStepKg: 5, spotterRack: true }] };
    expect(rowSummary('spotterrek', withForge(rack)).checked).toBe(true);
  });

  it('the warm-up: by default without a band, the timer Zelf starten; also without Kracht meerekenen', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    const gym = (warmupGear: string[]) => ({ activeProfileId: 'a', profiles: [{ id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 }, stackStepKg: 5, warmupGear }] });
    expect(rowSummary('opwarm-gereedschap', withForge({})).value).toBe('Zonder elastiek');
    expect(rowSummary('opwarm-gereedschap', withForge(gym(['band']))).value).toBe('Met elastiek');
    expect(rowSummary('opwarm-timer', withForge({}))).toMatchObject({ value: 'Zelf starten' });
    expect(rowSummary('opwarm-timer', withForge({ warmupTimer: 'uit' }))).toMatchObject({ value: 'Uit', dim: true });
    expect(rowSummary('opwarm-timer', withForge({ enabled: false })).hidden).toBeFalsy();
  });

  it('Standen onthouden is on by default and follows the choice; Standen per toestel counts machines with settings', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('standen-onthouden', facts())).toEqual({ checked: true });
    expect(rowSummary('standen-onthouden', withForge({ learnStands: false })).checked).toBe(false);
    expect(rowSummary('toestelgewichten', facts()).value).toBe('Geen');
    const profile = { id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 }, stackStepKg: 5, exerciseStandsKg: { 'leg-extension': { kg: [7, 14] } } };
    expect(rowSummary('toestelgewichten', withForge({ activeProfileId: 'a', profiles: [profile] })).value).toBe('1 toestel');
  });

  it('Toestellen leren is on with the label auto, and Voorstel naast MacroFactor is off and shows the state', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('forge-leren', facts())).toEqual({ value: 'Geleerd', hidden: false });
    expect(rowSummary('forge-leren', withForge({ learnStacks: false })).value).toBe('Profiel');
    expect(rowSummary('forge-leren', withForge({ stackWeights: 'used_only' })).value).toBe('Alleen gebruikt');
    expect(rowSummary('forge-leren', withForge({ enabled: false })).hidden).toBe(true);
    expect(rowSummary('forge-pauze', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('forge-pauze', withForge({ lighterAfterBreak: false })).checked).toBe(false);
    // Emphasis and reps, with the advice as the default.
    expect(rowSummary('forge-plekken', facts()).value).toBe('Automatisch');
    expect(rowSummary('forge-plekken', withForge({ focusPlaces: 2 })).value).toBe('2');
    expect(rowSummary('forge-sets-per-training', facts()).value).toBe('16');
    expect(rowSummary('forge-benen-sparen', facts()).checked).toBe(true);
    expect(rowSummary('forge-minder-nadruk', facts()).checked).toBe(false);
    expect(rowSummary('forge-herhalingen-doel', withForge({ repsFollowAim: false })).checked).toBe(false);
    // Your level is the last line without a part; without a line the app assumes it from your trainings.
    expect(rowSummary('forge-niveau', facts()).value).toBe('Uit je trainingen');
    expect(rowSummary('forge-niveau', withForge({ levelHistory: [{ level: 'beginner', from: '2026-01-01', source: 'profiel' }, { level: 'ervaren', from: '2026-03-01', source: 'zelf', part: 'benen' }] })).value).toBe('Beginner');
    expect(rowSummary('forge-niveau', withForge({ levelHistory: [{ level: 'beginner', from: '2026-01-01', source: 'profiel' }, { level: 'gevorderd', from: '2026-05-01', source: 'voorstel' }] })).value).toBe('Gevorderd');
    expect(rowSummary('forge-vermoeidheid', facts())).toEqual({ value: 'Leren', hidden: false });
    expect(rowSummary('forge-vermoeidheid', withForge({ fatigue: 'fixed' }))).toEqual({ value: 'Vast 3%', hidden: false });
    expect(rowSummary('forge-vermoeidheid', withForge({ enabled: false })).hidden).toBe(true);
    expect(rowSummary('forge-dumbbells', facts())).toEqual({ value: 'Vanzelf', hidden: false });
    expect(rowSummary('forge-dumbbells', withForge({ dumbbellLog: 'total' })).value).toBe('Totaal van twee');
    expect(rowSummary('forge-dumbbells', withForge({ enabled: false })).hidden).toBe(true);
  });

  it('off: the group names the gym', () => {
    const settings = { ...facts().settings, strengthModel: { enabled: false } };
    expect(groupSummary('forge', facts({ settings }))).toEqual({ value: 'Uit', dim: true, sub: 'Sportschool: 2 stangen, 7 schijven' });
  });

  it('the gym in kilos', () => {
    expect(rowSummary('stangen', facts()).value).toBe('20 en 15 kg');
    expect(rowSummary('schijven', facts()).value).toBe('1,25 tot 25 kg');
    expect(rowSummary('dumbbells', facts()).value).toBe('2 tot 50 kg');
    expect(rowSummary('kabels', facts()).value).toBe('Per 5 kg');
  });

  it('the gym and the weights per machine', () => {
    const withForge = (strengthModel: object) => facts({ settings: { ...facts().settings, strengthModel } });
    expect(rowSummary('gym-profiel', facts()).value).toBe('Mijn sportschool');
    expect(rowSummary('toestelgewichten', facts())).toEqual({ value: 'Geen', dim: true });
    const gym = { id: 'a', name: 'Sportschool A', barsKg: [20], platesKg: [5], stackStepKg: 5, exerciseWeightsKg: { 'cable-fly': [4.5, 9, 13.5, 18] } };
    expect(rowSummary('toestelgewichten', withForge({ profiles: [gym], activeProfileId: 'a' }))).toEqual({ value: '1 toestel' });
    const two = withForge({ profiles: [gym, { ...gym, id: 'b', name: 'Sportschool B', exerciseWeightsKg: undefined }], activeProfileId: 'a' });
    expect(rowSummary('toestelgewichten', two)).toEqual({ value: '1 toestel', sub: 'Voor Sportschool A' });
    const gymAdd = { ...gym, addOnKg: [2.3], exerciseAddOnKg: { 'kelso-shrug': [] } };
    expect(rowSummary('tussengewichten', facts())).toEqual({ value: 'Geen', dim: true });
    expect(rowSummary('tussengewichten', withForge({ profiles: [gymAdd], activeProfileId: 'a' }))).toEqual({ value: '2,3 kg', sub: '1 toestel anders' });
    expect(rowSummary('gym-profiel', two).value).toBe('Sportschool A');
  });

  it('the training duration is auto if ASCEND learned it, and disappears without strength trainings', () => {
    expect(rowSummary('trainingsduur', facts())).toEqual({ value: '55 tot 70 min', auto: true, hidden: false });
    expect(rowSummary('trainingsduur', facts({ strengthDurations: [{ name: 'A', minutes: 60, source: 'default', basedOn: 0 }] }))).toEqual({ value: '60 min', auto: false, hidden: false });
    expect(rowSummary('trainingsduur', facts({ strengthDurations: [] })).hidden).toBe(true);
  });

  // The advice is to show it and not to shorten: 0, also without the field.
  it('at most per strength training: the advice not to shorten, a choice keeps the shortening', () => {
    const inApp = (extra: object = {}) => facts({ settings: { ...facts().settings, ...extra } });
    expect(rowSummary('forge-tijdsgrens', inApp())).toEqual({ value: 'Niet inkorten' });
    expect(rowSummary('forge-grens-kracht', inApp()).value).toBe('Niet inkorten');
    expect(rowSummary('forge-grens-been', inApp({ forgeCapLegs: 90 })).value).toBe('90 min');
    expect(rowSummary('forge-tijdsgrens', inApp({ forgeCapStrength: 60, forgeCapLegs: 75 }))).toMatchObject({ value: '60 en 75 min', sub: 'Kracht en beendag' });
    expect(rowSummary('forge-tijdsgrens', inApp({ forgeCapLegs: 75 }))).toMatchObject({ value: '75 min', sub: 'Alleen een beendag' });
    expect(rowSummary('forge-tijdsgrens', inApp({ forgeCapStrength: 0, forgeCapLegs: 0 }))).toMatchObject({ value: 'Niet inkorten' });
  });

});

describe('rowSummary: showing body fat percentage', () => {
  it('is on by default if there are measurements, and off if you say so', () => {
    expect(rowSummary('vetpercentage', facts({ hasBodyFat: true }))).toEqual({ checked: true, hidden: false });
    expect(rowSummary('vetpercentage', facts({ hasBodyFat: true, settings: { ...facts().settings, showBodyFat: false } }))).toEqual({ checked: false, hidden: false });
  });

  it('is not there without measurements with body fat percentage', () => {
    expect(rowSummary('vetpercentage', facts()).hidden).toBe(true);
    expect(rowSummary('vetpercentage', facts({ hasBodyFat: false })).hidden).toBe(true);
  });
});

describe('rowSummary: body', () => {
  it('weight from MacroFactor is auto, with the source and the date', () => {
    expect(rowSummary('lichaamsgewicht', facts())).toEqual({ value: '71,6 kg', auto: true, sub: 'MacroFactor, 22 okt' });
    expect(rowSummary('lichaamsgewicht', facts({ weight: { kg: 70, source: 'manual', date: '2026-10-01' } }))).toEqual({ value: '70 kg', auto: false, sub: 'Zelf ingevuld, 1 okt' });
    expect(rowSummary('lichaamsgewicht', facts({ weight: null }))).toEqual({ value: 'Niet ingevuld', dim: true });
    // A weight from Health Connect says where it comes from and from when it is.
    expect(rowSummary('lichaamsgewicht', facts({ weight: { kg: 68.5, source: 'health-connect', date: '2026-11-03' } }))).toEqual({ value: '68,5 kg', auto: true, sub: 'Uit Health Connect, 3 nov' });
    // On is the advice; on without the permission says so below.
    expect(rowSummary('health-connect-gewicht', facts())).toMatchObject({ checked: true });
    expect(rowSummary('health-connect-gewicht', facts({ healthConnect: { inApp: true, enabled: true } }))).toMatchObject({ checked: true, sub: 'Nog geen toestemming voor gewicht' });
    expect(rowSummary('health-connect-gewicht', facts({ healthConnect: { inApp: true, enabled: true, weightGranted: true } }))).toMatchObject({ checked: true });
    expect(rowSummary('health-connect-gewicht', facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true, weightFromHealthConnect: false } }))).toMatchObject({ checked: false });
  });

  it('with a trend the trend comes first and the last weighing below it', () => {
    expect(rowSummary('lichaamsgewicht', facts({ weight: { kg: 79.1, source: 'health-connect', date: '2026-11-03', trendKg: 78.4 } }))).toEqual({ value: 'Trend 78,4 kg', auto: true, sub: 'Laatste weging 79,1 kg, 3 nov' });
    expect(rowSummary('gewicht-kaart', facts())).toMatchObject({ checked: true });
    expect(rowSummary('gewicht-kaart', facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true, weightCard: false } }))).toMatchObject({ checked: false });
    expect(rowSummary('gewichtstrend', facts())).toMatchObject({ checked: true });
    expect(rowSummary('gewichtstrend', facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true, weightTrend: false } }))).toMatchObject({ checked: false });
  });

  it('heart rate: threshold, maximum or nothing', () => {
    const hr = (heartRate: { lthr?: number; maxHr?: number }) => facts({ settings: { ...facts().settings, heartRate } });
    expect(rowSummary('hartslag', hr({ lthr: 172 })).value).toBe('Drempel 172');
    expect(rowSummary('hartslag', hr({ maxHr: 194 })).value).toBe('Max 194');
    expect(rowSummary('hartslag', hr({}))).toEqual({ value: 'Niet ingevuld', dim: true, sub: 'Zonder hartslag alleen zonenummers' });
  });

  it('without weight it says Niet ingevuld, not Leeg', () => {
    expect(groupSummary('lichaam', facts({ weight: null }))).toMatchObject({ value: 'Niet ingevuld', dim: true });
  });

  it('the rows of Klaar voor je doel are only there when a goal makes use of them', () => {
    const ids = ['klaar-weging', 'klaar-groei', 'klaar-marge', 'doeltijd-voorstel'];
    const shown = (goalUse?: SettingsFacts['goalUse']) => ids.filter((id) => !rowSummary(id, facts({ goalUse })).hidden);
    const none = { timedRace: false, strength: false, limit: false };
    expect(shown()).toEqual([]);
    expect(shown(none)).toEqual([]);
    expect(shown({ ...none, timedRace: true })).toEqual(['klaar-weging', 'klaar-groei', 'doeltijd-voorstel']);
    expect(shown({ ...none, strength: true })).toEqual(['klaar-weging', 'klaar-groei']);
    expect(shown({ ...none, limit: true })).toEqual(['klaar-groei', 'klaar-marge']);
  });

  it('injuries: none or the number', () => {
    expect(rowSummary('blessures', facts()).value).toBe('Geen');
    expect(rowSummary('blessures', facts({ activeInjuries: 2 })).value).toBe('2 actief');
    expect(groupSummary('lichaam', facts({ settings: { ...facts().settings, heartRate: { lthr: 172 } } })).sub).toBe('Drempel 172 bpm, geen blessures');
  });

  it('figure: Automatisch says honestly that it is not known yet', () => {
    expect(rowSummary('figuur', facts())).toEqual({ value: 'Man', auto: true, sub: 'Nog niet gekozen, dus je ziet de man' });
    expect(rowSummary('figuur', facts({ linkedSex: 'vrouw' }))).toEqual({ value: 'Vrouw', auto: true, sub: 'Uit je koppeling' });
    expect(rowSummary('figuur', facts({ settings: { ...facts().settings, figure: 'vrouw' } }))).toEqual({ value: 'Vrouw' });
    expect(rowSummary('figuur', facts({ settings: { ...facts().settings, figure: 'man' }, linkedSex: 'vrouw' }))).toEqual({ value: 'Man' });
  });
});

describe('rowSummary: what was going on', () => {
  const withSettings = (over: Partial<SettingsFacts['settings']>) => facts({ settings: { ...facts().settings, ...over } });

  it('everything is on by default, with your pattern as cause', () => {
    expect(rowSummary('wat-teken', facts()).checked).toBe(true);
    expect(rowSummary('wat-overzicht', facts())).toEqual({ checked: true, sub: 'Wat een reden met je doet' });
    expect(rowSummary('wat-test', facts()).checked).toBe(true);
    expect(rowSummary('wat-oorzaak', facts())).toEqual({ value: 'Ook je patroon', sub: 'Uit weer, horloge, logboek en je patroon' });
  });

  it('examples by name: on by default, off makes the row neutral', () => {
    expect(rowSummary('wat-namen', facts())).toEqual({ checked: true, sub: 'Alcohol en wiet staan in de uitleg' });
    expect(rowSummary('wat-namen', withSettings({ influenceNames: false }))).toEqual({ checked: false, sub: 'De uitleg blijft neutraal' });
  });

  it('a switch that is off, and the cause in three steps', () => {
    expect(rowSummary('wat-teken', withSettings({ influenceSign: false })).checked).toBe(false);
    expect(rowSummary('wat-overzicht', withSettings({ influenceOverview: false })).checked).toBe(false);
    expect(rowSummary('wat-test', withSettings({ influenceTestMove: false })).checked).toBe(false);
    expect(rowSummary('wat-oorzaak', withSettings({ influenceCause: 'weet' })).value).toBe('Wat bekend is');
    expect(rowSummary('wat-oorzaak', withSettings({ influenceCause: 'uit' })).value).toBe('Uit');
  });

  it('recorded counts the times, and a sheet only viewed does not count', () => {
    expect(rowSummary('wat-vastgelegd', facts())).toEqual({ value: 'Nog niets', dim: true });
    const note = (id: string, over = {}) => ({ id, date: '2026-10-20', reasons: [], updatedAt: '2026-10-21T08:00:00.000Z', ...over });
    const list = [note('a', { reasons: [{ reason: 'stress' }] }), note('b', { excludeHeartRate: true }), note('c', { seen: true })];
    expect(rowSummary('wat-vastgelegd', withSettings({ influences: list }))).toEqual({ value: '2 keer', sub: 'Bekijken, wijzigen of wissen' });
  });

  it('says no judgement anywhere', () => {
    const f = withSettings({ influences: [{ id: 'a', date: '2026-10-20', reasons: [{ reason: 'alcohol' }], updatedAt: '2026-10-21T08:00:00.000Z' }] });
    for (const id of ['wat-teken', 'wat-oorzaak', 'wat-overzicht', 'wat-test', 'wat-vastgelegd']) {
      expect(JSON.stringify(rowSummary(id, f))).not.toMatch(/helaas|minder drinken/i);
    }
  });
});

describe('rowSummary: counting intensity', () => {
  it('is by default on your heart rate and follows the choice', () => {
    expect(rowSummary('intensiteit', facts()).value).toBe('Naar je hartslag');
    expect(rowSummary('intensiteit', facts({ settings: { ...facts().settings, intensityCounting: 'plan' } })).value).toBe('Naar het plan');
    expect(rowSummary('intensiteit', facts({ settings: { ...facts().settings, intensityCounting: 'iets' as never } })).value).toBe('Naar je hartslag');
  });
});

describe('rowSummary: today and notifications', () => {
  it('says the name of the profile instead of how many are on', () => {
    expect(rowSummary('kaarten', facts())).toMatchObject({ value: 'Alles', dim: false });
    const settings = { ...facts().settings, overviews: { weekReview: false, morningCheckIn: false }, introSoundEnabled: false };
    expect(rowSummary('kaarten', facts({ settings }))).toMatchObject({ value: 'Eigen keuze', dim: true });
  });

  it('best moment: a switch that is on by default, also if the key is missing', () => {
    expect(rowSummary('beste-moment', facts())).toEqual({ checked: true });
    expect(rowSummary('weer-plek', facts())).toMatchObject({ checked: true });
    expect(rowSummary('weer-plek', facts({ settings: { ...facts().settings, overviews: { placeWeather: false } } })).checked).toBe(false);
    expect(rowSummary('beste-moment', facts({ settings: { ...facts().settings, overviews: { weatherLine: false } } })).checked).toBe(true);
    expect(rowSummary('beste-moment', facts({ settings: { ...facts().settings, overviews: { bestMoment: false } } })).checked).toBe(false);
    const off = { ...facts().settings, overviews: { bestMoment: false } };
    // The best moment is in no profile, so the profile stays what it was.
    expect(rowSummary('kaarten', facts({ settings: off })).value).toBe('Alles');
  });

  it('the day of the review belongs to the review', () => {
    expect(rowSummary('weekterugblik-dag', facts()).value).toBe('Zo en ma');
    expect(rowSummary('ochtend-vanaf', facts()).value).toBe('05:00');
    const settings = { ...facts().settings, overviews: { weekReview: false } };
    expect(rowSummary('weekterugblik-dag', facts({ settings })).hidden).toBe(true);
  });

  it('place: follows your location (auto), a chosen place or nothing', () => {
    const at = (homeLocation: { name: string; lat: number; lon: number } | undefined, overviews = {}) => facts({ settings: { ...facts().settings, homeLocation, overviews } });
    expect(rowSummary('weerplaats', at({ name: 'Mijn locatie', lat: 1, lon: 2 }))).toEqual({ value: 'Volgt je locatie', auto: true });
    expect(rowSummary('weerplaats', at({ name: 'Mijn locatie', lat: 1, lon: 2 }, { weatherFollowsLocation: false })).value).toBe('Mijn locatie');
    expect(rowSummary('weerplaats', at({ name: 'Utrecht', lat: 1, lon: 2 })).value).toBe('Utrecht');
    expect(rowSummary('weerplaats', at(undefined))).toEqual({ value: 'Niet gekozen', dim: true });
  });

  it('what ASCEND learned about your clothing, only with clothing advice on', () => {
    expect(rowSummary('kleding-voorkeur', facts())).toEqual({ value: 'Standaard', auto: false, dim: true, hidden: false });
    const settings = { ...facts().settings, clothingAdjust: { running: 1 } };
    expect(rowSummary('kleding-voorkeur', facts({ settings }))).toMatchObject({ value: 'Hardlopen 1° lichter', auto: false, dim: false });
    expect(rowSummary('kleding-voorkeur', facts({ settings: { ...settings, clothingAdjust: { running: -0.5 } } })).value).toBe('Hardlopen 0,5° warmer');
    expect(rowSummary('kleding-voorkeur', facts({ settings: { ...settings, overviews: { clothingAdvice: false } } })).hidden).toBe(true);
  });
});

describe('rowSummary: connections', () => {
  it('Garmin connected with the time of the last time', () => {
    expect(rowSummary('garmin', facts())).toEqual({ value: 'Verbonden', dot: 'ok', sub: 'Laatst bijgewerkt om 14:02' });
  });

  it('not connected: only the row to connect, the switches are not there', () => {
    const f = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('garmin', f)).toEqual({ value: 'Koppelen', sub: 'Trainingen, slaap en hartslag' });
    expect(rowSummary('slaap', f).hidden).toBe(true);
    expect(rowSummary('macrofactor', f)).toEqual({ title: 'Gewicht inlezen', value: 'Nog niet', dim: true, sub: 'Gewicht uit MacroFactor' });
  });

  it('a Samsung without intervals.icu: the row carries the watch, and is itself again once connected', () => {
    const android = { ...facts().settings, watchBrand: 'android' as const };
    const f = facts({ settings: android, watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('garmin', f)).toEqual({ title: 'Je horloge', value: 'Android', sub: 'Via Health Connect op je telefoon' });
    expect(rowSummary('garmin', facts({ settings: android })).title).toBeUndefined();
  });

  it('a failed read says Niet te lezen and never Koppelen', () => {
    const f = facts({ watch: null, watchUnreadable: true });
    expect(rowSummary('garmin', f)).toEqual({ value: 'Niet te lezen', dim: true, sub: 'Probeer het zo opnieuw' });
    expect(groupSummary('lichaam', f).sub).toBe('Horloge niet te lezen');
    expect(groupSummary('lichaam', f).sub.length).toBeLessThanOrEqual(SUB_MAX_LENGTH);
  });

  it('Vanzelf afvinken disappears if Trainingen is off, instead of staying greyed out', () => {
    const f = facts({ watch: { linked: true, use: { ...DEFAULT_WATCH_USE, activities: false }, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('vanzelf-afvinken', f)).toEqual({ checked: true, hidden: true });
    expect(rowSummary('vanzelf-afvinken', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('garmin-trainingen', f).checked).toBe(false);
  });
});

describe('rowSummary: data and backup', () => {
  it('the backup says how long ago, or never yet', () => {
    expect(rowSummary('backup', facts()).value).toBe('12 dagen geleden');
    const never = facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true } });
    expect(rowSummary('backup', never)).toEqual({ value: 'Nog nooit', dim: true });
    expect(groupSummary('app', never)).toEqual({ value: 'Geen back-up', dim: true, sub: 'Back-up en 2 kopieën' });
    expect(groupSummary('app', facts()).value).toBe('12 dagen');
  });

  it('the fixed folder is only there if the browser can do that', () => {
    expect(rowSummary('backupmap', facts({ folderSupported: false })).hidden).toBe(true);
    expect(rowSummary('backupmap', facts({ folderChosen: false }))).toEqual({ value: 'Niet gekozen', dim: true, hidden: false });
    const chosen = (folder: string) => rowSummary('backupmap', facts({ autoBackup: { platform: 'app', folder } }));
    expect(chosen('Interne opslag > Documenten > Back-up')).toEqual({ value: 'Back-up', sub: 'Interne opslag > Documenten > Back-up', hidden: false });
    expect(chosen('ASCEND')).toEqual({ value: 'ASCEND', hidden: false });
  });

  it('storage and copies', () => {
    expect(rowSummary('opslag', facts()).value).toBe('Ja');
    expect(rowSummary('opslag', facts({ storage: 'not_protected' })).value).toBe('Nee');
    expect(rowSummary('momentopnamen', facts({ snapshots: 0 }))).toEqual({ value: '0', dim: true });
  });

  it('the series of your watch: on as default, with the space added', () => {
    expect(rowSummary('reeksen-bewaren', facts()).checked).toBe(true);
    expect(rowSummary('reeksen-bewaren', facts({ settings: { keepStreams: false } as never })).checked).toBe(false);
    expect(rowSummary('ochtend-backup', facts()).checked).toBe(true);
    expect(rowSummary('vroeg-ziek', facts({ settings: { illnessSigns: false } as never })).checked).toBe(false);
    expect(rowSummary('vroeg-ziek-een', facts()).off).toBeUndefined();
    expect(rowSummary('vroeg-ziek-een', facts({ settings: { illnessSigns: false } as never }))).toMatchObject({ checked: true, off: true });
    expect(rowSummary('hitte-tempo', facts({ settings: { heatPace: false } as never })).checked).toBe(false);
    expect(rowSummary('weekdag-patroon', facts({ settings: { weekdayPattern: false } as never })).checked).toBe(false);
    expect(rowSummary('luchtkwaliteit', facts({ settings: { airQuality: false } as never })).checked).toBe(false);
    expect(rowSummary('klimtempo', facts()).checked).toBe(true);
    expect(rowSummary('klimtempo', facts({ settings: { climbPace: false } as never })).checked).toBe(false);
    expect(rowSummary('etappetijd-eigen', facts()).checked).toBe(true);
    expect(rowSummary('etappetijd-eigen', facts({ settings: { stageOwnPace: false } as never })).checked).toBe(false);
    expect(rowSummary('tempocurve', facts()).checked).toBe(true);
    expect(rowSummary('tempocurve', facts({ settings: { paceCurve: false } as never })).checked).toBe(false);
    expect(rowSummary('wennen-warmte', facts()).checked).toBe(true);
    expect(rowSummary('wennen-warmte', facts({ settings: { heatAcclimation: false } as never })).checked).toBe(false);
    expect(rowSummary('bergweer', facts()).checked).toBe(true);
    expect(rowSummary('bergweer', facts({ settings: { mountainWeather: false } as never })).checked).toBe(false);
    expect(rowSummary('ochtend-voorstel', facts()).checked).toBe(true);
    expect(rowSummary('ochtend-voorstel', facts({ settings: { morningProposal: false } as never })).checked).toBe(false);
    expect(rowSummary('ochtendregel', facts({ settings: { morningRule: false } as never })).checked).toBe(false);
    expect(rowSummary('horloge-stil', facts({ settings: { watchSilence: false } as never })).checked).toBe(false);
    expect(rowSummary('ochtend-backup', facts({ settings: { morningInBackup: false } as never })).checked).toBe(false);
    expect(rowSummary('reeksen-backup', facts()).value).toBe('2 jaar');
    expect(rowSummary('reeksen-backup', facts({ settings: { streamsInBackup: false } as never }))).toMatchObject({ value: 'Geen', dim: true });
    expect(rowSummary('reeksen-backup', facts({ settings: { streamsBackup: 'all' } as never })).value).toBe('Alle');
    // No line while nothing was counted; after that the size as text, as the series take in the file.
    expect(rowSummary('reeksen-backup', facts()).sub).toBeUndefined();
    expect(rowSummary('reeksen-backup', facts({ streamsBytes: 0 })).sub).toBe('Nog geen reeksen bewaard');
    expect(rowSummary('reeksen-backup', facts({ streamsBytes: 20_000_000 })).sub).toBe('Maakt de back-up hoogstens ongeveer 8 MB groter');
    expect(rowSummary('reeksen-backup', facts({ streamsBytes: 30_000_000, settings: { streamsBackup: 'all' } as never })).sub).toBe('Maakt de back-up hoogstens ongeveer 17 MB groter');
    expect(rowSummary('reeksen-backup', facts({ streamsBytes: 30_000_000, settings: { streamsBackup: 'none' } as never })).sub).toBeUndefined();
  });

  it('cleaning up old proposals and the space on this device', () => {
    expect(rowSummary('voorstellen-opruimen', facts())).toEqual({ value: 'Na 3 maanden', dim: false });
    expect(rowSummary('voorstellen-opruimen', facts({ settings: { proposalTidyMonths: 0 } as never }))).toEqual({ value: 'Nooit', dim: true });
    expect(rowSummary('ruimte-app', facts())).toEqual({});
    expect(rowSummary('ruimte-app', facts({ storageUse: { kind: 'measured', usage: 24_000_000, quota: 2_000_000_000 } }))).toMatchObject({ value: '24 MB', dot: undefined });
    expect(rowSummary('ruimte-app', facts({ storageUse: { kind: 'measured', usage: 900, quota: 1000 } })).dot).toBe('warn');
    expect(rowSummary('ruimte-app', facts({ storageUse: { kind: 'timeout' } }))).toMatchObject({ value: 'Niet te zien', dim: true });
    expect(rowSummary('reeksen-ruimte', facts())).toEqual({});
    expect(rowSummary('reeksen-ruimte', facts({ streamsBytes: 0 }))).toEqual({ value: '0 B', dim: true });
    expect(rowSummary('reeksen-ruimte', facts({ streamsBytes: 4_200_000 }))).toEqual({ value: '4,2 MB', dim: false });
  });
});

describe('zoekwaarde', () => {
  it('a switch is Aan or Uit, the rest its value', () => {
    expect(searchValue('ochtendcheck', facts())).toEqual({ text: 'Aan', dim: false });
    const settings = { ...facts().settings, overviews: { morningCheckIn: false } };
    expect(searchValue('ochtendcheck', facts({ settings }))).toEqual({ text: 'Uit', dim: true });
    expect(searchValue('forge-sets', facts())).toEqual({ text: 'Dalend', dim: false });
  });
});

// One line below the title that fits on 360 px.
describe('the line under a row is short enough', () => {
  const variants: SettingsFacts[] = [
    facts(),
    facts({ goal: null, treks: 0, position: null, weight: null, watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false }, snapshots: 0, strengthDurations: [] }),
    facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: false, strengthModel: { enabled: false }, sportFrequency: { running: 3, hiking: 2 }, heartRate: { maxHr: 190 } }, activeInjuries: 3, pairing: 'never' }),
    facts({ watch: { linked: true, use: { ...DEFAULT_WATCH_USE, activities: false }, autoTick: true, leads: true, sendEnabled: true } }),
  ];

  it('no line is longer than the maximum', () => {
    for (const f of variants) {
      for (const page of SETTINGS_PAGES) {
        expect(groupSummary(page.id, f).sub.length).toBeLessThanOrEqual(SUB_MAX_LENGTH);
        for (const row of allRowIds(page.id)) {
          const sub = rowSummary(row, f).sub;
          if (sub) expect(sub.length, `${row}: ${sub}`).toBeLessThanOrEqual(SUB_MAX_LENGTH);
        }
      }
    }
  });

  it('no dashes and no tables in what the rows say', () => {
    for (const f of variants) {
      for (const page of SETTINGS_PAGES) {
        const texts = [JSON.stringify(groupSummary(page.id, f)), ...PAGE_ROWS[page.id].rows.map((r) => JSON.stringify(rowSummary(r, f)))];
        for (const t of texts) expect(t).not.toMatch(/[–—]/);
      }
    }
  });
});

describe('durationNote', () => {
  it('says where the duration comes from', () => {
    expect(durationNote('learned', 3, 3)).toBe('Uit 3 trainingen');
    expect(durationNote('estimate', 0, 1)).toBe('Jouw schatting');
    expect(durationNote('default', 0, 2)).toBe('Standaard, nog 1 training');
    expect(durationNote('default', 0, 0)).toBe('Standaard, nog 3 trainingen');
  });
});

describe('rowSummary: what was added after the merge', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('after your main goal: planning nothing more is the advice', () => {
    expect(rowSummary('na-hoofddoel', facts()).value).toBe('Niets meer');
    expect(rowSummary('na-hoofddoel', withSettings({ afterMainGoal: 'maintain' })).value).toBe('Onderhoud');
  });

  it('the sky is on time, dark from 20:00, and the start time disappears with a fixed choice', () => {
    expect(rowSummary('lucht', facts()).value).toBe('Op tijd');
    expect(rowSummary('lucht-vanaf', facts()).value).toBe('Met de zon');
    expect(rowSummary('lucht-vanaf', withSettings({ skyNightFrom: '22:00' })).value).toBe('Vanaf 22:00');
    expect(rowSummary('lucht', withSettings({ sky: 'night' })).value).toBe('Altijd donker');
    expect(rowSummary('lucht-vanaf', withSettings({ sky: 'night' })).hidden).toBe(true);
    expect(rowSummary('lucht-vanaf', withSettings({ sky: 'day' })).hidden).toBe(true);
  });

  it('the quote on Vandaag is in the language of the app until you choose something else', () => {
    expect(rowSummary('dagcitaat', facts()).value).toBe('Nederlands');
    expect(rowSummary('dagcitaat', withSettings({ quoteLanguage: 'nl' })).value).toBe('Nederlands');
    expect(rowSummary('dagcitaat', withSettings({ quoteLanguage: 'off' })).value).toBe('Uit');
    expect(rowSummary('dagcitaat', withSettings({ quoteLanguage: 'en' })).value).toBe('Engels');
    expect(rowSummary('dagcitaat', withSettings({ quoteLanguage: 'rommel' })).value).toBe('Nederlands');
  });

  it('motion is Normaal until you choose something else', () => {
    expect(rowSummary('beweging', facts()).value).toBe('Normaal');
    expect(rowSummary('beweging', withSettings({ motion: 'calm' })).value).toBe('Rustig');
    expect(rowSummary('beweging', withSettings({ motion: 'off' })).value).toBe('Uit');
    expect(rowSummary('beweging', withSettings({ motion: 'rommel' })).value).toBe('Normaal');
  });

  it('the back button and resuming know their advice', () => {
    expect(rowSummary('terugknop', facts()).value).toBe('Naar Vandaag');
    expect(rowSummary('terugknop', withSettings({ tabBack: 'previous' })).value).toBe('Vorige tab');
    expect(rowSummary('hervatten', facts()).value).toBe('2 uur');
    expect(rowSummary('hervatten', withSettings({ resumeMinutes: 0 }))).toEqual({ value: 'Uit', dim: true });
    expect(rowSummary('hervatten', withSettings({ resumeMinutes: 480 })).value).toBe('8 uur');
  });

  it('the options for sending to your watch are only there with a connection', () => {
    expect(rowSummary('horloge-voorvoegsel', facts())).toEqual({ value: 'Kort', hidden: false });
    expect(rowSummary('horloge-voorvoegsel', withSettings({ watchNamePrefix: 'none' })).value).toBe('Geen');
    expect(rowSummary('horloge-gedaan-weghalen', facts()).checked).toBe(true);
    expect(rowSummary('horloge-gedaan-weghalen', withSettings({ watchRemoveDone: false })).checked).toBe(false);
    expect(rowSummary('horloge-eigen-workout', facts()).checked).toBe(true);
    expect(rowSummary('horloge-eigen-workout', withSettings({ watchPlaceWorkout: false })).checked).toBe(false);
    expect(rowSummary('horloge-status', withSettings({ showWatchStatus: false })).checked).toBe(false);
    expect(rowSummary('horloge-status-week', facts()).checked).toBe(true);
    expect(rowSummary('horloge-status', withSettings({ showWatchStatusOnWeek: false }))).toMatchObject({ checked: false, sub: 'Niet op Week' });
    expect(rowSummary('horloge-status', facts()).sub).toBeUndefined();
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    for (const id of ['horloge-voorvoegsel', 'horloge-gedaan-weghalen', 'horloge-status', 'horloge-status-week']) expect(rowSummary(id, unlinked).hidden).toBe(true);
  });
});

describe('rowSummary: heart rate on your watch', () => {
  const withSettings = (over: Partial<SettingsFacts['settings']>, hrBasis?: { lthr?: number; maxHr?: number; failed?: boolean }) =>
    facts({ settings: { ...facts().settings, ...over }, watch: { ...facts().watch!, hrBasis } });

  it('by default the zones of ASCEND, with the limit of zone 2', () => {
    const r = rowSummary('horloge-hartslag', withSettings({ heartRate: { lthr: 168 } }, { lthr: 168 }));
    expect(r.value).toBe('ASCEND');
    expect(r.sub).toBe('Zone 2: 136 tot 150 bpm');
    expect(r.hidden).toBe(false);
  });

  it('says why it stays with the zone name', () => {
    expect(rowSummary('horloge-hartslag', withSettings({})).sub).toBe('Zonder drempel: de zonenaam');
    expect(rowSummary('horloge-hartslag', withSettings({ heartRate: { lthr: 168 } })).sub).toBe('Drempel intervals.icu onbekend');
  });

  it('shows a difference in threshold once: here with the zones of intervals.icu, else on Drempel gelijk houden', () => {
    const icu = (lthr: number) => rowSummary('horloge-hartslag', withSettings({ heartRate: { lthr: 168 }, watchHeartRate: 'intervals' }, { lthr }));
    const far = icu(176);
    expect(far.sub).toBe('Drempel: intervals.icu 176, ASCEND 168');
    expect(icu(172).sub).toMatch(/^Drempel/);
    expect(icu(171).sub).toBeUndefined();
    expect(rowSummary('horloge-drempel', withSettings({ heartRate: { lthr: 168 }, watchHeartRate: 'intervals' }, { lthr: 176 })).hidden).toBe(true);
    const own = withSettings({ heartRate: { lthr: 168 } }, { lthr: 176 });
    expect(rowSummary('horloge-hartslag', own).sub).toBe('Zone 2: 136 tot 150 bpm');
    expect(rowSummary('horloge-drempel', own)).toMatchObject({ hidden: false, sub: 'In intervals.icu 176, hier 168' });
    expect(far.sub!.length).toBeLessThanOrEqual(SUB_MAX_LENGTH);
  });

  it('Drempel gelijk houden says where the threshold of intervals.icu stands', () => {
    const row = (watch: object, lthr: number | undefined = 168) => {
      const f = withSettings({ heartRate: lthr ? { lthr } : undefined }, { lthr: 176 });
      return rowSummary('horloge-drempel', { ...f, watch: { ...f.watch!, ...watch } });
    };
    const same = { hrBasis: { lthr: 168 }, threshold: { keep: true } };
    expect(row({})).toMatchObject({ checked: false, sub: 'In intervals.icu 176, hier 168' });
    expect(row({}, 0).sub).toBe('Eerst een drempel in ASCEND nodig');
    expect(row({ threshold: { keep: true } })).toMatchObject({ checked: true, sub: 'In intervals.icu nog niet gelijk' });
    expect(row(same).sub).toBe('In intervals.icu ook 168');
    expect(row({ ...same, beats: 'ok' }).sub).toBe('Ook daar 168, slagen nagekeken');
    expect(row({ ...same, beats: 'off' }).sub).toBe('Slagen van een training wijken af');
    const left = { threshold: { keep: false, before: { id: 1, lthr: 176 } } };
    expect(row(left).sub).toBe('Daar nog de drempel van ASCEND');
    const f = withSettings({ heartRate: { lthr: 168 }, watchHeartRate: 'intervals' }, { lthr: 168 });
    expect(rowSummary('horloge-hartslag', { ...f, watch: { ...f.watch!, ...left } }).sub).toBe('Daar nog de drempel van ASCEND');
    expect(rowSummary('bundel-horloge-sturen', { ...f, watch: { ...f.watch!, ...left, sendEnabled: false } }).sub).toBe('Daar nog de drempel van ASCEND');
    expect(row({ threshold: { keep: true, problem: 'shared' } }).sub).toBe('Daar gedeeld met een andere sport');
  });

  it('the choice of intervals.icu and the switch for the easy run', () => {
    expect(rowSummary('horloge-hartslag', withSettings({ watchHeartRate: 'intervals' })).value).toBe('intervals.icu');
    expect(rowSummary('horloge-rustige-loop', facts()).checked).toBe(false);
    expect(rowSummary('horloge-rustige-loop', withSettings({ watchCalmRun: true })).checked).toBe(true);
    expect(rowSummary('horloge-rustige-loop', withSettings({ watchHeartRate: 'intervals' })).hidden).toBe(true);
    // Without sending to the watch there is no wide limit either.
    expect(rowSummary('horloge-rustige-loop', facts({ watch: { ...facts().watch!, sendEnabled: false } })).hidden).toBe(true);
  });

  it('are only there with a connection', () => {
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    for (const id of ['horloge-hartslag', 'horloge-rustige-loop']) expect(rowSummary(id, unlinked).hidden).toBe(true);
  });
});

describe('rowSummary: questions after a short night', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('is on by default and follows the switch', () => {
    expect(rowSummary('korte-nacht', facts()).checked).toBe(true);
    expect(rowSummary('korte-nacht', withSettings({ askShortNight: false })).checked).toBe(false);
    expect(rowSummary('korte-nacht', withSettings({ askShortNight: true })).checked).toBe(true);
  });

  it('is dimmed as long as the morning check is off', () => {
    expect(rowSummary('korte-nacht', facts()).hidden).toBeFalsy();
    expect(rowSummary('korte-nacht', withSettings({ overviews: { morningCheckIn: false } })).hidden).toBe(true);
  });
});

describe('rowSummary: asking about legs after a test', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('is on by default and follows the switch', () => {
    expect(rowSummary('benen-na-test', facts()).checked).toBe(true);
    expect(rowSummary('benen-na-test', withSettings({ overviews: { legsAfterEffort: false } })).checked).toBe(false);
  });

  it('is dimmed as long as the morning check is off', () => {
    expect(rowSummary('benen-na-test', facts()).hidden).toBeFalsy();
    expect(rowSummary('benen-na-test', withSettings({ overviews: { morningCheckIn: false } })).hidden).toBe(true);
  });
});

describe('rowSummary: text for Strava', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('is on by default, also without a connection with your watch', () => {
    expect(rowSummary('strava-tekst', facts()).checked).toBe(true);
    expect(rowSummary('strava-tekst', withSettings({ stravaText: false })).checked).toBe(false);
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('strava-tekst', unlinked).hidden).toBeFalsy();
  });

  it('the row says what is in it, and is gone while the text is off', () => {
    expect(rowSummary('strava-tekst-inhoud', facts()).value).toBe('Titel en regel');
    expect(rowSummary('strava-tekst-inhoud', withSettings({ stravaTextParts: 'title' })).value).toBe('Titel');
    expect(rowSummary('strava-tekst-inhoud', withSettings({ stravaText: false })).hidden).toBe(true);
    expect(rowSummary('strava-tekst', withSettings({ stravaText: false })).checked).toBe(false);
  });

  it('what is in it is gone as soon as the text is off', () => {
    expect(rowSummary('strava-tekst-inhoud', withSettings({ stravaText: false })).hidden).toBe(true);
  });

  it('what is in it: by default title and line', () => {
    expect(rowSummary('strava-tekst-inhoud', facts()).value).toBe('Titel en regel');
    expect(rowSummary('strava-tekst-inhoud', withSettings({ stravaTextParts: 'title' })).value).toBe('Titel');
    expect(rowSummary('strava-tekst-inhoud', withSettings({ stravaTextParts: 'onzin' })).value).toBe('Titel en regel');
  });
});

describe('rowSummary: data fields for your watch', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('is on by default, also without a connection with your watch', () => {
    expect(rowSummary('datavelden', facts()).checked).toBe(true);
    expect(rowSummary('datavelden', withSettings({ watchFieldsShown: false })).checked).toBe(false);
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('datavelden', unlinked).hidden).toBeFalsy();
  });

  it('model: an unknown model falls back, and the row is gone as soon as it is off', () => {
    expect(rowSummary('datavelden-model', withSettings({ watchModel: 'onzin' })).value).toBe('Forerunner 255');
    expect(rowSummary('datavelden-model', withSettings({ watchFieldsShown: false })).hidden).toBe(true);
  });
});

describe('rowSummary: proposing a route', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('is on by default, with the Rondje on top', () => {
    expect(rowSummary('route-voorstel', facts()).checked).toBe(true);
    expect(rowSummary('route-soort', facts()).value).toBe('Rondje');
    expect(rowSummary('route-grote-wegen', facts()).checked).toBe(true);
    expect(rowSummary('route-grote-wegen', withSettings({ routeAvoidBigRoads: false })).checked).toBe(false);
    expect(rowSummary('bundel-weer', withSettings({ routeAvoidBigRoads: false })).value).toBe('13 van 14 aan');
    expect(rowSummary('route-wind', facts()).checked).toBe(true);
    expect(rowSummary('route-wind', withSettings({ routeWind: false })).checked).toBe(false);
    expect(rowSummary('loop-ondergrond', facts()).checked).toBe(true);
    expect(rowSummary('loop-ondergrond', withSettings({ runGround: false })).checked).toBe(false);
    expect(rowSummary('loop-waar', facts()).checked).toBe(true);
    expect(rowSummary('loop-waar', withSettings({ askGround: false })).checked).toBe(false);
  });

  it('Afstand van een wandeling: the advice 5 km, the choice in the row', () => {
    expect(rowSummary('wandel-afstand', facts()).value).toBe('5 km');
    expect(rowSummary('wandel-afstand', withSettings({ walkPlanKm: 12 })).value).toBe('12 km');
  });

  it('follows the choice, and an unknown value is the advice', () => {
    expect(rowSummary('route-soort', withSettings({ routeStyle: 'simple' })).value).toBe('Heen en weer');
    expect(rowSummary('route-soort', withSettings({ routeStyle: 'onzin' })).value).toBe('Rondje');
  });

  it('off: the row says Uit and the choice is gone', () => {
    expect(rowSummary('route-voorstel', withSettings({ routeProposal: false })).checked).toBe(false);
    expect(rowSummary('bundel-weer', withSettings({ routeProposal: false })).value).toBe('13 van 14 aan');
    expect(rowSummary('route-soort', withSettings({ routeProposal: false })).hidden).toBe(true);
  });
});

describe('rowSummary: run insight and details of runs', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('run insight is on by default, with the topics below it', () => {
    expect(rowSummary('loopinzicht', facts()).checked).toBe(true);
    expect(rowSummary('loop-efficientie', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('loop-vorm', withSettings({ runInsight: { topics: { form: false } } })).checked).toBe(false);
    expect(rowSummary('loopweer', withSettings({ runInsight: { weather: false } })).checked).toBe(false);
    expect(rowSummary('borstband', facts()).checked).toBe(true);
  });

  it('if run insight is off, the topics are not there', () => {
    const off = withSettings({ runInsight: { enabled: false } });
    for (const id of ['loop-efficientie', 'loop-langedagen', 'loop-berg', 'loop-vorm']) expect(rowSummary(id, off).hidden).toBe(true);
    expect(rowSummary('loopweer', off).hidden).toBeUndefined();
  });

  it('details of runs disappears if Trainingen is off or without a connection', () => {
    expect(rowSummary('horloge-details', facts()).checked).toBe(true);
    const noDetails = facts({ watch: { linked: true, use: { ...DEFAULT_WATCH_USE, details: false }, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('horloge-details', noDetails).checked).toBe(false);
    const noActivities = facts({ watch: { linked: true, use: { ...DEFAULT_WATCH_USE, activities: false }, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('horloge-details', noActivities)).toEqual({ checked: true, hidden: true });
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('horloge-details', unlinked).hidden).toBe(true);
  });
});

describe('rowSummary: taking over corrections from intervals.icu', () => {
  const watch = (extra: object = {}) => facts({ watch: { linked: true, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false, ...extra } });

  it('is on by default, also with an older state without the field', () => {
    expect(rowSummary('correcties-overnemen', facts()).checked).toBe(true);
    expect(rowSummary('correcties-overnemen', watch()).checked).toBe(true);
    expect(rowSummary('correcties-overnemen', watch({ corrections: true })).checked).toBe(true);
  });

  it('is off if you turned it off', () => {
    expect(rowSummary('correcties-overnemen', watch({ corrections: false })).checked).toBe(false);
  });

  it('disappears if Trainingen is off or without a connection', () => {
    const noActivities = watch({ use: { ...DEFAULT_WATCH_USE, activities: false } });
    expect(rowSummary('correcties-overnemen', noActivities)).toEqual({ checked: true, hidden: true });
    const unlinked = facts({ watch: { linked: false, use: DEFAULT_WATCH_USE, autoTick: true, leads: true, sendEnabled: false } });
    expect(rowSummary('correcties-overnemen', unlinked).hidden).toBe(true);
  });
});

describe('rowSummary: the morning card and the morning notification', () => {
  const withSettings = (extra: object) => facts({ settings: { ...facts().settings, ...extra } });

  it('the morning card is on by default, and is not there without a morning check', () => {
    expect(rowSummary('ochtendkaart', facts())).toEqual({ checked: true, hidden: false });
    expect(rowSummary('ochtendkaart', withSettings({ overviews: { morningCard: false } })).checked).toBe(false);
    expect(rowSummary('ochtendkaart', withSettings({ overviews: { morningCheckIn: false } })).hidden).toBe(true);
  });

  it('the morning notification is off by default and shows the time dimmed as long as it is off', () => {
    expect(rowSummary('ochtendmelding', facts())).toEqual({ checked: false, sub: undefined });
    expect(rowSummary('ochtendmelding-tijd', facts())).toEqual({ value: 'Rond 07:30', dim: true, hidden: false });
    const on = withSettings({ morningNotice: { enabled: true, time: '08:00' } });
    expect(rowSummary('ochtendmelding', on).checked).toBe(true);
    expect(rowSummary('ochtendmelding-tijd', on)).toEqual({ value: 'Rond 08:00', dim: false, hidden: false });
    expect(rowSummary('ochtendmelding-tijd', withSettings({ morningNotice: { enabled: true } })).value).toBe('Rond 07:30');
  });

  it('says honestly what the phone cannot do, in a line that fits', () => {
    const on = { morningNotice: { enabled: true } };
    const nothing = rowSummary('ochtendmelding', facts({ settings: { ...facts().settings, ...on }, notice: { support: 'unavailable', granted: false } }));
    expect(nothing).toEqual({ value: 'Niet mogelijk', dim: true, sub: 'Alleen als je de app opent' });
    const browser = rowSummary('ochtendmelding', facts({ settings: { ...facts().settings, ...on }, notice: { support: 'not_installed', granted: false } }));
    expect(browser.sub).toBe('Eerst op je beginscherm zetten');
    expect(browser.checked).toBeUndefined();
    for (const r of [nothing, browser]) expect((r.sub ?? '').length).toBeLessThanOrEqual(SUB_MAX_LENGTH);
  });

  it('is off as long as the permission is missing or refused, also if the setting is on', () => {
    const settings = { ...facts().settings, morningNotice: { enabled: true } };
    expect(rowSummary('ochtendmelding', facts({ settings, notice: { support: 'ready', granted: false } })).checked).toBe(false);
    const blocked = rowSummary('ochtendmelding', facts({ settings, notice: { support: 'blocked', granted: false } }));
    expect(blocked).toEqual({ checked: false, sub: 'Geblokkeerd in je telefoon' });
    expect(rowSummary('ochtendmelding-tijd', facts({ settings, notice: { support: 'blocked', granted: false } })).dim).toBe(true);
    expect(rowSummary('ochtendmelding-tijd', facts({ settings, notice: { support: 'unavailable', granted: false } })).hidden).toBe(true);
    expect(rowSummary('ochtendmelding', facts({ settings, notice: { support: 'ready', granted: true } })).checked).toBe(true);
  });

  it('the search result says the same as the row', () => {
    expect(searchValue('ochtendmelding', facts())).toEqual({ text: 'Uit', dim: true });
    expect(searchValue('ochtendmelding', facts({ notice: { support: 'unavailable', granted: false } }))).toEqual({ text: 'Niet mogelijk', dim: true });
  });
});

describe('rowSummary: rows with a sheet', () => {
  const withSettings = (extra: object, over: Partial<SettingsFacts> = {}) => facts({ settings: { ...facts().settings, ...extra }, ...over });

  it('Dagen en tijd counts the days and names the rest day', () => {
    expect(rowSummary('bundel-dagen', facts())).toEqual({ value: '6 dagen', dim: false, sub: 'Rust op maandag' });
    expect(rowSummary('bundel-dagen', facts({ dailyTimeBudget: {} })).value).toBe('Rust ma');
    expect(rowSummary('bundel-dagen', facts({ dailyTimeBudget: {}, settings: { ...facts().settings, restDay: 3 } })).value).toBe('Rust wo');
    // Values in the row stay short enough for 360 px.
    for (const id of ['sporten', 'bundel-dagen', 'forge-leren', 'forge-vermoeidheid']) {
      expect(rowSummary(id, facts()).value!.length, id).toBeLessThanOrEqual(14);
    }
    expect(rowSummary('forge-vermoeidheid', facts()).auto).toBeUndefined();
  });

  it('Tochten counts the treks and is not there without a goal or trek', () => {
    expect(rowSummary('bundel-tochten', facts())).toEqual({ value: '2 tochten', hidden: false });
    expect(rowSummary('bundel-tochten', facts({ treks: 0 })).value).toBe('Geen tochten');
    expect(rowSummary('bundel-tochten', facts({ goal: null, position: null, treks: 0 })).hidden).toBe(true);
    expect(rowSummary('bundel-tochten', facts({ goal: null, treks: 1 })).hidden).toBe(false);
  });

  it('what Ascend shows beside your goals is on by default, and the gap to your target time has a row', () => {
    expect(rowSummary('vaardigheidsdoelen', facts()).checked).toBe(true);
    const off = facts({ settings: { ...facts().settings, showSkillGoals: false } });
    expect(rowSummary('vaardigheidsdoelen', off).checked).toBe(false);
    expect(rowSummary('seizoensstrook', facts()).checked).toBe(true);
    expect(rowSummary('seizoensstrook', facts({ settings: { ...facts().settings, showSeasonStrip: false } })).checked).toBe(false);
    expect(rowSummary('gat-noemen', facts()).value).toBeTruthy();
    // On by default.
    expect(rowSummary('racedag', facts()).checked).toBe(true);
    expect(rowSummary('racedag', facts({ settings: { ...facts().settings, raceDay: false } })).checked).toBe(false);
  });

  it('names a race goal in full, on its own line when it does not fit beside the title', () => {
    const race = (name: string) => facts({ goal: null, raceGoal: { name, date: '2027-03-06' } });
    expect(rowSummary('doelen', race('Hardloopwedstrijd'))).toEqual({ value: '6 mrt', sub: 'Hardloopwedstrijd' });
    expect(rowSummary('doelen', race('10 km wedstrijd'))).toEqual({ value: '6 mrt', sub: '10 km wedstrijd' });
    expect(rowSummary('doelen', race('Marathon'))).toEqual({ value: 'Marathon, 6 mrt' });
    expect(groupSummary('doel', race('Hardloopwedstrijd')).sub).toContain('Hardloopwedstrijd op ');
  });

  it('Tochten says with a trek as main goal that there are no others', () => {
    const trek = facts({ treks: 0, mainIsTrek: true });
    expect(rowSummary('bundel-tochten', trek)).toMatchObject({ value: 'Geen andere', dim: true, sub: 'GR5 is je doel' });
    expect(groupSummary('doel', trek).value).toBe('Alleen je doel');
    // With another trek the count stays, and without a trek as a goal the row says there are none.
    expect(rowSummary('bundel-tochten', facts({ treks: 1, mainIsTrek: true })).value).toBe('1 tocht');
    expect(groupSummary('doel', facts({ treks: 0, mainIsTrek: false })).value).toBeUndefined();
  });

  it('Mijn sportschool names the profile and what is in it', () => {
    expect(rowSummary('bundel-sportschool', facts())).toEqual({ value: 'Mijn sportschool', sub: '2 stangen, 7 schijven' });
  });

  it('Weergave op Forge and Rusttimer summarise their choices', () => {
    expect(rowSummary('bundel-weergave', facts())).toEqual({ value: '4 en 8 weken', hidden: false });
    expect(rowSummary('bundel-weergave', withSettings({ strengthModel: { compareWeeks: '2_4' } })).value).toBe('2 en 4 weken');
    expect(rowSummary('bundel-weergave', withSettings({ strengthModel: { enabled: false } })).hidden).toBe(true);
    const inApp = {};
    expect(rowSummary('bundel-rusttimer', facts(inApp))).toEqual({ value: 'Geluid en trillen' });
    expect(rowSummary('bundel-rusttimer', withSettings({ strengthModel: { restAuto: false } }, inApp))).toMatchObject({ value: 'Uit', dim: true });
  });

  it('Rekenmodel and Bij het invullen say Advies, or how many are different', () => {
    const inApp = {};
    expect(rowSummary('bundel-rekenmodel', facts()).value).toBe('Advies');
    expect(rowSummary('bundel-rekenmodel', withSettings({ strengthModel: { fatigue: 'fixed', widenRange: false } })).value).toBe('2 aangepast');
    expect(rowSummary('bundel-invullen', facts(inApp)).value).toBe('Advies');
    expect(rowSummary('bundel-invullen', withSettings({ strengthModel: { rirPrefill: 'target' } }, inApp)).value).toBe('1 aangepast');
  });

  it('Weer en kleding, Inzicht na een training and Gebruik van je horloge', () => {
    expect(rowSummary('bundel-weer', facts()).value).toBe('14 van 14 aan');
    // A switch that is on "Laat zien en vraagt" does not count here.
    expect(rowSummary('bundel-weer', withSettings({ overviews: { weatherSwap: false, bestMoment: false } })).value).toBe('14 van 14 aan');
    expect(rowSummary('bundel-weer', withSettings({ overviews: { rainSoon: false, hillsNearby: false } })).value).toBe('12 van 14 aan');
    // The weather warnings and the avalanche danger count too.
    expect(rowSummary('bundel-weer', withSettings({ weatherWarnings: false, avalancheBulletin: false })).value).toBe('12 van 14 aan');
    // Mountain weather, air quality and the weather of a run stand in this sheet too.
    expect(rowSummary('bundel-weer', withSettings({ mountainWeather: false, airQuality: false })).value).toBe('12 van 14 aan');
    expect(rowSummary('hoogte-bij-plekken', withSettings({ adventureRelief: false })).checked).toBe(false);
    expect(rowSummary('weeralarm', facts()).checked).toBe(true);
    expect(rowSummary('weeralarm', withSettings({ weatherWarnings: false })).checked).toBe(false);
    expect(rowSummary('lawinegevaar', withSettings({ avalancheBulletin: false })).checked).toBe(false);
    expect(rowSummary('heuvels-buurt', facts())).toEqual({ checked: true });
    expect(rowSummary('heuvels-buurt', withSettings({ overviews: { hillsNearby: false } }))).toEqual({ checked: false });
    // On the advice every topic is out of sight, so the sheet would be empty and the row is gone. A topic you changed
    // brings it back.
    expect(rowSummary('bundel-inzicht', facts()).hidden).toBe(true);
    expect(rowSummary('bundel-inzicht', withSettings({ runInsight: { topics: { form: false } } }))).toEqual({ value: '0 van 1 aan' });
    expect(rowSummary('loopinzicht', withSettings({ runInsight: { enabled: false } })).checked).toBe(false);
    expect(rowSummary('bundel-run-detail', facts()).hidden).toBe(true);
    expect(rowSummary('run-detail', withSettings({ runInsight: { detail: { show: false } } })).checked).toBe(false);
    expect(rowSummary('loopvorm-balans', facts()).checked).toBe(false);
    expect(rowSummary('run-detail-advies', withSettings({ runInsight: { detail: { show: false } } })).hidden).toBe(true);
    expect(rowSummary('bundel-horloge-gebruik', facts())).toEqual({ value: '5 van 5 aan', hidden: false });
    expect(rowSummary('bundel-horloge-gebruik', facts({ watch: { ...facts().watch!, use: { ...DEFAULT_WATCH_USE, sleep: false, hrv: false } } })).value).toBe('3 van 5 aan');
    expect(rowSummary('bundel-horloge-gebruik', facts({ watch: { ...facts().watch!, linked: false } })).hidden).toBe(true);
  });

  it('Gebruik van je gegevens: also with only Health Connect on, and then not only about the watch', () => {
    const hc = { inApp: true, enabled: true } as const;
    const withoutGarmin = facts({ watch: { ...facts().watch!, linked: false }, healthConnect: hc });
    expect(rowSummary('bundel-horloge-gebruik', withoutGarmin)).toEqual({ title: 'Gebruik van je gegevens', value: '4 van 4 aan', hidden: false });
    for (const id of ['garmin-trainingen', 'slaap', 'rusthartslag', 'hrv']) expect(rowSummary(id, withoutGarmin).hidden, id).toBe(false);
    // The details of runs and the rest of Garmin stay with Garmin.
    expect(rowSummary('horloge-details', withoutGarmin).hidden).toBe(true);
    expect(rowSummary('horloge-stil', withoutGarmin).hidden).toBe(true);
    // With Garmin and Health Connect there are five choices, and the title speaks of data.
    expect(rowSummary('bundel-horloge-gebruik', facts({ healthConnect: hc }))).toEqual({ title: 'Gebruik van je gegevens', value: '5 van 5 aan', hidden: false });
    // With Health Connect off or on the web there is no row.
    expect(rowSummary('bundel-horloge-gebruik', facts({ watch: { ...facts().watch!, linked: false }, healthConnect: { inApp: false, enabled: false } })).hidden).toBe(true);
  });

  it('Trainingen naar je horloge is a row with the state, and Wat speelde er counts your notes', () => {
    expect(rowSummary('bundel-horloge-sturen', facts())).toEqual({ value: 'Aan', hidden: false });
    expect(rowSummary('bundel-horloge-sturen', facts({ watch: { ...facts().watch!, sendEnabled: false } })).value).toBe('Uit');
    expect(rowSummary('bundel-wat', facts())).toEqual({ value: 'Nog niets', dim: true });
  });

  it('the sky names when it gets dark, only on automatic', () => {
    expect(rowSummary('lucht', facts()).sub).toBe('Donker na zonsondergang');
    expect(rowSummary('lucht', withSettings({ skyNightFrom: '22:00' })).sub).toBe('Donker vanaf 22:00');
    expect(rowSummary('lucht', withSettings({ sky: 'day' })).sub).toBeUndefined();
  });

  it('no line under a row with a sheet is longer than one line', () => {
    for (const id of ['bundel-dagen', 'bundel-tochten', 'bundel-sportschool', 'bundel-weergave', 'bundel-rusttimer', 'bundel-inzicht', 'bundel-run-detail', 'lucht']) {
      expect((rowSummary(id, facts()).sub ?? '').length, id).toBeLessThanOrEqual(SUB_MAX_LENGTH);
    }
  });
});

describe('rowSummary: Hoe voelt je lijf?', () => {
  it('says the state in a few words and falls back on the advice', () => {
    expect(rowSummary('lijfvraag', facts()).value).toBe('Bij reden');
    expect(rowSummary('lijfvraag', facts({ settings: { ...facts().settings, bodyCheck: 'elke-week' } })).value).toBe('Elke week');
    expect(rowSummary('lijfvraag', facts({ settings: { ...facts().settings, bodyCheck: 'uit' } })).value).toBe('Uit');
    expect(rowSummary('lijfvraag', facts({ settings: { ...facts().settings, bodyCheck: 'rommel' } as never })).value).toBe('Bij reden');
  });
});

describe('rowSummary: Lichter bij vermoeide benen', () => {
  it('says the state and falls back on the advice', () => {
    expect(rowSummary('lichterbenen', facts()).value).toBe('Voorstel');
    expect(rowSummary('lichterbenen', facts({ settings: { ...facts().settings, legEase: 'regel' } })).value).toBe('Regel');
    expect(rowSummary('lichterbenen', facts({ settings: { ...facts().settings, legEase: 'uit' } })).value).toBe('Uit');
    expect(rowSummary('lichterbenen', facts({ settings: { ...facts().settings, legEase: 'rommel' } as never })).value).toBe('Voorstel');
  });

  it('Hoe licht: default, only weight or extra light', () => {
    expect(rowSummary('lichterbenen-hoe', facts()).value).toBe('Standaard');
    expect(rowSummary('lichterbenen-hoe', facts({ settings: { ...facts().settings, legEaseHow: 'alleen-gewicht' } })).value).toBe('Alleen gewicht');
    expect(rowSummary('lichterbenen-hoe', facts({ settings: { ...facts().settings, legEaseHow: 'extra' } })).value).toBe('Extra licht');
    expect(rowSummary('lichterbenen-hoe', facts({ settings: { ...facts().settings, legEaseHow: 5 } as never })).value).toBe('Standaard');
  });
});

describe('rowSummary: adjusted settings', () => {
  it('counts what differs from the advice, and is not there if everything is on the advice', () => {
    const f = facts();
    const n = adviceDifferences(f.settings).length;
    expect(rowSummary('aangepast', f)).toEqual({ value: String(n), hidden: n === 0 });
    expect(rowSummary('aangepast', facts({ settings: { strengthTrackedExternally: false, introSoundEnabled: true } }))).toEqual({ value: '0', hidden: true });
  });
});

describe('help with Wat speelde er: examples by name', () => {
  const words = (key: string, named: boolean) => JSON.stringify(settingsHelp(key, named));
  it('on names alcohol and weed by name, off uses neutral words', () => {
    expect(words('wat-test', true)).toMatch(/wiet/i);
    expect(words('wat-oorzaak', true)).toMatch(/Alcohol en wiet/);
    for (const key of ['wat-test', 'wat-oorzaak']) {
      expect(words(key, false)).not.toMatch(/alcohol|wiet|glazen/i);
    }
    expect(settingsHelp('wat-namen', false)).toBeDefined();
  });
});

describe('rowSummary: week budget', () => {
  const withSettings = (extra: Partial<SettingsFacts['settings']>, noGoal = true) => facts({ noGoal, settings: { strengthTrackedExternally: false, introSoundEnabled: true, ...extra } });

  it('without a choice the advice of Fit blijven', () => {
    expect(rowSummary('weekbudget', withSettings({}))).toMatchObject({ value: '150 min', sub: '2\u00d7 kracht, advies Fit blijven', hidden: false });
  });

  it('follows your direction and your own values', () => {
    expect(rowSummary('weekbudget', withSettings({ direction: 'easy' }))).toMatchObject({ value: '90 min', sub: '1\u00d7 kracht, Rustig aan' });
    expect(rowSummary('weekbudget', withSettings({ direction: 'easy', weekBudget: { minutes: 120, strength: 2 } }))).toMatchObject({ value: '120 min', sub: '2\u00d7 kracht, Rustig aan' });
  });

  it('is not there with a goal', () => {
    expect(rowSummary('weekbudget', withSettings({}, false)).hidden).toBe(true);
  });

  it('counts as adjusted as soon as you chose something other than the advice', () => {
    expect(adviceDifferences({ strengthTrackedExternally: false, introSoundEnabled: true }).some((d) => d.id === 'weekbudget')).toBe(false);
    const found = adviceDifferences({ strengthTrackedExternally: false, introSoundEnabled: true, weekBudget: { minutes: 105 } }).find((d) => d.id === 'weekbudget');
    expect(found).toMatchObject({ value: '105 min, 2\u00d7 kracht', advice: '150 min, 2\u00d7 kracht', page: 'doel', plan: false });
  });

  it('with strength off the list of deviations names no strength', () => {
    const found = adviceDifferences({ strengthTrackedExternally: false, introSoundEnabled: true, strengthTraining: false, weekBudget: { minutes: 105 } }).find((d) => d.id === 'weekbudget');
    expect(found).toMatchObject({ value: '105 min', advice: '150 min' });
  });

  it('has help without dashes or exclamation marks', () => {
    const help = settingsHelp('weekbudget', true)!;
    expect(`${help.title} ${help.lead} ${help.points.map((p) => p.head + p.text).join(' ')}`).not.toMatch(/[\u2013\u2014!]/);
  });
});

describe('rowSummary: direction and without a goal', () => {
  const withSettings = (extra: Partial<SettingsFacts['settings']>, noGoal = true) => facts({ noGoal, settings: { strengthTrackedExternally: false, introSoundEnabled: true, ...extra } });

  it('without a choice it says there is no direction yet, with the advice', () => {
    expect(rowSummary('richting', withSettings({}))).toMatchObject({ value: 'Nog niet gekozen', sub: 'Advies: Fit blijven', hidden: false });
    expect(rowSummary('bundel-zonder-doel', withSettings({}))).toMatchObject({ value: 'Nog geen richting', sub: '150 min, 2× kracht' });
  });

  it('shows the chosen direction', () => {
    expect(rowSummary('richting', withSettings({ direction: 'easy' })).value).toBe('Rustig aan');
    expect(rowSummary('bundel-zonder-doel', withSettings({ direction: 'easy' }))).toMatchObject({ value: 'Rustig aan', sub: '90 min, 1× kracht' });
  });

  it('follows strength off like the row Weekbudget', () => {
    expect(rowSummary('bundel-zonder-doel', withSettings({ strengthTraining: false }))).toMatchObject({ value: 'Nog geen richting', sub: '150 min' });
    expect(rowSummary('bundel-zonder-doel', withSettings({ direction: 'easy', strengthTraining: false }))).toMatchObject({ sub: '90 min' });
    expect(rowSummary('bundel-zonder-doel', withSettings({ direction: 'improve', strengthTraining: false }))).toMatchObject({ sub: 'Eigen weken' });
    expect(rowSummary('weekbudget', withSettings({ strengthTraining: false })).sub).toBe('Zonder kracht, advies Fit blijven');
  });

  it('is not there with a goal', () => {
    expect(rowSummary('richting', withSettings({}, false)).hidden).toBe(true);
    expect(rowSummary('bundel-zonder-doel', withSettings({}, false)).hidden).toBe(true);
  });

  it('has help without dashes or exclamation marks', () => {
    const help = settingsHelp('richting', true)!;
    expect(`${help.title} ${help.lead} ${help.points.map((p) => p.head + p.text).join(' ')}`).not.toMatch(/[\u2013\u2014!]/);
  });
});

describe('rowSummary: waves and beginner start', () => {
  const withSettings = (extra: Partial<SettingsFacts['settings']>, noGoal = true) => facts({ noGoal, settings: { strengthTrackedExternally: false, introSoundEnabled: true, ...extra } });

  it('waves: length and light week, with the advice as default', () => {
    expect(rowSummary('golven', withSettings({}))).toMatchObject({ value: '4 weken', sub: 'Met een lichte week', hidden: false });
    expect(rowSummary('golven', withSettings({ waves: { length: 6, lightWeek: false } }))).toMatchObject({ value: '6 weken', sub: 'Zonder lichte week' });
    expect(rowSummary('golven', withSettings({}, false)).hidden).toBe(true);
  });

  it('beginner start: Automatisch as advice', () => {
    expect(rowSummary('beginnersstart', withSettings({})).value).toBe('Automatisch');
    expect(rowSummary('beginnersstart', withSettings({ beginnerStart: 'nee' })).value).toBe('Nee');
  });

  it('has help without dashes or exclamation marks', () => {
    for (const key of ['golven', 'beginnersstart']) {
      const help = settingsHelp(key, true)!;
      expect(`${help.title} ${help.lead} ${help.points.map((p) => p.head + p.text).join(' ')}`).not.toMatch(/[\u2013\u2014!]/);
    }
  });
});

describe('rowSummary: Health Connect, day and time', () => {
  // The time comes from the local clock of the device, so it is built locally.
  const local = (d: number, h: number, m: number) => new Date(2026, 10, d, h, m).toISOString();
  const row = (fetchedAt: string | undefined) => rowSummary('health-connect', facts({ today: '2026-11-09', healthConnect: { inApp: true, enabled: true, ...(fetchedAt ? { fetchedAt } : {}) } }));

  it('says today, yesterday or the date, with the time', () => {
    expect(row(local(9, 8, 5))).toMatchObject({ sub: 'Opgehaald vandaag om 08:05' });
    expect(row(local(8, 19, 7))).toMatchObject({ sub: 'Opgehaald gisteren om 19:07' });
    expect(row(local(2, 19, 7))).toMatchObject({ sub: 'Opgehaald 2 nov om 19:07' });
    expect(row(undefined)).toMatchObject({ sub: 'Nog niets opgehaald' });
  });
});

describe('Order of Je stand (Stand minimal: lines and rows)', () => {
  it('the row in Instellingen: Standaard, Eigen volgorde, and after Terug naar standaard Standaard again', () => {
    const value = (cardOrder: unknown) => rowSummary('volgorde-stand', facts({ settings: { ...facts().settings, cardOrder } as never })).value;
    expect(value(undefined)).toBe('Standaard');
    expect(value({ stand: ['benen', 'kracht', 'belasting', 'ritme', 'lopen', 'invloed'] })).toBe('Standaard');
    expect(value({ stand: ['ritme', 'benen', 'belasting', 'kracht', 'lopen', 'invloed'] })).toBe('Eigen volgorde');
    expect(value({ stand: ['benen', 'belasting', 'ritme', 'invloed', 'kracht', 'lopen'] })).toBe('Eigen volgorde');
  });
});

describe('searchResultValue: its own value in the search field', () => {
  it('walks through all settings: a setting in a sheet shows its own value, never that of the row', async () => {
    const { SETTINGS_INDEX } = await import('../../data/settingsIndex');
    const { placementOf } = await import('../../data/settingsLayout');
    const { ADVICE_SPECS } = await import('./settingsDiff');
    const { searchResultValue } = await import('./settingsSummary');
    const f = facts({ shelter: 'hut', mainIsTrek: true, treks: 0, settings: { ...facts().settings, overviews: { clothingAdvice: false } } });
    let inSheet = 0;
    let withValue = 0;
    const without: string[] = [];
    for (const item of SETTINGS_INDEX) {
      const p = placementOf(item.id);
      if (!p || p.link || p.row === item.id) continue;
      inSheet++;
      const own = searchValue(item.id, f);
      const spec = ADVICE_SPECS.find((a) => a.id === item.id);
      const expected = own.text ? own.text : spec ? spec.value(f.settings) : '';
      const got = searchResultValue(item.id, f).text;
      expect(got, item.id).toBe(expected);
      if (got) withValue++;
      else without.push(item.id);
    }
    expect(inSheet).toBeGreaterThan(150);
    // Nearly every setting has a value of its own; the rest shows none instead of a wrong one.
    expect(withValue).toBeGreaterThan(inSheet - 15);
    expect(without.every((id) => !searchResultValue(id, f).text)).toBe(true);
  });

  it('the cases from the report: Slapen onderweg, Kledingadvies and Vragen na je loop', async () => {
    const { searchResultValue } = await import('./settingsSummary');
    const f = facts({ shelter: 'hut', mainIsTrek: true, treks: 0, settings: { ...facts().settings, overviews: { clothingAdvice: false }, afterRunQuestions: 'kort' as never } });
    // The row speaks about other treks, while the setting itself has its own value.
    expect(rowSummary('bundel-tochten', f).value).toBe('Geen andere');
    expect(searchResultValue('slapen-onderweg', f).text).not.toBe('Geen andere');
    expect(searchResultValue('slapen-onderweg', f).text).toBe(rowSummary('slapen-onderweg', f).value);
    expect(searchResultValue('kledingadvies', f)).toEqual({ text: 'Uit', dim: true });
    expect(searchResultValue('vragen-na-loop', f).text).toBe(rowSummary('vragen-na-loop', f).value);
  });

  describe('krachttraining', () => {
    const row = (settings: object) => rowSummary('krachttraining', facts({ settings: { ...facts().settings, ...settings } as never }));
    it('on, with a week with strength days: nothing added', () => {
      expect(row({ strengthTraining: true })).toEqual({ checked: true });
    });
    it('on, but the own week from the start has no strength day: says it honestly', () => {
      expect(row({ weekShape: { days: { [WEEK_SHAPE_CARDIO[0]]: 2, [WEEK_SHAPE_CARDIO[1]]: 6 } } })).toEqual({ checked: true, sub: 'Je week heeft geen krachtdag' });
    });
    it('on, with a week that has strength in it: nothing added', () => {
      expect(row({ weekShape: { days: { [WEEK_SHAPE_CARDIO[0]]: 2, [WEEK_SHAPE_STRENGTH[0]]: 3 } } })).toEqual({ checked: true });
    });
    it('off: only running and rest', () => {
      expect(row({ strengthTraining: false })).toEqual({ checked: false, sub: 'Alleen lopen en rust' });
    });
  });
});

// The summary keeps no list of its own next to the definitions.
describe('rowSummary and the declarations', () => {
  it('every branch in baseSummary is an id from the declarations', async () => {
    const { DEFS } = await import('./settingsDefs/index');
    const sources = Object.entries(import.meta.glob<string>(['./summary/summary*.ts', '!./summary/summary{Types,Format,Groups,Shown}.ts'], { query: '?raw', import: 'default', eager: true }));
    expect(sources.length).toBeGreaterThanOrEqual(9);
    for (const [file, text] of sources) expect(text, file).toContain('switch (rowId) {');
    const cases = sources.flatMap(([, text]) => [...text.matchAll(/case '([^']+)'/g)].map((m) => m[1]));
    expect(cases.length).toBeGreaterThan(300);
    // One switch could not hold an id twice; several files can.
    expect(cases.filter((id, i) => cases.indexOf(id) !== i)).toEqual([]);
    // forge-open belongs to no row.
    expect(cases.filter((id) => !DEFS[id] && id !== 'forge-open')).toEqual([]);
  });

  it('the bundles count only settings from their own sheet', async () => {
    const { DEFS } = await import('./settingsDefs/index');
    const { BUNDLE_FILL, BUNDLE_MODEL } = await import('./summary/summaryForge');
    for (const [bundle, ids] of [['bundel-rekenmodel', BUNDLE_MODEL], ['bundel-invullen', BUNDLE_FILL]] as const) {
      for (const id of ids) expect(DEFS[id]?.place, `${bundle}: ${id}`).toEqual({ in: bundle });
    }
  });

  it('the title of Laatste export and the advice at Richting come from the declaration and the directions', () => {
    const f = facts();
    expect(rowSummary('macrofactor', f).title).toBe('Gewicht inlezen');
    expect(rowSummary('richting', f).sub).toBe('Advies: Fit blijven');
  });
});

describe('rowSummary: the automatic back-up', () => {
  it('written but not checked is not called failed, and keeps the dot', () => {
    const row = (failure: 'unread' | 'write') => rowSummary('auto-backup', facts({ settings: { ...facts().settings, autoBackup: 'daily' }, autoBackup: { platform: 'app', failure } }));
    expect(row('unread')).toMatchObject({ sub: 'De laatste is weggeschreven, niet nagekeken', dot: 'warn' });
    expect(row('write')).toMatchObject({ sub: 'De laatste keer lukte het niet', dot: 'warn' });
  });
});
