// The line only shows when a weighing is due. A recent weight from MacroFactor or Health Connect leaves nothing to
// ask, so then it stays away.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { addWeightEntry, latestWeight, weightsInUse } from '../../engine/body/bodyWeight';
import { useWeightRow } from '../today/yourDay/yourDayRows';
import { formatDateNL, todayISO } from '../../utils/dates';
import { NumberField } from '../core/NumberField';
import { PrimaryButton, SecondaryButton } from '../core/ui';
import { DayRow } from '../today/yourDay/DayRow';
import { TodaySheet } from '../today/yourDay/TodaySheet';

function useSaveWeight() {
  const { settings, updateSettings } = useAppData();
  return async (kg: number) => {
    await updateSettings({ weightEntries: addWeightEntry(settings.weightEntries, { date: todayISO(), kg, source: 'manual' }) });
  };
}

export function WeightReminder() {
  const { settings, updateSettings } = useAppData();
  const save = useSaveWeight();
  const navigate = useNavigate();
  const entries = weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect);
  // Prefilled with the last weighing, never the trend: what is saved here becomes a real weighing.
  const [kg, setKg] = useState<number | undefined>(latestWeight(entries)?.kg);
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const { shown } = useWeightRow();
  if (!shown) return null;
  const last = latestWeight(entries);
  return (
    <>
      {/* The date of the last weighing shows why the line is there. */}
      <DayRow label="Gewicht" trailing={last ? `laatst op ${formatDateNL(last.date)}` : undefined} onClick={() => setOpen(true)} sheetFrom>Gewicht bijwerken</DayRow>
      {open && (
        <TodaySheet eyebrow="Gewicht bijwerken" onClose={() => setOpen(false)}>
          {(close) => (
            <div className="flex flex-col gap-2">
              <p className="text-[13px] leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
                {last?.source === 'health-connect'
                  ? `Je laatste weging uit Health Connect is van ${formatDateNL(last.date)}. Weeg je weer, dan komt het vanzelf binnen. Of vul je gewicht hier zelf in. Een globaal getal is genoeg.`
                  : last?.source === 'macrofactor'
                  ? `Je laatste gewicht uit MacroFactor is van ${formatDateNL(last.date)}. Lees een nieuwe export in of vul je trendgewicht zelf in. Een globaal getal is genoeg.`
                  : last
                  ? `Je laatste gewicht is van ${formatDateNL(last.date)}. Vul je trendgewicht uit MacroFactor in; een globaal getal is genoeg.`
                  : 'Vul je trendgewicht in, bijvoorbeeld uit MacroFactor. Een globaal getal is genoeg.'}
              </p>
              <NumberField label="Trendgewicht" unit="kg" decimals={1} compact value={kg} onChange={setKg} />
              {last?.source === 'macrofactor' && (
                <SecondaryButton onClick={() => { close(); navigate('/koppelen/macrofactor'); }}>Export van MacroFactor inlezen</SecondaryButton>
              )}
              <div className="flex gap-3">
                <PrimaryButton fullWidth={false} disabled={!kg} onClick={() => { if (kg) { void save(kg); close(); } }}>Opslaan</PrimaryButton>
                <SecondaryButton onClick={() => { void updateSettings({ weightReminderSnoozedAt: today }); close(); }}>
                  Niet nu
                </SecondaryButton>
              </div>
            </div>
          )}
        </TodaySheet>
      )}
    </>
  );
}
