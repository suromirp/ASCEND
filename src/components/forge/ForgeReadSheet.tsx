import { FORGE_READ_LINES, FORGE_READ_TITLE } from '../../data/forgeReadLines';
import { CHOICES } from '../../data/settingsChoices';
import { RIR_SNEL_UIT_KOST } from '../../engine/settingsDefs/forge';
import { forgeLabels, type ForgeWords } from '../../engine/forgeWords';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import { useAppData } from '../../state/AppDataContext';
import { writeStrengthPatch, type StrengthPatch } from '../../storage/strengthPatchWrite';
import { Segmented, Toggle } from '../ui';
import { ForgeSheet } from './parts';

// Achter de i naast de kolomkoppen in Forge: wat Plan, Herh., Over, F en W betekenen (data/forgeReadLines.ts).
// In de vaktaal heten de koppen Voorschrift en RIR; het blad volgt de woorden die je ziet. Een blad in Forge is
// ForgeSheet (z-[60]), anders valt het onder het cijferblok.
// Onderaan staan de twee keuzes die bij Over horen, ter plekke te wijzigen. Ze gebruiken dezelfde opslag en dezelfde
// opties als de pagina Forge in Instellingen (strengthModel), er is geen tweede bron
// (docs/beslissingen/2026-11-29-forge-voorschrift-in-de-rij.md).
export function ForgeReadSheet({ words, onClose }: { words: ForgeWords; onClose: () => void }) {
  const labels = forgeLabels(words);
  const head = (h: string) => (h === 'Plan' ? labels.plan : h === 'Over' ? labels.over : h);
  const { settings, updateSettings } = useAppData();
  const s = resolveStrengthSettings(settings.strengthModel);
  // Alleen het eigen veld op wat vers in de opslag staat (storage/strengthPatchWrite.ts); daarna neemt het scherm de
  // opslag over, ook als het schrijven mislukte, zodat de schakelaar de opgeslagen stand toont.
  const save = (patch: StrengthPatch) => {
    writeStrengthPatch(patch).then(() => updateSettings({}), () => updateSettings({})).catch(() => undefined);
  };
  const quick = CHOICES.rirSnel;
  return (
    <ForgeSheet title={FORGE_READ_TITLE} onClose={onClose}>
      {() => (
        <div className="flex flex-col gap-4 pb-4">
          {FORGE_READ_LINES.map((l) => (
            <p key={l.head} className="text-sm leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
              <span style={{ color: 'var(--color-ink)' }}>{head(l.head)}</span>
              {': '}
              {l.text}
            </p>
          ))}
          <div className="flex flex-col gap-4 border-t pt-4" style={{ borderColor: 'var(--color-card-border)' }} data-testid="forge-lees-instellingen">
            {s.enabled && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm" style={{ color: 'var(--color-ink)' }}>Afvinken telt als het doel</p>
                  <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Vink je een set af zonder te kiezen, dan telt het doel als wat je over had, behalve bij twijfel.</p>
                </div>
                <Toggle checked={s.assumedCounts} onChange={(on) => save({ assumedCounts: on })} label="Afvinken telt als het doel" />
              </div>
            )}
            {s.enabled && (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm" style={{ color: 'var(--color-ink)' }}>Gelaten doel telt als antwoord</p>
                  <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Liet je bij een set die anders ging het doel staan, dan rekent Forge dat als wat je over had.</p>
                </div>
                <Toggle checked={s.leftCounts} onChange={(on) => save({ leftCounts: on })} label="Gelaten doel telt als antwoord" />
              </div>
            )}
            <div className="flex flex-col gap-2">
              <p className="text-sm" style={{ color: 'var(--color-ink)' }}>Hoeveel over na een set</p>
              <Segmented<typeof s.quickRirMode>
                tall
                label="Hoeveel over na een set"
                value={s.quickRirMode}
                options={quick.options.map((o) => ({ value: o.value, label: o.short ?? o.label, aria: o.label }))}
                onChange={(v) => save({ quickRirMode: v, quickRir: v !== 'uit' })}
              />
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{quick.options.find((o) => o.value === s.quickRirMode)?.note}</p>
              {s.quickRirMode === 'uit' && !s.leftCounts && <p className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{RIR_SNEL_UIT_KOST}</p>}
            </div>
          </div>
        </div>
      )}
    </ForgeSheet>
  );
}
