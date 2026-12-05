// ASCEND: het blad Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md, bouwopdracht
// docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md). Eén plek voor wat je voor kracht instelt: trainingen, doel, focus,
// slim of vast. Het opent vanuit Forge, Instellingen en de rij Kracht op Ascend en zegt overal dezelfde feitregel
// (engine/strengthBlock.ts). Slim of vast en Doel gelden meteen, ze zijn instellingen. Trainingen en focus zijn groot:
// Akkoord staat er alleen als er iets verandert, met eerst het gevolg in gewone woorden (engine/strengthBlockChange.ts),
// nooit stil. Dit blad rekent niets zelf.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { CHOICES } from '../../data/settingsChoices';
import { AIM_FOCUS_VAST_LINE, BLOCK_WEEKS, daysChange, initialPicks, type StrengthBlockView } from '../../engine/strengthBlock';
import { blockEffect, changeLines, dayNL } from '../../engine/strengthBlockChange';
import { FOCUS_GROUPS, FOCUS_LABEL, FOCUS_ORDER, focusWeekNotes, focusWeeks } from '../../engine/focusAdvice';
import type { FocusGroupId } from '../../engine/forgeReasons';
import { ISSUE_NOT_ALL_PLACED } from '../../engine/proposalIssues';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange } from '../../engine/strengthScheduling';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import type { ForgeMode, ForgePlanEntry, StrengthAim } from '../../engine/strengthSettings';
import { isGymStrengthTemplate } from '../../engine/templateRoles';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../engine/strengthTraining';
import { addDays, formatDateNL, mondayOfWeek, todayISO } from '../../utils/dates';
import { clearConcept, conceptBase, hasConcept } from '../../utils/krachtblokConcept';
import { FIRST_STEP, stepPath } from '../../engine/krachtblokWizard';
import { makeId } from '../../utils/id';
import { withTimeout } from '../../utils/withTimeout';
import { Eyebrow, Segmented } from '../ui';
import { Icon } from '../icons';
import { SheetRow, SheetRows } from '../SheetRows';
import { TextButton } from '../TextButton';
import { AskButtons } from '../krachtblok/AskButtons';
import { ForgeSheet } from './parts';
import { MuscleWeekSheet } from './MuscleWeekSheet';
import { SAVE_TIMEOUT_MS, saveBlock, saveFailed } from './krachtblokSave';
import { useStrengthBlock } from './useStrengthBlock';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };
const MAX_LINES = 6;

const modeOptions = CHOICES.forgeModus.options.map((o) => ({ value: o.value as ForgeMode, label: o.short ?? o.label }));
const aimLabel = (aim: StrengthAim) => CHOICES.krachtDoel.options.find((o) => o.value === aim)?.short ?? '';
const NO_FOCUS = 'geen';
type Picked = FocusGroupId | typeof NO_FOCUS;
type Step = 'main' | 'trainings' | 'aim' | 'focus' | 'focus-ask' | 'applied';
type Saved = { id: string; kind: 'new' | 'changed'; endDate?: string };

function Lines({ lines, max }: { lines: string[]; max: number }) {
  if (lines.length === 0) return null;
  const shown = lines.slice(0, max);
  return (
    <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
      {shown.map((l, i) => <p key={i}>{l}</p>)}
      {lines.length > shown.length && <p>{`En ${lines.length - shown.length} meer.`}</p>}
    </div>
  );
}

