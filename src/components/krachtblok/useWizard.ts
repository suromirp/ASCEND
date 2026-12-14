// ASCEND: de stand van de Krachtblok-pagina. Haalt uit de app wat de motor nodig heeft, houdt het concept bij (geheugen
// en sessionStorage, niets in de database tot Akkoord) en doet Akkoord (acceptKrachtblok, alles of niets, met een
// tijdsgrens). Het rekenen zelf staat in engine/krachtblokWizard.ts en engine/krachtblokDraft.ts; dit koppelt alleen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { StrengthProgramStrategiesRepo } from '../../storage/database';
import { strengthBlockView } from '../../engine/strengthBlock';
import { blockEffect } from '../../engine/strengthBlockChange';
import { ownTargets } from '../../engine/focusPlan';
import { computeStrengthPlacementPlan } from '../../engine/strengthScheduling';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import {
  draftPreview, draftStrategy, draftStrengthModel, draftTemplates, resolveLayout, type KrachtblokDraft,
} from '../../engine/krachtblokDraft';
import {
  acceptOn, conceptDiffers, conceptStore, initialConcept, layoutRows, runDaysOfWeek, busyDaysOfWeek, settleLayout, settleLevels, startNotes, wizardContext, type HeldConcept, type WizardConcept,
} from '../../engine/krachtblokWizard';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, acceptKrachtblok, krachtblokStorageDeps } from '../../storage/krachtblokAccept';
import { clearConcept, conceptBase, loadConcept, saveConcept } from '../../utils/krachtblokConcept';
import { makeId } from '../../utils/id';
import { todayISO } from '../../utils/dates';
import { currentTrainingSets, weekValue } from '../../engine/muscleBudget';
import { setsOf } from '../../engine/prescribedSets';
import { muscleVolumeByWeek } from '../../engine/muscleVolume';
import { rampEntryFor, rampPreview } from '../../engine/strengthRamp';
import { levelsByPart } from '../../engine/strengthLevel';
import { strengthAttendance } from '../../engine/krachtblokWizard';
import { effectiveTimeBudget } from '../../engine/timeBudget';
import { planningAvailability } from '../../engine/timeBudget';

// `silent`: een tweede tik terwijl het eerste Akkoord nog loopt; het scherm zegt er niets over (de knop staat al op Bezig).
// `merged`: het voorstel werkte het blok van daarnet bij in plaats van een nieuw blok te maken (I-350).
export type AcceptOutcome = { saved: true; newBlock: boolean; weeksChanged: number; blockId: string; merged: boolean } | { saved: false; note: string; silent?: boolean };

