// The Briefing without a route: the training itself stands large where the map was, and the sheet in which you choose
// how you go today. It draws what the engine says and calculates nothing.

import type { CSSProperties, ReactNode } from 'react';
import type { Place } from '../../../models/place';
import type { RoutePoint } from '../../../models/route';
import type { StartPlaceCard } from '../../../engine/route/startPlaces';
import type { BriefingHeart } from '../../../engine/today/briefing/briefingModel';
import type { PanelFigures } from '../../../engine/today/briefing/briefingFigures';
import type { WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { ZONE_GUIDE_TEXT } from '../../../engine/body/zoneGuide';
import { briefingText as text } from '../../../text/briefing';
import { Icon } from '../../core/icons';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { SkyRidge } from '../../core/SkyBand';
import { ZoneBar } from '../../core/ui';
import { IntervalProfile } from '../../history/duration/DurationParts';
import { ZONE_SENTENCE } from '../yourDay/zone';
import { NewPlaceSheet } from '../../route/NewPlaceSheet';
import { ownPlaceIcon } from '../../route/ownPlaceIcon';
import type { ChoosePlace } from '../../route/search/routeSearchModel';
import { Chips } from './BriefingGround';
import { AimLine, Figure, FactWords, ZoneFacts, PaceValue } from './PanelParts';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const chevron = <span aria-hidden="true" className="shrink-0" style={dim}><Icon name="verder" size={18} /></span>;
// The ridge of the sky, in the dark of this screen.
const night = { '--color-mountain-back': 'var(--color-surface)', '--color-mountain-front': 'var(--color-card)' } as CSSProperties;
const MINUTES = /^(\d+) min$/;

/** In place of the map: how long, how fast and how hard, or the blocks of an interval training. */
export function WithoutRouteGround({ heart, figures, plan, weather, label, hill, onZones, onSteps, onSearch, onStop }: {
  heart: BriefingHeart;
  figures: PanelFigures;
  plan: WorkoutPlan | undefined;
  weather?: ReactNode;
  label: string;
  // A hill training looks for a slope and not for a loop.
  hill: boolean;
  onZones: () => void;
  onSteps: () => void;
  onSearch: () => void;
  onStop?: () => void;
}) {
  const { main, climb, numbers, pace, words } = figures;
  const minutes = main && MINUTES.exec(main.value)?.[1];
  const steps = heart.steps && plan;
  const { zone } = heart;
  const zoneName = zone ? `Zone ${zone}` : '';
  const bpm = heart.zones?.rows.find((r) => r.today)?.bpm;
  const lead = heart.aim?.lead;
  const paceLine = (lead || pace) && (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 tabular-nums">
      <span className="whitespace-nowrap text-[28px] font-semibold leading-tight" style={ink}>{lead ?? (pace && <PaceValue value={pace.value} />)}</span>
      <span className="text-sm" style={dim}>{lead ? 'bpm' : text.perKm}</span>
    </span>
  );
  const asked = (numbers.length > 0 || climb) && (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
      {numbers.map((f) => <Figure key={f.label} fact={f} big />)}
      {/* What the training asks, not what a route has. */}
      {climb && <Figure fact={climb} climb />}
    </span>
  );
  return (
    <div className="relative overflow-hidden" style={{ background: 'var(--color-charcoal)' }} data-without-route="">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-16 [&>svg]:h-full [&>svg]:w-full" style={night}><SkyRidge /></div>
      <div className="relative flex flex-col gap-4 pb-3 pt-2">
        {weather}
        <div role="group" aria-label={label} className="mx-auto flex w-full max-w-md flex-col gap-2 px-5">
          {main && (
            <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums">
              <span className="text-[72px] font-semibold leading-none tracking-tight" style={ink}>{minutes ?? main.value}</span>
              <span className="text-lg" style={dim}>{minutes ? text.minutes : main.label}</span>
            </p>
          )}
          {!steps && asked}
          {steps ? (
            <>
              <button type="button" data-sheet-from="" onClick={onSteps} aria-label={text.stepsLabel} className="flex w-full flex-col gap-2 text-left">
                <span className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-x-3">
                  {asked || <span />}
                  <span className="flex shrink-0 items-center gap-1 text-sm font-medium" style={ink}>{text.steps}{chevron}</span>
                </span>
                <span className="block w-full"><IntervalProfile plan={plan} /></span>
              </button>
              {paceLine}
            </>
          ) : zone ? (
            <button type="button" data-sheet-from="" onClick={onZones} aria-label={[ZONE_GUIDE_TEXT.open, zoneName, bpm, ZONE_SENTENCE[zone]].filter(Boolean).join('. ')} className="flex w-full flex-col gap-2.5 text-left">
              <span className="flex min-h-[44px] w-full items-center justify-between gap-2">
                {paceLine || <span className="text-[28px] font-semibold leading-tight" style={ink}>{zoneName}</span>}
                <span className="flex shrink-0 items-center gap-1 font-semibold" style={ink}>{paceLine ? zoneName : ''}{chevron}</span>
              </span>
              <ZoneBar active={zone} label={zoneName} bare grow />
              <ZoneFacts zone={zone} bpm={lead ? undefined : bpm} />
              {heart.aim && <AimLine line={heart.aim.line} />}
            </button>
          ) : paceLine}
          <FactWords words={words} zone={steps ? undefined : zone} />
        </div>
        <Chips wrap icon="zoeken" start={hill ? text.without.searchHill : text.without.search} onStart={onSearch} onStop={onStop} />
      </div>
    </div>
  );
}

/** How you go today: from an address you search, from here, from a place of your own, or without a route. */
export function HowSheet({ eyebrow, title, cards, current, spot, onPick, onFound, onWithout, onClose }: {
  eyebrow: string;
  title: string;
  cards: StartPlaceCard[];
  // Where the route starts now when that is a place you searched and did not keep. Without a search nothing holds yet,
  // and then no card is ticked either.
  current: { searching: boolean; name?: string };
  spot: { places: readonly Place[]; center?: RoutePoint };
  onPick: (card: StartPlaceCard) => void;
  onFound: ChoosePlace;
  onWithout: () => void;
  onClose: () => void;
}) {
  // Where you are and every place of your own; a training place only when the route starts there.
  const shown = cards.filter((c) => c.origin || c.home || c.placeId || c.chosen);
  const loose = current.searching && !shown.some((c) => c.chosen) ? current.name : undefined;
  return (
    <NewPlaceSheet heading={{ eyebrow, title }} spot={spot} onPick={onFound} onClose={onClose} rows={(close) => (
      <>
        <SheetRows label={title}>
          {shown.map((c) => <SheetRow key={c.key} icon={c.origin ? 'locatie' : c.home ? 'huis' : ownPlaceIcon(c.name)} title={c.name} {...(c.origin ? { sub: text.start.here } : c.address ? { sub: c.address } : {})} checked={current.searching && c.chosen} onClick={() => { onPick(c); close(); }} />)}
          {loose && <SheetRow icon={ownPlaceIcon(loose)} title={loose} checked onClick={close} />}
        </SheetRows>
        <SheetRows label={text.without.name}>
          <SheetRow icon="lopen" title={text.without.name} sub={text.without.line} checked={false} onClick={() => { onWithout(); close(); }} />
        </SheetRows>
      </>
    )} />
  );
}
