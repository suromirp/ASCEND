// ASCEND: het blad Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md, bouwopdracht
// docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md). Eén plek voor wat je voor kracht instelt. Het opent vanuit Forge,
// Instellingen en de rij Kracht op Ascend en zegt overal dezelfde feitregel (engine/strengthBlock.ts). Slim of vast geldt
// meteen, het is een instelling. Doel, trainingen en nadruk veranderen je blok: die rijen gaan naar de stap van de
// Krachtblok-pagina, met een voorstel en Akkoord (Warden fase 3), nooit stil vanuit dit blad. Dit blad rekent niets zelf.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { CHOICES } from '../../data/settingsChoices';
import { AIM_FOCUS_VAST_LINE, BLOCK_WEEKS } from '../../engine/strengthBlock';
import type { ForgeMode, StrengthAim } from '../../engine/strengthSettings';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../engine/strengthTraining';
import { clearConcept, conceptBase, hasConcept } from '../../utils/krachtblokConcept';
import { BUSY_LINE, FIRST_STEP, stepPath, type WizardStep } from '../../engine/krachtblokWizard';
import { Eyebrow, Segmented } from '../ui';
import { SheetRow, SheetRows } from '../SheetRows';
import { TextButton } from '../TextButton';
import { ForgeSheet } from './parts';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { writeStrengthPatch, type StrengthPatch } from '../../storage/strengthPatchWrite';
import { MuscleWeekSheet } from './MuscleWeekSheet';
import { useStrengthBlock } from './useStrengthBlock';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

const MODE_SAVE_MS = 8000;
const MODE_SAVE_FAILED = 'Opslaan lukte niet. Er is niets veranderd.';
const MODE_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';

const modeOptions = CHOICES.forgeModus.options.map((o) => ({ value: o.value as ForgeMode, label: o.short ?? o.label }));
// Dezelfde woorden als stap 1 van de Krachtblok-pagina (AimStep.tsx).
const aimLabel = (aim: StrengthAim) => CHOICES.krachtDoel.options.find((o) => o.value === aim)?.short ?? '';

export function KrachtblokSheet({ onClose }: { onClose: () => void }) {
  const view = useStrengthBlock();
  const { settings, updateSettings } = useAppData();
  const [weekOpen, setWeekOpen] = useState(false);
  const navigate = useNavigate();
  // Je was bezig: het concept van de pagina Krachtblok staat nog (utils/krachtblokConcept.ts).
  const [, setTick] = useState(0);
  const busyBlock = hasConcept(conceptBase(view.strategyId));
  const go = (step: WizardStep) => navigate(stepPath(step));
  const on = strengthTrainingOn(settings);
  // I-310: Slim of vast opslaan met een tijdsgrens en een zichtbare uitkomst. Na de grens kan het nog lukken: dan zegt
  // het blad dat het nog niet bevestigd is, niet dat er niets veranderde.
  const [saveNote, setSaveNote] = useState<string | undefined>(undefined);
  const saveModel = (patch: StrengthPatch) => {
    setSaveNote(undefined);
    withTimeout(writeStrengthPatch(patch).then(() => updateSettings({})), MODE_SAVE_MS).catch((err) => {
      setSaveNote(err instanceof TimeoutError ? MODE_SAVE_SLOW : MODE_SAVE_FAILED);
    });
  };
  const slim = view.mode === 'slim';
  const newBlock = !view.hasBlock || Boolean(view.overSince);
  const used = view.perWeek > 0 ? view.trainings.slice(0, view.perWeek) : view.trainings;
  const focusRow = view.hasBlock && !view.overSince && (slim || Boolean(view.focus));

  return (
    <>
      <ForgeSheet title="Krachtblok" onClose={onClose}>
        {() => (
          <div className="flex flex-col gap-4">
            <p className="font-display text-xl leading-snug" style={view.overSince ? WARN : INK}>
              {on ? (view.factLine ?? NO_BLOCK_LINE) : 'Kracht staat uit in je planning'}
            </p>
            {on && (
              <SheetRows>
                <SheetRow
                  title={view.hasBlock ? 'Krachtblok aanpassen' : 'Krachtblok maken'}
                  sub="Doel, trainingen, tijd en nadruk"
                  onClick={() => go(FIRST_STEP)}
                />
                <SheetRow
                  title={newBlock ? 'Nieuw blok' : 'Trainingen'}
                  sub={newBlock ? `Kies je trainingen, ${BLOCK_WEEKS} weken` : used.map((t) => t.name).join(', ') || 'Geen trainingen'}
                  onClick={() => go('trainingen')}
                />
              </SheetRows>
            )}
            {on && busyBlock && (
              <div className="flex flex-col gap-1">
                <p className="text-sm leading-snug" style={INK}>{BUSY_LINE}</p>
                <div className="flex items-center gap-3">
                  <TextButton tone="ink" onClick={() => go(FIRST_STEP)}>Verder gaan</TextButton>
                  <TextButton tone="dim" onClick={() => { clearConcept(); setTick((n) => n + 1); }}>Weggooien</TextButton>
                </div>
              </div>
            )}
            {on && <p className="text-sm leading-snug" style={DIM}>Nadruk op een spiergroep kies je bij Krachtblok aanpassen, samen met je trainingen en je tijd.</p>}
            <div className="flex flex-col gap-2">
              <Eyebrow>Als je training te lang is</Eyebrow>
              <Segmented<ForgeMode> tall label="Slim of vast" value={view.mode} options={modeOptions} onChange={(v) => saveModel({ forgeMode: v })} />
              <p className="text-sm leading-snug" style={DIM}>{view.modeLine}</p>
              {saveNote && <p className="text-sm leading-snug" style={WARN} role="alert">{saveNote}</p>}
            </div>
            {/* Het doel geldt bij Slim en Vast (Krachtblok-wizard 5.1). Doel en nadruk kies je op de Krachtblok-pagina. */}
            {on && (
              <SheetRows>
                <SheetRow title="Doel" sub={aimLabel(view.aim)} onClick={() => go('doel')} />
                {focusRow && (
                  <SheetRow
                    title="Focus"
                    sub={view.focus ? `${view.focus.label.charAt(0).toUpperCase()}${view.focus.label.slice(1)}, week ${view.focus.week} van ${view.focus.weeks}` : 'Geen'}
                    onClick={() => go('nadruk')}
                  />
                )}
              </SheetRows>
            )}
            {on && !slim && focusRow && <p className="text-sm leading-snug" style={DIM}>{AIM_FOCUS_VAST_LINE}</p>}
            <div className="flex"><TextButton tone="ink" onClick={() => setWeekOpen(true)}>Week per spier</TextButton></div>
          </div>
        )}
      </ForgeSheet>
      {weekOpen && <MuscleWeekSheet onClose={() => setWeekOpen(false)} />}
    </>
  );
}
