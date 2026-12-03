// ASCEND: het blad Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md). Eén plek voor wat je voor kracht
// instelt: dagen, doel, focus, slim of vast. Het opent vanuit Forge, Instellingen en de rij Kracht op Ascend en zegt
// overal dezelfde feitregel (engine/strengthBlock.ts). Doel en Slim of vast gelden meteen, ze zijn instellingen.
// Dagen en focus zijn groot: eerst het gevolg, dan Liever niet of Akkoord, nooit stil. Dit blad rekent niets zelf.
import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { CHOICES } from '../../data/settingsChoices';
import { blockWithDays, type StrengthBlockView } from '../../engine/strengthBlock';
import { FOCUS_GROUPS, FOCUS_LABEL, FOCUS_ORDER, focusWeekNotes, focusWeeks } from '../../engine/focusAdvice';
import type { FocusGroupId } from '../../engine/forgeReasons';
import { ISSUE_NOT_ALL_PLACED } from '../../engine/proposalIssues';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange } from '../../engine/strengthScheduling';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import type { ForgeMode, ForgePlanEntry, StrengthAim } from '../../engine/strengthSettings';
import { isGymStrengthTemplate } from '../../engine/templateRoles';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../engine/strengthTraining';
import type { PlanChangeItem } from '../../models/planChange';
import { addDays, formatDateNL, mondayOfWeek, todayISO, weekdayShortNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { Eyebrow, PrimaryButton, Segmented, Stepper } from '../ui';
import { Icon } from '../icons';
import { SheetRow, SheetRows } from '../SheetRows';
import { TextButton } from '../TextButton';
import { ForgeSheet } from './parts';
import { MuscleWeekSheet } from './MuscleWeekSheet';
import { useStrengthBlock } from './useStrengthBlock';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const SAVE_TIMEOUT_MS = 15000;
const MAX_LINES = 3;
const MAX_PER_WEEK = 7;

const dayNL = (iso: string | undefined) => (iso ? `${weekdayShortNL(iso).toLowerCase()} ${formatDateNL(iso)}` : '');
const aimOptions = CHOICES.krachtDoel.options.map((o) => ({ value: o.value as StrengthAim, label: o.short ?? o.label }));
const modeOptions = CHOICES.forgeModus.options.map((o) => ({ value: o.value as ForgeMode, label: o.short ?? o.label }));
const NO_FOCUS = 'geen';
type Picked = FocusGroupId | typeof NO_FOCUS;
type Step = 'main' | 'days' | 'focus' | 'focus-ask' | 'applied';

// Liever niet links, Akkoord rechts (de enige gevulde knop van het blad).
function AskButtons({ onNo, onYes, disabled, busy }: { onNo: () => void; onYes: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <TextButton tone="dim" onClick={onNo}>Liever niet</TextButton>
      <PrimaryButton fullWidth={false} onClick={onYes} disabled={disabled || busy}>{busy ? 'Bezig…' : 'Akkoord'}</PrimaryButton>
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  const shown = lines.slice(0, MAX_LINES);
  return (
    <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
      {shown.map((l, i) => <p key={i}>{l}</p>)}
      {lines.length > shown.length && <p>{`En ${lines.length - shown.length} meer.`}</p>}
    </div>
  );
}

// Wat een voorstel verandert, in één regel per wijziging.
function changeLines(changes: PlanChangeItem[], nameOf: (id: string | undefined) => string): string[] {
  return changes.map((c) => {
    if (c.action === 'remove') return `Weg: ${dayNL(c.fromDate)}, ${c.reason}`;
    if (c.action === 'move') return `${dayNL(c.fromDate)} naar ${dayNL(c.toDate)}: ${c.reason}`;
    return `Erbij: ${dayNL(c.newSessionDraft?.scheduledDate)}, ${nameOf(c.newSessionDraft?.templateId)}`;
  });
}

const saveFailed = (err: unknown) => (err instanceof TimeoutError
  ? 'Dit duurt langer dan verwacht. Kijk zo of het gelukt is. Zo niet, probeer het nog eens.'
  : 'Dat lukte niet. Er is niets veranderd. Probeer het zo nog eens.');

export function KrachtblokSheet({ onClose }: { onClose: () => void }) {
  const view = useStrengthBlock();
  const { settings, updateSettings } = useAppData();
  const [step, setStep] = useState<Step>('main');
  const [weekOpen, setWeekOpen] = useState(false);
  const [picked, setPicked] = useState<Picked>(NO_FOCUS);
  const [savedId, setSavedId] = useState<string | undefined>(undefined);
  const on = strengthTrainingOn(settings);
  const saveModel = (patch: Record<string, unknown>) => void updateSettings({ strengthModel: { ...settings.strengthModel, ...patch } });
  const back = () => setStep('main');

  return (
    <>
      <ForgeSheet title="Krachtblok" onClose={onClose}>
        {(close) => (
          <div className="flex flex-col gap-4">
            {step === 'main' && (
              <>
                <p className="font-display text-xl leading-snug" style={view.overSince ? { color: 'var(--color-warning)' } : INK}>
                  {on ? (view.factLine ?? NO_BLOCK_LINE) : 'Kracht staat uit in je planning'}
                </p>
                {on && (
                  <SheetRows>
                    <SheetRow
                      title="Dagen"
                      sub={view.hasBlock && view.perWeek > 0 ? `${view.perWeek} keer per week: ${view.trainings.map((t) => t.name).join(', ') || 'geen trainingen'}` : 'Kies je dagen'}
                      onClick={() => setStep('days')}
                    />
                    {view.hasBlock && !view.overSince && (
                      <SheetRow
                        title="Focus"
                        sub={view.focus ? `${view.focus.label.charAt(0).toUpperCase()}${view.focus.label.slice(1)}, week ${view.focus.week} van ${view.focus.weeks}` : 'Geen'}
                        onClick={() => setStep('focus')}
                      />
                    )}
                  </SheetRows>
                )}
                <div className="flex flex-col gap-2">
                  <Eyebrow>Doel</Eyebrow>
                  <Segmented<StrengthAim> tall label="Waar train je kracht voor" value={view.aim} options={aimOptions} onChange={(v) => saveModel({ strengthAim: v })} />
                </div>
                <div className="flex flex-col gap-2">
                  <Eyebrow>Slim of vast</Eyebrow>
                  <Segmented<ForgeMode> tall label="Slim of vast" value={view.mode} options={modeOptions} onChange={(v) => saveModel({ forgeMode: v })} />
                  <p className="text-sm leading-snug" style={DIM}>{CHOICES.forgeModus.options.find((o) => o.value === view.mode)?.note}</p>
                </div>
                <div className="flex"><TextButton tone="ink" onClick={() => setWeekOpen(true)}>Week per spier</TextButton></div>
              </>
            )}

            {step === 'days' && <DaysStep view={view} onBack={back} onSaved={(id) => { setSavedId(id); setStep('applied'); }} />}

            {step === 'focus' && <FocusPicker view={view} onBack={back} onPicked={(g) => { setPicked(g); setStep('focus-ask'); }} />}

            {step === 'focus-ask' && <FocusAsk group={picked} view={view} onBack={back} onSaved={back} />}

            {step === 'applied' && <Applied strategyId={savedId} onDone={close} />}
          </div>
        )}
      </ForgeSheet>
      {weekOpen && <MuscleWeekSheet onClose={() => setWeekOpen(false)} />}
    </>
  );
}

// Dagen: hoe vaak en welke trainingen. Het gevolg staat er al bij het kiezen, Akkoord slaat het blok op.
function DaysStep({ view, onBack, onSaved }: { view: StrengthBlockView; onBack: () => void; onSaved: (id: string) => void }) {
  const { templates, plannedSessions, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, activateStrengthProgram } = useAppData();
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const gym = useMemo(() => templates.filter(isGymStrengthTemplate), [templates]);
  const [perWeek, setPerWeek] = useState(view.perWeek > 0 ? view.perWeek : 3);
  const [ids, setIds] = useState<string[]>(view.trainings.map((t) => t.id));
  const [newId] = useState(() => makeId('strength'));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const today = todayISO();
  const nameOf = (id: string | undefined) => templates.find((t) => t.id === id)?.name ?? '';

  // Altijd in de vaste volgorde van de trainingen, niet in de volgorde van tikken.
  const toggle = (id: string) => setIds((cur) => {
    const next = new Set(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
    return gym.filter((t) => next.has(t.id)).map((t) => t.id);
  });

  const draft = useMemo(
    () => blockWithDays({ current: strategy, over: Boolean(view.overSince), perWeek, templateIds: ids, today, id: newId, now: new Date().toISOString() }),
    [strategy, view.overSince, perWeek, ids, today, newId],
  );
  // Dezelfde aanroep als `activateStrengthProgram` zelf: het voorstel hier is het besluit dat Akkoord uitvoert.
  const plan = useMemo(
    () => (ids.length > 0 ? computeStrengthPlacementPlan(draft, plannedSessions, templates, goalEngineConfig.availability, today, goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference) : undefined),
    [draft, ids.length, plannedSessions, templates, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, today, goalOverviews, program],
  );
  const same = Boolean(strategy) && !view.overSince && perWeek === view.perWeek && ids.join() === view.trainings.map((t) => t.id).join();

  async function accept() {
    setBusy(true);
    setNote(null);
    try {
      await withTimeout(activateStrengthProgram(draft), SAVE_TIMEOUT_MS);
      onSaved(draft.id);
    } catch (err) {
      setNote(saveFailed(err));
    }
    setBusy(false);
  }

  return (
    <>
      <Eyebrow>Dagen</Eyebrow>
      <Stepper
        label="Keer per week"
        display={perWeek}
        onDec={() => setPerWeek((n) => Math.max(1, n - 1))}
        onInc={() => setPerWeek((n) => Math.min(MAX_PER_WEEK, n + 1))}
        decDisabled={perWeek <= 1}
        incDisabled={perWeek >= MAX_PER_WEEK}
        decLabel="Een keer minder"
        incLabel="Een keer meer"
      />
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
      {ids.length === 0 && gym.length > 0 && <p className="text-sm" style={DIM}>Kies minstens één training.</p>}
      {plan && (
        <div className="flex flex-col gap-2">
          <p className="text-sm leading-snug" style={INK}>{plan.consequences}</p>
          <Lines lines={changeLines(plan.changes, nameOf)} />
        </div>
      )}
      {note && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{note}</p>}
      <AskButtons onNo={onBack} onYes={() => void accept()} disabled={ids.length === 0 || same} busy={busy} />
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
    ? ['Zonder focus rekent Forge weer met het eigen getal per spier.']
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
    try {
      await withTimeout(updateSettings({ strengthModel: { ...settings.strengthModel, forgePlan: plan } }), SAVE_TIMEOUT_MS);
      onSaved();
    } catch (err) {
      setNote(saveFailed(err));
    }
    setBusy(false);
  }

  return (
    <>
      <Eyebrow>{group === NO_FOCUS ? 'Geen focus' : `Focus ${FOCUS_LABEL[group].toLowerCase()}`}</Eyebrow>
      <div className="flex flex-col gap-1 text-sm leading-snug" style={DIM}>
        {lines.map((l, i) => <p key={i} style={i === 0 ? INK : undefined}>{l}</p>)}
      </div>
      {note && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{note}</p>}
      <AskButtons onNo={onBack} onYes={() => void accept()} busy={busy} />
    </>
  );
}

// Na Akkoord op de dagen. De planning van deze en volgende week bleef staan (bevestigde weken veranderen nooit
// stil); wie het eerder wil, vraagt het hier, met eerst het gevolg.
function Applied({ strategyId, onDone }: { strategyId: string | undefined; onDone: () => void }) {
  const { templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, strengthProgramStrategies, applyStrengthPlacementToCommittedRange } = useAppData();
  const strategy = strengthProgramStrategies.find((s) => s.id === strategyId);
  const [phase, setPhase] = useState<'idle' | 'ask' | 'busy' | 'applied' | 'none'>('idle');
  const [note, setNote] = useState<string | null>(null);
  const forecastStart = addDays(mondayOfWeek(todayISO()), 14);
  const nameOf = (id: string | undefined) => templates.find((t) => t.id === id)?.name ?? '';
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
        <Eyebrow>Nu al toepassen</Eyebrow>
        {committed && <p className="text-sm leading-snug" style={INK}>{committed.consequences}</p>}
        {committed && <Lines lines={changeLines(committed.changes, nameOf)} />}
        {note && <p className="text-sm" role="status" style={{ color: 'var(--color-warning)' }}>{note}</p>}
        <AskButtons onNo={() => setPhase('idle')} onYes={() => void apply()} busy={phase === 'busy'} />
      </>
    );
  }

  return (
    <>
      <p className="font-display text-xl leading-snug" style={INK}>Je krachtblok staat.</p>
      <p className="text-sm leading-snug" style={DIM}>
        {phase === 'applied'
          ? 'Toegepast op deze week en de volgende.'
          : phase === 'none'
            ? 'Deze week en de volgende hoeven niet meer te veranderen.'
            : `Het begint vanaf ${formatDateNL(forecastStart)}. Deze en volgende week blijven zoals ze zijn.`}
      </p>
      {blocked && committed && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{committed.consequences}</p>}
      <div className="flex items-center justify-between gap-3">
        {phase === 'idle' && !nothing ? <TextButton tone="ink" onClick={() => setPhase('ask')}>Nu al toepassen</TextButton> : <span />}
        <TextButton tone="ink" onClick={onDone}>Begrepen</TextButton>
      </div>
    </>
  );
}
