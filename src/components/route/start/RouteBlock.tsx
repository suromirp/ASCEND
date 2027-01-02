// The chosen route in the panel of the start screen: its kind, its numbers, safety and one message directly under them,
// Korter and Langer and its height line.

import { useEffect, useRef, type ReactNode } from 'react';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import { Icon } from '../../core/icons';
import { Eyebrow, SecondaryButton, Segmented } from '../../core/ui';
import { haptics } from '../../../utils/haptics';
import { TextButton } from '../../core/TextButton';
import type { RouteSearchModel } from '../search/routeSearchModel';
import { cardScroll, keptFacts, steerToTime, trayFacts, type CardMessage, type RouteLike } from '../../../engine/route/startTray';
import { elevationProfile, type ElevationProfile } from '../../../engine/route/routeInfo';
import { proposalNotes } from '../../../engine/route/planner/proposalText';
import { splitLoopNotes } from '../../../engine/route/placeAdviceUi';
import { routeKindName } from '../../../engine/route/sessionRoute';
import { formatNumberNL } from '../../../utils/number';
import { HillBar, HillChoiceTiles } from './HillChoice';
import { useBackLine } from '../useBackLine';
import { routeStartText as text } from '../../../text/routeStart';

const dim = { color: 'var(--color-ink-dim)' };
const amber = { color: 'var(--color-warning)' };

// A number with its unit small behind it, the way the panel shows time, distance and climb.
function Fact({ value, unit, big = false, warn = false }: { value: string; unit: string; big?: boolean; warn?: boolean }) {
  return (
    <span className="whitespace-nowrap tabular-nums" style={warn ? amber : { color: 'var(--color-ink)' }}>
      <span className={big ? 'text-2xl font-semibold' : 'text-xl font-semibold'}>{value}</span>
      <span className="ml-1 text-sm" style={warn ? amber : dim}>{unit}</span>
    </span>
  );
}

// Time, distance and climb on one line. `short`: the strip, where they share the line with the main button, so the
// climb stays in the block. A check beside the minutes says the route fits the training; no second number for it.
// `calm`: a route you kept is your choice, so nothing of it is amber against the training.
export function Facts({ proposal, target, short = false, calm = false }: { proposal: RouteLike; target: RouteTarget; short?: boolean; calm?: boolean }) {
  const facts = calm ? keptFacts(proposal, target) : trayFacts(proposal, target);
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
      {facts.minutes !== undefined && (
        <span className="flex items-baseline gap-1 whitespace-nowrap" {...(facts.off !== undefined ? { role: 'img', 'aria-label': text.offLabel(facts.minutes, facts.off) } : {})}>
          <Fact big={!short} value={String(facts.minutes)} unit={facts.off !== undefined ? `/ ${facts.off} ${text.minutes}` : text.minutes} warn={facts.off !== undefined} />
          {facts.fits !== undefined && <span className="self-center" style={{ color: 'var(--color-ink)' }}><Icon name="vinkje" size={16} label={text.fitsLabel(facts.fits)} /></span>}
        </span>
      )}
      <Fact big={!short && facts.minutes === undefined} value={formatNumberNL(facts.km, 1)} unit={text.km} />
      {!short && facts.climb && (
        <span role="img" aria-label={facts.climb.asked !== undefined ? text.climbShort(formatNumberNL(facts.climb.m, 0), formatNumberNL(facts.climb.asked, 0)) : `${formatNumberNL(facts.climb.m, 0)} ${text.climb}`} className="flex items-baseline gap-1 whitespace-nowrap" style={facts.climb.short ? amber : dim}>
          <span className="self-center"><Icon name="omhoog" size={16} /></span>
          <Fact value={formatNumberNL(facts.climb.m, 0)} unit={facts.climb.asked !== undefined ? `/ ${formatNumberNL(facts.climb.asked, 0)} m` : 'm'} warn={facts.climb.short} />
        </span>
      )}
    </span>
  );
}

