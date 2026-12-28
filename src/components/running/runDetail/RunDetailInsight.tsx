import { useState } from 'react';
import { insightRows, type InsightLine } from '../../../engine/running/insight/insightModel';
import { INSIGHT_FAILED_TEXT, READING_TEXT } from '../../../engine/running/meaningCard';
import { useRunInsight } from '../useRunInsight';
import { RunInsightSheet } from '../RunInsightSheet';
import { Card, InfoButton } from '../../core/ui';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

/** The insight of this run, as in the log sheet, without the brake: looking back at an old log does not count
 * as shown. After INSIGHT_LIMIT_MS one line that it failed; nothing to say gives no card, except the reason
 * line when something could not be compared. */
export function RunDetailInsight({ logId }: { logId: string }) {
  const { insight, phase } = useRunInsight(logId, { brake: false });
  const [open, setOpen] = useState<InsightLine | null>(null);
  if (phase === 'loading') return <Card><p className="py-2 text-sm leading-snug" style={dim} role="status">{READING_TEXT}</p></Card>;
  if (phase === 'failed' || !insight) return phase === 'failed' ? <Card><p className="py-2 text-sm leading-snug" style={dim} role="status">{INSIGHT_FAILED_TEXT}</p></Card> : null;
  const rows = insightRows(insight);
  if (rows.length === 0 && !insight.note) return null;
  const notCompared = (insight.notCompared ?? []).map((n) => n.text);
  return (
    <>
      <Card className="!py-1">
        {rows.length === 0 ? (
          <p className="py-3 text-sm leading-snug" style={ink}>{insight.note}</p>
        ) : (
          rows.map((row, i) => (
            <div key={row.kind === 'line' ? row.line.topic : 'pacing'} className="flex min-h-[52px] items-start gap-3 py-2.5" style={{ borderTop: i === 0 ? undefined : '1px solid var(--color-card-border)' }}>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-sm" style={dim}>{row.kind === 'line' ? row.line.word : row.word}</span>
                <p className="text-sm leading-snug" style={ink}>{row.kind === 'line' ? row.line.text : row.text}</p>
              </div>
              {row.kind === 'line' && (
                <div className="flex min-h-[44px] min-w-[44px] items-center justify-center">
                  <InfoButton onClick={() => setOpen(row.line)} label={`Waarom: ${row.line.title}`} />
                </div>
              )}
            </div>
          ))
        )}
      </Card>
      {open && <RunInsightSheet model={open} notCompared={notCompared} onClose={() => setOpen(null)} />}
    </>
  );
}
