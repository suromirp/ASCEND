// ASCEND: het Krachtblok voor een scherm. Eén hook, zodat de rij op Ascend, op Forge, in Instellingen en het blad
// dezelfde feitregel lezen (engine/strengthBlock.ts).
import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { strengthBlockView, type StrengthBlockView } from '../../engine/strengthBlock';
import { todayISO } from '../../utils/dates';

export function useStrengthBlock(): StrengthBlockView {
  const { strengthProgramStrategies, templates, settings } = useAppData();
  const today = todayISO();
  return useMemo(
    () => strengthBlockView({ strategies: strengthProgramStrategies, templates, strengthModel: settings.strengthModel, caps: settings, today }),
    [strengthProgramStrategies, templates, settings, today],
  );
}
