// A search that failed, or a position that did not come, in the panel where the route stands: one line, "Opnieuw", the way back to the place that had
// a route, and the numbers of the route you still have here.

import type { RouteTarget } from '../../../models/route';
import { TextButton } from '../../core/TextButton';
import { SecondaryButton } from '../../core/ui';
import type { RouteLike } from '../../../engine/route/startTray';
import { routeStartText as text } from '../../../text/routeStart';
import { Facts } from './RouteBlock';

export function FailedBlock({ line, old, back, target, onRetry, more }: { line: string; old?: RouteLike; back?: { name: string; go: () => void }; target: RouteTarget; onRetry: () => void; more?: () => void }) {
  return (
    <div className="flex min-h-[150px] flex-col justify-center gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{line}</p>
      <div className="flex"><SecondaryButton onClick={onRetry}>{text.again}</SecondaryButton></div>
      {back && <div><TextButton tone="dim" onClick={back.go}>{back.name}</TextButton></div>}
      {more && <div><TextButton tone="dim" icon="verder" onClick={more}>{text.more}</TextButton></div>}
      {old && <Facts proposal={old} target={target} />}
    </div>
  );
}
