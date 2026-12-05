// ASCEND: de stand van de Krachtblok-pagina. Haalt uit de app wat de motor nodig heeft, houdt het concept bij (geheugen
// en sessionStorage, niets in de database tot Akkoord) en doet Akkoord (acceptKrachtblok, alles of niets, met een
// tijdsgrens). Het rekenen zelf staat in engine/krachtblokWizard.ts en engine/krachtblokDraft.ts; dit koppelt alleen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { strengthBlockView } from '../../engine/strengthBlock';
import { blockEffect } from '../../engine/strengthBlockChange';
import { ownTargets } from '../../engine/focusPlan';
import { computeStrengthPlacementPlan } from '../../engine/strengthScheduling';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import {
  draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft,
} from '../../engine/krachtblokDraft';
import {
  initialConcept, layoutRows, runDaysOfWeek, sameDraft, settleLayout, settleLevels, wizardContext, type WizardConcept,
} from '../../engine/krachtblokWizard';
import { ACCEPT_FAILED, acceptKrachtblok, krachtblokStorageDeps } from '../../storage/krachtblokAccept';
import { clearConcept, conceptBase, loadConcept, saveConcept } from '../../utils/krachtblokConcept';
import { makeId } from '../../utils/id';
import { todayISO } from '../../utils/dates';

export type AcceptOutcome = { saved: true; newBlock: boolean; weeksChanged: number; blockId: string } | { saved: false; note: string };

