// ASCEND — Strength Program Wizard (Strength Program Strategy Addendum
// v0.1, Phase 8). Starts a new strength block or edits the active one:
// ASCEND-owned fields only (source, frequency, split, which existing
// SessionTemplates belong to it, block length, muscle priorities/
// maintenance, notes) — never exercise-level detail, which stays entirely
// MacroFactor Workouts' job (§1/§4). Uses the same sheet/step
// pattern as the other setup sheets for a consistent setup-flow feel across the app.

import { SPLIT_PRESET_LABEL, strengthBlockLabel } from '../utils/splitLabel';
import { useMemo, useState } from 'react';
import { weekdayShortNL } from '../utils/dates';

const dayNL = (iso: string | undefined) => !iso ? '' : `${weekdayShortNL(iso).toLowerCase()} ${formatDateNL(iso)}`;
import { useAppData } from '../state/AppDataContext';
import type { StrengthProgramStrategy, StrengthProgramSource } from '../models/strengthProgram';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange } from '../engine/strengthScheduling';
import { MUSCLE_GROUP_OPTIONS } from '../data/bodyAreas';
import { addDays, formatDateNL, mondayOfWeek, todayISO } from '../utils/dates';
import { Card, PrimaryButton, SecondaryButton, Eyebrow, SheetGrip } from './ui';
import { Portal } from './Portal';
import { useSheetClose } from '../utils/useSheetClose';
import { Icon } from './icons';
import { ISSUE_NOT_ALL_PLACED } from '../engine/proposalIssues';
import { isGymStrengthTemplate } from '../engine/templateRoles';

const inputStyle = { background: 'var(--color-charcoal)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' };

const SOURCE_LABEL: Record<StrengthProgramSource, string> = {
  macrofactor_workouts: 'MacroFactor Workouts',
  manual: 'Handmatig bijgehouden',
  future_provider: 'Andere externe app',
};

// A menu of presets, never a closed type (StrengthProgramStrategy.splitType
// stays a plain string, deliberately — models/strengthProgram.ts) — "Anders"
// falls back to free text so a split outside this list is still just as
// storable as it was before this menu existed.
const SPLIT_PRESETS = Object.keys(SPLIT_PRESET_LABEL);
const CUSTOM_SPLIT = '__custom__';

type Step =
  | { kind: 'sessions'; draft: StrengthProgramStrategy }
  | { kind: 'focus'; draft: StrengthProgramStrategy }
  | { kind: 'preview'; draft: StrengthProgramStrategy }
  | { kind: 'applying' }
  | { kind: 'done'; draft: StrengthProgramStrategy }
  | { kind: 'error'; message: string };

export function StrengthProgramWizard({
  initialStrategy,
  mode,
  onClose,
  onActivated,
}: {
  initialStrategy: StrengthProgramStrategy;
  mode: 'create' | 'edit';
  onClose: () => void;
  onActivated?: () => void;
}) {
  const { templates, plannedSessions, goalEngineConfig, goalOverviews, program, activateStrengthProgram } = useAppData();
  const [step, setStep] = useState<Step>({ kind: 'sessions', draft: initialStrategy });
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, () => step.kind !== 'applying');

  const strengthTemplates = useMemo(() => templates.filter(isGymStrengthTemplate), [templates]);

  async function handleConfirm(draft: StrengthProgramStrategy) {
    setStep({ kind: 'applying' });
    await activateStrengthProgram(draft);
    onActivated?.();
    setStep({ kind: 'done', draft });
  }

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={step.kind === 'applying' ? undefined : requestClose}
      >
        <div
          ref={sheetRef}
          className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-6">
            <Eyebrow>{mode === 'create' ? 'Nieuw krachtblok' : 'Krachtblok aanpassen'}</Eyebrow>

            {step.kind === 'sessions' && (
              <SessionsStep
                draft={step.draft}
                strengthTemplates={strengthTemplates}
                onCancel={requestClose}
                onNext={(draft) => setStep({ kind: 'focus', draft })}
              />
            )}

            {step.kind === 'focus' && (
              <FocusStep
                draft={step.draft}
                onBack={() => setStep({ kind: 'sessions', draft: step.draft })}
                onNext={(draft) => setStep({ kind: 'preview', draft })}
              />
            )}

            {step.kind === 'preview' && (
              <PreviewStep
                draft={step.draft}
                plannedSessions={plannedSessions}
                templates={templates}
                availability={goalEngineConfig.availability}
                goalOverviews={goalOverviews}
                program={program}
                sameDayPairingPreference={goalEngineConfig.strategy.sameDayPairingPreference}
                onBack={() => setStep({ kind: 'focus', draft: step.draft })}
                onConfirm={() => void handleConfirm(step.draft)}
              />
            )}

            {step.kind === 'applying' && (
              <p className="mt-4 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Bezig met activeren…</p>
            )}

            {step.kind === 'done' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-success-text)' }}>Krachtblok geactiveerd.</p>
                <CommittedRangeOptIn strategy={step.draft} onClose={requestClose} />
              </div>
            )}

            {step.kind === 'error' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-danger-text)' }}>{step.message}</p>
                <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
              </div>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}

