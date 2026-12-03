// ASCEND: het weeklint van Forge week per spier (docs/ontwerp/Forge week per spier 2026-12-03.md, 3.2). Zeven cellen
// van 44 px: de dag in twee letters en één pictogram. Gedaan is een vol pictogram, gepland een gestippelde omtrek, de
// gekozen training een mint ring, vandaag staat in ijsblauw, een beenzware dag buiten kracht in saliegroen. Een
// krachtdag is een knop die de balken kiest, een andere sport een knop die zegt wat die dag doet, een lege dag niets.
import { Pictogram, type PictogramName } from '../pictograms';
import { weekdayLongNL } from '../../utils/dates';
import type { MuscleWeekView } from '../../engine/muscleWeek';

type Cell = MuscleWeekView['strip'][number];

const OTHER_PICTO: Record<string, PictogramName> = { loop: 'lopen', wandeling: 'wandelen', tocht: 'bergtocht', sport: 'padel', zwemmen: 'zwemmen', padel: 'padel', voetbal: 'voetbal', fietsen: 'fietsen' };
const otherPicto = (o: NonNullable<Cell['other']>): PictogramName => OTHER_PICTO[o.picto ?? o.kind] ?? 'lopen';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function cellLabel(c: Cell, selected: boolean): string {
  const day = cap(weekdayLongNL(c.date));
  const parts: string[] = [];
  if (c.strengthNames.length > 0) parts.push(c.strengthNames.join(' en '), c.state === 'done' ? 'gedaan' : c.state === 'missed' ? 'gemist' : 'gepland');
  if (c.other) parts.push(c.other.line.replace(/^[A-Z][a-z], /, ''));
  if (parts.length === 0) return `${day}, niets`;
  return `${day}, ${parts.join(', ')}${selected ? ', gekozen' : ''}`;
}

export function MuscleWeekStrip({ strip, selectedId, onSelect, onOther }: { strip: MuscleWeekView['strip']; selectedId?: string; onSelect: (id: string) => void; onOther: (date: string) => void }) {
  return (
    <div role="group" aria-label="Dagen van deze week" className="flex justify-between">
      {strip.map((c) => {
        const selected = !!selectedId && c.strengthIds.includes(selectedId);
        const hasStrength = c.strengthIds.length > 0;
        const dim = c.state === 'missed';
        const border = selected ? '2px solid var(--color-action)' : c.state === 'planned' || dim || (c.other && !c.other.done) ? '1px dashed var(--color-control-border)' : '1px solid transparent';
        const inner = (
          <>
            <span className="text-xs leading-4" style={{ color: c.today ? 'var(--color-status)' : 'var(--color-ink-dim)', fontWeight: c.today ? 600 : undefined }}>{c.dayLabel}</span>
            <span className="flex items-center justify-center gap-0.5" style={{ opacity: dim ? 0.45 : 1 }}>
              {hasStrength ? (
                c.strengthIds.map((id) => (
                  <span key={id} style={{ color: c.state === 'done' ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
                    <Pictogram name="kracht" size={c.strengthIds.length > 1 || c.other ? 16 : 20} />
                  </span>
                ))
              ) : null}
              {c.other && (
                <span style={{ color: c.other.legHeavy ? 'var(--color-sage)' : 'var(--color-ink-dim)' }}>
                  <Pictogram name={otherPicto(c.other)} size={hasStrength ? 16 : 20} />
                </span>
              )}
              {!hasStrength && !c.other && <span aria-hidden="true" className="h-1 w-1 rounded-full" style={{ background: 'var(--color-control-border)' }} />}
            </span>
          </>
        );
        const cls = 'flex min-h-[44px] w-11 flex-col items-center justify-center rounded-xl';
        const label = cellLabel(c, selected);
        if (hasStrength && c.tapId) {
          const tap = c.tapId;
          return (
            <button key={c.date} type="button" aria-label={label} aria-pressed={selected} onClick={() => onSelect(tap)} className={cls} style={{ border }}>
              {inner}
            </button>
          );
        }
        if (c.other) {
          return (
            <button key={c.date} type="button" aria-label={label} onClick={() => onOther(c.date)} className={cls} style={{ border }}>
              {inner}
            </button>
          );
        }
        return (
          <div key={c.date} role="img" aria-label={label} className={cls} style={{ border: '1px solid transparent' }}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}
