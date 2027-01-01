// The blocks of the panel of the Briefing: the numbers, the pace with its zone, the tiles, an offer with its two
// answers and the stop rules. They draw what the engine says and calculate nothing.

import type { ReactNode } from 'react';
import type { BriefFact } from '../../../engine/today/sessionBrief';
import type { BriefingHeart, BriefingRow } from '../../../engine/today/briefing/briefingModel';
import type { PanelFigures } from '../../../engine/today/briefing/briefingFigures';
import type { BriefingTile } from '../../../engine/today/briefing/briefingTiles';
import { BRIEFING_TEXT } from '../../../engine/today/briefing/briefingText';
import { ZONE_GUIDE_TEXT } from '../../../engine/body/zoneGuide';
import type { WorkoutPlan } from '../../../engine/forge/session/workoutPlan';
import { briefingText as text } from '../../../text/briefing';
import { indoorText, indoorWord } from '../../../text/indoor';
import { Icon, type IconName } from '../../core/icons';
import { Eyebrow, InfoButton, SecondaryButton, ZoneBar } from '../../core/ui';
import { IntervalProfile } from '../../history/duration/DurationParts';
import { WearIcon } from '../../weather/WearIcon';
import { StopSignals } from '../SessionHeader';
import { ZONE_SENTENCE } from '../yourDay/zone';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const amber = { color: 'var(--color-warning)' };
const cardLook = { background: 'var(--color-card)', borderColor: 'var(--color-card-border)' };
const CARD = 'rounded-2xl border p-4';

/** A plain block of the panel. */
export function PanelCard({ children, className = '', ...rest }: { children: ReactNode; className?: string; role?: 'status' | 'group'; 'aria-label'?: string; 'data-row'?: string }) {
  return <div {...rest} className={`${CARD} ${className}`} style={cardLook}>{children}</div>;
}

// "50 min" as a number with its unit small behind it; "6:55 tot 7:55" and "5 × 1 min" stay whole.
// "6:55 tot 7:55" in the language of the app.
const RANGE = /^(\S+) tot (\S+)$/;
const NUMBER_UNIT = /^([±]?[\d.,:]+)\s*(min|uur|km|m|kg)$/;

export function Figure({ fact, big = false, climb = false }: { fact: BriefFact; big?: boolean; climb?: boolean }) {
  const value = indoorWord(fact.value);
  const split = NUMBER_UNIT.exec(value);
  // "totaal" says nothing beside one number of minutes.
  const label = fact.label === 'totaal' ? '' : indoorWord(fact.label);
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-1 tabular-nums">
      {climb && <span className="self-center" style={dim}><Icon name="omhoog" size={16} /></span>}
      <span className={`whitespace-nowrap font-semibold ${big ? 'text-2xl' : 'text-xl'}`} style={ink}>{split ? split[1] : value}</span>
      <span className="text-sm" style={dim}>{[split?.[2], label].filter(Boolean).join(' ')}</span>
    </span>
  );
}

/**
 * The first row: how long, how far and how much climb. `route`: the numbers of the route on the map instead. `onAsk`:
 * there is a question about these numbers further down; a tap on them goes there, without anything moving.
 * `ownRow`: the numbers of a route are wider, so the row for them is there before the route is.
 */
export function FiguresRow({ figures, route, label, onAsk, ownRow = false }: { figures: PanelFigures; route?: ReactNode; label: string; onAsk?: () => void; ownRow?: boolean }) {
  const { main, climb, numbers } = figures;
  if (!route && !main && !climb && numbers.length === 0) return null;
  return (
    <div role="group" aria-label={label} data-figures="" className="relative flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1">
      <div className={`flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 empty:hidden ${ownRow ? 'basis-full' : ''}`}>
        {route ?? <>{main && <Figure fact={main} big />}{climb && <Figure fact={climb} climb />}</>}
      </div>
      {numbers.map((f) => <Figure key={f.label} fact={f} />)}
      {/* Over the row and not in it, so it takes no room when the search ends. */}
      {onAsk && <button type="button" onClick={onAsk} aria-label={text.toQuestion} className="absolute inset-x-0 top-[-6px] flex h-11 items-center justify-end" style={amber}><Icon name="omlaag" size={18} /></button>}
    </div>
  );
}

/** The pace in the language of the app. */
export function PaceValue({ value }: { value: string }) {
  return <>{value.replace(RANGE, (_, from: string, to: string) => text.range(from, to))}</>;
}

/** The heart rate and the talk test of a zone, under its bar. */
export function ZoneFacts({ zone, bpm }: { zone: 1 | 2 | 3 | 4 | 5; bpm: string | undefined }) {
  return (
    <span className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm tabular-nums" style={dim}>
      {bpm && <span className="flex items-center gap-1.5"><Icon name="hartslag" size={16} />{bpm}</span>}
      <span className="flex items-center gap-1.5"><Icon name="praten" size={16} />{text.talk[zone]}</span>
    </span>
  );
}

