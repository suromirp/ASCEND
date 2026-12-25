import type { GuideRowSpec } from '../../engine/today/guideMenu';
import { Icon } from './icons';
import '../settings/settings.css';

// With the classes of the settings rows (settings.css). SettingsRow itself does not fit: it puts an anchor
// `instelling-<id>` on the page and has no `data-sheet-from`.
export function GuideList({ rows, onPick }: { rows: GuideRowSpec[]; onPick: (row: GuideRowSpec) => void }) {
  return (
    <div className="st-list">
      {rows.map((row) => (
        <GuideRow key={row.id} row={row} onClick={() => onPick(row)} />
      ))}
    </div>
  );
}

// `prefix`: another sheet uses its own prefix for `data-row`.
// `page`: the row leaves the sheet for a page, so it does not grow into one.
export function GuideRow({ row, onClick, prefix = 'uitleg' }: { row: { id: string; title: string; sub?: string; page?: boolean }; onClick: () => void; prefix?: string }) {
  const label = row.page ? `${row.title}, pagina` : row.sub ? `${row.title}, ${row.sub}` : row.title;
  return (
    <div className={`st-row go${row.sub ? ' two' : ''}`} data-row={`${prefix}-${row.id}`} data-sheet-from={row.page ? undefined : ''}>
      <button type="button" className="st-hit" aria-label={label} onClick={onClick} />
      <span className="t"><span className="st-title-text">{row.title}</span></span>
      {row.sub && <span className="s st-num">{row.sub}</span>}
      {row.page && <span className="v"><span className="st-num">Pagina</span></span>}
      <span className="chev"><Icon name="verder" size={16} /></span>
    </div>
  );
}
