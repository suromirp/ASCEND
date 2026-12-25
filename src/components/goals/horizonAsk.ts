/**
 * Whether a proposal is asked first. When nothing changes, neither a row nor a length, the choice is stored at once.
 * 'always' asks for every change. 'lengths' ("Tijd per training") asks as soon as a row or a length changes, because
 * a shorter session is a change of your plan and no notice. 'setting' follows the setting Wijzigingen, where another
 * length alone is a notice. Beside a training you changed by hand every moved row is asked (`besideYours`).
 */
export function horizonAsk(o: {
  items: number;
  lengths: number;
  ask: 'always' | 'setting' | 'lengths';
  alwaysAsk?: boolean;
  besideYours?: boolean;
  settingAsks: () => boolean;
}): boolean {
  if (o.items === 0 && o.lengths === 0 && !o.alwaysAsk) return false;
  if (o.ask === 'setting') return !!o.besideYours || o.settingAsks();
  return true;
}

/** An Akkoord given before the proposal was made is stored at once, except when the hikes ahead change or a
 * training you changed by hand takes others along: only the proposal says so. */
export const storesAtOnce = (o: { direct?: boolean; choice: boolean; hikesChange?: boolean; besideYours?: boolean }): boolean => !!o.direct && !o.choice && !o.hikesChange && !o.besideYours;