// Shown right after activation. By design, activateStrengthProgram above
// only ever reaches the forecast range (week +2 onward) — the committed
// range (this week + next week) is never silently touched, per the app's
// confirmation_horizon_respected invariant. That's still the recommended
// default (a krachtblok change appearing on you without warning, mid-week,
// is exactly what the invariant exists to prevent) — but a user who
// actively wants it sooner should get an explicit, reviewed way to ask for
// that, not just silently wait two weeks with no way to speed it up
// (production feedback: "ascend moet die optie bij de gebruiker leggen en
// wel zelf zijn voorkeur daarbij geven").
function CommittedRangeOptIn({ strategy, onClose }: { strategy: StrengthProgramStrategy; onClose: () => void }) {
  const { plannedSessions, templates, sessionLogs, goalEngineConfig, goalOverviews, program, applyStrengthPlacementToCommittedRange } = useAppData();
  const [phase, setPhase] = useState<'idle' | 'preview' | 'applying' | 'applied' | 'no_changes'>('idle');

  const forecastStart = addDays(mondayOfWeek(todayISO()), 14);
  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);

  // Same 8-arg call shape as AppDataContext.tsx#applyStrengthPlacementToCommittedRange
  // itself uses (program + sameDayPairingPreference included) — this preview
  // must reach the identical placement decision the real apply will, never a
  // narrower one that omits program-aware durations (weeklyProgression) or
  // the user's actual pairing preference.
  const committedProposal = useMemo(
    () => computeStrengthPlacementPlanForCommittedRange(strategy, plannedSessions, templates, goalEngineConfig.availability, sessionLogs, todayISO(), goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference),
    [strategy, plannedSessions, templates, goalEngineConfig.availability, goalEngineConfig.strategy.sameDayPairingPreference, sessionLogs, goalOverviews, program],
  );

  async function confirmApply() {
    setPhase('applying');
    const applied = await applyStrengthPlacementToCommittedRange(strategy);
    setPhase(applied ? 'applied' : 'no_changes');
  }

  if (phase === 'applying') {
    return <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Bezig met toepassen…</p>;
  }

  if (phase === 'applied' || phase === 'no_changes') {
    return (
      <>
        <p className="text-sm" style={{ color: phase === 'applied' ? 'var(--color-success)' : 'var(--color-ink-dim)' }}>
          {phase === 'applied' ? 'Toegepast op deze week en de volgende.' : 'Deze week en de volgende hoeven niet meer te veranderen.'}
        </p>
        <PrimaryButton onClick={onClose}>Sluiten</PrimaryButton>
      </>
    );
  }

  if (phase === 'preview') {
    const removed = committedProposal.changes.filter((c) => c.action === 'remove');
    const moved = committedProposal.changes.filter((c) => c.action === 'move');
    const added = committedProposal.changes.filter((c) => c.action === 'add');
    return (
      <>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{committedProposal.consequences}</p>
        <div className="flex flex-col gap-2">
          {removed.map((c) => (
            <div key={c.plannedSessionId} className="text-xs" style={{ color: 'var(--color-danger-text)' }}>− {dayNL(c.fromDate)}: {c.reason}</div>
          ))}
          {moved.map((c) => (
            <div key={c.plannedSessionId} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{dayNL(c.fromDate)} naar {dayNL(c.toDate)}: {c.reason}</div>
          ))}
          {added.map((c, i) => (
            <div key={i} className="text-xs" style={{ color: 'var(--color-success-text)' }}>
              + {dayNL(c.newSessionDraft?.scheduledDate)}: {templateById.get(c.newSessionDraft?.templateId ?? '')?.name ?? c.newSessionDraft?.templateId}
            </div>
          ))}
        </div>
        <div className="flex gap-3">
          <SecondaryButton onClick={() => setPhase('idle')}>Terug</SecondaryButton>
          <PrimaryButton onClick={() => void confirmApply()}>Akkoord</PrimaryButton>
        </div>
      </>
    );
  }

  const nothingToApply = committedProposal.changes.length === 0;
  const blocked = nothingToApply && committedProposal.issue === ISSUE_NOT_ALL_PLACED;

  return (
    <>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
        Dit begint automatisch vanaf {formatDateNL(forecastStart)}. Je planning voor deze en volgende week blijft
        zoals ze is. Dat is ook het advies, tenzij je er nu al mee wilt trainen.
      </p>
      {blocked && (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          {committedProposal.consequences}
        </p>
      )}
      <div className="flex gap-3">
        <SecondaryButton onClick={() => setPhase('preview')} disabled={nothingToApply}>
          Nu al toepassen
        </SecondaryButton>
        <PrimaryButton onClick={onClose}>Sluiten</PrimaryButton>
      </div>
    </>
  );
}