export function KrachtblokSheet({ onClose }: { onClose: () => void }) {
  const view = useStrengthBlock();
  const { settings, updateSettings } = useAppData();
  const [step, setStep] = useState<Step>('main');
  const [weekOpen, setWeekOpen] = useState(false);
  const [picked, setPicked] = useState<Picked>(NO_FOCUS);
  const [saved, setSaved] = useState<Saved | undefined>(undefined);
  const navigate = useNavigate();
  // Je was bezig met een nieuw blok: het concept van de pagina Krachtblok staat nog (utils/krachtblokConcept.ts).
  const [, setTick] = useState(0);
  const busyBlock = hasConcept(conceptBase(view.strategyId));
  const wizard = () => navigate(stepPath(FIRST_STEP));
  const on = strengthTrainingOn(settings);
  const saveModel = (patch: Record<string, unknown>) => void updateSettings({ strengthModel: { ...settings.strengthModel, ...patch } });
  const back = () => setStep('main');
  const slim = view.mode === 'slim';
  const newBlock = !view.hasBlock || Boolean(view.overSince);
  const used = view.perWeek > 0 ? view.trainings.slice(0, view.perWeek) : view.trainings;
  const focusRow = view.hasBlock && !view.overSince && (slim || Boolean(view.focus));

  return (
    <>
      <ForgeSheet title="Krachtblok" onClose={onClose}>
        {(close) => (
          <div className="flex flex-col gap-4">
            {step === 'main' && (
              <>
                <p className="font-display text-xl leading-snug" style={view.overSince ? WARN : INK}>
                  {on ? (view.factLine ?? NO_BLOCK_LINE) : 'Kracht staat uit in je planning'}
                </p>
                {on && (
                  <SheetRows>
                    <SheetRow
                      title={view.hasBlock ? 'Krachtblok aanpassen' : 'Krachtblok maken'}
                      sub="Doel, trainingen, tijd en nadruk"
                      onClick={wizard}
                    />
                    <SheetRow
                      title={newBlock ? 'Nieuw blok' : 'Trainingen'}
                      sub={newBlock ? `Kies je trainingen, ${BLOCK_WEEKS} weken` : used.map((t) => t.name).join(', ') || 'Geen trainingen'}
                      onClick={() => setStep('trainings')}
                    />
                  </SheetRows>
                )}
                {on && busyBlock && (
                  <div className="flex flex-col gap-1">
                    <p className="text-sm leading-snug" style={INK}>Je was bezig met een nieuw blok.</p>
                    <div className="flex items-center gap-3">
                      <TextButton tone="ink" onClick={wizard}>Verder gaan</TextButton>
                      <TextButton tone="dim" onClick={() => { clearConcept(); setTick((n) => n + 1); }}>Weggooien</TextButton>
                    </div>
                  </div>
                )}
                {on && <p className="text-sm leading-snug" style={DIM}>Nadruk op een spiergroep kies je bij Krachtblok aanpassen, samen met je trainingen en je tijd.</p>}
                <div className="flex flex-col gap-2">
                  <Eyebrow>Als je training te lang is</Eyebrow>
                  <Segmented<ForgeMode> tall label="Slim of vast" value={view.mode} options={modeOptions} onChange={(v) => saveModel({ forgeMode: v })} />
                  <p className="text-sm leading-snug" style={DIM}>{view.modeLine}</p>
                </div>
                {/* Het doel geldt bij Slim en Vast (Krachtblok-wizard 5.1). */}
                <SheetRows>
                  <SheetRow title="Doel" sub={aimLabel(view.aim)} onClick={() => setStep('aim')} />
                  {focusRow && (
                    <SheetRow
                      title="Focus"
                      sub={view.focus ? `${view.focus.label.charAt(0).toUpperCase()}${view.focus.label.slice(1)}, week ${view.focus.week} van ${view.focus.weeks}` : 'Geen'}
                      onClick={() => setStep('focus')}
                    />
                  )}
                </SheetRows>
                {!slim && focusRow && <p className="text-sm leading-snug" style={DIM}>{AIM_FOCUS_VAST_LINE}</p>}
                <div className="flex"><TextButton tone="ink" onClick={() => setWeekOpen(true)}>Week per spier</TextButton></div>
              </>
            )}

            {step === 'trainings' && <TrainingsStep view={view} onBack={back} onSaved={(s) => { setSaved(s); setStep('applied'); }} />}

            {step === 'aim' && (
              <>
                <Eyebrow>Doel</Eyebrow>
                <p className="text-sm leading-snug" style={DIM}>Bepaalt hoeveel sets elke spier per week krijgt.</p>
                <SheetRows label="Doel">
                  {CHOICES.krachtDoel.options.map((o) => (
                    <SheetRow
                      key={o.value}
                      title={o.short ?? o.label}
                      sub={`${o.value === view.aim ? 'Nu. ' : ''}${o.note}`}
                      onClick={() => { saveModel({ strengthAim: o.value as StrengthAim }); back(); }}
                    />
                  ))}
                </SheetRows>
                <div className="flex"><TextButton tone="dim" onClick={back}>Terug</TextButton></div>
              </>
            )}

            {step === 'focus' && <FocusPicker view={view} onBack={back} onPicked={(g) => { setPicked(g); setStep('focus-ask'); }} />}

            {step === 'focus-ask' && <FocusAsk group={picked} view={view} onBack={back} onSaved={back} />}

            {step === 'applied' && saved && <Applied saved={saved} onDone={close} />}
          </div>
        )}
      </ForgeSheet>
      {weekOpen && <MuscleWeekSheet onClose={() => setWeekOpen(false)} />}
    </>
  );
}

