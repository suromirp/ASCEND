import { DEFAULT_WARMUP_GEAR, WARMUP_GEAR, type WarmupGear } from '../../../data/strengthWarmup';
import { normalizeStrengthSettings, resolveStrengthSettings, withProfile } from '../../../engine/strengthSettings';
import { useAppData } from '../../../state/AppDataContext';
import { Sheet } from '../Sheet';
import { SettingsList, SettingsRow } from '../SettingsList';

const LABEL: Record<WarmupGear, string> = { band: 'Elastiek', kabel: 'Kabel', roeier: 'Roeitrainer', fiets: 'Fiets', loopband: 'Loopband' };

// Het gereedschap voor de warming-up in deze sportschool (GymProfile.warmupGear). Wat er niet is, vervangt de
// warming-up door een oefening die wel kan (engine/warmupPlan.ts).
export function WarmupGearSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const profile = resolveStrengthSettings(settings.strengthModel).profile;
  const gear = profile.warmupGear ?? DEFAULT_WARMUP_GEAR;
  const set = (g: WarmupGear, on: boolean) => {
    const nextGear = WARMUP_GEAR.filter((x) => (x === g ? on : gear.includes(x)));
    const next = normalizeStrengthSettings(withProfile(settings.strengthModel, { warmupGear: nextGear }));
    if (next) void updateSettings({ strengthModel: next });
  };
  return (
    <Sheet eyebrow="Je sportschool" title="Warming-up" line="Wat er staat. Wat er niet is, vervangt de app." onClose={onClose}>
      <SettingsList>
        {WARMUP_GEAR.map((g) => (
          <SettingsRow key={g} id={`opwarm-${g}`} kind="toggle" title={LABEL[g]} checked={gear.includes(g)} onChange={(on) => set(g, on)} />
        ))}
      </SettingsList>
    </Sheet>
  );
}
