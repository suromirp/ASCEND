// The one place for what you set for strength. Slim or Vast is a setting and holds at once. Goal, trainings and
// emphasis change your block, so this sheet only shows them: you choose them on the Krachtblok page, with a proposal
// and Akkoord.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { BLOCK_WEEKS } from '../../../engine/forge/program/strengthBlock';
import { BLOCK_END_ROW_TITLE } from '../../../engine/planning/blockEnd';
import { blockReviewText } from '../../../text/blockReview';
import { mountainClosedLine } from '../../../engine/goals/blockGoalClosed';
import { todayISO } from '../../../utils/dates';
import type { ForgeMode, StrengthAim } from '../../../engine/forge/program/strengthSettings/strengthChoices';
import { NO_BLOCK_LINE, strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { clearConcept, conceptBase, hasConcept } from '../../../utils/strengthBlockConcept';
import { BUSY_LINE } from '../../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { FIRST_STEP, stepPath, type WizardStep } from '../../../engine/forge/program/strengthBlockWizard/wizardSteps';
import { Eyebrow, Segmented } from '../../core/ui';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { CommittedRangeOffer } from '../strengthBlock/CommittedRangeOffer';
import { TextButton } from '../../core/TextButton';
import { ForgeSheet } from '../session/parts';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { writeStrengthPatch, type StrengthPatch } from '../../../storage/forge/strengthPatchWrite';
import { MuscleWeekSheet } from '../muscles/MuscleWeekSheet';
import { OwnLightWeekRow } from './OwnLightWeek';
import { BLOCK_END_ROUTE, useBlockEnded, useStrengthBlock } from './useStrengthBlock';

const DIM = { color: 'var(--color-ink-dim)' };
const INK = { color: 'var(--color-ink)' };
const WARN = { color: 'var(--color-warning)' };

const MODE_SAVE_MS = 8000;
const MODE_SAVE_FAILED = 'Opslaan lukte niet. Er is niets veranderd.';
const MODE_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';

const modeOptions = CHOICES.forgeModus.options.map((o) => ({ value: o.value as ForgeMode, label: o.short ?? o.label }));
// The names of the aims in this sheet.
const aimLabel = (aim: StrengthAim) => CHOICES.krachtDoel.options.find((o) => o.value === aim)?.short ?? '';

export function StrengthBlockSheet({ onClose }: { onClose: () => void }) {
  const view = useStrengthBlock();
  const ended = useBlockEnded();
  const { settings, updateSettings, trainingGoals } = useAppData();
  const [weekOpen, setWeekOpen] = useState(false);
  const navigate = useNavigate();
  // The draft of the Krachtblok page is still there.
  const [, setTick] = useState(0);
  const busyBlock = hasConcept(conceptBase(view.strategyId));
  const go = (step: WizardStep) => navigate(stepPath(step));
  const on = strengthTrainingOn(settings);
  // After the time limit saving can still succeed, so the sheet then says that it is not confirmed yet and not that
  // nothing changed.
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
                {view.goesOnLine && <p className="text-sm leading-snug" style={INK}>{view.goesOnLine}</p>}
                {closedLine && <p className="text-sm leading-snug" style={INK}>{closedLine}</p>}
              </div>
            )}
            {on && (
              <SheetRows>
                {ended && <SheetRow title={BLOCK_END_ROW_TITLE} sub={blockReviewText.openRow} onClick={() => { onClose(); navigate(BLOCK_END_ROUTE.to, { state: BLOCK_END_ROUTE.state }); }} />}
                <SheetRow
                  title={ended ? blockReviewText.next.own : !view.hasBlock ? 'Krachtblok maken' : view.overSince ? 'Nieuw blok' : 'Krachtblok aanpassen'}
                  sub={view.overSince ? `Kies je trainingen, ${BLOCK_WEEKS} weken` : 'Doel, trainingen, tijd en nadruk'}
                  onClick={() => go(FIRST_STEP)}
                />
                {view.hasBlock && !view.overSince && view.strategyId && <OwnLightWeekRow blockId={view.strategyId} />}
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