// Trainingen: welke krachttrainingen in je blok zitten. Het aantal per week is het aantal vinkjes. Akkoord staat er
// alleen als er iets verandert, met het gevolg erboven; een nieuw blok staat er zichtbaar bij.
export function TrainingsStep({ view, onBack, onSaved }: { view: StrengthBlockView; onBack: () => void; onSaved: (s: Saved) => void }) {
  const { templates, plannedSessions, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, activateStrengthProgram } = useAppData();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const gym = useMemo(() => templates.filter(isGymStrengthTemplate), [templates]);
  const gymIds = useMemo(() => gym.map((t) => t.id), [gym]);
  const over = Boolean(view.overSince);
  const [ids, setIds] = useState<string[]>(() => initialPicks(strategy, gymIds));
  const [newId] = useState(() => makeId('strength'));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const today = todayISO();

  const toggle = (id: string) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const change = useMemo(
    () => daysChange({ current: strategy, over, pickedIds: ids, existingIds: gymIds, today, id: newId, now: new Date().toISOString() }),
    [strategy, over, ids, gymIds, today, newId],
  );
  const draft = change.block;
  // Dezelfde aanroep als `activateStrengthProgram` zelf: het voorstel hier is het besluit dat Akkoord uitvoert.
  const plan = useMemo(
    () => (change.changed && draft ? computeStrengthPlacementPlan(draft, plannedSessions, templates, goalEngineConfig.availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference) : undefined),
    [change.changed, draft, plannedSessions, templates, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program],
  );
  const effect = useMemo(
    () => (plan ? blockEffect({ changes: plan.changes, sessions: plannedSessions, templates, pickedIds: ids, addedIds: change.added, removedIds: change.removed, asOf: today }) : undefined),
    [plan, plannedSessions, templates, ids, change.added, change.removed, today],
  );

  async function accept() {
    if (!draft) return;
    setBusy(true);
    setNote(null);
    const outcome = await saveBlock(() => activateStrengthProgram(draft));
    if (outcome.saved) onSaved({ id: draft.id, kind: change.newBlock ? 'new' : 'changed', ...(draft.plannedEndDate ? { endDate: draft.plannedEndDate } : {}) });
    else setNote(outcome.note);
    setBusy(false);
  }

  return (
    <>
      <Eyebrow>{change.newBlock ? 'Nieuw blok' : 'Trainingen'}</Eyebrow>
      <p className="text-sm tabular-nums" style={INK}>{`${ids.length} keer per week`}</p>
      <div className="flex flex-col gap-2" role="group" aria-label="Trainingen in je krachtblok">
        {gym.length === 0 && <p className="text-sm" style={DIM}>Je hebt nog geen krachttrainingen om uit te kiezen.</p>}
        {gym.map((t) => {
          const checked = ids.includes(t.id);
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={checked}
              onClick={() => toggle(t.id)}
              className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm"
              style={{ borderColor: checked ? 'var(--color-ink)' : 'var(--color-card-border)', color: 'var(--color-ink)' }}
            >
              <span>{t.name}</span>
              <span aria-hidden="true">{checked ? <Icon name="vinkje" size={16} /> : null}</span>
            </button>
          );
        })}
      </div>
      {gym.length > 0 && <p className="text-sm leading-snug" style={DIM}>Op welke dag bepaalt je planning. Schuiven doe je in Week.</p>}
      {ids.length === 0 && gym.length > 0 && <p className="text-sm" style={DIM}>Kies minstens één training.</p>}
      {change.changed && draft && (
        <div className="flex flex-col gap-2">
          {change.newBlock && (
            <p className="text-sm leading-snug" style={INK}>{`Dit start een nieuw blok van ${BLOCK_WEEKS} weken, tot ${formatDateNL(draft.plannedEndDate ?? addDays(today, BLOCK_WEEKS * 7))}.`}</p>
          )}
          {effect?.headline && <p className="text-sm leading-snug" style={INK}>{effect.headline}</p>}
          {effect && (
            <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
              <p>{effect.where}</p>
              {effect.firstWeek.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          )}
          {effect?.warning && <p className="text-sm leading-snug" style={WARN}>{effect.warning}</p>}
        </div>
      )}
      {note && <p className="text-sm" role="status" style={WARN}>{note}</p>}
      {change.changed && draft
        ? <AskButtons onNo={onBack} onYes={() => void accept()} busy={busy} />
        : <div className="flex"><TextButton tone="dim" onClick={onBack}>Terug</TextButton></div>}
    </>
  );
}