/** Where the pace on the card comes from. */
export function AimLine({ line }: { line: string }) {
  return <span className="text-sm leading-snug" style={ink} data-aim="">{line}</span>;
}

/** Facts without a number. `zone`: a bar with this zone already says its name and the talk test. */
export function FactWords({ words, zone }: { words: BriefFact[]; zone?: number }) {
  return <Words words={zone ? words.filter((f) => f.value !== 'Praten kan' && f.value !== `Zone ${zone}`) : words} />;
}

function Words({ words }: { words: BriefFact[] }) {
  if (words.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={indoorText.more}>
      {words.map((f) => (
        <li key={f.label} className="inline-flex min-h-[28px] items-center rounded-full border px-3 text-sm" style={{ ...ink, borderColor: 'var(--color-card-border)' }}>
          {indoorWord(f.value)}<span className="ml-1" style={dim}>{indoorWord(f.label)}</span>
        </li>
      ))}
    </ul>
  );
}

const chevron = <span aria-hidden="true" className="shrink-0" style={dim}><Icon name="verder" size={18} /></span>;

/** How hard: the pace with the zone bar, the blocks of an interval training, or the result afterwards. */
export function EffortCard({ heart, figures, plan, extra, onZones, onSteps }: { heart: BriefingHeart; figures: PanelFigures; plan: WorkoutPlan | undefined; extra?: ReactNode; onZones: () => void; onSteps: () => void }) {
  const { pace, words } = figures;
  const steps = heart.steps && plan;
  const lead = heart.aim?.lead;
  const paceLine = (lead || pace) && <span className="flex items-baseline gap-1 tabular-nums"><span className="whitespace-nowrap text-xl font-semibold" style={ink}>{lead ?? (pace && <PaceValue value={pace.value} />)}</span><span className="text-sm" style={dim}>{lead ? 'bpm' : text.perKm}</span></span>;
  const tomorrow = heart.tomorrow && <p className="text-xs leading-snug" style={dim}>{heart.tomorrow}</p>;
  if (heart.result) {
    return (
      <PanelCard className="flex flex-col gap-3">
        <button type="button" data-sheet-from="" onClick={onZones} aria-label={`${ZONE_GUIDE_TEXT.open}. ${BRIEFING_TEXT.result} ${heart.result.line}`} className="-m-4 flex items-center gap-2 rounded-2xl p-4 text-left">
          <span className="flex min-w-0 flex-1 flex-col gap-3">
            <ZoneBar share={heart.result.seconds} label={heart.result.line} grow />
            <span className="text-sm leading-snug" style={ink}><span className="font-semibold">{BRIEFING_TEXT.result}</span> {heart.result.line}</span>
          </span>
          {chevron}
        </button>
      </PanelCard>
    );
  }
  if (steps) {
    return (
      <PanelCard className="flex flex-col gap-3">
        <button type="button" data-sheet-from="" onClick={onSteps} aria-label={text.stepsLabel} className="-m-4 rounded-2xl p-4 pb-1 text-left">
          <IntervalProfile plan={plan} />
          <span className="flex min-h-[44px] items-center justify-end gap-1 text-sm font-medium" style={ink}>{text.steps}{chevron}</span>
        </button>
        {paceLine}
        <Words words={words} />
        {extra}
        {tomorrow}
      </PanelCard>
    );
  }
  const zone = heart.zone;
  const bpm = heart.zones?.rows.find((r) => r.today)?.bpm;
  if (!zone && !pace && words.length === 0 && !tomorrow) return null;
  const zoneName = zone ? `Zone ${zone}` : '';
  return (
    <PanelCard className="flex flex-col gap-3">
      {zone ? (
        <button type="button" data-sheet-from="" onClick={onZones} aria-label={[ZONE_GUIDE_TEXT.open, zoneName, bpm, ZONE_SENTENCE[zone]].filter(Boolean).join('. ')} className="-m-4 flex flex-col gap-2.5 rounded-2xl p-4 text-left">
          <span className="flex w-full items-center justify-between gap-2">
            {paceLine || <span className="text-xl font-semibold" style={ink}>{zoneName}</span>}
            <span className="flex shrink-0 items-center gap-1 text-sm font-semibold" style={ink}>{paceLine ? zoneName : ''}{chevron}</span>
          </span>
          <ZoneBar active={zone} label={zoneName} bare grow />
          <ZoneFacts zone={zone} bpm={lead ? undefined : bpm} />
          {heart.aim && <AimLine line={heart.aim.line} />}
        </button>
      ) : paceLine}
      <FactWords words={words} zone={zone} />
      {extra}
      {tomorrow}
    </PanelCard>
  );
}

const TILE_ICON: Record<BriefingRow['id'], IconName> = { watch: 'horloge', weather: 'letOp', fuel: 'bidon', stretch: 'rekken', spots: 'locatie' };

