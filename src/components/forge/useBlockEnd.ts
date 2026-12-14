// ASCEND: de stand van het voorstel aan het blokeinde (Krachtblok-wizard fase 5). Haalt uit de app wat
// engine/blockEnd.ts nodig heeft en voert de antwoorden uit, elk met een tijdsgrens en een zichtbare uitkomst:
// - Akkoord aan het blokeinde: acceptKrachtblok (alles of niets), met de nadruk, de lichte week en een hoger niveau in
//   dezelfde instellingen.
// - Liever niet aan het blokeinde: het blok vier weken langer (storage/blockEndWrite.ts); de planning blijft gelijk.
// - Het losse voorstel voor een lichte week: één rij erbij, of de dag van Liever niet.
// - Rustig terug beginnen (fase 6): de weken erbij, of de dag van je laatste krachtlog bij Liever niet.
import { useMemo, useRef, useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import {
  BLOCK_END_SAVE_CHECK, BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_HALF, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND, blockEndNext, blockEndView, lightAccepted, lightDeclined,
} from '../../engine/blockEnd';
import { resolveFigure } from '../../engine/figureSettings';
import { levelProposalView } from '../../engine/levelSheet';
import { lightLevels } from '../../engine/lightWeek';
import { forgeSlotsFor } from '../../engine/forgeSlots';
import { restartAccepted, restartDeclined } from '../../engine/restartAfterBreak';
import { blockEffect } from '../../engine/strengthBlockChange';
import { milestoneFigure } from '../../engine/strengthMilestones';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { computeStrengthPlacementPlan } from '../../engine/strengthScheduling';
import { strengthTrainingOn } from '../../engine/strengthTraining';
import { normalizeStrengthSettings } from '../../engine/strengthSettings';
import { ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptKrachtblok, krachtblokStorageDeps } from '../../storage/krachtblokAccept';
import { blockEndAcceptChange, blockEndDeclineChange, HalfWrittenError, writeBlockEndDecline, writeLightChange } from '../../storage/blockEndWrite';
import { conceptBase, hasConcept } from '../../utils/krachtblokConcept';
import { makeId } from '../../utils/id';
import { todayISO } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { useStrengthMilestones } from './useStrengthMilestones';
import { planningAvailability } from '../../engine/timeBudget';

const REFRESH_MS = 8000;
// Boven de 15 s van de opslag plus het overnemen.
const BLOCK_END_GUARD_MS = 25000;

// Wat acceptKrachtblok zegt, in de woorden van dit blad. Loopt het terugzetten nog, dan nooit "Er is niets veranderd".
export function acceptNote(note: string): string {
  if (note === ACCEPT_FAILED_HALF) return BLOCK_END_SAVE_HALF;
  if (note === ACCEPT_FAILED_PENDING) return BLOCK_END_SAVE_CHECK;
  return BLOCK_END_SAVE_FAILED;
}

export type BlockEndOutcome = { done: true } | { done: false; note: string };

export function useBlockEnd() {
  const app = useAppData();
  const { settings, templates, plannedSessions, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, sessionLogs, activateStrengthProgram, updateSettings, refresh } = app;
  const today = todayISO();
  const model = normalizeStrengthSettings(settings.strengthModel);
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const { state } = useStrengthMilestones();
  const rows = state.phase === 'ready' ? state.rows : undefined;
  const on = strengthTrainingOn(settings);
  // R42: zolang de wizard een concept voor dit blok heeft, wacht het voorstel. Gelezen bij elke tekening.
  const conceptOpen = hasConcept(conceptBase(strategy?.id));

  const view = useMemo(() => {
    if (!on || !rows) return undefined;
    // Het voorbeeld van Rustig terug: de oefeningen die Forge die dag geeft (E6.7).
    const slotsFor = (templateId: string, date: string) => {
      const t = templates.find((x) => x.id === templateId);
      return t ? forgeSlotsFor(t, model, date) : [];
    };
    return blockEndView({
      strategies: strengthProgramStrategies, templates, model: settings.strengthModel, logs: sessionLogs, levels: lightLevels(model, sessionLogs, today),
      milestones: rows, today, conceptOpen, ...(program ? { program } : {}), planned: plannedSessions, slotsFor,
    });
  }, [on, rows, strengthProgramStrategies, templates, settings.strengthModel, model, sessionLogs, today, conceptOpen, program, plannedSessions]);

  // Een hoger niveau gaat aan het blokeinde mee met hetzelfde Akkoord (7.3 punt 5).
  const level = useMemo(
    () => (view?.kind === 'blokeinde' && rows ? levelProposalView({ settings: model, logs: sessionLogs, rows, figure: milestoneFigure(resolveFigure(settings)), today }) : undefined),
    [view, rows, model, sessionLogs, settings, today],
  );

  const [newId, setNewId] = useState(() => makeId('strength'));
  const next = useMemo(
    () => (view?.kind === 'blokeinde' && strategy ? blockEndNext({ old: strategy, templates, id: newId, today, now: new Date().toISOString() }) : undefined),
    [view, strategy, templates, newId, today],
  );

  // Wat het voor je planning betekent: hetzelfde besluit dat Akkoord uitvoert (activateStrengthProgram).
  const effect = useMemo(() => {
    if (!next || !strategy) return undefined;
    const plan = computeStrengthPlacementPlan(next, plannedSessions, templates, planningAvailability(goalEngineConfig.availability, settings.restDay), today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference);
    const before = (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek)));
    const picked = next.sessionTemplateIds.slice(0, next.sessionsPerWeek);
    return blockEffect({
      changes: plan.changes, sessions: plannedSessions, templates, pickedIds: picked,
      addedIds: picked.filter((x) => !before.includes(x)), removedIds: before.filter((x) => !picked.includes(x)), asOf: today,
    });
  }, [next, strategy, plannedSessions, templates, goalEngineConfig.availability, settings.restDay, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // Het scherm neemt de opslag over, zoals useLevelWrite: de lege patch leest wat er nu staat. Lukt dat niet, dan zegt
  // het blad dat het scherm achterloopt (nooit stil). Liever niet aan het blokeinde verandert ook het blok: dan alles
  // opnieuw laden.
  async function takeOver(all: boolean): Promise<BlockEndOutcome> {
    try {
      await withTimeout<unknown>(all ? refresh() : updateSettings({}), REFRESH_MS);
      return { done: true };
    } catch {
      return { done: false, note: BLOCK_END_SCREEN_BEHIND };
    }
  }

  // Een vangnet boven de grenzen van de opslag: het blad staat nooit eindeloos op Bezig. Na het vangnet kan het werk
  // nog lopen; zolang dat zo is start een tweede tik niets naast het eerste (`running` gaat pas vrij als het werk echt
  // klaar is) en zegt het blad dat het nog niet bevestigd is.
  const running = useRef(false);
  async function run(work: () => Promise<BlockEndOutcome>): Promise<BlockEndOutcome> {
    if (running.current) return { done: false, note: BLOCK_END_SAVE_SLOW };
    running.current = true;
    setBusy(true);
    const job = work();
    job.then(() => { running.current = false; }, () => { running.current = false; });
    try {
      return await withTimeout(job, BLOCK_END_GUARD_MS);
    } catch (err) {
      // Na de grens kan het schrijven nog klaar komen: dan niet zeggen dat er niets veranderde.
      if (err instanceof HalfWrittenError) return { done: false, note: BLOCK_END_SAVE_HALF };
      return { done: false, note: err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED };
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  // Akkoord. `light`: de schakelaar (aan het blokeinde); bij het losse voorstel altijd een lichte week.
  // Alles draait op wat vers in de opslag staat (storage/blockEndWrite.ts), nooit op het model uit het geheugen.
  function accept(light: boolean): Promise<BlockEndOutcome> {
    return run(async () => {
      if (!view || !strategy) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const day = todayISO();
      const now = new Date().toISOString();
      if (view.kind === 'licht') {
        await writeLightChange((m) => lightAccepted(m, view.blockId, day, now));
        return takeOver(false);
      }
      if (view.kind === 'herstart') {
        const restart = view.restart;
        if (!restart) return { done: false, note: BLOCK_END_SAVE_FAILED };
        await writeLightChange((m) => restartAccepted(m, restart, now));
        return takeOver(false);
      }
      if (!next) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const change = blockEndAcceptChange({ oldId: strategy.id, newId: next.id, light: light && view.lightOffered, today: day, now, ...(level ? { level: level.proposal } : {}), ...(view.restart ? { restart: view.restart } : {}) });
      const result = await acceptKrachtblok({ templates: [], strategy: next, change }, krachtblokStorageDeps({ updateSettings, activate: activateStrengthProgram }));
      if (!result.saved) return { done: false, note: acceptNote(result.note) };
      if (alive.current) setNewId(makeId('strength'));
      return { done: true };
    });
  }

  // Liever niet: aan het blokeinde vier weken doorlopen (en een niveauvoorstel ook afgewezen, zodat het niet meteen als
  // losse rij terugkomt); bij het losse voorstel vier weken niet meer vragen.
  function decline(): Promise<BlockEndOutcome> {
    return run(async () => {
      if (!view || !strategy) return { done: false, note: BLOCK_END_SAVE_FAILED };
      const day = todayISO();
      if (view.kind === 'licht') {
        await writeLightChange((m) => lightDeclined(m, view.blockId, day));
        return takeOver(false);
      }
      if (view.kind === 'herstart') {
        const restart = view.restart;
        if (!restart) return { done: false, note: BLOCK_END_SAVE_FAILED };
        await writeLightChange((m) => restartDeclined(m, restart));
        return takeOver(false);
      }
      await writeBlockEndDecline({ blockId: strategy.id, today: day, shownEnd: strategy.plannedEndDate, change: blockEndDeclineChange({ blockId: strategy.id, today: day, ...(level ? { level: level.proposal } : {}), ...(view.restart ? { restart: view.restart } : {}) }) });
      return takeOver(true);
    });
  }

  return { view, level, next, effect, busy, accept, decline };
}

export type BlockEnd = ReturnType<typeof useBlockEnd>;
