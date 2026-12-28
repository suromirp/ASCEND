import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { Advice } from '../../engine/today/adviceShared';
import { planEndDay } from '../../engine/planning/programLayout';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks } from '../../engine/running/raceBlock';
import { acceptedLeadIn, resolveRaceLeadInMode } from '../../engine/running/raceLeadIn';
import { raceCard } from '../../engine/planning/planUpdateOffer';
import { racesAhead } from '../../engine/running/raceBuildUpOffer';
import { RACE_BUILD_UP_ID, raceLeadInAdvice, withRaceBuildUp } from '../../engine/running/raceLeadInOffer';
import { steadyDays } from '../../engine/running/steadyRuns';
import { ROAD_HERE, ROAD_PACE_SENTENCE, ROAD_TITLE, type RaceRoad } from '../../engine/running/raceRoad';
import { mayPropose } from '../../engine/week/dayRules';
import { racePrepText } from '../../text/racePrep';
import { todayISO } from '../../utils/dates';
import { SettingsLinkRow } from '../settings/SettingsLink';
import { useAdviceAccept } from '../today/useAdviceAccept';
import { TextButton } from '../core/TextButton';
import { Card, Eyebrow, StatusPill } from '../core/ui';

const dim = { color: 'var(--color-ink-dim)' };

export function RaceRoadCard({ road }: { road: RaceRoad }) {
  const offer = useLeadInOffer(road);
  // Kept after the tap: Akkoord takes the offer away, and the sheet and its outcome have to stay.
  const [asked, setAsked] = useState<Advice | null>(null);
  const again = asked ?? offer;

  return (
    <Card className="flex flex-col gap-3">
      <Eyebrow>{ROAD_TITLE}</Eyebrow>
      <ol className="flex flex-col">
        {road.parts.map((p) => (
          <li key={p.key} className="flex flex-col gap-1 border-t py-2.5 first:border-t-0 first:pt-0" style={{ borderColor: 'var(--color-card-border)' }} aria-current={p.here ? 'step' : undefined}>
            {p.here && <span className="self-start"><StatusPill tone="status">{ROAD_HERE}</StatusPill></span>}
            <p className="text-sm leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{p.text}</p>
            {p.detail && <p className="text-sm leading-snug tabular-nums" style={dim}>{p.detail}</p>}
          </li>
        ))}
      </ol>
      {road.weekLoad && <p className="text-sm leading-snug" style={dim}>{road.weekLoad}</p>}
      {road.notes.map((n) => <p key={n} className="text-sm leading-snug" style={dim}>{n}</p>)}
      {road.block.targetMinutes !== undefined && <p className="text-sm leading-snug" style={dim}>{ROAD_PACE_SENTENCE}</p>}
      {again && <AskLeadInAgain advice={again} offered={!!offer} onAsk={() => setAsked(again)} />}
      {road.plainPlan && <SettingsLinkRow page="planning" row="aanloop-wedstrijd" label={racePrepText.road.off} />}
    </Card>
  );
}

// The lead-in he can still ask for: the proposal of Vandaag without the answer he gave before. Null when it
// stands on Vandaag already, or while the proposal for a third run stands there: that one changes the days first.
function useLeadInOffer(road: RaceRoad): Advice | null {
  const { trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, program, goalEngineConfig, advice, answeredApartIds } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    if (!mayPropose(today, settings.illnessEpisodes) || advice.some((a) => a.planUpdate === 'run')) return null;
    const anchor = planEndDay(trainingGoals, goalMilestones, today, settings.afterMainGoal, settings);
    const [offer] = raceLeadInAdvice({
      blocks: raceBlocks(trainingGoals, undefined, anchor, today, { raceBuildUp: settings.raceBuildUp, calmGoalDays: settings.calmGoalDays }), anchor, today,
      mode: resolveRaceLeadInMode(settings.raceLeadInMode), register: acceptedLeadIn(settings.raceLeadIn, trainingGoals, today), planned: plannedSessions, templates,
      after: afterGoalWindows(trainingGoals, undefined, anchor, today, settings),
      days: steadyDays({ settings, logs: sessionLogs, program, config: goalEngineConfig }),
    });
    if (!offer || offer.raceLeadIn?.goalId !== road.block.goalId || advice.some((a) => a.id === offer.id)) return null;
    // The build-up rides along again, unless you answered that one by itself.
    const both = !answeredApartIds.has(RACE_BUILD_UP_ID) && raceCard({ settings, goals: trainingGoals, milestones: goalMilestones, logs: sessionLogs, templates, program, planned: plannedSessions, today }).length > 0;
    return both ? withRaceBuildUp(offer, racesAhead({ goals: trainingGoals, today }).length) : offer;
  }, [trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, program, goalEngineConfig, advice, answeredApartIds, today, road.block.goalId]);
}

// His own tap opens the same proposal with Akkoord; nothing is stored before that.
function AskLeadInAgain({ advice, offered, onAsk }: { advice: Advice; offered: boolean; onAsk: () => void }) {
  const { horizon, accept } = useAdviceAccept(advice);
  return (
    <>
      {offered && (
        <TextButton className="self-start" disabled={horizon.busy} icon="verder" onClick={() => { onAsk(); void accept(false); }}>
          {horizon.busy ? racePrepText.busy : racePrepText.again}
        </TextButton>
      )}
      {horizon.note && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }} role="status">{horizon.note}</p>}
      {horizon.sheet}
    </>
  );
}