function TileView({ tile, wide, onOpen }: { tile: BriefingTile; wide: boolean; onOpen: (row: BriefingRow) => void }) {
  const { row } = tile;
  const wear = tile.wear ?? [];
  const inner = (
    <>
      <span className="flex h-6 shrink-0 items-center gap-1.5" style={tile.warn ? amber : dim}>
        {wear.length > 0 ? wear.map((item) => <WearIcon key={item} item={item} />) : <Icon name={TILE_ICON[row.id]} size={22} />}
        {tile.done && <span style={{ color: 'var(--color-success)' }}><Icon name="vinkje" size={14} strokeWidth={2.6} /></span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block hyphens-auto break-words text-sm font-medium leading-snug" style={ink}>{tile.title}</span>
        {tile.sub && <span className="block break-words text-xs leading-snug" style={tile.warn ? amber : dim}>{tile.sub}</span>}
      </span>
      {wide && row.opens && chevron}
    </>
  );
  const cls = `flex min-w-0 rounded-2xl border p-3 text-left ${wide ? 'col-span-full min-h-[56px] items-center gap-3' : 'min-h-[88px] flex-col justify-between gap-2'}`;
  // Weather and places are pages, the others a sheet.
  const page = row.id === 'weather' || row.id === 'spots';
  return row.opens
    ? <button type="button" data-briefing-row={row.id} data-sheet-from={page ? undefined : ''} aria-label={[tile.title, tile.sub, tile.warn ? indoorText.letOp : ''].filter(Boolean).join(', ')} onClick={() => onOpen(row)} className={`${cls} active:opacity-70`} style={cardLook}>{inner}</button>
    : <div data-briefing-row={row.id} className={cls} style={cardLook}>{inner}</div>;
}

/** What to lay ready. Three beside each other, else two by two; a tile with a sentence takes the whole width. */
export function TileGrid({ tiles, onOpen }: { tiles: BriefingTile[]; onOpen: (row: BriefingRow) => void }) {
  if (tiles.length === 0) return null;
  const small = tiles.filter((t) => !t.wide);
  // One small tile beside nothing would leave a hole.
  const alone = small.length === 1;
  const list = [...small, ...tiles.filter((t) => t.wide)];
  return (
    <div role="group" aria-label={text.tiles} className={`grid gap-2 ${small.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {list.map((tile) => <TileView key={tile.row.id} tile={tile} wide={alone || !!tile.wide} onOpen={onOpen} />)}
    </div>
  );
}

/** A question of the app with its two answers. `more`: what is behind the i. */
export function OfferTile({ icon, title, children, decline, accept, onDecline, onAccept, busy = false, problem, onInfo, link, name }: {
  icon: IconName;
  title: string;
  children?: ReactNode;
  decline: string;
  accept: string;
  onDecline: () => void;
  onAccept: () => void;
  busy?: boolean;
  problem?: string | null;
  onInfo?: () => void;
  link?: ReactNode;
  // For the checks: which offer this is.
  name: string;
}) {
  return (
    <div role="group" aria-label={title} data-offer={name} className={`${CARD} flex flex-col gap-3`} style={cardLook}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-raised)', ...ink }}><Icon name={icon} size={20} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug" style={ink}>{title}</p>
          <div className="mt-0.5 flex flex-col gap-1 text-sm leading-snug tabular-nums" style={dim}>{children}</div>
        </div>
        {onInfo && <div className="shrink-0" data-sheet-from=""><InfoButton label={text.about} onClick={onInfo} /></div>}
      </div>
      {link}
      {problem && <p role="status" className="text-sm leading-snug" style={amber}>{problem}</p>}
      <div className="flex gap-2">
        <SecondaryButton tone="ink" disabled={busy} onClick={onDecline}>{decline}</SecondaryButton>
        <SecondaryButton className="bg-action-soft" disabled={busy} onClick={onAccept}>{accept}</SecondaryButton>
      </div>
    </div>
  );
}

/** The stop rules, always in full. The button above the panel opens the same ones in a sheet: only scrolling here
 * looked like nothing happened when this card was almost in view. */
export function StopTile({ signals }: { signals: string[] }) {
  if (signals.length === 0) return null;
  return (
    <div data-panel-block="stop" className={CARD} style={cardLook}>
      <span className="flex items-center gap-2">
        <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />
        <Eyebrow tone="var(--color-ink-dim)">{BRIEFING_TEXT.stop}</Eyebrow>
      </span>
      <StopSignals signals={signals} quiet />
    </div>
  );
}

/** In place of the button bar (a done training, or a watch that ticks off): the last words end above the buttons of the phone. */
export function NoBar({ panel }: { panel: boolean }) {
  return <div aria-hidden="true" className="shrink-0" style={{ height: 'var(--edge-bottom)', background: panel ? 'var(--color-surface)' : 'var(--color-bg)' }} />;
}