// Step 1 — "wat train je": source, frequency, split, which session types
// make up the block. Kept separate from Step 2's focus/notes fields so
// neither screen is a wall of unrelated inputs.
function SessionsStep({
  draft,
  strengthTemplates,
  onCancel,
  onNext,
}: {
  draft: StrengthProgramStrategy;
  strengthTemplates: { id: string; name: string }[];
  onCancel: () => void;
  onNext: (draft: StrengthProgramStrategy) => void;
}) {
  const [local, setLocal] = useState(draft);
  const [customSplit, setCustomSplit] = useState(!SPLIT_PRESETS.includes(draft.splitType));

  // Always recomputed in the canonical template order, regardless of the
  // order templates were toggled in — otherwise the checked set drifts to
  // "click order" (production bug: re-toggling Bovenlichaam A after Benen B left
  // it displayed last, "Bovenlichaam A, Benen A, Bovenlichaam B", even though the
  // checklist itself still showed the templates in their fixed order).
  function toggleTemplate(id: string) {
    setLocal((s) => {
      const wasChecked = s.sessionTemplateIds.includes(id);
      const nextIds = new Set(wasChecked ? s.sessionTemplateIds.filter((t) => t !== id) : [...s.sessionTemplateIds, id]);
      return { ...s, sessionTemplateIds: strengthTemplates.filter((t) => nextIds.has(t.id)).map((t) => t.id) };
    });
  }

  const canProceed = local.sessionTemplateIds.length > 0 && local.sessionsPerWeek > 0 && local.splitType.trim().length > 0;

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Bron</label>
        <select
          value={local.source}
          onChange={(e) => setLocal((s) => ({ ...s, source: e.target.value as StrengthProgramSource }))}
          className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
          style={inputStyle}
        >
          {(Object.keys(SOURCE_LABEL) as StrengthProgramSource[]).map((src) => (
            <option key={src} value={src} style={{ background: 'var(--color-charcoal)' }}>{SOURCE_LABEL[src]}</option>
          ))}
        </select>
      </div>

      <div className="flex gap-3">
        <div className="flex-1">
          <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Sessies per week</label>
          <input
            type="number"
            min={1}
            value={local.sessionsPerWeek || ''}
            onChange={(e) => setLocal((s) => ({ ...s, sessionsPerWeek: Number(e.target.value) || 0 }))}
            className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
            style={inputStyle}
          />
        </div>
        <div className="flex-1">
          <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Indeling</label>
          {customSplit ? (
            <input
              type="text"
              value={local.splitType}
              onChange={(e) => setLocal((s) => ({ ...s, splitType: e.target.value }))}
              placeholder="bijv. mijn indeling"
              className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
              style={inputStyle}
            />
          ) : (
            <select
              value={local.splitType}
              onChange={(e) => {
                if (e.target.value === CUSTOM_SPLIT) {
                  setCustomSplit(true);
                  setLocal((s) => ({ ...s, splitType: '' }));
                } else {
                  setLocal((s) => ({ ...s, splitType: e.target.value }));
                }
              }}
              className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
              style={inputStyle}
            >
              {SPLIT_PRESETS.map((preset) => (
                <option key={preset} value={preset} style={{ background: 'var(--color-charcoal)' }}>{SPLIT_PRESET_LABEL[preset]}</option>
              ))}
              <option value={CUSTOM_SPLIT} style={{ background: 'var(--color-charcoal)' }}>Andere split…</option>
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Eyebrow tone="var(--color-ink-dim)">Sessietypes in dit blok</Eyebrow>
        {strengthTemplates.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Geen krachtsessies gevonden om te kiezen.</p>
        )}
        {strengthTemplates.map((t) => {
          const checked = local.sessionTemplateIds.includes(t.id);
          return (
            <button
              key={t.id}
              onClick={() => toggleTemplate(t.id)}
              className="flex min-h-[44px] items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm"
              style={{ borderColor: checked ? 'var(--color-action)' : 'var(--color-card-border)', color: checked ? 'var(--color-action)' : 'var(--color-ink)' }}
            >
              <span>{t.name}</span>
              <span>{checked ? <Icon name="vinkje" size={16} /> : null}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex gap-3">
        <SecondaryButton onClick={onCancel}>Annuleren</SecondaryButton>
        <PrimaryButton onClick={() => onNext(local)} disabled={!canProceed}>Volgende</PrimaryButton>
      </div>
    </div>
  );
}

// Step 2 — "hoe lang en waarop focus": block length + priority/maintenance
// muscle groups (chips, not a comma-separated string to hand-type) + notes.
function FocusStep({
  draft,
  onBack,
  onNext,
}: {
  draft: StrengthProgramStrategy;
  onBack: () => void;
  onNext: (draft: StrengthProgramStrategy) => void;
}) {
  const [local, setLocal] = useState(draft);

  function toggleGroup(field: 'musclePriorities' | 'muscleMaintenance', value: string) {
    setLocal((s) => {
      const current = s[field] ?? [];
      const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
      return { ...s, [field]: next.length > 0 ? next : undefined };
    });
  }

  function next() {
    const now = new Date().toISOString();
    const plannedEndDate = local.plannedBlockWeeks ? addDays(local.startDate, local.plannedBlockWeeks * 7) : undefined;
    onNext({ ...local, plannedEndDate, updatedAt: now });
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Bloklengte (weken, mag leeg)</label>
        <input
          type="number"
          min={1}
          value={local.plannedBlockWeeks ?? ''}
          onChange={(e) => setLocal((s) => ({ ...s, plannedBlockWeeks: e.target.value === '' ? undefined : Number(e.target.value) }))}
          placeholder="±8"
          className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
          style={inputStyle}
        />
        <p className="mt-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          Zonder bloklengte blijft het blok open en krijg je aan het einde geen herinnering.
        </p>
      </div>

      <div>
        <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Prioriteit (mag leeg)</label>
        <ChipMultiSelect
          options={MUSCLE_GROUP_OPTIONS}
          selected={local.musclePriorities ?? []}
          onToggle={(v) => toggleGroup('musclePriorities', v)}
        />
      </div>
      <div>
        <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Onderhoud (mag leeg)</label>
        <ChipMultiSelect
          options={MUSCLE_GROUP_OPTIONS}
          selected={local.muscleMaintenance ?? []}
          onToggle={(v) => toggleGroup('muscleMaintenance', v)}
        />
      </div>
      <div>
        <label className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Notities (mag leeg)</label>
        <textarea
          value={local.notes ?? ''}
          onChange={(e) => setLocal((s) => ({ ...s, notes: e.target.value || undefined }))}
          rows={2}
          className="mt-1 w-full rounded-lg border bg-transparent px-2 py-1.5 text-sm"
          style={inputStyle}
        />
      </div>

      <div className="mt-2 flex gap-3">
        <SecondaryButton onClick={onBack}>Terug</SecondaryButton>
        <PrimaryButton onClick={next}>Volgende</PrimaryButton>
      </div>
    </div>
  );
}

// Chip picker over a fixed option list, plus a small free-text add so a
// value outside the list is still just as storable as before (the backing
// field stays a plain string[] — models/strengthProgram.ts).
function ChipMultiSelect({
  options,
  selected,
  onToggle,
}: {
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [customText, setCustomText] = useState('');
  const extraSelected = selected.filter((s) => !options.includes(s));

  function addCustom() {
    const value = customText.trim();
    if (!value) return;
    onToggle(value);
    setCustomText('');
  }

  return (
    <div className="mt-1 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {[...options, ...extraSelected].map((opt) => {
          const checked = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onToggle(opt)}
              className="min-h-[44px] rounded-full border px-3 py-1 text-xs"
              style={{ borderColor: checked ? 'var(--color-action)' : 'var(--color-card-border)', color: checked ? 'var(--color-action)' : 'var(--color-ink-dim)' }}
            >
              {opt}
            </button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
          placeholder="Andere spiergroep…"
          className="flex-1 rounded-lg border bg-transparent px-2 py-1.5 text-xs"
          style={inputStyle}
        />
        <button type="button" onClick={addCustom} className="min-h-[44px] rounded-lg border px-3 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          Toevoegen
        </button>
      </div>
    </div>
  );
}

function PreviewStep({
  draft,
  plannedSessions,
  templates,
  availability,
  goalOverviews,
  program,
  sameDayPairingPreference,
  onBack,
  onConfirm,
}: {
  draft: StrengthProgramStrategy;
  plannedSessions: Parameters<typeof computeStrengthPlacementPlan>[1];
  templates: Parameters<typeof computeStrengthPlacementPlan>[2];
  availability: Parameters<typeof computeStrengthPlacementPlan>[3];
  goalOverviews: Parameters<typeof computeStrengthPlacementPlan>[5];
  program: Parameters<typeof computeStrengthPlacementPlan>[6];
  sameDayPairingPreference: Parameters<typeof computeStrengthPlacementPlan>[7];
  onBack: () => void;
  onConfirm: () => void;
}) {
  // Same 8-arg call shape as AppDataContext.tsx#activateStrengthProgram
  // itself uses — this preview must reach the identical placement decision
  // the real activation will, never a narrower one that omits program-aware
  // durations (weeklyProgression) or the user's actual pairing preference.
  const proposal = useMemo(
    () => computeStrengthPlacementPlan(draft, plannedSessions, templates, availability, todayISO(), goalOverviews, program, sameDayPairingPreference),
    [draft, plannedSessions, templates, availability, goalOverviews, program, sameDayPairingPreference],
  );
  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const removed = proposal.changes.filter((c) => c.action === 'remove');
  const moved = proposal.changes.filter((c) => c.action === 'move');
  const added = proposal.changes.filter((c) => c.action === 'add');

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <Eyebrow tone="var(--color-ink-dim)">Blok</Eyebrow>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink)' }}>
          {strengthBlockLabel(draft.sessionsPerWeek, draft.splitType)}
        </p>
        <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {draft.sessionTemplateIds.map((id) => templateById.get(id)?.name ?? id).join(', ')}
        </p>
      </div>

      <div>
        <Eyebrow tone="var(--color-ink-dim)">Wat er in je planning verandert</Eyebrow>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{proposal.explanation}</p>
        <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{proposal.consequences}</p>
      </div>

      {(removed.length > 0 || moved.length > 0 || added.length > 0) && (
        <div className="flex flex-col gap-2">
          {removed.map((c) => (
            <div key={c.plannedSessionId} className="text-xs" style={{ color: 'var(--color-danger-text)' }}>
              − {dayNL(c.fromDate)}: {c.reason}
            </div>
          ))}
          {moved.map((c) => (
            <div key={c.plannedSessionId} className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              {dayNL(c.fromDate)} naar {dayNL(c.toDate)}: {c.reason}
            </div>
          ))}
          {added.map((c, i) => (
            <div key={i} className="text-xs" style={{ color: 'var(--color-success-text)' }}>
              + {dayNL(c.newSessionDraft?.scheduledDate)}: {templateById.get(c.newSessionDraft?.templateId ?? '')?.name ?? c.newSessionDraft?.templateId}
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 flex gap-3">
        <SecondaryButton onClick={onBack}>Terug</SecondaryButton>
        <PrimaryButton onClick={onConfirm}>Akkoord</PrimaryButton>
      </div>
    </div>
  );
}