function HeightLine({ profile, className }: { profile: Extract<ElevationProfile, { kind: 'profile' }>; className: string }) {
  return (
    <svg viewBox={`0 0 ${profile.width} ${profile.height}`} preserveAspectRatio="none" aria-hidden className={`block ${className}`}>
      {profile.segments.map((s, i) => (
        <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.steep ? 'var(--color-ink)' : 'var(--color-ink-dim)'} strokeWidth={2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

// Over a hill the height line is the route itself, every time up a top: it takes the width of the card.
export function HillProfile({ proposal }: { proposal: Pick<RouteProposal, 'points' | 'ascentM'> }) {
  const profile = elevationProfile(proposal);
  if (profile?.kind !== 'profile') return null;
  return (
    <div role="img" aria-label={`${text.profile}. ${profile.line}`} className="py-1" data-hill-profile="">
      <HeightLine profile={profile} className="h-9 w-full" />
    </div>
  );
}

// The small height line of the route with its words under it, so it reads as a button: steep in ink, the rest dimmed.
// No mint, which is the route on the map, and no amber, which asks for attention. A tap opens the details under the
// card. Without a drawing (a flat loop or no heights) the words stand alone.
function ProfileButton({ proposal, open, onClick }: { proposal: RouteProposal; open: boolean; onClick: () => void }) {
  const profile = proposal.hill ? undefined : elevationProfile(proposal);
  if (profile?.kind !== 'profile') return <TextButton tone="dim" icon="omlaag" className="whitespace-nowrap" flipped={open} aria-expanded={open} onClick={onClick}>{text.about}</TextButton>;
  return (
    <button type="button" onClick={onClick} aria-expanded={open} aria-label={`${text.about}. ${text.profile}. ${profile.line}`} className="flex min-h-[44px] min-w-[44px] flex-col items-end justify-center rounded-lg" style={{ color: 'var(--color-ink-dim)' }}>
      <HeightLine profile={profile} className="h-4 w-24" />
      <span className="flex items-center gap-1 whitespace-nowrap text-xs font-medium">
        {text.about}
        <span className="transition-transform" style={{ transform: open ? 'rotate(180deg)' : undefined }}><Icon name="omlaag" size={14} /></span>
      </span>
    </button>
  );
}

// The chosen route in one block, top down so nothing important ends under the main button: which kind (a tap switches)
// with another loop beside it, the numbers, safety in amber, one message (engine: cardMessage), then Korter, Langer and
// the height line. `said`: the answer to your last tap; `climb`: the climb choice; `status`: the one quiet line.
// `stays`: the way back to the kept route.
export function RouteBlock({ model, style, proposal, date, said, stays, status, climb, climbWaits = false, message, details, onDetails, onSources }: { model: RouteSearchModel; style: RouteStyle; proposal: RouteProposal; date: string; said?: { line: string; strong: boolean; undo?: () => void }; stays?: ReactNode;
  status?: string; climb?: ReactNode; message: CardMessage | undefined;
  // The choice gave way to another message and the panel is open: it waits in this card, under the buttons.
  climbWaits?: boolean;
  // Whether the details under the card are open; a tap on the height line opens them.
  details: boolean; onDetails: () => void;
  // Without a map the "i" is gone, so the sources are reached from here.
  onSources?: () => void }) {
  // An answer to your tap comes into sight, also when you tapped further down the panel: the row under it, Korter and
  // Langer, so the answer stands right above them and neither is cut.
  const steering = useRef<HTMLDivElement>(null);
  const news = `${said?.line ?? ''}|${model.takeBetter ? 'better' : ''}`;
  const box = useRef<HTMLDivElement>(null);
  const asks = message === 'climb' || climbWaits;
  useEffect(() => {
    const card = box.current;
    // After the answer, the card as a whole: its last row, Korter and Langer included, never ends under the button.
    const show = () => {
      const panel = card?.closest<HTMLElement>('.overflow-y-auto');
      if (!card || !panel) return;
      const seen = panel.getBoundingClientRect();
      const at = card.getBoundingClientRect();
      const tile = card.querySelector('[data-climb-tile]')?.getBoundingClientRect();
      const to = cardScroll({ height: at.height, bottom: at.bottom - seen.top }, panel.clientHeight, panel.scrollTop, tile && tile.bottom - seen.top + 4);
      if (to !== panel.scrollTop) panel.scrollTop = to;
    };
    // On opening nothing moves: whoever opens the panel came for the choices above the card, and a scroll that
    // fits the card would cut a row of them in half. A climb question is the exception: its tiles must be in sight.
    if (news === '|' && !asks) return;
    steering.current?.scrollIntoView?.({ block: 'nearest' });
    show();
    if (!card || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(show);
    watch.observe(card);
    return () => watch.disconnect();
  }, [news, asks]);
  const { target, okStyles, order, other } = model;
  // What the route misses is in the numbers themselves (30 / 35 min, 70 / 110 m): only then its sentence goes. A
  // warning about the road itself, and a miss without a number, stay as a sentence.
  const facts = trayFacts(proposal, target);
  const warnings = splitLoopNotes(proposal, target, proposalNotes(proposal, target), { covered: facts.off !== undefined || !!facts.climb?.short }).amber;
  // Safety in the card itself: back after dark, a main road, and no map of the area.
  const dark = useBackLine(proposal, target, date);
  const noMap = model.mapRetry;
  const nameOf = (s: RouteStyle) => { const o = model.plans?.[s]; return routeKindName(s === style ? proposal : o?.ok ? o.proposal : { style: s }); };
  const styles = order.filter((s) => okStyles.includes(s));
  // Off the time: the one that brings the route closer to the training stands out.
  const lead = steerToTime(facts);
  return (
    // As high as the steps of a search (RouteSearching compact), so the panel keeps its size.
    <div ref={box} className="flex min-h-[150px] shrink-0 flex-col gap-1 rounded-xl border px-3 py-2 [@media(max-height:700px)]:gap-0.5 [@media(max-height:700px)]:py-1" data-route-card="" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      <div className="flex min-h-[44px] items-center justify-between gap-2">
        {styles.length > 1
          // Quiet, as the ways switch: the mint is the main button.
          ? <div className="quiet-form min-w-0 flex-1"><Segmented tall label={text.kind} value={style} onChange={model.setChosen} options={styles.map((s) => ({ value: s, label: nameOf(s) }))} /></div>
          : <Eyebrow tone="var(--color-ink-dim)">{nameOf(style)}</Eyebrow>}
        {/* Another route, not this one turned round: that is "Andersom" among the wishes. */}
        {other.available && (
          <button type="button" disabled={other.busy} onClick={() => other.pick('otherSide')} className="flex min-h-[44px] shrink-0 flex-col items-center justify-center rounded-xl border px-2 text-xs leading-tight disabled:opacity-40" style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}>
            <Icon name="verplaatst" size={16} />
            <span className="whitespace-nowrap">{text.other}</span>
          </button>
        )}
      </div>
      <Facts proposal={proposal} target={target} />
      {proposal.hill && (
        <>
          {/* The choice first: half open, the panel shows it whole above the main button. */}
          {model.hillChoice && <HillChoiceTiles rows={model.hillChoice.rows} onPick={model.hillChoice.pick} />}
          <HillProfile proposal={proposal} />
          <HillBar proposal={proposal} target={target} />
        </>
      )}
      {(dark || warnings.length > 0 || noMap) && (
        <div className="flex flex-col gap-1" data-safety="">
          {dark && <p className="text-sm leading-snug" style={amber}>{dark}</p>}
          {warnings.slice(0, 1).map((note) => <p key={note} className="text-sm leading-snug" style={amber}>{note}</p>)}
          {noMap && (
            <div className="flex items-center justify-between gap-2">
              <p role="status" className="min-w-0 text-sm leading-snug" style={noMap.calm ? dim : amber}>{noMap.line}</p>
              <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} disabled={noMap.busy} onClick={noMap.run}>{text.again}</TextButton>
            </div>
          )}
        </div>
      )}
      <div className="flex flex-col gap-1 empty:hidden" data-said="">
        {message === 'answer' && said && (
          <>
            <p role="status" className="text-sm leading-snug" style={{ color: said.strong ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{said.line}</p>
            {other.retry && !!other.failLine && <div><TextButton tone="dim" style={{ color: 'var(--color-ink)' }} disabled={other.busy} onClick={other.retry}>{text.again}</TextButton></div>}
            {said.undo && <div><TextButton tone="ink" onClick={said.undo}>{text.backToProposal}</TextButton></div>}
          </>
        )}
        {message === 'climb' && climb}
        {message === 'better' && model.takeBetter && (
          <div className="flex items-center justify-between gap-2">
            <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.better}</p>
            <TextButton tone="dim" style={{ color: 'var(--color-ink)' }} onClick={model.takeBetter}>{text.see}</TextButton>
          </div>
        )}
        {message === 'searching' && <p role="status" className="text-sm leading-snug" style={dim}>{text.stillSearching}</p>}
        {message === 'status' && <p role="status" className="text-sm leading-snug" style={dim}>{status}</p>}
      </div>
      <div ref={steering} className="flex scroll-my-2 flex-wrap items-center justify-between gap-x-3">
        {/* Longer and shorter search again, so they wait until this search is done. */}
        <div role="group" aria-label={text.length} className="flex gap-2">
          {(['shorter', 'longer'] as const).map((dir) => (
            <SecondaryButton key={dir} tone="ink" strong={lead === dir} disabled={model.more || other.busy} onClick={() => { haptics.tap(); model.stepLength(dir); }}>{text.wish[dir]}</SecondaryButton>
          ))}
        </div>
        <div className="ml-auto"><ProfileButton proposal={proposal} open={details} onClick={onDetails} /></div>
      </div>
      {climbWaits && climb}
      {stays}
      {onSources && <div><TextButton tone="dim" onClick={onSources}>{text.sources}</TextButton></div>}
    </div>
  );
}
