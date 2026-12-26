// "You are back around this time, the sun sets then": only for today, when you would be out until dusk.

import { useState } from 'react';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { useAppData } from '../../state/AppDataContext';
import { backLine } from '../../engine/route/routeInfo';
import { loopMinutes } from '../../engine/route/planner/proposalText';
import { roundStart } from '../../engine/route/routeTarget';
import { todayISO } from '../../utils/dates';

function utcOffsetOn(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return -new Date(y, m - 1, d, 12).getTimezoneOffset();
}

export function useBackLine(proposal: Pick<RouteProposal, 'points' | 'distanceM' | 'ascentM'> | undefined, target: RouteTarget, date: string): string | undefined {
  const { settings } = useAppData();
  const [now] = useState(() => new Date());
  const start = proposal?.points[0];
  if (!proposal || !start) return undefined;
  return backLine({
    date,
    today: todayISO(),
    nowMin: now.getHours() * 60 + now.getMinutes(),
    durationMin: loopMinutes(proposal, target),
    place: roundStart(start),
    utcOffsetMin: utcOffsetOn(date),
    enabled: settings.routeBackBeforeDark !== false,
  });
}
