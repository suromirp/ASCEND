// What to wear as small pictures: a tinted shape with a line around it, in the colour of the text. The parts a runner
// tells clothes apart by carry the picture: the length of a sleeve and of a leg.

import type { ReactNode } from 'react';
import type { WearItem } from '../../engine/weather/clothing';

const SHORT_SLEEVES = 'M9 3.5 4.5 5.5 2.5 10l3 1.5L7 10v10.5h10V10l1.5 1.5 3-1.5-2-4.5L15 3.5a3 3 0 0 1-6 0Z';
const LONG_SLEEVES = 'M9 3.5 5 5.2 2.2 17l3 .9L7 11v9.5h10V11l1.8 6.9 3-.9L19 5.2l-4-1.7a3 3 0 0 1-6 0Z';
const LONG_LEGS = 'M7.5 3h9l.8 18h-3.5L12 8.8 10.2 21H6.7Z';
const LOOSE_LEGS = 'M6.5 3h11l1.5 18h-5L12 9.5 10 21H5Z';
const GLOVE = 'M8 21v-7.5L5 11.2a1.4 1.4 0 0 1 1.8-2.1L8.5 10V5a1.3 1.3 0 0 1 2.6 0 1.3 1.3 0 0 1 2.6 0 1.3 1.3 0 0 1 2.6.6V21Z';

const Shape = ({ d, children }: { d: string; children?: ReactNode }) => (
  <>
    <path d={d} fill="currentColor" fillOpacity="var(--pic-light, 0.4)" />
    {children}
  </>
);
const jacket = <Shape d={LONG_SLEEVES}><path d="M12 6.5v14" /></Shape>;
const layer = <Shape d={LONG_SLEEVES}><path d="M12 6.5v14M9.5 14v2M14.5 14v2" /></Shape>;
// Two lines across the chest: the warm shirt beside the thin one.
const thermal = <Shape d={LONG_SLEEVES}><path d="M7 13h10M7 16.5h10" /></Shape>;
const wetJacket = <Shape d={LONG_SLEEVES}><path d="M12 6.5v14M9.4 12.5v1.6M14.6 15v1.6" /></Shape>;

const SHAPES: Record<WearItem, ReactNode> = {
  airyShirt: <Shape d="M8.5 3.5v3.8L6.5 10v10.5h11V10l-2-2.7V3.5a3.5 3.5 0 0 1-7 0Z" />,
  shortSleeves: <Shape d={SHORT_SLEEVES} />,
  thinLongSleeves: <Shape d={LONG_SLEEVES} />,
  thermalLongSleeves: thermal,
  thermal,
  thinMidLayer: layer,
  warmMidLayer: layer,
  windproofLayer: jacket,
  windJacket: jacket,
  warmUpJacket: jacket,
  rainJacket: wetJacket,
  shorts: <Shape d="M5.5 5.5h13L20 16.5h-6.2L12 11.5l-1.8 5H4Z" />,
  longTights: <Shape d={LONG_LEGS} />,
  linedTights: <Shape d={LONG_LEGS}><path d="M8.2 13h2M13.8 13h2M8 16.5h1.8M14.2 16.5H16" /></Shape>,
  longTrousers: <Shape d={LOOSE_LEGS} />,
  secondLegLayer: <Shape d={LOOSE_LEGS}><path d="M8 13h1.8M14.2 13H16M7.6 16.5h1.8M14.6 16.5h1.8" /></Shape>,
  rainCap: <Shape d="M4 15a7.5 7.5 0 0 1 14-3.8L21.5 15Z" />,
  headband: <Shape d="M4 10.5c4-2.6 12-2.6 16 0V15c-4-2.4-12-2.4-16 0Z" />,
  hatOverEars: <Shape d="M5 15a7 7 0 0 1 14 0v4H5Z"><path d="M5 15.5h14M12 8V5.5" /></Shape>,
  glovesThin: <Shape d={GLOVE} />,
  glovesWarm: <Shape d={GLOVE}><path d="M8 17.5h8.3" /></Shape>,
};

export function WearIcon({ item, size = 22 }: { item: WearItem; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {SHAPES[item]}
    </svg>
  );
}

// Something that lights up in a headlight: a vest with two bands.
export function ReflectiveIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <Shape d="M8.5 3.5v3.8L6.5 10v10.5h11V10l-2-2.7V3.5a3.5 3.5 0 0 1-7 0Z"><path d="M6.5 13.5h11M6.5 16.5h11" /></Shape>
    </svg>
  );
}
