// A search that failed, in the panel where the route stands: one line, "Opnieuw", and the route you had.

import type { RouteTarget } from '../../../models/route';
import { TextButton } from '../../core/TextButton';
import type { RouteLike } from '../../../engine/route/startTray';
import { routeStartText as text } from '../../../text/routeStart';
import { Facts } from './RouteBlock';

export function FailedBlock({ line, route, target, onRetry }: { line: string; route: RouteLike; target: RouteTarget; onRetry: () => void }) {
  return (
    <div className="flex min-h-[150px] flex-col justify-center gap-1 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-raised)' }}>
      <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{line}</p>
      <div><TextButton tone="dim" style={{ color: 'var(--color-ink)' }} onClick={onRetry}>{text.again}</TextButton></div>
      <Facts proposal={route} target={target} />
    </div>
  );
}