// Focus: geen of één tegelijk, de zeven groepen van Forge slim.
function FocusPicker({ view, onBack, onPicked }: { view: StrengthBlockView; onBack: () => void; onPicked: (g: Picked) => void }) {
  const current: Picked = view.focus?.group ?? NO_FOCUS;
  const pick = (g: Picked) => (g === current && (g !== NO_FOCUS || !view.focus) ? onBack() : onPicked(g));
  return (
    <>
      <Eyebrow>Focus</Eyebrow>
      <SheetRows label="Focus">
        {[NO_FOCUS as Picked, ...FOCUS_ORDER].map((g) => (
          <SheetRow key={g} title={g === NO_FOCUS ? 'Geen focus' : FOCUS_LABEL[g]} sub={g === current ? 'Nu' : undefined} onClick={() => pick(g)} />
        ))}
      </SheetRows>
      <div className="flex"><TextButton tone="dim" onClick={onBack}>Terug</TextButton></div>
    </>
  );
}

// Het gevolg van een focus, en pas na Akkoord staat hij in je blok.
function FocusAsk({ group, view, onBack, onSaved }: { group: Picked; view: StrengthBlockView; onBack: () => void; onSaved: () => void }) {
  const { settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const today = todayISO();
  const weeks = focusWeeks(undefined);
  const lines = group === NO_FOCUS
    ? ['Zonder focus krijgt elke spier weer zijn gewone aantal sets.']
    : [`Focus ${FOCUS_LABEL[group].toLowerCase()}, ${weeks} weken, tot ${dayNL(addDays(today, weeks * 7))}.`, ...focusWeekNotes({ group })];

  async function accept() {
    const id = view.strategyId;
    if (!id) return;
    setBusy(true);
    setNote(null);
    const plan: Record<string, ForgePlanEntry> = { ...(settings.strengthModel?.forgePlan ?? {}) };
    const entry: ForgePlanEntry = { ...(plan[id] ?? {}) };
    if (group === NO_FOCUS) delete entry.focus;
    else entry.focus = { muscles: [...FOCUS_GROUPS[group]], from: today };
    plan[id] = entry;
    const outcome = await saveBlock(async () => {
      await updateSettings({ strengthModel: { ...settings.strengthModel, forgePlan: plan } });
      return true;
    });
    if (outcome.saved) onSaved();
    else setNote(outcome.note);
    setBusy(false);
  }

  return (
    <>
      <Eyebrow>{group === NO_FOCUS ? 'Geen focus' : `Focus ${FOCUS_LABEL[group].toLowerCase()}`}</Eyebrow>
      <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
        {lines.map((l, i) => <p key={i} style={i === 0 ? INK : undefined}>{l}</p>)}
      </div>
      {note && <p className="text-sm" role="status" style={WARN}>{note}</p>}
      <AskButtons onNo={onBack} onYes={() => void accept()} busy={busy} />
    </>
  );
}

// Na Akkoord op de trainingen. De planning van deze en volgende week bleef staan (bevestigde weken veranderen nooit
// stil); wie het eerder wil, vraagt het hier, met eerst het gevolg.
function Applied({ saved, onDone }: { saved: Saved; onDone: () => void }) {
  const { templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, applyStrengthPlacementToCommittedRange } = useAppData();
  const strategy = strengthProgramStrategies.find((s) => s.id === saved.id);
  const [phase, setPhase] = useState<'idle' | 'ask' | 'busy' | 'applied' | 'none'>('idle');
  const [note, setNote] = useState<string | null>(null);
  const forecastStart = addDays(mondayOfWeek(todayISO()), 14);
  const committed = useMemo(
    () => (strategy ? computeStrengthPlacementPlanForCommittedRange(strategy, plannedSessions, templates, goalEngineConfig.availability, sessionLogs, todayISO(), goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference) : undefined),
    [strategy, plannedSessions, templates, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, sessionLogs, goalOverviews, program],
  );

  async function apply() {
    if (!strategy) return;
    setPhase('busy');
    setNote(null);
    try {
      const done = await withTimeout(applyStrengthPlacementToCommittedRange(strategy), SAVE_TIMEOUT_MS);
      setPhase(done ? 'applied' : 'none');
    } catch (err) {
      setNote(saveFailed(err));
      setPhase('ask');
    }
  }

  const nothing = !committed || committed.changes.length === 0;
  const blocked = nothing && committed?.issue === ISSUE_NOT_ALL_PLACED;

  if (phase === 'ask' || phase === 'busy') {
    return (
      <>
        <Eyebrow>Deze en volgende week</Eyebrow>
        {committed && <Lines lines={changeLines(committed.changes, plannedSessions, templates)} max={MAX_LINES} />}
        <p className="text-sm leading-snug" style={DIM}>Wat je al deed blijft staan.</p>
        {note && <p className="text-sm" role="status" style={WARN}>{note}</p>}
        <AskButtons onNo={() => setPhase('idle')} onYes={() => void apply()} busy={phase === 'busy'} />
      </>
    );
  }

  return (
    <>
      <p className="font-display text-xl leading-snug" style={INK}>Opgeslagen.</p>
      <p className="text-sm leading-snug" style={DIM}>
        {phase === 'applied'
          ? 'Deze en volgende week zijn aangepast.'
          : phase === 'none'
            ? 'Deze en volgende week hoeven niet meer te veranderen.'
            : saved.kind === 'new'
              ? `Je nieuwe blok loopt tot ${formatDateNL(saved.endDate ?? addDays(todayISO(), BLOCK_WEEKS * 7))}.`
              : `Geldt vanaf ${dayNL(forecastStart)}.`}
      </p>
      {blocked && committed && <p className="text-sm leading-snug" style={WARN}>{committed.consequences}</p>}
      <div className="flex items-center justify-between gap-3">
        {phase === 'idle' && !nothing ? <TextButton tone="ink" onClick={() => setPhase('ask')}>Ook deze en volgende week</TextButton> : <span />}
        <TextButton tone="ink" onClick={onDone}>Begrepen</TextButton>
      </div>
    </>
  );
}
