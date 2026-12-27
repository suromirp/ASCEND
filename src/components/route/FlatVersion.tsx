// The flat version of a training with climb, under the advice line of the Briefing: the offer when the hills are not
// here, as one small line, and after Akkoord what you keep and miss with the way back. engine/running/flatVersion.ts decides and names.

import { useEffect, useRef, useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { hasMountainGoal } from '../../engine/forge/muscles/mountainMuscles';
import { flatFacts, flatOffer, type FlatFacts } from '../../engine/running/flatVersion';
import { declineAscent } from '../../engine/running/ascentAsk';
import { askedAscent } from '../../engine/route/planner/planInput';
import { minutesText } from '../../engine/route/planner/runTime';
import { runningPain, type PlaceAdvice } from '../../engine/route/placeAdvice';
import { hillyRaceGoal } from '../../engine/route/placeAdviceUi';
import { isFlatWay } from '../../data/modalities';
import { saveAscentAsk } from '../../storage/running/ascentAsk';
import { flatVersionText as text } from '../../text/flatVersion';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { Icon } from '../core/icons';
import { TextButton } from '../core/TextButton';
import { briefingText } from '../../text/briefing';
import { formatNumberNL } from '../../utils/number';
import { OfferTile, PanelCard } from '../today/briefing/PanelParts';
import type { RouteSearchModel } from './search/routeSearchModel';

// Saving waits at most this long, then shows an outcome.
const SAVE_MS = 8000;
const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

function FactColumn({ title, facts, kept }: { title: string; facts: string[]; kept: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-xs leading-snug" style={dim}>{title}</p>
      <ul>
        {facts.map((f) => (
          <li key={f} className="flex items-center gap-2 py-0.5 text-sm leading-snug" style={kept ? ink : dim}>
            <span className="shrink-0" aria-hidden><Icon name={kept ? 'vinkje' : 'sluiten'} size={16} /></span>
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}

// What you keep and what you miss, beside each other.
function Facts({ facts }: { facts: FlatFacts }) {
  return (
    <div className="flex gap-3">
      <FactColumn title={text.keep} facts={facts.keep} kept />
      <FactColumn title={text.miss} facts={facts.miss} kept={false} />
    </div>
  );
}

// `onRevealed`: only just after Akkoord. The parts above it change then, so it brings itself back into view, once.
function FlatChosen({ facts, onUndo, onRevealed }: { facts: FlatFacts; onUndo: () => void; onRevealed?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!onRevealed) return;
    box.current?.scrollIntoView({ block: 'center' });
    onRevealed();
  }, [onRevealed]);
  return (
    <div ref={box} className="flex flex-col gap-1 rounded-2xl border p-4" role="group" aria-label={text.title} data-flat-version="chosen" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      <Facts facts={facts} />
      {facts.effort && <p className="text-sm leading-snug" style={dim}>{facts.effort}</p>}
      {facts.goal && <p className="text-sm leading-snug" style={dim}>{facts.goal}</p>}
      <div><TextButton tone="ink" onClick={onUndo}>{text.undo}</TextButton></div>
    </div>
  );
}

// Above a saved route: the flat version stays named with its way back, and a route of the other version says so.
export function FlatSaved({ template, chosen, mismatch, onUndo, onOther }: { template: SessionTemplate; chosen: boolean; mismatch: string | undefined; onUndo: () => void; onOther: () => void }) {
  return (
    <>
      {chosen && <FlatChosen facts={flatFacts(template, false)} onUndo={onUndo} />}
      {mismatch && <button type="button" onClick={onOther} className="min-h-[44px] text-left text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{mismatch}</button>}
    </>
  );
}

export function FlatVersion({ template, sessionId, date, minutes, ownKey, advice, model, onRevealed, onAccept, onUndo, onOther }: {
  template: SessionTemplate;
  // Without a planned training there is nothing to keep the choice with.
  sessionId: string | undefined;
  date: string;
  minutes: number;
  // The way you chose yourself, when it is not the advice.
  ownKey: string | undefined;
  advice: PlaceAdvice | undefined;
  model: RouteSearchModel;
  // Akkoord was tapped just now.
  onRevealed?: () => void;
  onAccept: (way: string) => void;
  onUndo: () => void;
  // To the screen with the map and the places, for a place that does give the climb.
  onOther: () => void;
}) {
  const { settings, trainingGoals, goalMilestones, sessionLogs } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const chosen = isFlatWay(ownKey);
  if (!sessionId) return null;
  // A loop here with some climb comes first: less climb is still more than none. The ways to reach the rest are in the
  // advice above and in the route sheet.
  const pain = runningPain(sessionLogs, todayISO());
  const ascent = ownKey || (pain && model.ascent?.view.kind === 'offer') ? undefined : model.ascent;
  if (ascent) return <ClimbOffer ascent={ascent} onOther={onOther} />;
  const way = chosen
    ? undefined
    : flatOffer({ template, target: model.trainingTarget, advice, bestAscentM: model.bestAscentM, ownWay: !!ownKey, pain, ask: model.ascentChoice, enabled: settings.routeAscentAsk !== false });
  if (!chosen && !way) return null;
  const hillNamed = advice?.kind === 'advice' && advice.spot !== undefined;
  const facts = flatFacts(template, hillyRaceGoal(trainingGoals) || hasMountainGoal(trainingGoals, goalMilestones));
  if (!way) return <FlatChosen facts={facts} onUndo={onUndo} onRevealed={onRevealed} />;
  async function later(id: string) {
    setBusy(true);
    setFailed(false);
    const ok = await withTimeout(saveAscentAsk(id, declineAscent(date, askedAscent(model.trainingTarget))), SAVE_MS).catch(() => false);
    setBusy(false);
    if (!ok) setFailed(true);
  }
  return (
    // One line and its two answers: what you keep and miss comes after Akkoord, and Vlak is a tile where you choose.
    <OfferTile name="vlakke-versie" icon="omhoog" title={hillNamed ? briefingText.flat.hillToo : briefingText.flat.title} decline={text.later} accept={text.accept} busy={busy} problem={failed ? text.failed : null} onDecline={() => void later(sessionId)} onAccept={() => onAccept(way)}>
      <p>{briefingText.flat.line(minutesText(minutes))}</p>
    </OfferTile>
  );
}

// Less climb for this training because the area does not give more; after Akkoord the line with the way back.
function ClimbOffer({ ascent, onOther }: { ascent: NonNullable<RouteSearchModel['ascent']>; onOther: () => void }) {
  const { view } = ascent;
  if (view.kind === 'lowered') {
    return (
      <PanelCard className="flex items-center justify-between gap-3">
        <p role="status" className="min-w-0 text-sm leading-snug" style={dim}>{view.line}</p>
        <span className="shrink-0"><TextButton tone="ink" onClick={ascent.undo}>{briefingText.climb.undo}</TextButton></span>
      </PanelCard>
    );
  }
  return (
    <OfferTile name="hoogtemeters" icon="omhoog" title={briefingText.climb.title} decline={briefingText.climb.later} accept={briefingText.climb.accept} onDecline={ascent.later} onAccept={ascent.accept} link={<div className="-my-2"><TextButton tone="dim" icon="verder" data-sheet-from="" onClick={onOther}>{briefingText.climb.other}</TextButton></div>}>
      <p>{briefingText.climb.question(formatNumberNL(view.to, 0), formatNumberNL(view.from, 0))}</p>
    </OfferTile>
  );
}
