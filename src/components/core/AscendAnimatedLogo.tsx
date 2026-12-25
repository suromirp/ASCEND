import { useId } from 'react';

// The shapes follow public/icon.svg (96 by 96). The steps of the motion are in `.alogo-*` in index.css.
// `ambient` adds the loop of the opening screen: it exists only as long as this element is on screen, so it goes away
// with that screen. `animate={false}` shows only the end state. The ids get a prefix from useId(), so that two logos
// on one page do not clash.
const CREST = 'M19.07 65.86 L34 36 L39 41 L48 23 L57 41 L62 36 L76.93 65.86';
const TRAIL = 'M48 82 C40 74 40 66 47 58.5 C54 51 54 42 49.5 34 C48 31 47.6 27 48 23';

export function AscendAnimatedLogo({
  size = 200,
  withWord = true,
  animate = true,
  ambient = false,
}: {
  size?: number;
  withWord?: boolean;
  animate?: boolean;
  ambient?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const ringPaint = `alogo-ring-${uid}`;
  const mountainPaint = `alogo-mtn-${uid}`;
  const blur = `alogo-blur-${uid}`;
  const lightPaint = `alogo-light-${uid}`;
  const sparkPaint = `alogo-spark-${uid}`;

  return (
    <svg
      viewBox={withWord ? '8 9 80 100' : '8 9 80 78'}
      width={size}
      height={size * (withWord ? 1.25 : 0.975)}
      className={animate ? (ambient ? 'alogo-play alogo-ambient' : 'alogo-play') : undefined}
      style={{ overflow: 'visible' }}
      role="img"
      aria-label="ASCEND"
    >
      <defs>
        <linearGradient id={ringPaint} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--color-logo-ring-top)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-logo-ring-bottom)' }} />
        </linearGradient>
        <linearGradient id={mountainPaint} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.2" style={{ stopColor: 'var(--color-logo-mountain-top)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-logo-mountain-bottom)' }} />
        </linearGradient>
        <filter id={blur} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
        <radialGradient id={lightPaint}>
          <stop offset="0" stopOpacity="1" style={{ stopColor: 'var(--color-ink)' }} />
          <stop offset="0.35" stopOpacity="0.9" style={{ stopColor: 'var(--color-logo-path)' }} />
          <stop offset="1" stopOpacity="0" style={{ stopColor: 'var(--color-logo-path)' }} />
        </radialGradient>
        <radialGradient id={sparkPaint}>
          <stop offset="0" stopOpacity="0.9" style={{ stopColor: 'var(--color-logo-path)' }} />
          <stop offset="1" stopOpacity="0" style={{ stopColor: 'var(--color-logo-path)' }} />
        </radialGradient>
      </defs>

      {ambient && (
        <>
          <g className="alogo-glow" filter={`url(#${blur})`} aria-hidden="true">
            <circle cx="48" cy="48" r="34" fill="none" stroke={`url(#${ringPaint})`} strokeWidth="3" />
          </g>
          <g className="alogo-glow alogo-glow-late" filter={`url(#${blur})`} aria-hidden="true">
            <path d={CREST} fill="none" stroke={`url(#${ringPaint})`} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
            <path d={TRAIL} fill="none" stroke="var(--color-logo-path)" strokeWidth="3" strokeLinecap="round" />
          </g>
        </>
      )}

      <path className="alogo-mountain" d={`${CREST} A34 34 0 0 1 19.07 65.86Z`} fill={`url(#${mountainPaint})`} />
      <g className="alogo-breathe">
      <circle
        className="alogo-ring"
        cx="48"
        cy="48"
        r="34"
        fill="none"
        stroke={`url(#${ringPaint})`}
        strokeWidth="3"
        pathLength={1}
        transform="rotate(-90 48 48)"
      />
      </g>
      <path
        className="alogo-crest"
        d={CREST}
        fill="none"
        stroke={`url(#${ringPaint})`}
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
        pathLength={1}
      />
      <path
        className="alogo-path"
        d={TRAIL}
        fill="none"
        stroke="var(--color-logo-path)"
        strokeWidth="3"
        strokeLinecap="round"
        pathLength={1}
      />
      <circle className="alogo-spark" cx="48" cy="23" r="9" fill={`url(#${sparkPaint})`} aria-hidden="true" />
      <circle className="alogo-dot" cx="48" cy="23" r="4.2" fill="var(--color-logo-path)" />
      {ambient && <circle className="alogo-light" r="4.2" fill={`url(#${lightPaint})`} aria-hidden="true" />}

      {withWord && (
        <text
          className="alogo-word"
          x="48"
          y="104"
          textAnchor="middle"
          fontFamily="var(--font-display), 'Times New Roman', Cambria, Georgia, serif"
          fontSize="8.5"
          fontWeight="600"
          letterSpacing="2.2"
          fill="var(--color-ink)"
        >
          ASCEND
        </text>
      )}
    </svg>
  );
}
