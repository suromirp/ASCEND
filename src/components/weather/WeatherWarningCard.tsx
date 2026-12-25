// At the top of Today as a safety notice: thunder, gusts, heat or avalanche danger on the day of
// a trip or long outdoor training, or the day before. Always in full, without a button that
// changes the plan.

import type { WeatherWarningsState } from './useWeatherWarnings';
import { AVALANCHE_MISSING_LINE } from '../../engine/route/avalanche';
import { mountainUpdatedLabel } from '../../engine/weather/mountainWeather';
import { EAWS_SITE } from '../../integrations/eaws';
import { todayISO } from '../../utils/dates';
import { Card, Eyebrow } from '../core/ui';
import { Icon } from '../core/icons';
import { weatherText } from '../../text/weather';

const METEOALARM = 'https://meteoalarm.org/';

function Link({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center self-start text-xs underline underline-offset-2" style={{ color: 'var(--color-action)' }}>
      {children}<Icon name="buiten" size={14} className="ml-1 inline align-[-2px]" />
    </a>
  );
}

export function WeatherWarningCard({ state }: { state: WeatherWarningsState }) {
  if (!state.shown) return null;
  const { lines, avalanche, avalancheMissing, fetchedAt } = state;
  return (
    <Card className="flex flex-col gap-2" role="status">
      <Eyebrow warn>{weatherText.warning.title}</Eyebrow>
      {lines.map((line) => (
        <p key={line} className="text-base leading-relaxed tabular-nums" style={{ color: 'var(--color-ink)' }}>{line}</p>
      ))}
      {avalanche && <p className="text-base leading-relaxed tabular-nums" style={{ color: 'var(--color-ink)' }}>{avalanche}</p>}
      {lines.length > 0 && (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          {fetchedAt ? weatherText.warning.sourceUpdated(mountainUpdatedLabel(fetchedAt, todayISO())) : weatherText.warning.source}
        </p>
      )}
      {avalancheMissing && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{AVALANCHE_MISSING_LINE}</p>}
      {avalanche && (
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>{weatherText.warning.avalancheSource}</p>
      )}
      <div className="flex flex-wrap gap-x-4">
        {lines.length > 0 && <Link href={METEOALARM}>Meteoalarm</Link>}
        {(avalanche || avalancheMissing) && <Link href={EAWS_SITE}>{weatherText.warning.avalancheLink}</Link>}
      </div>
    </Card>
  );
}
