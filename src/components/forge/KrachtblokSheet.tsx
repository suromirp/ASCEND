// ASCEND: het blad Krachtblok (docs/beslissingen/2026-12-03-krachtblok-een-plek.md, bouwopdracht
// docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md). Eén plek voor wat je voor kracht instelt. Het opent vanuit Forge,
// Instellingen en de rij Kracht op Ascend en zegt overal dezelfde feitregel (engine/strengthBlock.ts). Slim of vast geldt
// meteen, het is een instelling. Doel, trainingen en nadruk veranderen je blok: die kies je alleen op de Krachtblok-pagina
// (één rij hier), met een voorstel en Akkoord, nooit stil vanuit dit blad. Het blad toont het doel en de nadruk als feit
// (Krachtblok-wizard, fase 7). Dit blad rekent niets zelf; deze en volgende week aanpassen bij een nieuw blok kan hier ook (CommittedRangeOffer).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { CHOICES } from '../../data/settingsChoices';
import { BLOCK_WEEKS } from '../../engine/strengthBlock';
import { mountainClosedLine } from '../../engine/blockGoalClosed';
import { todayISO } from '../../utils/dates';
import type { ForgeMode, StrengthAim } from '../../engine/strengthSettings';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../engine/strengthTraining';
import { clearConcept, conceptBase, hasConcept } from '../../utils/krachtblokConcept';
import { BUSY_LINE, FIRST_STEP, stepPath, type WizardStep } from '../../engine/krachtblokWizard';
import { Eyebrow, Segmented } from '../ui';
import { SheetRow, SheetRows } from '../SheetRows';
import { CommittedRangeOffer } from '../krachtblok/CommittedRangeOffer';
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
  const { settings, updateSettings, trainingGoals } = useAppData();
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
  const closedLine = on ? mountainClosedLine({ aim: view.aim, goals: trainingGoals ?? [], today: todayISO(), goalWithoutDate: settings?.goalWithoutDate }) : undefined;

  return (
    <>
      <ForgeSheet title="Krachtblok" onClose={onClose}>
        {() => (
          <div className="flex flex-col gap-4">
            <p className="font-display text-xl leading-snug" style={view.overSince ? WARN : INK}>
              {on ? (view.factLine ?? NO_BLOCK_LINE) : 'Kracht staat uit in je planning'}
            </p>
            {on && (
              <div className="flex flex-col gap-1">
                <p className="text-sm leading-snug" style={INK}>{`Doel: ${aimLabel(view.aim)}`}</p>
                {view.emphasisLine && <p className="text-sm leading-snug" style={INK}>{view.emphasisLine}</p>}
                {closedLine && <p className="text-sm leading-snug" style={INK}>{closedLine}</p>}
              </div>
            )}
            {on && (
              <SheetRows>
                <SheetRow
                  title={!view.hasBlock ? 'Krachtblok maken' : view.overSince ? 'Nieuw blok' : 'Krachtblok aanpassen'}
                  sub={view.overSince ? `Kies je trainingen, ${BLOCK_WEEKS} weken` : 'Doel, trainingen, tijd en nadruk'}
                  onClick={() => go(FIRST_STEP)}
                />
              </SheetRows>
            )}
            {on && view.hasBlock && !view.overSince && <CommittedRangeOffer />}
            {on && busyBlock && (
              <div className="flex flex-col gap-1">
                <p className="text-sm leading-snug" style={INK}>{BUSY_LINE}</p>
                <div className="flex items-center gap-3">
                  <TextButton tone="ink" onClick={() => go(FIRST_STEP)}>Verder gaan</TextButton>
                  <TextButton tone="dim" onClick={() => { clearConcept(); setTick((n) => n + 1); }}>Weggooien</TextButton>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2">
              <Eyebrow>Als je training te lang is</Eyebrow>
              <Segmented<ForgeMode> tall label="Slim of vast" value={view.mode} options={modeOptions} onChange={(v) => saveModel({ forgeMode: v })} />
              <p className="text-sm leading-snug" style={DIM}>{view.modeLine}</p>
              {saveNote && <p className="text-sm leading-snug" style={WARN} role="alert">{saveNote}</p>}
            </div>
            <div className="flex"><TextButton tone="ink" onClick={() => setWeekOpen(true)}>Week per spier</TextButton></div>
          </div>
        )}
      </ForgeSheet>
      {weekOpen && <MuscleWeekSheet onClose={() => setWeekOpen(false)} />}
    </>
  );
}
