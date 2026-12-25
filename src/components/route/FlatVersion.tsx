// The flat version of a training with climb, under the advice line of the Briefing: the offer when the hills are not
// here, and after Akkoord what you keep and miss with the way back. engine/running/flatVersion.ts decides and names.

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
import { Eyebrow } from '../core/ui';
import { RouteAscentAsk } from './RouteClimbRows';
import type { RouteSearchModel } from './search/routeSearchModel';

// Saving waits at most this long, then shows an outcome.
const SAVE_MS = 8000;
const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

// The hill dashed, the flat path drawn: what changes, before you read it.
function FlatSketch() {
  return (
    <svg viewBox="0 0 320 36" preserveAspectRatio="none" className="h-9 w-full" fill="none" aria-hidden="true">
      <path d="M1 31C58 31 95 5 160 5s102 26 159 26" vectorEffect="non-scaling-stroke" stroke="var(--color-ink-dim)" strokeWidth="1.5" strokeDasharray="3 5" strokeLinecap="round" />
      <path d="M1 31h318" vectorEffect="non-scaling-stroke" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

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
    <div ref={box} className="mt-2 flex flex-col gap-1" role="group" aria-label={text.title} data-flat-version="chosen">
      <Facts facts={facts} />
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

export function FlatVersion({ template, sessionId, date, minutes, ownKey, advice, model, onRevealed, onAccept, onUndo }: {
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
}) {
  const { settings, trainingGoals, goalMilestones, sessionLogs } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!sessionId) return null;
  const chosen = isFlatWay(ownKey);
  // A loop here with some climb comes first: less climb is still more than none. The ways to reach the rest are in the
  // advice above and in the route sheet.
  const pain = runningPain(sessionLogs, todayISO());
  const ascent = ownKey || (pain && model.ascent?.view.kind === 'offer') ? undefined : model.ascent;
  if (ascent) return <div className="mb-3 mt-2"><RouteAscentAsk ascent={ascent.view.kind === 'offer' ? { ...ascent, view: { ...ascent.view, ways: [] } } : ascent} /></div>;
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
    <div className="mb-3 mt-2 flex flex-col gap-2 rounded-xl border px-3 pb-1 pt-3" style={{ borderColor: 'var(--color-card-border)' }} role="group" aria-label={text.title} data-flat-version="offer">
      <Eyebrow tone="var(--color-ink-dim)">{text.title}</Eyebrow>
      <FlatSketch />
      <p className="text-balance text-base leading-snug" style={ink}>{(hillNamed ? text.hillToo : text.question)(minutesText(minutes))}</p>
      <Facts facts={facts} />
      {facts.effort && <p className="text-sm leading-snug" style={dim}>{facts.effort}</p>}
      {facts.goal && <p className="text-sm leading-snug" style={dim}>{facts.goal}</p>}
      {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{text.failed}</p>}
      <div className="flex gap-2">
        <TextButton tone="ink" disabled={busy} onClick={() => onAccept(way)}>{text.accept}</TextButton>
        <TextButton tone="dim" disabled={busy} onClick={() => void later(sessionId)}>{text.later}</TextButton>
      </div>
    </div>
  );
}
