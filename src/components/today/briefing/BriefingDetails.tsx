// What the sheets "Rekken" and "Eten en drinken" of the Briefing show.

import type { SessionTemplate } from '../../../models/training';
import type { WeatherForecast } from '../../../models/weather';
import { useAppData } from '../../../state/AppDataContext';
import { BRIEFING_TEXT } from '../../../engine/today/briefing/briefingText';
import { fuelCardLines, fuelForTraining, fuelOn } from '../../../engine/running/fuelOnTheGo';
import { drinkLine } from '../../../engine/today/eveningBefore';
import { Eyebrow } from '../../core/ui';
import { StretchItems } from '../../forge/session/StretchList';

export function StretchDetail({ template }: { template: SessionTemplate }) {
  return (
    <div className="flex flex-col gap-5">
      {template.warmup && template.warmup.length > 0 && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.warmup}</Eyebrow>
          <StretchItems stretches={template.warmup} />
        </div>
      )}
      {template.cooldown && template.cooldown.length > 0 && (
        <div>
          <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.cooldown}</Eyebrow>
          <StretchItems stretches={template.cooldown} />
        </div>
      )}
    </div>
  );
}


// `forecast` is the one the list reads too: of home, or of the chosen place far away.
export function FuelDetail({ template, date, minutes, outdoor, forecast }: { template: SessionTemplate; date: string; minutes: number; outdoor: boolean; forecast: WeatherForecast | undefined }) {
  const { settings, sessionLogs } = useAppData();
  const drink = outdoor ? drinkLine({ template, minutes, forecast, logs: sessionLogs, date, now: new Date(), sweatEntries: settings.sweatEntries }) : undefined;
  const fuel = fuelOn(settings) ? fuelForTraining(template, minutes) : undefined;
  return (
    <div className="flex flex-col gap-2">
      {drink && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{drink}</p>}
      {fuel && fuelCardLines(fuel).map((line, i) => (
        <p key={line} className={i === 0 ? 'text-sm leading-relaxed' : 'text-xs leading-relaxed'} style={{ color: i === 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{line}</p>
      ))}
    </div>
  );
}