export function useWizard() {
  const app = useAppData();
  const { settings, templates, plannedSessions, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, activateStrengthProgram, updateSettings, loading, bootError } = app;
  const today = todayISO();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const model = settings.strengthModel;
  const view = useMemo(
    () => strengthBlockView({ strategies: strengthProgramStrategies, templates, strengthModel: model, caps: settings, today }),
    [strengthProgramStrategies, templates, model, settings, today],
  );
  const over = Boolean(view.overSince);
  const running = Boolean(strategy) && !over;
  const base = conceptBase(strategy?.id);
  const ready = !loading && !bootError;

  const aim = resolveStrengthSettings(model).strengthAim;
  const initial = useMemo(() => initialConcept({ strategy, over, aim, templates, model }), [strategy, over, aim, templates, model]);

  // Het concept begint pas als de gegevens er zijn (daarvoor een laadstand, nooit een leeg scherm): een bewaard concept
  // van dit blok, anders de stand van het blok van nu. Pas een keuze maakt er een eigen concept van.
  const [edited, setEdited] = useState<WizardConcept | undefined>(undefined);
  const [reset, setReset] = useState(0);
  const stored = useMemo(() => {
    void reset; // na Weggooien opnieuw lezen
    return ready ? loadConcept(base) : undefined;
  }, [ready, base, reset]);
  const concept: WizardConcept | undefined = ready ? edited ?? stored ?? initial : undefined;

  const ctx = useMemo(
    () => ({
      ...wizardContext({ model, runs: runDaysOfWeek({ planned: plannedSessions, templates, today }), program, today }),
      own: ownTargets(model?.budgetChanges, today),
    }),
    [model, plannedSessions, templates, program, today],
  );
  const names = useMemo(() => new Map(templates.map((t) => [t.id, t.name])), [templates]);

  // Alleen wat afwijkt van het blok van nu wordt bewaard; een concept dat niets verandert hoeft niet te blijven.
  const differs = concept ? !sameDraft(concept.draft, initial.draft) || concept.blockChoice !== undefined : false;
  useEffect(() => {
    if (!edited) return;
    if (differs) saveConcept(edited, base);
    else clearConcept();
  }, [edited, differs, base]);

  const set = useCallback((next: KrachtblokDraft, blockChoice?: 'adjust' | 'new') => {
    setEdited((prev) => {
      const c = prev ?? stored ?? initial;
      const rows = layoutRows({ draft: next, ctx, current: strategy, over, names });
      const l = settleLayout(next, rows.filter((r) => !r.disabled).map((r) => r.value));
      let draft: KrachtblokDraft = { ...next, layout: l.layout };
      const s = settleLevels(draft, ctx);
      draft = { ...draft, levels: s.levels };
      const notes = [...(l.note ? [l.note] : []), ...s.notes];
      const choice = blockChoice ?? c.blockChoice;
      return { draft, notes, ...(choice ? { blockChoice: choice } : {}) };
    });
  }, [ctx, strategy, over, names, stored, initial]);

  const setBlockChoice = useCallback((choice: 'adjust' | 'new') => setEdited((prev) => ({ ...(prev ?? stored ?? initial), blockChoice: choice })), [stored, initial]);

  const discard = useCallback(() => {
    clearConcept();
    setEdited(undefined);
    setReset((n) => n + 1);
  }, []);

  const [newId] = useState(() => makeId('strength'));
  const asNew = !running || concept?.blockChoice === 'new';
  const draft = concept?.draft;
  const preview = useMemo(() => (draft ? draftPreview(draft, ctx) : undefined), [draft, ctx]);

  // Het blok zoals Akkoord het opslaat: de gemaakte trainingen, het blok met de opgeloste opzet en de instellingen.
  const proposal = useMemo(() => {
    if (!draft || !preview) return undefined;
    const id = asNew ? newId : (strategy?.id ?? newId);
    const made = draftTemplates({ draft, week: preview.week, blockId: id, existingIds: templates.map((t) => t.id) });
    const layout = resolveLayout(draft, ctx);
    const block = draftStrategy({
      draft, current: strategy, over: asNew, templateIds: made.map((t) => t.id), today, id: newId, now: new Date().toISOString(),
      ...(layout ? { layout } : {}),
    });
    return { templates: made, strategy: block, strengthModel: draftStrengthModel(model, draft, block.id, today) };
  }, [draft, preview, asNew, newId, strategy, templates, ctx, today, model]);

  // Verandert er iets ten opzichte van het blok van nu? Zonder blok of met een voorbij blok is het altijd een nieuw blok.
  const changed = Boolean(concept) && (!running || concept?.blockChoice === 'new' || differs);

  // Wat het voor je planning betekent: het voorstel is hetzelfde besluit dat Akkoord uitvoert (activateStrengthProgram).
  const effect = useMemo(() => {
    if (!proposal || !changed) return undefined;
    const allTemplates = [...templates, ...proposal.templates];
    const plan = computeStrengthPlacementPlan(proposal.strategy, plannedSessions, allTemplates, goalEngineConfig.availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference);
    const before = running && strategy ? (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))) : [];
    const picked = proposal.strategy.sessionTemplateIds.slice(0, proposal.strategy.sessionsPerWeek);
    return blockEffect({
      changes: plan.changes, sessions: plannedSessions, templates: allTemplates, pickedIds: picked,
      addedIds: picked.filter((x) => !before.includes(x)), removedIds: before.filter((x) => !picked.includes(x)), asOf: today,
    });
  }, [proposal, changed, templates, plannedSessions, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program, running, strategy]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  async function accept(): Promise<AcceptOutcome> {
    if (!proposal || !changed || busy) return { saved: false, note: ACCEPT_FAILED };
    setBusy(true);
    try {
      const result = await acceptKrachtblok(
        { templates: proposal.templates, strategy: proposal.strategy, strengthModel: proposal.strengthModel, previousModel: model },
        krachtblokStorageDeps({ updateSettings, activate: activateStrengthProgram }),
      );
      if (!result.saved) return { saved: false, note: result.note };
      clearConcept();
      return { saved: true, newBlock: asNew, weeksChanged: effect?.weeksChanged ?? 0, blockId: proposal.strategy.id };
    } catch {
      return { saved: false, note: ACCEPT_FAILED };
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return {
    ready, bootError, loading, concept, draft, set, setBlockChoice, discard, ctx, names, view, strategy, over, running, asNew, changed, preview, proposal, effect,
    busy, accept, today, refresh: app.refresh,
  };
}

export type Wizard = ReturnType<typeof useWizard>;
