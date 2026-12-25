import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { SettingsFacts } from '../../../engine/settings/summary/summaryTypes';
import { resolveSportCounting } from '../../../engine/history/sportRole';
import { resolveSportRestKeep } from '../../../engine/history/sportRestOffer';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import type { usePlanSettingChange } from '../usePlanSettingChange';
import { BundleSheet } from './BundleSheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { SummaryRow } from './SummaryRow';

// Only the rest after a heavy sport decides what the week check sees, so that one goes through the proposal
// (usePlanSettingChange). The other choices do not change your planning and are saved at once.
export function SportCountingSheet({ facts, plan, onClose }: { facts: SettingsFacts; plan: ReturnType<typeof usePlanSettingChange>; onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const [rest, setRest] = useState(false);
  const [offer, setOffer] = useState(false);
  const current = resolveSportCounting(settings.sportCounting).rest;
  return (
    <>
      <BundleSheet eyebrow="Mijn week" title="Hoe sporten meetellen" line="Hoe lang je benen rust houden na zwemmen, padel of voetbal." onClose={onClose}>
        <SummaryRow id="sport-rust" title="Rust na een zware sport" facts={facts} onClick={() => setRest(true)} />
        <SummaryRow id="sport-voorstel" title="Voorstel na een zware sport" facts={facts} onClick={() => setOffer(true)} />
      </BundleSheet>
      {rest && (
        <ChoiceFromDef
          def={CHOICES.sportRust}
          value={current}
          onPick={(v) => {
            if (v === current) return;
            void plan.changeSetting(`Rust na een zware sport: ${choiceShort('sportRust', v)}`, { sportCounting: { ...settings.sportCounting, rest: v } }, 'Volgt je keuze voor rust na een zware sport.');
          }}
          onClose={() => setRest(false)}
        />
      )}
      {offer && (
        <ChoiceFromDef
          def={CHOICES.sportVoorstel}
          value={resolveSportRestKeep(settings.sportRestKeep)}
          onPick={(v) => void updateSettings({ sportRestKeep: v })}
          onClose={() => setOffer(false)}
        />
      )}
    </>
  );
}
