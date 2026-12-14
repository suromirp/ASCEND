// ASCEND — de weekprescriptie-stap van de opstart, los van React.
//
// Dit stond als runWeeklyPrescriptionBuild in state/AppDataContext.tsx en was
// daar niet te testen. De stap leest alles, laat de weekplanning rekenen
// (engine/weeklyPrescriptionEngine.ts), houdt alleen over wat inhoudelijk
// anders is dan wat er ligt (engine/weeklyPrescriptionDiff.ts) en schrijft
// alleen dat. Verandert er niets, dan schrijft hij niets, meldt hij niets en
// komt er geen regel in het wijzigingslogboek.
//
// De aanroeper (AppDataContext) zet met de uitkomst de melding of het
// voorstel op het scherm; dat hoort bij React, de rest hier niet.

import type { PlannedSession, SessionTemplate } from '../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import {
  TrainingGoalsRepo,
  SessionLogsRepo,
  CapabilityEvidenceRepo,
  PlannedSessionsRepo,
  SessionTemplatesRepo,
  GoalEngineConfigRepo,
  StrengthProgramStrategiesRepo,
  WeeklyPrescriptionsRepo,
  TrainingPrescriptionsRepo,
  PlanChangeProposalsRepo,
  GoalMilestonesRepo,
  ProgramsRepo,
  SettingsRepo,
} from './database';
import { todayISO } from '../utils/dates';
import { activeGoalDemandKeys, computeProgressionDecisionsForKeys } from '../engine/progressionDecisions';
import { resolveHorizonZone } from '../engine/planningHorizon';
import { extractEvidenceFromLogs } from '../engine/capability';
import { computeReadiness } from '../engine/readiness';
import { computeCapacity } from '../engine/capacity';
import { targetPackWeightKg } from '../engine/demand';
import { computeActiveGoalOverviews } from '../engine/goalOverview';
import { computeWeeklyPrescriptionPlan } from '../engine/weeklyPrescriptionEngine';
import { changesOnAllowedDays, changesTheRoundKeeps, diffWeeklyPrescriptionPlan, realPlanChanges, samePlannedSession as sameSession, settleWithRound } from '../engine/weeklyPrescriptionDiff';
import { previewProgramHorizon, readHorizonStore, type HorizonStore } from './databaseHorizon';
import { activeStrengthStrategy } from '../engine/strengthProgram';
import { applyPlanChangeItems } from '../engine/proposalEngine';
import { askBeforeApplying } from '../engine/changeImpact';
import { planEndDay } from '../engine/programLayout';
import { dayRules, recoveryState } from '../engine/dayRules';
import { closingRecoveries } from '../engine/goalClosingState';
import { isTemplatePlannable, fixedFrequencySports, templateSport, type Sport } from '../engine/sports';
import { strengthTrainingOn } from '../engine/strengthTraining';
import { planKnows } from '../engine/dayRules';
import { planningAvailability } from '../engine/timeBudget';

export type WeeklyPrescriptionStepOutcome =
  // Niets te doen, of niets dat anders is: er is niets geschreven.
  | { kind: 'unchanged'; wrote: boolean }
  // Instelling "altijd eerst vragen": de wijzigingen zijn een voorstel om te
  // accepteren. Er is niets geschreven.
  | { kind: 'ask'; wrote: false; proposal: PlanChangeProposal; realChanges: PlanChangeItem[]; planned: PlannedSession[]; templates: SessionTemplate[] }
  // Toegepast en vastgelegd (met een regel in het wijzigingslogboek).
  | { kind: 'applied'; wrote: true; proposal: PlanChangeProposal; realChanges: PlanChangeItem[]; planned: PlannedSession[]; templates: SessionTemplate[]; updatedSessions: PlannedSession[] };

// De wijzigingen van het voorschrift die de planningsronde laat staan. De ronde
// draait in het geheugen over de planning met de wijzigingen erin (dezelfde
// ronde als bij elke opening, met de fase-regel en de weekcontrole, zonder
// iets te schrijven); wat zij omzet, terugzet of weghaalt valt eruit
// (engine/weeklyPrescriptionDiff.ts#changesTheRoundKeeps). Zonder dit zette het
// voorschrift bij elke opening een Wandeldag die de ronde meteen weer omzette en
// weghaalde, met elke keer twee meldingen. Valt er iets weg, dan rekent de
// ronde nog eens met de rest, tot zij niets meer weghaalt: alleen een uitkomst
// die de ronde zelf bevestigde komt terug (engine/weeklyPrescriptionDiff.ts
// #settleWithRound). De opslag wordt één keer gelezen, met `planned` als de
// planning; elke ronde rekent daarmee. `proposal`: het voorstel zoals het in het
// logboek komt; de ronde leest het logboek (een test die het voorschrift
// weghaalde komt terug), dus zij rekent met dit voorstel er al in.
const ROUND_CHECKS = 8;
export async function keptByPlanningRound(changes: PlanChangeItem[], planned: PlannedSession[], proposal?: PlanChangeProposal): Promise<PlanChangeItem[]> {
  let store: HorizonStore | undefined;
  return settleWithRound(changes, async (current) => {
    const { sessions } = applyPlanChangeItems(current, planned);
    store ??= await readHorizonStore(planned);
    const proposals = proposal ? [...store.proposals, { ...proposal, changes: current, resolvedAt: new Date().toISOString(), resolution: 'accepted' as const }] : store.proposals;
    const round = await previewProgramHorizon({ sessions, releaseAnchors: false, store: { ...store, proposals } });
    return changesTheRoundKeeps(current, planned, round.after);
  }, ROUND_CHECKS);
}

