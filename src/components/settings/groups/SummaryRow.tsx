import { rowHelpKey } from '../../../engine/settings/settingsDefs/derive';
import { isOutOfSight } from '../../../engine/settings/fixedSettings';
import { rowSummary } from '../../../engine/settings/settingsSummary';
import { type SettingsFacts } from '../../../engine/settings/summary/summaryTypes';
import { SettingsRow, type RowKind } from '../SettingsList';

// The value, the line and the label "auto" come from engine/settings/settingsSummary.ts, so the row never says
// anything else than the search result and the overview. A hidden row draws nothing, and a summary with `checked` is a
// switch. The explanation comes from the definition with the same id.
export function SummaryRow({
  id,
  title,
  facts,
  kind = 'nav',
  onClick,
  onChange,
  noChevron,
  sub,
  busyLine,
}: {
  id: string;
  title: string;
  facts: SettingsFacts;
  kind?: RowKind;
  onClick?: () => void;
  onChange?: (checked: boolean) => void;
  noChevron?: boolean;
  // A line of its own, when the summary has none.
  sub?: string;
  // While something runs: this line instead of the summary, and a tap does nothing.
  busyLine?: string;
}) {
  const r = rowSummary(id, facts);
  if (r.hidden || isOutOfSight(id, facts.settings)) return null;
  const toggle = r.checked !== undefined;
  return (
    <SettingsRow
      id={id}
      title={r.title ?? title}
      kind={toggle ? 'toggle' : kind}
      value={r.value}
      sub={busyLine ?? r.sub ?? sub}
      auto={r.auto}
      dim={r.dim}
      off={r.off}
      dot={r.dot}
      checked={r.checked}
      onChange={busyLine ? undefined : onChange}
      onClick={onClick}
      info={rowHelpKey(id)}
      noChevron={noChevron}
    />
  );
}
