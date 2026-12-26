// Under the chosen loop: daylight, the elevation profile, the surface and where you can bail
// out. Everything comes from the loop itself and nothing leaves the phone. The profile is ink
// with amber for steep parts, never mint: mint is the loop on the map.

import { useState } from 'react';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { useAppData } from '../../state/AppDataContext';
import { backLine, bailLine, bailPoint, elevationProfile, surfaceLine } from '../../engine/route/routeInfo';
import { loopMinutes } from '../../engine/route/planner/proposalText';
import { roundStart } from '../../engine/route/routeTarget';
import { todayISO } from '../../utils/dates';

const dim = { color: 'var(--color-ink-dim)' };

function utcOffsetOn(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return -new Date(y, m - 1, d, 12).getTimezoneOffset();
}

// `compact` is the Briefing, with the map low so it stays above the fold: only the lines. The
// bail point is then the number next to the distance.
export function RouteInfo({ proposal, target, date, compact = false }: { proposal: RouteProposal; target: RouteTarget; date: string; compact?: boolean }) {
  const { settings } = useAppData();
  const [now] = useState(() => new Date());
  const start = proposal.points[0];
  const back = start
    ? backLine({
      date,
      today: todayISO(),
      nowMin: now.getHours() * 60 + now.getMinutes(),
      durationMin: loopMinutes(proposal, target),
      place: roundStart(start),
      utcOffsetMin: utcOffsetOn(date),
      enabled: settings.routeBackBeforeDark !== false,
    })
    : undefined;
  const profile = compact ? undefined : elevationProfile(proposal);
  const surface = compact ? undefined : surfaceLine(proposal.points);
  const bail = compact ? undefined : bailLine(bailPoint(proposal));
  if (!back && !profile && !surface && !bail) return null;

  return (
    <div className="flex flex-col gap-1">
      {profile?.kind === 'profile' && (
        <svg
          viewBox={`0 0 ${profile.width} ${profile.height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`Hoogteprofiel van de lus. ${profile.line}`}
          className="block w-full"
          style={{ height: profile.height }}
        >
          {profile.segments.map((s, i) => (
            <line
              key={i}
              x1={s.x1}
              y1={s.y1}
              x2={s.x2}
              y2={s.y2}
              stroke={s.steep ? 'var(--color-warning)' : 'var(--color-ink-dim)'}
              strokeWidth={2}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      )}
      {profile && <p className="text-xs leading-snug" style={dim}>{profile.line}</p>}
      {surface && <p className="text-xs leading-snug" style={dim}>{surface}</p>}
      {bail && <p className="text-xs leading-snug" style={dim}>{bail}</p>}
      {back && <p className="text-xs leading-snug" style={dim}>{back}</p>}
    </div>
  );
}
