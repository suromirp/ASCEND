import { useAppData } from '../../../state/AppDataContext';
import { ADVICE_WAVE_LENGTH, DEFAULT_WEEKS_FOR_STEP, WAVE_LENGTHS, resolveWaveSettings, wavesPatch } from '../../../engine/planning/waves';
import type { AppSettings } from '../../../storage/core/database';
import { ChoiceList, Sheet } from '../Sheet';
import { SettingsList, SettingsRow } from '../SettingsList';
import { Eyebrow } from '../../core/ui';

// The length and the light week change your planning, so `onPlanChange` turns them into a proposal
// (usePlanSettingChange). The step up changes nothing in your planning and is saved at once. What
// equals the advice is left out.
export function WavesSheet({ onPlanChange, onClose }: { onPlanChange: (waves: AppSettings['waves'], title: string) => void; onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const current = resolveWaveSettings(settings.waves);
  const steps = Array.from({ length: current.length }, (_, i) => i + 1).filter((n) => n >= 2);
  return (
    <Sheet eyebrow="Mijn doel" title="Golven" line="Zonder doel lopen je weken in golven: een paar weken opbouwen, dan een lichtere week." onClose={onClose}>
      <div className="flex flex-col gap-4">
        <ChoiceList<number>
          label="Lengte van een golf"
          options={WAVE_LENGTHS.map((n) => ({ value: n, label: `${n} weken`, note: `${n - 1} weken opbouwen, dan een lichte week` }))}
          value={current.length}
          advice={ADVICE_WAVE_LENGTH}
          onPick={(n) => { if (n !== current.length) onPlanChange(wavesPatch({ ...current, length: n }), `Golven van ${n} weken`); }}
        />
        <SettingsList>
          <SettingsRow
            id="golven-licht"
            title="Lichte week voorstellen"
            kind="toggle"
            checked={current.lightWeek}
            onChange={(on) => onPlanChange(wavesPatch({ ...current, lightWeek: on }), on ? 'Lichte week weer aan' : 'Geen lichte week')}
          />
        </SettingsList>
        {current.review && (
          <div>
            <Eyebrow>Zo veel weken halen voor een stap omhoog</Eyebrow>
            <ChoiceList<number>
              label="Zo veel weken halen voor een stap omhoog"
              options={steps.map((n) => ({ value: n, label: `${n} van ${current.length} weken` }))}
              value={current.weeksForStep}
              advice={Math.min(DEFAULT_WEEKS_FOR_STEP, current.length)}
              onPick={(n) => void updateSettings({ waves: wavesPatch({ ...current, weeksForStep: n }) })}
            />
          </div>
        )}
      </div>
      <p className="st-hint" style={{ marginLeft: 0 }}>Rustig aan heeft geen golf: elke week is hetzelfde.</p>
    </Sheet>
  );
}