export async function runWeeklyPrescriptionStep(asOf: string = todayISO()): Promise<WeeklyPrescriptionStepOutcome> {
  const [goals, logs, manualEvidence, planned, tpls, engineConfig, strategies, previousPrescriptions, programs, appSettings, storedTraining] = await Promise.all([
    TrainingGoalsRepo.getAll(),
    SessionLogsRepo.getAll(),
    CapabilityEvidenceRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    GoalEngineConfigRepo.get(),
    StrengthProgramStrategiesRepo.getAll(),
    WeeklyPrescriptionsRepo.getAll(),
    ProgramsRepo.getAll(),
    SettingsRepo.get(),
    TrainingPrescriptionsRepo.getAll(),
  ]);

  const keys = activeGoalDemandKeys(goals);
  if (keys.length === 0) return { kind: 'unchanged', wrote: false }; // no active goal's demand to prescribe around

  const forecastWeekStarts = [
    ...new Set(planned.filter((s) => resolveHorizonZone(s.weekStartDate, asOf) === 'forecast').map((s) => s.weekStartDate)),
  ].sort();
  if (forecastWeekStarts.length === 0) return { kind: 'unchanged', wrote: false }; // nothing scheduled that far out yet — a real, unresolved dependency (see CLAUDE.md's "16-week horizon" note)

  const allEvidence = [...extractEvidenceFromLogs(logs), ...manualEvidence];
  const readiness = computeReadiness(logs, planned, 28, asOf, programs[0]?.startDate);
  const packWeightTargetKg = goals
    .filter((g) => g.status === 'active')
    .map((g) => targetPackWeightKg(g.requirements))
    .find((v) => v !== undefined);
  const capacity = computeCapacity(logs, 28, asOf, packWeightTargetKg);
  const recentLogs = [...logs].sort((a, b) => b.completedDate.localeCompare(a.completedDate));
  const decisionsByKey = computeProgressionDecisionsForKeys(keys, allEvidence, readiness, capacity, engineConfig.guardrails, recentLogs, asOf, goals);
  const overviews = computeActiveGoalOverviews(goals, allEvidence, engineConfig.availability, engineConfig.guardrails, asOf);

  const { prescriptions, newTrainingPrescriptions, proposal } = computeWeeklyPrescriptionPlan(
    forecastWeekStarts, goals, overviews, decisionsByKey, planned, tpls, planningAvailability(engineConfig.availability, appSettings.restDay),
    activeStrengthStrategy(strategies) ?? null, previousPrescriptions, [], programs[0] ?? null,
    engineConfig.strategy.sameDayPairingPreference, asOf,
    // Sports pinned to a number per week keep that count; the automatic
    // planning neither adds nor removes their sessions.
    // With strength switched off, no strength training comes back through the prescription (engine/strengthTraining.ts).
    (t) => isTemplatePlannable(t, appSettings.enabledSports) && planKnows(t, !strengthTrainingOn(appSettings)) && !fixedFrequencySports(appSettings).includes(templateSport(t) as Sport),
  );

  // Never a session on or after the main goal's own day (the plan ends the
  // day before; production: "Lange duurloop toegevoegd op zo 1 augustus
  // 2027", the GR5 start), nor next to a tussendoel's race on its day.
  const anchorDay = planEndDay(goals, await GoalMilestonesRepo.getAll(), asOf, appSettings.afterMainGoal, appSettings);
  const raceDays = new Set(planned.filter((s) => s.templateId === 'tpl_race').map((s) => s.scheduledDate));
  // Ook niet op een dag waar de ene regel niets bij laat komen (engine/dayRules.ts, stap erbij): vakantie of tocht, een
  // periode zonder sportschool (eigenaar, 16 november: daar komt niets bij) en ziek of de opbouw na ziekte (I-67 gat 8
  // en 9). Een weghaling die bij zo'n toevoeging hoort, valt mee weg (engine/weeklyPrescriptionDiff.ts#changesOnAllowedDays).
  // Ook niet in het herstel na een afgesloten doel (oorzaak recovery): daar komt niets bij, geen zware beenkracht (I-308).
  const addRules = dayRules({ today: asOf, leave: appSettings.leavePeriods, illness: appSettings.illnessEpisodes, ...recoveryState(closingRecoveries(goals)) });
  // Een dag die al voorbij is (de regel zegt daar 'history') houdt het antwoord van voor I-67: alleen vakantie, tocht of
  // zonder sportschool houdt hem tegen, ziek niet.
  const addBlocked = (date: string) => {
    const v = addRules.may({ date, step: 'add' });
    return !v.ok && (v.cause !== 'history' || v.also.some((c) => c === 'off' || c === 'trek' || c === 'nogym'));
  };
  const blockedDay = (date: string) => (!!anchorDay && date >= anchorDay) || raceDays.has(date) || addBlocked(date);
  const allowedChanges = changesOnAllowedDays(proposal.changes, blockedDay);

  // Alleen wat inhoudelijk anders is dan wat er ligt. De engine geeft elke
  // keer verse id's en tijdstempels; zonder deze vergelijking schreef elke
  // opening dezelfde voorschriften opnieuw en meldde "bijgewerkt".
  const delta = diffWeeklyPrescriptionPlan(
    { prescriptions, newTrainingPrescriptions, changes: allowedChanges },
    { weekly: previousPrescriptions, training: storedTraining },
  );
  // Alleen wat de planningsronde daarna laat staan: wat de fase-regel omzet of
  // de weekcontrole weghaalt, komt er niet in (melding van 9 november).
  proposal.changes = await keptByPlanningRound(delta.changes, planned, proposal);

  // Eerst uitrekenen wat de wijzigingen met de planning doen (puur, zonder
  // opslag), zodat de telling hieronder de uitkomst kan vergelijken.
  const { sessions: updatedSessions, unsupported } = applyPlanChangeItems(proposal.changes, planned);

  // 'keep' is geen wijziging, en een nieuw trainingsvoorschrift ook niet zolang
  // de rij van de training gelijk blijft: dat is herberekening (tempo, volume)
  // die niets in de app terugleest. Zonder dit meldde de eerste opening na een
  // back-up "Weekplanning bijgewerkt (9 trainingen)" (Doorloop, punt 14) en
  // daarna bijna elke week "de inhoud van 22 tot 32 trainingen bijgesteld"
  // (I-252). Wordt de rij wel anders, dan telt het gewoon, met de vraag of
  // melding erbij (engine/weeklyPrescriptionDiff.ts#realPlanChanges). Het
  // voorschrift zelf wordt hieronder wel bijgewerkt.
  const realChanges = realPlanChanges(proposal.changes, { before: planned, after: updatedSessions });

  // Wijzigingen: the same rule as every setting (engine/changeImpact.ts
  // #askBeforeApplying). With "Altijd eerst vragen", and with "Kleine
  // wijzigingen automatisch" as soon as something is let go or this or next
  // week is touched, the changes become a coach item to accept or decline
  // instead of being applied in the background (Warden Logica punt 3). A
  // declined set isn't asked again (the id is derived from the changes themselves).
  if (realChanges.length > 0 && askBeforeApplying(realChanges, planned, asOf, appSettings.changeApplyMode)) {
    return { kind: 'ask', wrote: false, proposal, realChanges, planned, templates: tpls };
  }

  if (unsupported.length > 0) {
    // Same atomicity guarantee as runForecastReplan: never an
    // unintended partial apply.
    console.error('Weekly Prescription Builder: refusing to apply, unsupported plan change items present', unsupported);
    return { kind: 'unchanged', wrote: false };
  }

  let wrote = false;

  const plannedById = new Map(planned.map((s) => [s.id, s]));
  for (const session of updatedSessions) {
    const before = plannedById.get(session.id);
    if (!before || !sameSession(before, session)) {
      await PlannedSessionsRepo.put(session);
      wrote = true;
    }
  }

  // A session gets at most one *current* prescription — replace, never
  // accumulate, across repeated builder runs on later app opens.
  for (const prescription of delta.trainingToWrite) {
    const existing = await TrainingPrescriptionsRepo.byPlannedSession(prescription.plannedSessionId);
    if (existing) await TrainingPrescriptionsRepo.delete(existing.id);
    await TrainingPrescriptionsRepo.put(prescription);
    wrote = true;
  }

  // Eén huidige rij per week (Fase 1) — oude rij voor diezelfde week
  // verwijderen, nieuwe zetten; de audit trail van waarom leeft in
  // PlanChangeProposalsRepo hieronder, nooit hier gedupliceerd.
  for (const wp of delta.weeklyToWrite) {
    const existing = await WeeklyPrescriptionsRepo.byWeekStartDate(wp.weekStartDate);
    if (existing) await WeeklyPrescriptionsRepo.delete(existing.id);
    await WeeklyPrescriptionsRepo.put(wp);
    wrote = true;
  }

  // Geen echte wijziging aan de planning: geen regel in het logboek en geen
  // melding. De bijgewerkte weekvoorschriften hierboven zijn afgeleide
  // gegevens, geen planwijziging.
  if (realChanges.length === 0) return { kind: 'unchanged', wrote };

  // Append-only audit trail — resolvedAt/resolution set immediately since
  // the forecast range auto-applies, never user-confirmed.
  await PlanChangeProposalsRepo.put({ ...proposal, resolvedAt: new Date().toISOString(), resolution: 'accepted' });

  return { kind: 'applied', wrote: true, proposal, realChanges, planned, templates: tpls, updatedSessions };
}
