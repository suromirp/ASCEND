// On a GR5 stage day: the kilometres left to the end and the next place. Only with location on
// and stage coordinates. The position stays in the memory of this screen, nothing is saved. The
// stage and track come from OpenStreetMap, so the line credits it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useTripPlan } from '../../state/useTripPlan';
import { GR5_STAGES } from '../../data/gr5Stages';
import { GR5_OSM_ATTRIBUTION, GR5_OSM_LICENSE_URL, loadGr5Tracks, withTrack, type Gr5Track } from '../../data/gr5Tracks';
import { stageRouteOf } from '../../engine/route/trekStages';
import { mainGoal } from '../../engine/goals/mainGoal';
import { buildItinerary, walkDayOn } from '../../engine/route/routePlan';
import { locationEnabled, stageLocateFailureText } from '../../engine/settings/locationSetting';
import { stageHasCoords, stagePosition, stagePositionText, type StagePosition } from '../../engine/route/stagePosition';
import { updatedLabel } from '../../engine/weather/weather';
import { locateIfGranted, locateOnce } from '../../storage/settings/locationSwitch';
import { todayISO } from '../../utils/dates';
import { Card, Eyebrow } from '../core/ui';
import { TextButton } from '../core/TextButton';

// The position stays in memory and the outcome is calculated per render, so a track arriving
// later improves the measurement without asking again.
interface Located { lat: number; lon: number; accuracyM?: number }
type Shown = { kind: 'busy' } | { kind: 'idle' } | { kind: 'ok'; pos: Located; at: string } | { kind: 'fail'; text: string };

// The gate: the stage plan is read only when everything is right, so Today does no work
// otherwise.
export function StagePositionLine() {
  const { settings, trainingGoals, goalMilestones } = useAppData();
  const goal = mainGoal(trainingGoals, goalMilestones, 'live');
  const startDate = stageRouteOf(goal, settings.stageRoutes) === 'gr5' ? goal?.targetDate : undefined;
  if (!startDate || !locationEnabled(settings) || !GR5_STAGES.some(stageHasCoords)) return null;
  return <StagePositionCard startDate={startDate} />;
}

function StagePositionCard({ startDate }: { startDate: string }) {
  const { plan, loaded } = useTripPlan();
  const today = todayISO();
  const day = useMemo(() => (loaded ? walkDayOn(buildItinerary(plan, startDate), today) : undefined), [loaded, plan, startDate, today]);
  const hasCoords = !!day && day.stages.every(stageHasCoords);
  const [shown, setShown] = useState<Shown>({ kind: 'busy' });
  // The OSM track; until it loads (or if it fails) the line measures in a straight line.
  const [tracks, setTracks] = useState<Record<string, Gr5Track>>({});
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    void loadGr5Tracks().then((loadedTracks) => {
      if (alive.current) setTracks(loadedTracks);
    });
    return () => {
      alive.current = false;
    };
  }, []);

  const stages = useMemo(() => day?.stages.map((s) => withTrack(s, tracks)), [day, tracks]);
  // Asks your position and sets nothing synchronously, so an effect may call it. On its own only
  // with existing permission; the button always asks.
  const hasStages = !!stages;
  const locate = useCallback((auto: boolean) => {
    if (!hasStages) return;
    void (auto ? locateIfGranted() : locateOnce()).then((result) => {
      if (!alive.current) return;
      if (result.status === 'skipped') {
        setShown({ kind: 'idle' });
        return;
      }
      if (result.status === 'failed') {
        setShown({ kind: 'fail', text: stageLocateFailureText(result.reason) });
        return;
      }
      setShown({ kind: 'ok', pos: result.position, at: new Date().toISOString() });
    });
  }, [hasStages]);
  const position: StagePosition | undefined = useMemo(
    () => (shown.kind === 'ok' && stages ? stagePosition(stages, shown.pos, shown.pos.accuracyM) : undefined),
    [shown, stages],
  );

  const dayNumber = day?.dayNumber;
  useEffect(() => {
    if (hasCoords) locate(true);
  }, [hasCoords, dayNumber, locate]);
  const again = () => {
    setShown({ kind: 'busy' });
    locate(false);
  };

  if (!day || !hasCoords) return null;
  return (
    <Card className="flex flex-col gap-1">
      <Eyebrow>Op je etappe, {day.from} naar {day.to}</Eyebrow>
      {shown.kind === 'busy' && <p className="text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>Je plek wordt bepaald. Dit duurt hoogstens tien seconden.</p>}
      {shown.kind === 'idle' && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Je plek wordt pas gevraagd als jij erom vraagt. Tik op Opnieuw bepalen om te zien hoever je nog moet.</p>}
      {shown.kind === 'ok' && position && (
        <>
          <p className="text-sm leading-relaxed tabular-nums" role="status" style={{ color: 'var(--color-ink)' }}>{stagePositionText(position)}</p>
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
            Je plek, {updatedLabel(shown.at)}. Die blijft alleen op dit scherm en wordt nergens bewaard.
          </p>
        </>
      )}
      {shown.kind === 'ok' && !position && <p className="text-sm leading-relaxed" role="status" style={{ color: 'var(--color-warning)' }}>{stageLocateFailureText('away')}</p>}
      {shown.kind === 'fail' && <p className="text-sm leading-relaxed" role="status" style={{ color: 'var(--color-warning)' }}>{shown.text}</p>}
      {shown.kind !== 'busy' && (
        <TextButton className="self-start" onClick={again}>Opnieuw bepalen</TextButton>
      )}
      <a href={GR5_OSM_LICENSE_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center self-start text-xs underline underline-offset-2" style={{ color: 'var(--color-ink-dim)' }}>Route {GR5_OSM_ATTRIBUTION}</a>
    </Card>
  );
}
