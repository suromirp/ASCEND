// ASCEND: stap 4, waar je de nadruk legt. Drie keuzes per groep (Onderhouden, Normaal, Meer) en een paar plekken voor
// Meer. De rekenregel zegt wat past: een keuze die niet past staat uit, met de reden erbij (engine/krachtblokWizard.ts).
// Volgende is hier nooit uit: het scherm laat geen keuze toe die niet past. Geen punten, geen budget in sets.
import { useNavigate } from 'react-router-dom';
import { levelPartsFactLine, partRowsIfOn } from '../../engine/levelParts';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import {
  NADRUK_EXACT, NADRUK_EXPLAIN, NADRUK_HONEST, groupLabel, levelNotes, levelOptions, moreDaysDraft, placesView, stepAfter, stepPath,
} from '../../engine/krachtblokWizard';
import type { FocusLevel } from '../../engine/strengthSettings';
import { Segmented } from '../ui';
import { TextButton } from '../TextButton';
import { StepFrame } from './StepFrame';
import type { Wizard } from './useWizard';

const DIM = { color: 'var(--color-ink-dim)' };
const MOUNTAIN_LINE = 'Je doel is Sterk voor de berg. Rug en schouders mogen op Meer: die dragen je rugzak.';

// Eén tot drie rondjes: een gebruikte plek is gevuld. Het zijn geen knoppen; voor schermlezers staat de zin eronder.
function PlaceDots({ places, used }: { places: number; used: number }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-2">
      {Array.from({ length: Math.min(3, places) }, (_, i) => (
        <span
          key={i}
          className="mx-place inline-block h-6 w-6 rounded-full border"
          style={{ borderColor: 'var(--color-control-border)', background: i < used ? 'var(--color-page)' : 'transparent' }}
        />
      ))}
    </span>
  );
}

export function FocusStep({ w }: { w: Wizard }) {
  const navigate = useNavigate();
  const { settings, sessionLogs } = useAppData();
  const draft = w.draft;
  if (!draft || !w.preview || !w.concept) return null;
  const view = placesView(draft, w.ctx);
  const notes = levelNotes(w.concept.notes);
  const lines = w.preview.lines;
  // Alleen in de stand Per onderdeel, en alleen het feit: het niveau hangt nog niet aan de sets hieronder (I-322).
  const parts = partRowsIfOn({ settings: settings.strengthModel, logs: sessionLogs, today: todayISO() });
  return (
    <StepFrame step="nadruk" onNext={() => navigate(stepPath(stepAfter('nadruk') ?? 'overzicht'))}>
      <div className="sticky top-0 z-10 -mx-4 flex flex-col gap-1 border-b px-4 py-2" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)' }}>
        {view.places > 0 && (
          <div className="flex items-center gap-3" role="group" aria-label={`${view.usedText}. ${view.line}`}>
            <PlaceDots places={view.places} used={view.used} />
            <span className="text-sm tabular-nums" style={{ color: 'var(--color-ink)' }} aria-hidden="true">{view.usedText}</span>
          </div>
        )}
        <p className="text-sm leading-snug" style={DIM}>{view.line}</p>
      </div>

      {parts && <p className="text-sm leading-snug" style={DIM}>{levelPartsFactLine(parts)}</p>}
      {notes.map((n) => <p key={n} className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{n}</p>)}
      {draft.aim === 'lopen_bergen' && <p className="text-sm leading-snug" style={{ color: 'var(--color-status)' }}>{MOUNTAIN_LINE}</p>}

      {/* Wat Meer en Onderhouden doen staat boven de knoppen, niet pas onderaan (I-370). */}
      <p className="text-sm leading-snug" style={DIM}>{NADRUK_EXPLAIN}</p>

      <div className="quiet-form flex flex-col gap-5">
        {lines.map((line) => {
          const options = levelOptions(draft, w.ctx, line.group);
          const current = draft.levels[line.group] ?? 'normaal';
          const reason = options.find((o) => o.disabled && o.reason)?.reason;
          return (
            <div key={line.group} className="flex flex-col gap-1.5">
              <p className="text-base" style={{ color: 'var(--color-ink)' }}>{groupLabel(line.group)}</p>
              <Segmented<FocusLevel>
                tall
                label={groupLabel(line.group)}
                value={current}
                options={options.map((o) => ({ value: o.value, label: o.label, disabled: o.disabled, aria: o.reason ? `${o.label}, niet mogelijk: ${o.reason}` : undefined }))}
                onChange={(level) => w.set({ ...draft, levels: { ...draft.levels, [line.group]: level } })}
              />
              <p className="text-sm leading-snug tabular-nums" style={{ color: line.warn ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{line.text}</p>
              {line.group === 'bil' && draft.levels.benen === 'meer' && <p className="text-sm leading-snug" style={DIM}>Zit in benen en kost geen eigen plek.</p>}
              {reason && <p className="text-sm leading-snug" style={DIM}>{reason}</p>}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col gap-2 text-sm leading-snug" style={DIM}>
        {view.fullLine && <p>{view.fullLine}</p>}
        {view.moreDays && <div className="flex"><TextButton tone="ink" onClick={() => w.set(moreDaysDraft(draft))}>{`Naar ${draft.days + 1} keer per week`}</TextButton></div>}
        {view.gainLine && <p>{view.gainLine}</p>}
        {view.threeLine && <p>{view.threeLine}</p>}
        {view.aimLine && <p>{view.aimLine}</p>}
        <p>{NADRUK_HONEST}</p>
        <p>{NADRUK_EXACT}</p>
      </div>
    </StepFrame>
  );
}
