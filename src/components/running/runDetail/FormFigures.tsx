import { useState } from 'react';
import type { RunDetail } from '../../../models/runDetail';
import { FORM_INFO, formFactLine, formSeries, type FormKey } from '../../../engine/running/detailView/runFormFacts';
import type { TileFact } from '../../../engine/running/detailView/runTiles';
import { runDetailText } from '../../../text/runDetail';
import { formatNumberNL } from '../../../utils/number';
import { RunFacts } from './RunFacts';
import { KmLineChart } from './KmLineChart';

const dim = { color: 'var(--color-ink-dim)' };
const text = runDetailText.steps;

/** All figures of your steps, and one of them kilometre by kilometre with what it is. */
export function FormFigures({ rd, keys, facts }: { rd: RunDetail; keys: FormKey[]; facts: TileFact[] }) {
  const [chosen, setChosen] = useState<FormKey>(keys[0]);
  const key = keys.includes(chosen) ? chosen : keys[0];
  const info = FORM_INFO[key];
  const fact = formFactLine(rd, key);
  return (
    <>
      <RunFacts facts={facts} />
      {keys.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={text.choose}>
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={k === key}
              onClick={() => setChosen(k)}
              className="min-h-[44px] rounded-full border px-3.5 text-sm"
              style={k === key
                ? { background: 'var(--color-raised)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }
                : { borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}
            >
              {FORM_INFO[k].label}
            </button>
          ))}
        </div>
      )}
      <div>
        <p className="mb-1 text-xs" style={dim}>{text.perKm(info.label, info.unit)}</p>
        <KmLineChart points={formSeries(rd, key)} format={(v) => formatNumberNL(v, info.decimals)} />
      </div>
      {fact && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{fact}</p>}
      <p className="text-sm leading-snug" style={dim}>{info.meaning}</p>
    </>
  );
}
