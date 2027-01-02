// Under the chosen loop: daylight, the elevation profile, the surface and where you can bail
// out. Everything comes from the loop itself and nothing leaves the phone. The profile is ink
// with amber for steep parts, never mint: mint is the loop on the map.

import type { RouteProposal, RouteTarget } from '../../models/route';
import { routeWayText } from '../../text/routeWay';
import { useBackLine } from './useBackLine';
import { bailLine, bailPoint, elevationProfile, surfaceLine, unpavedShare } from '../../engine/route/routeInfo';

const dim = { color: 'var(--color-ink-dim)' };

// `compact` is the Briefing, with the map low so it stays above the fold: only the lines. The
// bail point is then the number next to the distance.
// `band`: the surface also as a bar, unpaved in ink and paved in the track colour.
export function RouteInfo({ proposal, target, date, compact = false, noBack = false, band = false, flatLine = true }: { proposal: RouteProposal; target: RouteTarget; date: string; compact?: boolean; noBack?: boolean; band?: boolean; flatLine?: boolean }) {
  const dark = useBackLine(proposal, target, date);
  const back = noBack ? undefined : dark;
  const profile = compact ? undefined : elevationProfile(proposal);
  const surface = compact ? undefined : surfaceLine(proposal.points);
  const bail = compact ? undefined : bailLine(bailPoint(proposal));
  const unpaved = band && surface ? unpavedShare(proposal.points) : undefined;
  if (!back && !profile && !surface && !bail) return null;

  return (
    <div className="flex flex-col gap-1">
      {/* Over a hill the same line already stands in the card above. */}
      {profile?.kind === 'profile' && !proposal.hill && (
        <svg
          viewBox={`0 0 ${profile.width} ${profile.height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={routeWayText.details.profileAria(profile.line)}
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
      {profile && (flatLine || profile.kind === 'profile') && <p className="text-xs leading-snug" style={dim}>{profile.line}</p>}
      {unpaved !== undefined && (
        <span aria-hidden data-surface-band="" className="flex h-2 overflow-hidden rounded-full" style={{ background: 'var(--color-track)' }}>
          <span style={{ width: `${unpaved}%`, background: 'var(--color-ink-dim)' }} />
        </span>
      )}
      {surface && <p className="text-xs leading-snug" style={dim}>{surface}</p>}
      {bail && <p className="text-xs leading-snug" style={dim}>{bail}</p>}
      {back && <p className="text-xs leading-snug" style={dim}>{back}</p>}
    </div>
  );
}
