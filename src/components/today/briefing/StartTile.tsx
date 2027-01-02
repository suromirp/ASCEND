// The first block of the panel as long as there is no route: where the loop begins, how far the search is, or why there
// is none. Until you answer the first question nothing leaves the phone.

import { useState } from 'react';
import type { RouteTarget } from '../../../models/route';
import { MIN_ASCENT_TARGET_M } from '../../../engine/route/planner/planInput';
import { loopFailures } from '../../../engine/route/placeAdviceUi';
import { ROUTE_STYLE_NAME } from '../../../engine/route/sessionRoute';
import { briefingText as text } from '../../../text/briefing';
import { routeStartText } from '../../../text/routeStart';
import { routeWayText } from '../../../text/routeWay';
import { Icon, type IconName } from '../../core/icons';
import { SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import type { RouteSearchModel } from '../../route/search/routeSearchModel';
import { TodaySheet } from '../yourDay/TodaySheet';
import { PanelCard } from './PanelParts';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const TITLE = 'text-[15px] font-semibold leading-snug';

type FirstMode = Parameters<RouteSearchModel['choose']>[0];

function WhereQuestion({ model, target, onDecline, onWithout, eyebrow }: { model: RouteSearchModel; target: RouteTarget; onDecline: () => void; onWithout: () => void; eyebrow: string }) {
  const [details, setDetails] = useState(false);
  const { panel } = routeWayText;
  const modes: { mode: FirstMode; name: string; sub: string; icon: IconName; note: string }[] = [
    { mode: 'here', name: panel.here, sub: text.start.here, icon: 'locatie', note: panel.hereNote(routeWayText.photoSources) },
    { mode: 'exact', name: panel.home, sub: text.start.home, icon: 'huis', note: panel.homeNote },
    { mode: 'approx', name: panel.approx, sub: text.start.approx, icon: 'inbeeld', note: panel.approxNote },
  ];
  const { chosenStart } = model;
  // You already pointed at the start: only the yes to the map services is left, never the same question again.
  const more = (
    <>
      <p className="text-sm leading-snug" style={dim}>{text.start.line}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <TextButton tone="dim" icon="verder" data-sheet-from="" onClick={() => setDetails(true)}>{text.start.details}</TextButton>
        <TextButton tone="ink" onClick={onDecline}>{panel.notNow}</TextButton>
      </div>
      {details && (
        <TodaySheet eyebrow={eyebrow} title={text.start.details} onClose={() => setDetails(false)}>
          <div className="flex flex-col gap-4">
            {modes.map((m) => (
              <div key={m.mode}>
                <p className="text-sm font-semibold" style={ink}>{m.name}</p>
                <p className="mt-1 text-sm leading-relaxed" style={dim}>{m.note}</p>
              </div>
            ))}
          </div>
        </TodaySheet>
      )}
    </>
  );
  if (chosenStart) {
    const said = chosenStart.name ? text.start.from(chosenStart.name) : text.start.fromHere;
    return (
      <PanelCard role="group" aria-label={said} className="flex flex-col gap-3">
        <p className={TITLE} style={ink}>{said}</p>
        <div className="flex"><SecondaryButton tone="ink" onClick={() => void model.agree()}>{routeWayText.briefing.search}</SecondaryButton></div>
        {more}
      </PanelCard>
    );
  }
  return (
    <PanelCard role="group" aria-label={target.plannedWalk ? text.start.walkTitle : text.start.title} className="flex flex-col gap-3">
      <p className={TITLE} style={ink}>{target.plannedWalk ? text.start.walkTitle : text.start.title}</p>
      {/* In rem, so with large letters a tile takes a line of its own instead of spilling over its edge. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-2">
        {modes.map((m) => (
          <button key={m.mode} type="button" onClick={() => void model.choose(m.mode)} className="flex min-h-[96px] min-w-0 flex-col items-start gap-1 rounded-xl border px-2.5 py-2.5 text-left active:opacity-70" style={{ borderColor: 'var(--color-control-border)' }}>
            <span style={dim}><Icon name={m.icon} size={20} /></span>
            <span className="text-sm font-medium leading-snug" style={ink}>{m.name}</span>
            <span className="text-xs leading-snug" style={dim}>{m.sub}</span>
          </button>
        ))}
      </div>
      {/* Your own way asks no place, so it stands apart from the three that do, and outside their grid: a row across it
          would keep empty columns open. */}
      <button type="button" onClick={onWithout} className="-mt-1 flex min-h-[52px] min-w-0 items-center gap-3 rounded-xl border px-2.5 py-2 text-left active:opacity-70" style={{ borderColor: 'var(--color-control-border)' }}>
        <span className="shrink-0" style={dim}><Icon name="lopen" size={20} /></span>
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="text-sm font-medium leading-snug" style={ink}>{text.without.name}</span>
          <span className="text-xs leading-snug" style={dim}>{text.without.line}</span>
        </span>
      </button>
      {more}
    </PanelCard>
  );
}

function Failed({ lines, again, onAgain, onPlace }: { lines: string[]; again: string; onAgain: () => void; onPlace?: () => void }) {
  return (
    <PanelCard className="flex flex-col gap-3">
      <div role="status" className="flex flex-col gap-1">
        {lines.map((line) => <p key={line} className="text-sm leading-snug" style={ink}>{line}</p>)}
      </div>
      <div className="flex gap-2">
        <SecondaryButton tone="ink" onClick={onAgain}>{again}</SecondaryButton>
        {onPlace && <SecondaryButton tone="ink" onClick={onPlace}>{routeStartText.otherPlace}</SecondaryButton>}
      </div>
    </PanelCard>
  );
}

/** `line`: what the training asks of a loop, "5 km". Nothing with a loop on the map. */
export function StartTile({ model, line, eyebrow, searchOn, declined, showLoop, onSearch, onDecline, onWithout, onPlace, onRoute }: {
  model: RouteSearchModel;
  line: string;
  eyebrow: string;
  searchOn: boolean;
  declined: boolean;
  showLoop: boolean;
  onSearch: () => void;
  onDecline: () => void;
  // Your own way, without a route.
  onWithout: () => void;
  // To the page where you choose where you live.
  onPlace: () => void;
  // Opens the screen with the map and the places.
  onRoute: () => void;
}) {
  const { stage } = model;
  const { briefing, panel } = routeWayText;
  if (stage === 'no-place') return <Failed lines={[briefing.noPlace]} again={briefing.choosePlace} onAgain={onPlace} />;
  if (stage === 'reading') return null;
  if (declined || !searchOn) {
    return (
      <PanelCard className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className={TITLE} style={ink}>{text.search.title}</p>
          <p className="text-sm leading-snug" style={dim}>{briefing.training(line)}</p>
        </div>
        <span className="flex shrink-0"><SecondaryButton tone="ink" onClick={onSearch}>{briefing.search}</SecondaryButton></span>
      </PanelCard>
    );
  }
  if (stage === 'first-question') return <WhereQuestion model={model} target={model.trainingTarget} onDecline={onDecline} onWithout={onWithout} eyebrow={eyebrow} />;
  // The search itself is on the map.
  if (stage === 'searching') return null;
  if (stage === 'ask') return model.ask ? <Failed lines={[model.ask.line]} again={panel.again} onAgain={model.retryHere} onPlace={onRoute} /> : null;
  if (stage === 'offline' || stage === 'timeout') return <Failed lines={[model.failLine || (stage === 'timeout' ? routeStartText.noRouteInTime : '')].filter(Boolean)} again={panel.again} onAgain={model.retry} onPlace={onRoute} />;
  if (!showLoop || !model.plans || model.okStyles.length > 0) return null;
  const { plans, order, target } = model;
  return <Failed lines={loopFailures(plans, order, target.ascentM < MIN_ASCENT_TARGET_M, target).map((f) => (f.style ? `${ROUTE_STYLE_NAME[f.style]}: ${f.text}` : f.text))} again={briefing.retry} onAgain={model.retry} onPlace={onRoute} />;
}
