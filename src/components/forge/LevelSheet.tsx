// ASCEND: het blad Je niveau (Krachtblok-wizard fase 4, ontwerp 4.5, en fase 4b, ontwerp 4.8). Boven een schakelaar:
// Eén niveau (het advies) of Per onderdeel. Eén niveau: het niveau van nu en waar het op rust, drie rijen (Beginner,
// Gevorderd, Ervaren) met een vinkje bij de gekozen, en Annuleren. Per onderdeel: twee rijen (Bovenlichaam, Benen en
// bil) die elk een tweede blad openen (PartLevelSheet). Een andere keuze schrijft één regel met bron zelf
// (engine/strengthLevel.ts#chooseLevel); er wordt nooit een regel herschreven. De schakelaar schrijft alleen de stand
// (engine/levelParts.ts#withLevelMode), geen regel. Alles gaat via useLevelWrite: vers gelezen, met een tijdsgrens en
// een zichtbare uitkomst. Geopend vanaf stap 1 van de Krachtblok-pagina en uit Instellingen.
import { useMemo, useState } from 'react';
import type { StrengthLevel } from '../../data/goalGrowth';
import type { StrengthPart } from '../../data/strengthMilestones';
import { LEVEL_MODE_LABEL, LEVEL_MODE_LINE, LEVEL_MODE_OPTIONS, TRUNK_LINE, withLevelMode } from '../../engine/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW, LEVEL_TITLE, levelSheetView } from '../../engine/levelSheet';
import { chooseLevel } from '../../engine/strengthLevel';
import type { LevelMode } from '../../engine/strengthSettings';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { SheetRow, SheetRows } from '../SheetRows';
import { TextButton } from '../TextButton';
import { Segmented } from '../ui';
import { ChoiceList, Sheet } from '../settings/Sheet';
import { PartLevelSheet } from './PartLevelSheet';
import { useLevelWrite } from './useLevelWrite';

const DIM = { color: 'var(--color-ink-dim)' };

export function LevelSheet({ onClose }: { onClose: () => void }) {
  const { settings, sessionLogs } = useAppData();
  const today = todayISO();
  const view = useMemo(() => levelSheetView({ settings: settings.strengthModel, logs: sessionLogs, today }), [settings.strengthModel, sessionLogs, today]);
  const { busy, problem, write } = useLevelWrite();
  const [part, setPart] = useState<StrengthPart | null>(null);

  // Vers gelezen en alleen een regel erbij (storage/strengthLevelWrite.ts), nooit het model uit geheugen.
  function pick(level: StrengthLevel, close: () => void) {
    if (busy) return;
    if (level === view.level) { close(); return; }
    void write((model) => chooseLevel(model, level, todayISO(), 'zelf'), close);
  }

  // De stand wisselen laat het blad open: alleen wat eronder staat verandert.
  function setMode(mode: LevelMode) {
    if (busy || mode === view.mode) return;
    void write((model) => withLevelMode(model, mode), () => undefined);
  }

  return (
    <>
      <Sheet eyebrow="Kracht" title={LEVEL_TITLE} line={view.parts ? undefined : view.reason} onClose={onClose}>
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
      {part && <PartLevelSheet part={part} onClose={() => setPart(null)} />}
    </>
  );
}
