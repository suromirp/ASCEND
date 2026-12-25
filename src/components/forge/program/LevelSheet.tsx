// The sheet "Je niveau". Another choice writes one line to the history with source `zelf` and never rewrites one; the
// switch between one level and a level per part writes only the mode.
import { useMemo, useState } from 'react';
import type { StrengthLevel } from '../../../data/goalGrowth';
import type { StrengthPart } from '../../../data/strengthMilestones';
import { LEVEL_MODE_LABEL, LEVEL_MODE_LINE, LEVEL_MODE_OPTIONS, TRUNK_LINE, withLevelMode } from '../../../engine/forge/program/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW, LEVEL_TITLE, levelSheetView } from '../../../engine/forge/program/levelSheet';
import { chooseLevel } from '../../../engine/forge/program/strengthLevel';
import type { LevelMode } from '../../../engine/forge/program/strengthSettings/levelHistory';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextButton } from '../../core/TextButton';
import { Segmented } from '../../core/ui';
import { ChoiceList, Sheet } from '../../settings/Sheet';
import { PartLevelSheet } from './PartLevelSheet';
import { useLevelWrite } from './useLevelWrite';

const DIM = { color: 'var(--color-ink-dim)' };

export function LevelSheet({ onClose, above = false }: { onClose: () => void; above?: boolean }) {
  const { settings, sessionLogs } = useAppData();
  const today = todayISO();
  const view = useMemo(() => levelSheetView({ settings: settings.strengthModel, logs: sessionLogs, today }), [settings.strengthModel, sessionLogs, today]);
  const { busy, problem, write } = useLevelWrite();
  const [part, setPart] = useState<StrengthPart | null>(null);

  // Read fresh and only one line added, never the model from memory. The same level is an answer too: chooseLevel decides.
  function pick(level: StrengthLevel, close: () => void) {
    if (busy) return;
    void write((model) => chooseLevel(model, level, todayISO(), 'zelf'), close);
  }

  // Changing the mode keeps the sheet open: only what stands below it changes.
  function setMode(mode: LevelMode) {
    if (busy || mode === view.mode) return;
    void write((model) => withLevelMode(model, mode), () => undefined);
  }

  return (
    <>
      <Sheet eyebrow="Kracht" title={LEVEL_TITLE} line={view.parts ? undefined : view.reason} onClose={onClose} above={above}>
        {(close) => (
          <>
            <div className="mb-3 flex flex-col gap-2">
              <Segmented<LevelMode> tall label={LEVEL_MODE_LABEL} value={view.mode} options={LEVEL_MODE_OPTIONS} onChange={setMode} />
              <p className="text-sm leading-snug" style={DIM}>{LEVEL_MODE_LINE}</p>
            </div>
            {view.parts ? (
              <div className="flex flex-col gap-3">
                <SheetRows label="Je niveau per onderdeel">
                  {view.parts.map((p) => (
                    <SheetRow key={p.part} title={p.label} value={p.levelText} sub={p.reason} aria={p.aria} onClick={() => setPart(p.part)} sheetFrom />
                  ))}
                </SheetRows>
                <p className="text-sm leading-snug" style={DIM}>{TRUNK_LINE}</p>
              </div>
            ) : (
              <>
                <ChoiceList<StrengthLevel>
                  label="Je ervaring met krachttraining"
                  options={view.rows.map((r) => ({ value: r.level, label: r.label, note: r.note }))}
                  value={view.level}
                  onPick={(level) => pick(level, close)}
                />
                <p className="st-hint">{view.line} {view.when}</p>
              </>
            )}
            {busy && <p className="st-hint" role="status">Even opslaan…</p>}
            {problem === 'failed' && <p className="st-hint warn" role="alert">{LEVEL_SAVE_FAILED}</p>}
            {problem === 'slow' && <p className="st-hint" role="status">{LEVEL_SAVE_SLOW}</p>}
            <div className="mt-1 flex justify-center">
              <TextButton tone="dim" disabled={busy} onClick={close}>Annuleren</TextButton>
            </div>
          </>
        )}
      </Sheet>
      {part && <PartLevelSheet part={part} onClose={() => setPart(null)} above={above} />}
    </>
  );
}
