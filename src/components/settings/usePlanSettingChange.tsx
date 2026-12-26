import { useState, type ReactNode } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { DailyTimeBudget, PlanningConfig, TrainingAvailability, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { isStrengthTemplate, STRENGTH_OFF_WARNING, strengthTrainingOn } from '../../engine/forge/program/strengthTraining';
import type { ChangeApplyMode } from '../../engine/planning/changeImpact';
import { computeScheduleFit, computeSportDisableProposal, computeSportEnableProposal } from '../../engine/planning/scheduleFit';
import { DEFAULT_ENABLED_SPORTS, SPORT_LABEL, templateSport, weeklyPatternTemplates, type Sport } from '../../engine/history/sports';
import { computeSportFrequencyPlan } from '../../engine/history/sportFrequency';
import { todayISO } from '../../utils/dates';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import { useHorizonChange } from '../goals/useHorizonChange';
import { weekText } from '../../text/week';
import type { AppSettings } from '../../storage/core/database';
import { PROPOSAL_LINE } from '../../data/proposalLine';

// The one route for everything that changes the planning. A change your choice at Wijzigingen allows goes through with
// a notice and undo; otherwise it asks first. The setting is only stored with Akkoord, because otherwise the next
// planning run would still change your planning silently. The proposal shows that whole run
// (components/goals/useHorizonChange.tsx).
export function usePlanSettingChange(): {
  applyMode: ChangeApplyMode;
  note: string | null;
  clearNote: () => void;
  impact: ReactNode;
  // `extra` is stored with it in the same Akkoord: the role of the sport (engine/history/sportRole.ts).
  toggleSport: (sport: Sport, on: boolean, extra?: Partial<AppSettings>) => Promise<void>;
  setFrequency: (sport: Sport, perWeek: number | undefined) => Promise<void>;
  setPairing: (value: TrainingStrategyProfile['sameDayPairingPreference']) => Promise<void>;
  saveBudget: (next: Partial<Record<Weekday, DailyTimeBudget>>) => Promise<void>;
  // Turns counting the training time per day on or off. The budget stays, and the planning gets a proposal.
  setBudgetOn: (on: boolean) => Promise<void>;
  // A setting the planning run reads: a proposal first, stored only with Akkoord. `alwaysAsk`: always the proposal
  // first, whatever Wijzigingen says. `declined`: what Liever niet means here, when it is more than this one setting.
  // `startItems`: rows that change with it in the same Akkoord.
  changeSetting: (title: string, patch: Partial<AppSettings>, why: string, opts?: { alwaysAsk?: boolean; askLengths?: boolean; onStored?: () => void; notes?: string[]; notesTitle?: string; declined?: string; startItems?: PlanChangeItem[] }) => Promise<void>;
  // Always a proposal first, and turning it off comes with the warning (engine/forge/program/strengthTraining.ts).
  toggleStrength: (on: boolean) => Promise<void>;
  // The rows that strength training on or off changes: the trainings that go, or the ones that come back.
  strengthItems: (on: boolean) => PlanChangeItem[];
  busy: boolean;
} {
  const {
    settings, goalEngineConfig, plannedSessions, templates, sessionLogs, program,
    templateById, planHorizonChange,
  } = useAppData();
  const horizon = useHorizonChange();
  const [note, setNote] = useState<string | null>(null);
  const applyMode: ChangeApplyMode = settings.changeApplyMode ?? 'auto_small';
  const enabledSports = { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports };
  const frequency = settings.sportFrequency ?? {};

  // A setting with its own rows (`start`) and what the planning run then does, in one proposal. A training that finds no
  // other day, or a week that comes short, is always shown first (`warns`).
  function proposeWithRows(title: string, change: { settings?: Partial<AppSettings>; engineConfig?: PlanningConfig }, rows?: { proposal: PlanChangeProposal; warns: boolean }) {
    setNote(null);
    const start = rows?.proposal;
    const moves = !!start && start.changes.length > 0;
    return horizon.propose(
      () => planHorizonChange({
        title, trigger: start?.trigger ?? 'availability_changed', ...change,
        why: 'Volgt je instelling.',
        explanation: `Deze instelling bepaalt hoe je weken eruitzien. ${PROPOSAL_LINE} Wat je al deed en wat je zelf vastzette blijft staan.`,
        ...(moves ? { startItems: start.changes } : {}), ...(start && (moves || rows.warns) ? { notes: [start.consequences] } : {}),
      }),
      {
        eyebrow: 'Planning aanpassen', ask: rows?.warns ? 'always' : 'setting', declined: 'Je instelling en je planning blijven zoals ze waren.', notesTitle: weekText.settingNotes,
        ...(rows?.warns ? { alwaysAsk: true } : {}),
      },
    );
  }

  function scheduleFitFor(settingLabel: string, dailyTimeBudget: typeof goalEngineConfig.availability.dailyTimeBudget, pairing: TrainingStrategyProfile['sameDayPairingPreference']) {
    return computeScheduleFit({
      plannedSessions, templates, sessionLogs, program, dailyTimeBudget, sameDayPairingPreference: pairing, asOf: todayISO(), settingLabel, restDay: settings.restDay,
    });
  }

  async function setPairing(value: TrainingStrategyProfile['sameDayPairingPreference']) {
    if (value === goalEngineConfig.strategy.sameDayPairingPreference) return;
    const label = 'Twee trainingen per dag';
    await proposeWithRows(label, { engineConfig: { strategy: { ...goalEngineConfig.strategy, sameDayPairingPreference: value } } }, scheduleFitFor(label, effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), value));
  }

  async function proposeAvailability(label: string, patch: Partial<TrainingAvailability>) {
    const next = { ...goalEngineConfig.availability, ...patch };
    await proposeWithRows(label, { engineConfig: { availability: next } }, scheduleFitFor(label, effectiveTimeBudget(next, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference));
  }

  async function saveBudget(nextBudget: Partial<Record<Weekday, DailyTimeBudget>>) {
    await proposeAvailability('Trainingstijd per dag', { dailyTimeBudget: nextBudget });
  }

  async function setBudgetOn(on: boolean) {
    if (on === (goalEngineConfig.availability.dailyTimeBudgetEnabled !== false)) return;
    await proposeAvailability('Trainingstijd per dag meetellen', { dailyTimeBudgetEnabled: on });
  }

  function isSportSession(sport: Sport) {
    return (x: { templateId: string }) => { const t = templateById.get(x.templateId); return t ? templateSport(t) === sport : false; };
  }

  function frequencyPlan(sport: Sport, perWeek: number) {
    const plan = computeSportFrequencyPlan({
      sport, perWeek, plannedSessions, templates, sessionLogs, program,
      dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
      sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
      asOf: todayISO(), restDay: settings.restDay,
    });
    return { proposal: plan.proposal, warns: plan.shortWeeks + plan.restKeptWeeks + plan.clashWeeks + plan.yoursWeeks > 0 };
  }

  function changeSetting(title: string, patch: Partial<AppSettings>, why: string, opts: { alwaysAsk?: boolean; askLengths?: boolean; onStored?: () => void; notes?: string[]; notesTitle?: string; declined?: string; startItems?: PlanChangeItem[] } = {}) {
    setNote(null);
    return horizon.propose(
      () => planHorizonChange({
        title, why, trigger: 'availability_changed', settings: patch, ...(opts.notes?.length ? { notes: opts.notes } : {}),
        ...(opts.startItems?.length ? { startItems: opts.startItems } : {}),
        explanation: `Deze instelling bepaalt hoe je weken eruitzien. ${PROPOSAL_LINE} Wat je al deed en wat je zelf vastzette blijft staan.`,
      }),
      { eyebrow: 'Planning aanpassen', ask: opts.alwaysAsk ? 'always' : opts.askLengths ? 'lengths' : 'setting', declined: opts.declined ?? 'Je instelling en je planning blijven zoals ze waren.', ...(opts.alwaysAsk ? { alwaysAsk: true } : {}), ...(opts.onStored ? { onStored: opts.onStored } : {}), ...(opts.notesTitle ? { notesTitle: opts.notesTitle } : {}) },
    );
  }

  // A sport on or off: its own proposal (the sessions of that sport), and on top of it what the planning run then
  // does, such as a long run that becomes a mountain hike. Both together, stored only with Akkoord.
  async function toggleSport(sport: Sport, on: boolean, extra?: Partial<AppSettings>) {
    const nextEnabled = { ...enabledSports, [sport]: on };
    let start: PlanChangeProposal | null = null;
    let onStored: (() => void) | undefined;
    if (on) {
      const fixed = frequency[sport];
      const sportPattern = weeklyPatternTemplates(templates, { enabledSports: nextEnabled, weekShape: settings.weekShape }).filter((t) => templateSport(t) === sport);
      if (fixed) start = frequencyPlan(sport, fixed).proposal;
      else if (sportPattern.length > 0) {
        start = computeSportEnableProposal(
          sportPattern, SPORT_LABEL[sport], plannedSessions, templates, program,
          effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference, todayISO(),
        ).proposal;
      } else {
        onStored = () => setNote(`${SPORT_LABEL[sport]} staat aan op Automatisch. Er komt niets vast bij. Wil je het vast inplannen, kies dan hoe vaak per week.`);
      }
    } else {
      start = computeSportDisableProposal(isSportSession(sport), SPORT_LABEL[sport], plannedSessions, sessionLogs, todayISO());
    }
    setNote(null);
    const title = `${SPORT_LABEL[sport]} ${on ? 'weer aangezet' : 'uitgezet'}`;
    await horizon.propose(
      () => planHorizonChange({
        title,
        why: start?.consequences ?? 'Volgt je sporten.',
        explanation: start?.explanation ?? `Je sporten bepalen wat er in je planning komt. ${PROPOSAL_LINE}`,
        trigger: 'availability_changed',
        settings: { enabledSports: nextEnabled, ...extra },
        ...(start && start.changes.length > 0 ? { startItems: start.changes } : {}),
      }),
      { eyebrow: 'Planning aanpassen', ask: 'setting', declined: `${SPORT_LABEL[sport]} blijft ${on ? 'uit' : 'aan'} en je planning blijft zoals ze was.`, onStored },
    );
  }

  function strengthItems(on: boolean): PlanChangeItem[] {
    const isStrength = (x: { templateId: string }) => { const t = templateById.get(x.templateId); return !!t && isStrengthTemplate(t); };
    if (!on) return computeSportDisableProposal(isStrength, 'Krachttraining', plannedSessions, sessionLogs, todayISO()).changes;
    // Back on: the strength trainings of your week, on their day, where your time allows it.
    const pattern = weeklyPatternTemplates(templates, { ...settings, enabledSports, strengthTraining: undefined }).filter(isStrengthTemplate);
    if (pattern.length === 0) return [];
    return computeSportEnableProposal(
      pattern, 'Krachttraining', plannedSessions, templates, program,
      effectiveTimeBudget(goalEngineConfig.availability, settings.restDay), goalEngineConfig.strategy.sameDayPairingPreference, todayISO(),
    ).proposal.changes;
  }

  // Strength may go off, with the warning in the proposal. Always the proposal first, whatever you chose at
  // Wijzigingen; Liever niet leaves the setting and the planning as they were.
  async function toggleStrength(on: boolean) {
    if (on === strengthTrainingOn(settings)) return;
    const items = strengthItems(on);
    setNote(null);
    await horizon.propose(
      () => planHorizonChange({
        title: on ? 'Krachttraining weer aangezet' : 'Krachttraining uitgezet',
        why: on ? 'Krachttraining staat weer aan.' : 'Krachttraining staat uit.',
        explanation: on
          ? `Je krachttrainingen komen terug in je week. ${PROPOSAL_LINE}`
          : `Zonder krachttraining houdt je week lopen en rust. ${PROPOSAL_LINE} Wat je al deed blijft staan.`,
        trigger: 'availability_changed',
        settings: { strengthTraining: on ? undefined : false },
        ...(items.length > 0 ? { startItems: items } : {}),
        ...(on ? {} : { notes: [STRENGTH_OFF_WARNING] }),
      }),
      {
        eyebrow: 'Planning aanpassen', ask: 'always', alwaysAsk: true,
        declined: on ? 'Krachttraining blijft uit en je planning blijft zoals ze was.' : 'Krachttraining blijft aan en je planning blijft zoals ze was.',
        ...(on ? {} : { notesTitle: 'Let op' }),
      },
    );
  }

  async function setFrequency(sport: Sport, perWeek: number | undefined) {
    if (perWeek === frequency[sport]) return;
    const title = `${SPORT_LABEL[sport]}: ${perWeek === undefined ? 'automatisch' : `${perWeek}x per week`}`;
    await proposeWithRows(title, { settings: { sportFrequency: { ...frequency, [sport]: perWeek } } }, perWeek === undefined ? undefined : frequencyPlan(sport, perWeek));
  }

  return {
    applyMode,
    note: note ?? horizon.note,
    clearNote: () => { setNote(null); horizon.clearNote(); },
    impact: horizon.sheet,
    toggleSport, setFrequency, setPairing, saveBudget, setBudgetOn, changeSetting, toggleStrength, strengthItems, busy: horizon.busy,
  };
}
