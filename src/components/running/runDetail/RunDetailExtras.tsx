// The blocks at the bottom of "Run in detail": form, patterns, against earlier runs and advice. Each shows
// only with data; content comes from engine/running/detailView.

import { useState } from 'react';
import type { RunDetail } from '../../../models/runDetail';
import { insightRows, type InsightLine } from '../../../engine/running/insight/insightModel';
import { INSIGHT_FAILED_TEXT, READING_TEXT } from '../../../engine/running/meaningCard';
import { useRunInsight } from '../useRunInsight';
import { RunInsightSheet } from '../RunInsightSheet';
import type { FormKey } from '../../../engine/running/detailView/runFormFacts';
import type { RunAdvice, RunPattern } from '../../../engine/running/detailView/runPatterns';
import type { SimilarComparison } from '../../../engine/running/detailView/testCompare';
import { FORM_INFO, formFactLine, formSeries } from '../../../engine/running/detailView/runFormFacts';
import { formatPace } from '../../../engine/running/aerobicTrend';
import { formatNumberNL } from '../../../utils/number';
import { Card, Eyebrow, InfoButton, Segmented } from '../../core/ui';
import { KmLineChart } from './RunDetailCharts';
import { ExplainSheet } from './RunDetailSheets';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };

/** One figure at a time, with what it is and one fact from this run. */
export function FormCard({ rd, keys }: { rd: RunDetail; keys: FormKey[] }) {
  const [key, setKey] = useState<FormKey>(keys[0]);
  const shown = keys.includes(key) ? key : keys[0];
  const info = FORM_INFO[shown];
  const points = formSeries(rd, shown);
  const fact = formFactLine(rd, shown);
  return (
    <Card>
      <Eyebrow tone="var(--color-ink-dim)">Loopvorm</Eyebrow>
      {keys.length > 1 && (
        <div className="mt-3">
          {keys.length <= 3 ? (
            <Segmented tall label="Grootheid" value={shown} onChange={setKey} options={keys.map((k) => ({ value: k, label: FORM_INFO[k].label }))} />
          ) : (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Grootheid">
              {keys.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={k === shown}
                  onClick={() => setKey(k)}
                  className="min-h-[44px] rounded-full border px-4 text-sm"
                  style={{
                    borderColor: k === shown ? 'var(--color-action)' : 'var(--color-control-border)',
                    background: k === shown ? 'var(--color-action-muted)' : 'transparent',
                    color: k === shown ? 'var(--color-ink)' : 'var(--color-ink-dim)',
                  }}
                >
                  {FORM_INFO[k].label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="mt-3 text-xs" style={dim}>{info.label} per kilometer, in {info.unit}</p>
      <div className="mt-1">
        <KmLineChart points={points} format={(v) => formatNumberNL(v, info.decimals)} />
      </div>
      <p className="mt-3 text-sm leading-snug" style={dim}>{info.meaning}</p>
      {fact && <p className="mt-2 text-sm leading-snug" style={ink}>{fact}</p>}
    </Card>
  );
}

/** At most three, each with its sheet "Waarom". */
export function PatternsCard({ patterns }: { patterns: RunPattern[] }) {
  const [open, setOpen] = useState<RunPattern | null>(null);
  return (
    <Card>
      <Eyebrow tone="var(--color-ink-dim)">Wat opvalt</Eyebrow>
      {patterns.length === 0 ? (
        <p className="mt-2 text-sm leading-snug" style={ink}>Niets dat opvalt. Een gelijkmatige loop.</p>
      ) : (
        <div className="mt-1 flex flex-col">
          {patterns.map((p) => (
            <div key={p.topic + p.text} className="flex min-h-[52px] items-start gap-3 border-t py-3 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold" style={dim}>{p.topic}</p>
                <p className="mt-0.5 text-sm leading-snug" style={ink}>{p.text}</p>
              </div>
              <div className="pt-2"><InfoButton onClick={() => setOpen(p)} label={`Waarom: ${p.topic}`} /></div>
            </div>
          ))}
        </div>
      )}
      {open && (
        <ExplainSheet
          eyebrow={open.topic}
          title="Waarom"
          onClose={() => setOpen(null)}
          points={[
            { head: 'Vergeleken', text: open.why.compared },
            { head: 'Hoe sterk', text: open.why.strength },
            { head: 'Wat het kan betekenen', text: open.why.meaning },
          ]}
        />
      )}
    </Card>
  );
}

/** Against earlier runs, or one sentence why not. */
export function CompareCard({ rd, comparison, reason }: { rd: RunDetail; comparison?: SimilarComparison; reason?: string }) {
  const own = rd.kms.filter((k) => !k.partial).map((k) => ({ km: k.index, value: k.paceSecKm }));
  const median = comparison?.medianPerKm.flatMap((v, i) => (v === null || rd.kms[i]?.partial ? [] : [{ km: i + 1, value: v }])) ?? [];
  return (
    <Card>
      <Eyebrow tone="var(--color-ink-dim)">Tegen je eerdere lopen</Eyebrow>
      {comparison ? (
        <>
          <p className="mt-2 text-sm leading-snug" style={dim}>Vergeleken met je {comparison.n} laatste lopen van dezelfde soort en ongeveer dezelfde afstand.</p>
          <div className="mt-2 flex flex-col">
            {comparison.rows.map((r) => (
              <div key={r.label} className="border-t py-2.5 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm" style={ink}>{r.label}</span>
                  <span className="text-sm font-semibold" style={{ color: r.word === 'Beter' ? 'var(--color-action)' : r.word === 'Slechter' ? 'var(--color-warning)' : 'var(--color-ink-dim)' }}>{r.word}</span>
                </div>
                <p className="font-sans text-xs tabular-nums leading-snug" style={dim}>{r.value}, {r.note}</p>
              </div>
            ))}
          </div>
          {median.length >= 2 && own.length >= 2 && (
            <div className="mt-3">
              <p className="mb-1 text-xs" style={dim}>Tempo per kilometer: jij in mint, het midden van de eerdere lopen gestippeld. Hoger is sneller.</p>
              <KmLineChart points={own} compare={median} color="var(--color-action)" invert format={formatPace} />
            </div>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm leading-snug" style={dim}>{reason ? `Niet te vergelijken: ${reason}.` : 'Niet te vergelijken.'}</p>
      )}
      <p className="mt-2 text-xs leading-snug" style={dim}>Je trend over weken staat op Stand, onder Lopen.</p>
    </Card>
  );
}

/** One or two suggestions, never a planning change. */
export function AdviceCard({ advice }: { advice: RunAdvice }) {
  const [why, setWhy] = useState(false);
  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <Eyebrow tone="var(--color-ink-dim)">{advice.title}</Eyebrow>
        <InfoButton onClick={() => setWhy(true)} label="Waarom dit advies" />
      </div>
      <div className="mt-2 flex flex-col gap-2">
        {advice.lines.map((l) => <p key={l} className="text-sm leading-snug" style={ink}>{l}</p>)}
      </div>
      {why && (
        <ExplainSheet
          eyebrow={advice.title}
          title="Waarom"
          onClose={() => setWhy(false)}
          points={[
            { head: 'Waar het op rust', text: advice.why },
            { head: 'Je planning', text: `verandert niet door dit advies. ${PROPOSAL_LINE}` },
          ]}
        />
      )}
    </Card>
  );
}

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