export function useWizard() {
  const app = useAppData();
  const { settings, templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, activateStrengthProgram, updateSettings, loading, bootError } = app;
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

  const ctx = useMemo(
    () => ({
      ...wizardContext({
        model,
        runs: runDaysOfWeek({ planned: plannedSessions, templates, today }),
        busyDays: busyDaysOfWeek({
          planned: plannedSessions, templates, today,
          dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
          sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        }),
        program,
        today,
      }),
      own: ownTargets(model?.budgetChanges, today),
      // I-430 stap 3: je niveau bij de start van het blok; Akkoord legt het vast bij het blok.
      blockLevel: levelsByPart(model, sessionLogs, today),
    }),
    [model, plannedSessions, templates, program, today, goalEngineConfig, settings.restDay, sessionLogs],
  );
  const names = useMemo(() => new Map(templates.map((t) => [t.id, t.name])), [templates]);

  const aim = resolveStrengthSettings(model).strengthAim;
  const initial = useMemo(() => initialConcept({ strategy, over, aim, templates, model, ctx }), [strategy, over, aim, templates, model, ctx]);

  // Het concept begint pas als de gegevens er zijn (daarvoor een laadstand, nooit een leeg scherm): een bewaard concept
  // van dit blok, anders de stand van het blok van nu. Pas een keuze maakt er een eigen concept van. Het concept in het
  // geheugen onthoudt bij welk blok het hoort; na Akkoord is dat een ander blok en telt het niet meer.
  const [held, setHeld] = useState<HeldConcept | undefined>(undefined);
  const edited = held && held.base === base ? held.concept : undefined;
  const [reset, setReset] = useState(0);
  const stored = useMemo(() => {
    void reset; // na Weggooien opnieuw lezen
    return ready ? loadConcept(base) : undefined;
  }, [ready, base, reset]);
  const concept: WizardConcept | undefined = ready ? edited ?? stored ?? initial : undefined;

  // Alleen wat afwijkt van het blok van nu wordt bewaard; een concept dat niets verandert hoeft niet te blijven.
  // Automatisch is gelijk aan de opzet die het oplost (sameDraft met ctx).
  const differs = concept ? conceptDiffers({ concept, initial, ctx }) : false;
  useEffect(() => {
    const action = conceptStore(held, base, differs);
    if (action === 'save' && held) saveConcept(held.concept, base);
    else if (action === 'clear') clearConcept();
  }, [held, differs, base]);

  const set = useCallback((next: KrachtblokDraft, blockChoice?: 'adjust' | 'new') => {
    setHeld((prev) => {
      const c = (prev && prev.base === base ? prev.concept : undefined) ?? stored ?? initial;
      const rows = layoutRows({ draft: next, ctx, current: strategy, over, names });
      const l = settleLayout(next, rows.filter((r) => !r.disabled).map((r) => r.value));
      let draft: KrachtblokDraft = { ...next, layout: l.layout };
      const s = settleLevels(draft, ctx);
      draft = { ...draft, levels: s.levels };
      // De startregel ("Je traint nu 6 keer") blijft zolang aantal en opzet niet echt gekozen zijn.
      const notes = [...new Set([...startNotes(initial, draft), ...(l.note ? [l.note] : []), ...s.notes])];
      const choice = blockChoice ?? c.blockChoice;
      return { base, concept: { draft, notes, ...(choice ? { blockChoice: choice } : {}) } };
    });
  }, [ctx, strategy, over, names, stored, initial, base]);

  const setBlockChoice = useCallback(
    (choice: 'adjust' | 'new') => setHeld((prev) => ({ base, concept: { ...((prev && prev.base === base ? prev.concept : undefined) ?? stored ?? initial), blockChoice: choice } })),
    [stored, initial, base],
  );

  const discard = useCallback(() => {
    clearConcept();
    setHeld(undefined);
    setReset((n) => n + 1);
  }, []);

  // Het id van een nieuw blok. Na elk Akkoord een nieuw: anders overschrijft een tweede Nieuw blok het blok van net.
  const [newId, setNewId] = useState(() => makeId('strength'));
  const asNew = !running || concept?.blockChoice === 'new';
  const draft = concept?.draft;
  const preview = useMemo(() => (draft ? draftPreview(draft, ctx) : undefined), [draft, ctx]);

  // De opbouw (I-385): het blok begint bij je echte volume. Deel van het Akkoord; met de instelling uit of als je al op
  // het volle volume zit is er geen. `rampChoice` is de keuze in het overzicht (advies: opbouwen).
  const settingsNow = resolveStrengthSettings(model);
  const [rampChoice, setRampChoice] = useState<'opbouw' | 'vol'>('opbouw');
  const weeks = useMemo(() => muscleVolumeByWeek(sessionLogs), [sessionLogs]);
  const attendance = useMemo(() => strengthAttendance(sessionLogs, today), [sessionLogs, today]);
  const ramp = useMemo(() => {
    if (!draft || !preview || !settingsNow.rampOn) return undefined;
    const byId = new Map(templates.map((t) => [t.id, t]));
    const slots = draft.layout === 'keep' && strategy
      ? strategy.sessionTemplateIds.slice(0, Math.round(strategy.sessionsPerWeek)).map((id) => byId.get(id)?.exercises ?? [])
      : preview.week.days.map((d) => d.slots);
    // I-430: ook per training begrensd, vanaf de mediaan van je werksets per training.
    const trainingStart = currentTrainingSets(sessionLogs, today);
    const entry = rampEntryFor({ weeks, today, full: weekValue(slots), at: new Date().toISOString(), ...(trainingStart !== undefined ? { trainingStart } : {}) });
    return entry ? { entry, ...rampPreview(entry, settingsNow.rampStep, slots.map(setsOf)), step: settingsNow.rampStep } : undefined;
  }, [draft, preview, settingsNow.rampOn, settingsNow.rampStep, templates, strategy, weeks, today, sessionLogs]);

  // Het blok zoals Akkoord het opslaat: de gemaakte trainingen, het blok met de opgeloste opzet en de instellingen.
  const proposal = useMemo(() => {
    if (!draft || !preview) return undefined;
    const id = asNew ? newId : (strategy?.id ?? newId);
    const made = draftTemplates({ draft, week: preview.week, blockId: id, existingIds: templates.map((t) => t.id) });
    const layout = resolveLayout(draft, ctx);
    const block = draftStrategy({
      draft, current: strategy, over: asNew, templateIds: made.map((t) => t.id), today, id: newId, now: new Date().toISOString(),
      ...(layout ? { layout } : {}),
      weekdays: preview.week.days.map((d) => d.weekday),
    });
    return { templates: made, strategy: block, strengthModel: draftStrengthModel(model, draft, block.id, today, ramp && rampChoice === 'opbouw' ? ramp.entry : null, ctx.blockLevel, new Date().toISOString()) };
  }, [draft, preview, asNew, newId, strategy, templates, ctx, today, model, ramp, rampChoice]);

  // Verandert er iets ten opzichte van het blok van nu? Zonder blok of met een voorbij blok is het altijd een nieuw blok.
  // Lukte terugzetten na een mislukt Akkoord niet helemaal, dan blijft Akkoord uit tot de pagina opnieuw open gaat.
  const [halfFailed, setHalfFailed] = useState(false);
  const changed = acceptOn({ concept, initial, ctx, running });
  const canAccept = changed && !halfFailed;

  // Wat het voor je planning betekent: het voorstel is hetzelfde besluit dat Akkoord uitvoert (activateStrengthProgram).
  const effect = useMemo(() => {
    if (!proposal || !changed) return undefined;
    const allTemplates = [...templates, ...proposal.templates];
    const plan = computeStrengthPlacementPlan(proposal.strategy, plannedSessions, allTemplates, planningAvailability(goalEngineConfig.availability, settings.restDay), today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference);
    const before = running && strategy ? (strategy.sessionTemplateIds ?? []).slice(0, Math.max(0, Math.round(strategy.sessionsPerWeek))) : [];
    const picked = proposal.strategy.sessionTemplateIds.slice(0, proposal.strategy.sessionsPerWeek);
    return blockEffect({
      changes: plan.changes, sessions: plannedSessions, templates: allTemplates, pickedIds: picked,
      addedIds: picked.filter((x) => !before.includes(x)), removedIds: before.filter((x) => !picked.includes(x)), asOf: today,
    });
  }, [proposal, changed, templates, plannedSessions, goalEngineConfig.availability, settings.restDay, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program, running, strategy]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const accepting = useRef(false);
  useEffect(() => () => { alive.current = false; }, []);

  async function accept(): Promise<AcceptOutcome> {
    // Een ref, niet alleen `busy`: twee tikken voor de volgende render zagen beide nog "niet bezig" (I-350).
    if (busy || accepting.current) return { saved: false, note: '', silent: true };
    if (!proposal || !canAccept) return { saved: false, note: ACCEPT_FAILED };
    accepting.current = true;
    setBusy(true);
    try {
      const result = await acceptKrachtblok(
        { templates: proposal.templates, strategy: proposal.strategy, strengthModel: proposal.strengthModel, previousModel: model },
        krachtblokStorageDeps({ updateSettings, activate: activateStrengthProgram }),
      );
      if (!result.saved) {
        if (result.note === ACCEPT_FAILED_HALF && alive.current) setHalfFailed(true);
        return { saved: false, note: result.note };
      }
      // Alles wat aan het oude blok hing gaat weg: sessionStorage, het geheugen, de gelezen kopie (`stored`) en het id.
      // De pagina blijft gemonteerd; anders bewaart het effect hierboven het concept opnieuw ("Je was bezig" in het
      // blad), toont de terugknop naar stap 5 het oude concept, of overschrijft een tweede Nieuw blok dit blok.
      clearConcept();
      if (alive.current) {
        setHeld(undefined);
        setReset((n) => n + 1);
        setNewId(makeId('strength'));
      }
      const stored = activeStrengthStrategy(await StrengthProgramStrategiesRepo.getAll().catch(() => []));
      const merged = Boolean(stored) && stored!.id !== proposal.strategy.id;
      return { saved: true, newBlock: asNew && !merged, weeksChanged: effect?.weeksChanged ?? 0, blockId: stored?.id ?? proposal.strategy.id, merged };
    } catch {
      return { saved: false, note: ACCEPT_FAILED };
    } finally {
      accepting.current = false;
      if (alive.current) setBusy(false);
    }
  }

  return {
    ready, bootError, loading, concept, draft, set, setBlockChoice, discard, ctx, names, view, strategy, over, running, asNew, changed, preview, proposal, effect, canAccept,
    busy, accept, today, refresh: app.refresh, ramp, rampChoice, setRampChoice, attendance,
  };
}

export type Wizard = ReturnType<typeof useWizard>;
