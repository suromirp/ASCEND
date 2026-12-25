// A cell as wide as the longest text of its column, so the bars beside it start and end together. The width follows the
// letters, also when the phone makes them larger; a width in pixels does not.
import type { CSSProperties, ReactNode } from 'react';

export function SameWidth({ widest, className = '', style, children }: { widest: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <span className={`relative grid shrink-0 whitespace-nowrap ${className}`} style={style}>
      <span className="[grid-area:1/1]">{children}</span>
      <span aria-hidden="true" className="invisible [grid-area:1/1]">{widest}</span>
    </span>
  );
}
